using System.Net.Mail;
using System.Security.Cryptography;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements SuperAdmin B2B organization management, HR company dashboard operations,
/// concurrency-safe seat allocation, strict tenant isolation, and public invite validation.
/// </summary>
public class OrganizationService : IOrganizationService
{
    private readonly ElearningDbContext _context;
    private readonly IEmailService _emailService;
    private readonly ILogger<OrganizationService> _logger;
    private readonly INotificationService _notificationService;

    public OrganizationService(
        ElearningDbContext context,
        IEmailService emailService,
        ILogger<OrganizationService> logger,
        INotificationService? notificationService = null)
    {
        _context = context;
        _emailService = emailService;
        _logger = logger;
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    public async Task<List<OrganizationSummaryDto>> GetAllOrganizationsAsync()
    {
        var now = DateTime.UtcNow;
        var organizations = await _context.Organizations
            .AsNoTracking()
            .Include(o => o.OrganizationCourses)
            .Include(o => o.OrganizationCategories)
            .Include(o => o.Members)
                .ThenInclude(m => m.User)
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync();

        var watchStatsMap = await BuildOrganizationWatchStatsMapAsync(organizations);
        return organizations.Select(o =>
        {
            watchStatsMap.TryGetValue(o.Id, out var stats);
            return MapToOrganizationSummary(o, now, stats.TotalSeconds, stats.TopCourses);
        }).ToList();
    }

    public async Task<OrganizationSummaryDto> CreateOrganizationAsync(CreateOrganizationDto dto, Guid actorUserId)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
        {
            throw new ArgumentException("Organization name is required.");
        }

        if (dto.SeatLimit <= 0)
        {
            throw new ArgumentException("SeatLimit must be greater than 0.");
        }

        var accessType = ParseAccessType(dto.AccessType);
        var billingModel = ParseBillingModel(dto.BillingModel);
        var billingCycle = NormalizeBillingCycle(dto.BillingCycle);
        if (dto.PricePerSeatMonthly < 0)
        {
            throw new ArgumentException("PricePerSeatMonthly cannot be negative.");
        }

        var startAt = EnsureUtc(dto.SubscriptionStartAt);
        var endAt = EnsureUtc(dto.SubscriptionEndAt);
        if (endAt <= startAt)
        {
            throw new ArgumentException("SubscriptionEndAt must be after SubscriptionStartAt.");
        }

        var normalizedDomain = NormalizeDomain(dto.AllowedDomain);
        var distinctCourseIds = await ValidateSelectedCoursesAsync(accessType, dto.CourseIds);
        var distinctCategoryIds = await ValidateSelectedCategoriesAsync(accessType, dto.CategoryIds);

        string? initialAdminEmail = null;
        if (!string.IsNullOrWhiteSpace(dto.InitialAdminEmail))
        {
            initialAdminEmail = NormalizeAndValidateEmail(dto.InitialAdminEmail);
        }

        var now = DateTime.UtcNow;
        var actorEmail = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync();

        await using var transaction = _context.Database.IsRelational()
            ? await _context.Database.BeginTransactionAsync()
            : null;

        var org = new Organization
        {
            Name = dto.Name.Trim(),
            SeatLimit = dto.SeatLimit,
            AccessType = accessType,
            BillingModel = billingModel,
            PricePerSeatMonthly = dto.PricePerSeatMonthly,
            BillingCycle = billingCycle,
            SubscriptionStartAt = startAt,
            SubscriptionEndAt = endAt,
            IsActive = dto.IsActive,
            IncludesAiAccess = dto.IncludesAiAccess,
            AllowedDomain = normalizedDomain,
            CreatedAt = now
        };

        if (accessType == OrganizationAccessType.SelectedCourses)
        {
            foreach (var courseId in distinctCourseIds)
            {
                org.OrganizationCourses.Add(new OrganizationCourse
                {
                    OrganizationId = org.Id,
                    CourseId = courseId
                });
            }
        }
        else if (accessType == OrganizationAccessType.SelectedCategories)
        {
            foreach (var categoryId in distinctCategoryIds)
            {
                org.OrganizationCategories.Add(new OrganizationCategory
                {
                    OrganizationId = org.Id,
                    CategoryId = categoryId
                });
            }
        }

        _context.Organizations.Add(org);
        AddAuditLog(
            org.Id,
            actorUserId,
            initialAdminEmail ?? actorEmail ?? "organization",
            OrganizationAuditAction.CreatedOrg,
            $"Created organization '{org.Name}' with {org.SeatLimit} seats ({accessType}).",
            now);

        await _context.SaveChangesAsync();

        string? pendingInviteToken = null;
        if (!string.IsNullOrEmpty(initialAdminEmail))
        {
            var (_, token) = await CreateOrActivateMemberAsync(
                org,
                initialAdminEmail,
                OrganizationRole.OrgAdmin,
                dto.InitialAdminConsumesSeat,
                actorUserId,
                now,
                validateDomain: false);
            pendingInviteToken = token;
        }

        if (transaction != null)
        {
            await transaction.CommitAsync();
        }

        if (!string.IsNullOrEmpty(pendingInviteToken) && !string.IsNullOrEmpty(initialAdminEmail))
        {
            await TrySendInviteEmailAsync(initialAdminEmail, org.Name, pendingInviteToken, "OrgAdmin");
        }

        return await GetOrganizationSummaryByIdAsync(org.Id);
    }

    public async Task<OrganizationSummaryDto> UpdateOrganizationAsync(Guid organizationId, UpdateOrganizationDto dto, Guid actorUserId)
    {
        if (dto.Name != null && string.IsNullOrWhiteSpace(dto.Name))
        {
            throw new ArgumentException("Organization name cannot be empty.");
        }

        if (dto.SeatLimit <= 0)
        {
            throw new ArgumentException("SeatLimit must be greater than 0.");
        }

        var accessType = ParseAccessType(dto.AccessType);
        var billingModel = ParseBillingModel(dto.BillingModel);
        var billingCycle = NormalizeBillingCycle(dto.BillingCycle);
        if (dto.PricePerSeatMonthly < 0)
        {
            throw new ArgumentException("PricePerSeatMonthly cannot be negative.");
        }

        var normalizedDomain = NormalizeDomain(dto.AllowedDomain);
        var distinctCourseIds = await ValidateSelectedCoursesAsync(accessType, dto.CourseIds);
        var distinctCategoryIds = await ValidateSelectedCategoriesAsync(accessType, dto.CategoryIds);

        var org = await _context.Organizations
            .Include(o => o.OrganizationCourses)
            .Include(o => o.OrganizationCategories)
            .FirstOrDefaultAsync(o => o.Id == organizationId);

        if (org == null)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        var startAt = dto.SubscriptionStartAt.HasValue
            ? EnsureUtc(dto.SubscriptionStartAt.Value)
            : EnsureUtc(org.SubscriptionStartAt);
        var endAt = EnsureUtc(dto.SubscriptionEndAt);
        if (endAt <= startAt)
        {
            throw new ArgumentException("SubscriptionEndAt must be after SubscriptionStartAt.");
        }

        var now = DateTime.UtcNow;
        var previousSeatLimit = org.SeatLimit;

        if (!string.IsNullOrWhiteSpace(dto.Name))
        {
            org.Name = dto.Name.Trim();
        }

        org.SeatLimit = dto.SeatLimit;
        org.AccessType = accessType;
        org.BillingModel = billingModel;
        org.PricePerSeatMonthly = dto.PricePerSeatMonthly;
        org.BillingCycle = billingCycle;
        org.SubscriptionStartAt = startAt;
        org.SubscriptionEndAt = endAt;
        org.IsActive = dto.IsActive;
        org.IncludesAiAccess = dto.IncludesAiAccess;
        org.AllowedDomain = normalizedDomain;
        org.UpdatedAt = now;

        // Reconcile selected courses & categories cleanly
        if (accessType != OrganizationAccessType.SelectedCourses && org.OrganizationCourses.Any())
        {
            _context.OrganizationCourses.RemoveRange(org.OrganizationCourses);
        }

        if (accessType != OrganizationAccessType.SelectedCategories && org.OrganizationCategories.Any())
        {
            _context.OrganizationCategories.RemoveRange(org.OrganizationCategories);
        }

        if (accessType == OrganizationAccessType.SelectedCourses)
        {
            var targetSet = distinctCourseIds.ToHashSet();
            var toRemove = org.OrganizationCourses.Where(oc => !targetSet.Contains(oc.CourseId)).ToList();
            if (toRemove.Count > 0)
            {
                _context.OrganizationCourses.RemoveRange(toRemove);
            }

            var existingIds = org.OrganizationCourses.Select(oc => oc.CourseId).ToHashSet();
            foreach (var courseId in distinctCourseIds.Where(id => !existingIds.Contains(id)))
            {
                _context.OrganizationCourses.Add(new OrganizationCourse
                {
                    OrganizationId = org.Id,
                    CourseId = courseId
                });
            }
        }
        else if (accessType == OrganizationAccessType.SelectedCategories)
        {
            var targetCategorySet = distinctCategoryIds.ToHashSet();
            var categoriesToRemove = org.OrganizationCategories.Where(oc => !targetCategorySet.Contains(oc.CategoryId)).ToList();
            if (categoriesToRemove.Count > 0)
            {
                _context.OrganizationCategories.RemoveRange(categoriesToRemove);
            }

            var existingCategoryIds = org.OrganizationCategories.Select(oc => oc.CategoryId).ToHashSet();
            foreach (var categoryId in distinctCategoryIds.Where(id => !existingCategoryIds.Contains(id)))
            {
                _context.OrganizationCategories.Add(new OrganizationCategory
                {
                    OrganizationId = org.Id,
                    CategoryId = categoryId
                });
            }
        }

        var actorEmail = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync() ?? "admin";

        var auditDetails = previousSeatLimit != org.SeatLimit
            ? $"Updated seat limit from {previousSeatLimit} to {org.SeatLimit} (AccessType: {accessType}, IsActive: {org.IsActive}, AI Pro: {org.IncludesAiAccess})."
            : $"Updated organization license configuration (SeatLimit: {org.SeatLimit}, AccessType: {accessType}, IsActive: {org.IsActive}, AI Pro: {org.IncludesAiAccess}).";

        AddAuditLog(
            org.Id,
            actorUserId,
            actorEmail,
            OrganizationAuditAction.UpdatedSeatLimit,
            auditDetails,
            now);

        await _context.SaveChangesAsync();
        return await GetOrganizationSummaryByIdAsync(org.Id);
    }

    public async Task<OrganizationSummaryDto> SetOrganizationAiAccessAsync(Guid organizationId, bool includesAiAccess, Guid actorUserId)
    {
        var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == organizationId);
        if (org == null)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        var now = DateTime.UtcNow;
        org.IncludesAiAccess = includesAiAccess;
        org.UpdatedAt = now;

        var actorEmail = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync() ?? "admin";

        AddAuditLog(
            org.Id,
            actorUserId,
            actorEmail,
            OrganizationAuditAction.UpdatedSeatLimit,
            includesAiAccess
                ? $"Enabled B2B AI Pro access for organization '{org.Name}'."
                : $"Disabled B2B AI Pro access for organization '{org.Name}'.",
            now);

        await _context.SaveChangesAsync();
        return await GetOrganizationSummaryByIdAsync(org.Id);
    }

    public async Task<OrganizationSummaryDto> ManageOrganizationAdminAsync(Guid organizationId, ManageOrganizationAdminDto dto, Guid actorUserId)
    {
        var action = dto.Action?.Trim();
        var isAdd = string.Equals(action, "Add", StringComparison.OrdinalIgnoreCase);
        var isRemove = string.Equals(action, "Remove", StringComparison.OrdinalIgnoreCase);
        if (!isAdd && !isRemove)
        {
            throw new ArgumentException("Action must be 'Add' or 'Remove'.");
        }

        var normalizedEmail = NormalizeAndValidateEmail(dto.Email);
        var now = DateTime.UtcNow;

        if (isAdd)
        {
            await using var transaction = await BeginOrganizationLockTransactionAsync(organizationId);

            var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == organizationId);
            if (org == null)
            {
                throw new KeyNotFoundException("Organization not found.");
            }

            var (_, pendingToken) = await CreateOrActivateMemberAsync(
                org,
                normalizedEmail,
                OrganizationRole.OrgAdmin,
                dto.ConsumesSeat,
                actorUserId,
                now,
                validateDomain: false);

            if (transaction != null)
            {
                await transaction.CommitAsync();
            }

            if (!string.IsNullOrEmpty(pendingToken))
            {
                await TrySendInviteEmailAsync(normalizedEmail, org.Name, pendingToken, "OrgAdmin");
            }
        }
        else
        {
            var orgExists = await _context.Organizations.AsNoTracking().AnyAsync(o => o.Id == organizationId);
            if (!orgExists)
            {
                throw new KeyNotFoundException("Organization not found.");
            }

            var adminMember = await _context.OrganizationMembers
                .FirstOrDefaultAsync(m =>
                    m.OrganizationId == organizationId
                    && m.Email.ToLower() == normalizedEmail
                    && m.OrgRole == OrganizationRole.OrgAdmin
                    && !m.IsDeleted
                    && m.Status != OrganizationMemberStatus.Revoked);

            if (adminMember == null)
            {
                throw new KeyNotFoundException($"Active or pending OrgAdmin '{normalizedEmail}' was not found in this organization.");
            }

            adminMember.Status = OrganizationMemberStatus.Revoked;
            adminMember.RevokedAt = now;
            adminMember.InviteToken = null;
            adminMember.InviteExpiresAt = null;
            adminMember.UpdatedAt = now;

            AddAuditLog(
                organizationId,
                actorUserId,
                normalizedEmail,
                OrganizationAuditAction.RevokedMember,
                $"Revoked OrgAdmin role for '{normalizedEmail}'.",
                now);

            await _context.SaveChangesAsync();
        }

        return await GetOrganizationSummaryByIdAsync(organizationId);
    }

    public async Task<CompanyDashboardDto> GetCompanyDashboardAsync(Guid actorUserId, Guid? requestedOrganizationId = null)
    {
        var (verifiedOrg, managedOrgs) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);
        var now = DateTime.UtcNow;

        var members = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.User)
            .Where(m => m.OrganizationId == verifiedOrg.Id && !m.IsDeleted)
            .OrderByDescending(m => m.AssignedAt)
            .ToListAsync();

        var (activeSeats, pendingInvites, usedSeats) = ComputeSeatCounts(members, now);
        var (_, _, revokedCount, billableSeats, estimatedAmount) = ComputeBillingMetrics(verifiedOrg, members, now);

        var invoices = await _context.OrganizationInvoices
            .AsNoTracking()
            .Where(i => i.OrganizationId == verifiedOrg.Id && !i.IsDeleted)
            .OrderByDescending(i => i.CreatedAt)
            .Take(100)
            .ToListAsync();

        return new CompanyDashboardDto
        {
            OrganizationId = verifiedOrg.Id,
            OrganizationName = verifiedOrg.Name,
            IsActive = verifiedOrg.IsActive,
            IncludesAiAccess = verifiedOrg.IncludesAiAccess,
            AccessType = verifiedOrg.AccessType.ToString(),
            AllowedDomain = verifiedOrg.AllowedDomain,
            SubscriptionStartAt = verifiedOrg.SubscriptionStartAt,
            SubscriptionEndAt = verifiedOrg.SubscriptionEndAt,
            SeatLimit = verifiedOrg.SeatLimit,
            UsedSeats = usedSeats,
            ActiveSeats = activeSeats,
            PendingInvites = pendingInvites,
            AvailableSeats = Math.Max(0, verifiedOrg.SeatLimit - usedSeats),
            RevokedMembersCount = revokedCount,
            BillingModel = verifiedOrg.BillingModel.ToString(),
            PricePerSeatMonthly = verifiedOrg.PricePerSeatMonthly,
            BillingCycle = NormalizeBillingCycle(verifiedOrg.BillingCycle),
            BillableSeatsCount = billableSeats,
            EstimatedNextInvoiceAmount = estimatedAmount,
            Currency = "GEL",
            ManagedOrganizations = managedOrgs,
            Members = members.Select(m => MapToMemberDto(m, m.User?.FullName, now)).ToList(),
            Invoices = invoices.Select(MapToInvoiceDto).ToList()
        };
    }

    public async Task<OrganizationMemberDto> AddMemberAsync(Guid actorUserId, AddOrganizationMemberDto dto)
    {
        var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, dto.OrganizationId);
        var normalizedEmail = NormalizeAndValidateEmail(dto.Email);
        var now = DateTime.UtcNow;

        await using var transaction = await BeginOrganizationLockTransactionAsync(verifiedOrg.Id);

        // Reload fresh organization state after acquiring row lock
        var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == verifiedOrg.Id);
        if (org == null || org.IsDeleted)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        if (!org.IsActive || EnsureUtc(org.SubscriptionEndAt) <= now)
        {
            throw new InvalidOperationException("Cannot invite members because the organization subscription is inactive or expired.");
        }

        var (member, pendingToken) = await CreateOrActivateMemberAsync(
            org,
            normalizedEmail,
            OrganizationRole.Employee,
            consumesSeat: true,
            actorUserId,
            now,
            validateDomain: true);

        if (transaction != null)
        {
            await transaction.CommitAsync();
        }

        if (!string.IsNullOrEmpty(pendingToken))
        {
            await TrySendInviteEmailAsync(normalizedEmail, org.Name, pendingToken, "Employee");
        }

        var fullName = member.UserId.HasValue
            ? await _context.Users.AsNoTracking().Where(u => u.Id == member.UserId.Value).Select(u => u.FullName).FirstOrDefaultAsync()
            : null;

        return MapToMemberDto(member, fullName, now);
    }

    public async Task RevokeMemberAsync(Guid actorUserId, Guid memberId, Guid? requestedOrganizationId = null)
    {
        var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);
        var now = DateTime.UtcNow;

        var member = await _context.OrganizationMembers
            .FirstOrDefaultAsync(m => m.Id == memberId && m.OrganizationId == verifiedOrg.Id && !m.IsDeleted);

        if (member == null)
        {
            throw new KeyNotFoundException("Organization member not found in your organization.");
        }

        if (member.OrgRole == OrganizationRole.OrgAdmin)
        {
            throw new UnauthorizedAccessException("Organization administrators cannot be revoked from the HR portal.");
        }

        if (member.Status == OrganizationMemberStatus.Revoked)
        {
            throw new InvalidOperationException("This member's access has already been revoked.");
        }

        member.Status = OrganizationMemberStatus.Revoked;
        member.RevokedAt = now;
        member.InviteToken = null;
        member.InviteExpiresAt = null;
        member.UpdatedAt = now;

        AddAuditLog(
            verifiedOrg.Id,
            actorUserId,
            member.Email,
            OrganizationAuditAction.RevokedMember,
            $"Revoked access for '{member.Email}'.",
            now);

        await _context.SaveChangesAsync();
    }

    public async Task<OrganizationMemberDto> ResendInviteAsync(Guid actorUserId, Guid memberId, Guid? requestedOrganizationId = null)
    {
        var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);
        var now = DateTime.UtcNow;

        await using var transaction = await BeginOrganizationLockTransactionAsync(verifiedOrg.Id);

        var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == verifiedOrg.Id);
        if (org == null || org.IsDeleted)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        if (!org.IsActive || EnsureUtc(org.SubscriptionEndAt) <= now)
        {
            throw new InvalidOperationException("Cannot resend invitations because the organization subscription is inactive or expired.");
        }

        var member = await _context.OrganizationMembers
            .Include(m => m.User)
            .FirstOrDefaultAsync(m => m.Id == memberId && m.OrganizationId == verifiedOrg.Id && !m.IsDeleted);

        if (member == null)
        {
            throw new KeyNotFoundException("Organization member not found in your organization.");
        }

        if (member.Status != OrganizationMemberStatus.PendingInvite)
        {
            throw new InvalidOperationException("Invitations can only be resent for pending members.");
        }

        await EnsureNoOtherOrganizationConflictAsync(org.Id, member.Email.Trim().ToLowerInvariant(), now);

        // If an expired pending invite freed its seat earlier, verify seat capacity before reactivating the invite
        if (member.ConsumesSeat && member.InviteExpiresAt.HasValue && EnsureUtc(member.InviteExpiresAt.Value) <= now)
        {
            var seatMembers = await _context.OrganizationMembers
                .AsNoTracking()
                .Where(m => m.OrganizationId == org.Id && m.ConsumesSeat && !m.IsDeleted && m.Status != OrganizationMemberStatus.Revoked)
                .ToListAsync();
            var (_, _, usedSeats) = ComputeSeatCounts(seatMembers, now);
            if (usedSeats >= org.SeatLimit)
            {
                throw new InvalidOperationException($"All {org.SeatLimit} seats for '{org.Name}' are currently occupied.");
            }
        }

        var newToken = GenerateInviteToken();
        member.InviteToken = newToken;
        member.InviteExpiresAt = now.AddDays(7);
        member.UpdatedAt = now;

        AddAuditLog(
            org.Id,
            actorUserId,
            member.Email,
            OrganizationAuditAction.InvitedMember,
            $"Resent organization invitation to '{member.Email}'.",
            now);

        await _context.SaveChangesAsync();

        if (transaction != null)
        {
            await transaction.CommitAsync();
        }

        await TrySendInviteEmailAsync(member.Email, org.Name, newToken, member.OrgRole.ToString());

        return MapToMemberDto(member, member.User?.FullName, now);
    }

    public async Task<List<OrganizationAuditLogDto>> GetAuditLogsAsync(Guid actorUserId, Guid? requestedOrganizationId = null)
    {
        var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);

        var logs = await _context.OrganizationAuditLogs
            .AsNoTracking()
            .Include(a => a.ActorUser)
            .Where(a => a.OrganizationId == verifiedOrg.Id)
            .OrderByDescending(a => a.CreatedAt)
            .Take(500)
            .ToListAsync();

        return logs.Select(a => new OrganizationAuditLogDto
        {
            Id = a.Id,
            OrganizationId = a.OrganizationId,
            ActorUserId = a.ActorUserId,
            ActorEmail = a.ActorUser?.Email,
            ActorName = a.ActorUser?.FullName,
            TargetEmail = a.TargetEmail,
            Action = a.Action.ToString(),
            Details = a.Details,
            CreatedAt = a.CreatedAt
        }).ToList();
    }

    public async Task<List<OrganizationInvoiceDto>> GetOrganizationInvoicesAsync(Guid organizationId)
    {
        var orgExists = await _context.Organizations.AsNoTracking().AnyAsync(o => o.Id == organizationId);
        if (!orgExists)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        var invoices = await _context.OrganizationInvoices
            .AsNoTracking()
            .Where(i => i.OrganizationId == organizationId && !i.IsDeleted)
            .OrderByDescending(i => i.CreatedAt)
            .Take(200)
            .ToListAsync();

        return invoices.Select(MapToInvoiceDto).ToList();
    }

    public async Task<List<OrganizationInvoiceDto>> GetCompanyInvoicesAsync(Guid actorUserId, Guid? requestedOrganizationId = null)
    {
        var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);

        var invoices = await _context.OrganizationInvoices
            .AsNoTracking()
            .Where(i => i.OrganizationId == verifiedOrg.Id && !i.IsDeleted)
            .OrderByDescending(i => i.CreatedAt)
            .Take(200)
            .ToListAsync();

        return invoices.Select(MapToInvoiceDto).ToList();
    }

    public async Task<OrganizationInvoiceDto> GenerateInvoiceAsync(
        Guid actorUserId,
        Guid? requestedOrganizationId = null,
        string? notes = null,
        bool isSuperAdmin = false)
    {
        Guid targetOrgId;
        if (isSuperAdmin)
        {
            if (!requestedOrganizationId.HasValue || requestedOrganizationId.Value == Guid.Empty)
            {
                throw new ArgumentException("OrganizationId is required.");
            }
            targetOrgId = requestedOrganizationId.Value;
        }
        else
        {
            var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);
            targetOrgId = verifiedOrg.Id;
        }

        var now = DateTime.UtcNow;
        await using var transaction = await BeginOrganizationLockTransactionAsync(targetOrgId);

        var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == targetOrgId);
        if (org == null || org.IsDeleted)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        if (org.PricePerSeatMonthly <= 0m)
        {
            throw new InvalidOperationException("PricePerSeatMonthly must be configured (> 0 GEL) before generating an invoice.");
        }

        var members = await _context.OrganizationMembers
            .AsNoTracking()
            .Where(m => m.OrganizationId == org.Id && !m.IsDeleted)
            .ToListAsync();

        var (activeSeats, pendingInvites, revokedCount, billableSeats, totalAmount) = ComputeBillingMetrics(org, members, now);

        if (billableSeats <= 0)
        {
            throw new InvalidOperationException("There are no active billable seats for this organization.");
        }

        var normalizedCycle = NormalizeBillingCycle(org.BillingCycle);
        var isAnnual = string.Equals(normalizedCycle, "annual", StringComparison.OrdinalIgnoreCase);
        var unitCyclePrice = Math.Round(org.PricePerSeatMonthly * (isAnnual ? 12m : 1m), 2, MidpointRounding.AwayFromZero);

        // Supersede any stale unpaid Pending invoices so active-seat adjustments immediately reflect on billing
        var stalePendingInvoices = await _context.OrganizationInvoices
            .Where(i => i.OrganizationId == org.Id && i.Status == OrganizationInvoiceStatus.Pending && !i.IsDeleted)
            .ToListAsync();

        foreach (var stale in stalePendingInvoices)
        {
            stale.Status = OrganizationInvoiceStatus.Voided;
            stale.UpdatedAt = now;
            if (string.IsNullOrWhiteSpace(stale.Notes))
            {
                stale.Notes = "Superseded by updated active-seat invoice.";
            }
        }

        var periodStart = org.SubscriptionEndAt > now ? EnsureUtc(org.SubscriptionEndAt) : now;
        var periodEnd = periodStart.AddMonths(isAnnual ? 12 : 1);
        var invoiceNumber = $"B2B-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";

        var invoice = new OrganizationInvoice
        {
            OrganizationId = org.Id,
            InvoiceNumber = invoiceNumber,
            BillingPeriodStart = periodStart,
            BillingPeriodEnd = periodEnd,
            BillingCycle = normalizedCycle,
            BillingModel = org.BillingModel,
            BillableSeatsCount = billableSeats,
            ActiveSeatsSnapshot = activeSeats,
            PendingSeatsSnapshot = pendingInvites,
            RevokedSeatsSnapshot = revokedCount,
            UnitPricePerSeat = unitCyclePrice,
            TotalAmount = totalAmount,
            Currency = "GEL",
            Status = OrganizationInvoiceStatus.Pending,
            GeneratedByUserId = actorUserId,
            Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(),
            CreatedAt = now
        };

        _context.OrganizationInvoices.Add(invoice);

        var actorEmail = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync() ?? "billing";

        AddAuditLog(
            org.Id,
            actorUserId,
            actorEmail,
            OrganizationAuditAction.GeneratedInvoice,
            $"Generated invoice {invoiceNumber} ({org.BillingModel}): {billableSeats} billable seats × {unitCyclePrice:F2} GEL = {totalAmount:F2} GEL (Active: {activeSeats}, Revoked excluded: {revokedCount}).",
            now);

        await _context.SaveChangesAsync();

        if (transaction != null)
        {
            await transaction.CommitAsync();
        }

        return MapToInvoiceDto(invoice);
    }

    public async Task<OrganizationInvoiceDto> PayInvoiceAsync(
        Guid actorUserId,
        Guid invoiceId,
        PayOrganizationInvoiceDto? dto = null,
        bool isSuperAdmin = false)
    {
        var invoiceLookup = await _context.OrganizationInvoices
            .AsNoTracking()
            .FirstOrDefaultAsync(i => i.Id == invoiceId && !i.IsDeleted);

        if (invoiceLookup == null)
        {
            throw new KeyNotFoundException("Organization invoice not found.");
        }

        if (!isSuperAdmin)
        {
            await ResolveAndVerifyOrgAdminAsync(actorUserId, invoiceLookup.OrganizationId);
            if (dto?.OrganizationId.HasValue == true && dto.OrganizationId.Value != invoiceLookup.OrganizationId)
            {
                throw new UnauthorizedAccessException("Cannot pay an invoice belonging to another organization.");
            }
        }

        var now = DateTime.UtcNow;
        await using var transaction = await BeginOrganizationLockTransactionAsync(invoiceLookup.OrganizationId);

        var invoice = await _context.OrganizationInvoices
            .FirstOrDefaultAsync(i => i.Id == invoiceId && !i.IsDeleted);

        if (invoice == null)
        {
            throw new KeyNotFoundException("Organization invoice not found.");
        }

        if (invoice.Status == OrganizationInvoiceStatus.Paid)
        {
            throw new InvalidOperationException("This invoice has already been paid.");
        }

        if (invoice.Status != OrganizationInvoiceStatus.Pending)
        {
            throw new InvalidOperationException($"Only pending invoices can be paid (current status: {invoice.Status}).");
        }

        var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == invoice.OrganizationId);
        if (org == null || org.IsDeleted)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        var isAnnual = string.Equals(invoice.BillingCycle, "annual", StringComparison.OrdinalIgnoreCase);
        var currentEnd = EnsureUtc(org.SubscriptionEndAt);
        var periodAnchor = currentEnd > now ? currentEnd : now;

        invoice.Status = OrganizationInvoiceStatus.Paid;
        invoice.PaidAt = now;
        invoice.PaidByUserId = actorUserId;
        invoice.PaymentReference = string.IsNullOrWhiteSpace(dto?.PaymentReference)
            ? $"B2B-TXN-{Guid.NewGuid().ToString("N")[..10].ToUpperInvariant()}"
            : dto.PaymentReference.Trim();
        invoice.UpdatedAt = now;

        org.IsActive = true;
        org.SubscriptionEndAt = periodAnchor.AddMonths(isAnnual ? 12 : 1);
        org.UpdatedAt = now;

        var actorEmail = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync() ?? "billing";

        AddAuditLog(
            org.Id,
            actorUserId,
            actorEmail,
            OrganizationAuditAction.PaidInvoice,
            $"Settled invoice {invoice.InvoiceNumber}: {invoice.TotalAmount:F2} {invoice.Currency} for {invoice.BillableSeatsCount} seats. License extended to {org.SubscriptionEndAt:yyyy-MM-dd}.",
            now);

        await _context.SaveChangesAsync();

        if (transaction != null)
        {
            await transaction.CommitAsync();
        }

        return MapToInvoiceDto(invoice);
    }

    public async Task<InviteValidationDto> ValidateInviteTokenAsync(string token)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return new InviteValidationDto
            {
                IsValid = false,
                Status = "Invalid",
                Message = "მოწვევის ტოკენი მითითებული არ არის."
            };
        }

        var cleanToken = token.Trim();
        var now = DateTime.UtcNow;

        var member = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.Organization)
            .FirstOrDefaultAsync(m => m.InviteToken == cleanToken && !m.IsDeleted);

        if (member == null || member.Organization == null || member.Organization.IsDeleted)
        {
            return new InviteValidationDto
            {
                IsValid = false,
                Status = "Invalid",
                Message = "მოწვევის ბმული არასწორია ან ვერ მოიძებნა."
            };
        }

        if (member.Status == OrganizationMemberStatus.Revoked || !member.Organization.IsActive)
        {
            return new InviteValidationDto
            {
                IsValid = false,
                Status = "Revoked",
                OrganizationName = member.Organization.Name,
                Email = member.Email,
                OrgRole = member.OrgRole.ToString(),
                Message = !member.Organization.IsActive
                    ? "ორგანიზაციის ლიცენზია დროებით შეჩერებულია."
                    : "ეს მოწვევა გაუქმებულია ორგანიზაციის ადმინისტრატორის მიერ."
            };
        }

        if (member.Status == OrganizationMemberStatus.Active)
        {
            return new InviteValidationDto
            {
                IsValid = false,
                Status = "AlreadyAccepted",
                OrganizationName = member.Organization.Name,
                Email = member.Email,
                OrgRole = member.OrgRole.ToString(),
                UserExists = true,
                Message = "ეს მოწვევა უკვე გააქტიურებულია."
            };
        }

        if (EnsureUtc(member.Organization.SubscriptionEndAt) <= now
            || (member.InviteExpiresAt.HasValue && EnsureUtc(member.InviteExpiresAt.Value) <= now))
        {
            return new InviteValidationDto
            {
                IsValid = false,
                Status = "Expired",
                OrganizationName = member.Organization.Name,
                Email = member.Email,
                OrgRole = member.OrgRole.ToString(),
                ExpiresAt = member.InviteExpiresAt,
                Message = "მოწვევის ან ორგანიზაციის ლიცენზიის ვადა ამოიწურა."
            };
        }

        var userExists = await _context.Users
            .AsNoTracking()
            .AnyAsync(u => u.Email.ToLower() == member.Email.ToLower());

        return new InviteValidationDto
        {
            IsValid = true,
            Status = "Valid",
            OrganizationName = member.Organization.Name,
            Email = member.Email,
            OrgRole = member.OrgRole.ToString(),
            ExpiresAt = member.InviteExpiresAt,
            UserExists = userExists,
            Message = "მოწვევა ვალიდურია."
        };
    }

    private async Task<(OrganizationMember Member, string? PendingToken)> CreateOrActivateMemberAsync(
        Organization org,
        string normalizedEmail,
        OrganizationRole role,
        bool consumesSeat,
        Guid actorUserId,
        DateTime now,
        bool validateDomain)
    {
        if (validateDomain)
        {
            ValidateAllowedDomain(normalizedEmail, org.AllowedDomain);
        }

        await EnsureNoOtherOrganizationConflictAsync(org.Id, normalizedEmail, now);

        var existing = await _context.OrganizationMembers
            .FirstOrDefaultAsync(m =>
                m.OrganizationId == org.Id
                && m.Email.ToLower() == normalizedEmail
                && !m.IsDeleted
                && m.Status != OrganizationMemberStatus.Revoked);

        if (existing != null)
        {
            if (existing.Status == OrganizationMemberStatus.Active)
            {
                if (role == OrganizationRole.OrgAdmin && existing.OrgRole == OrganizationRole.Employee)
                {
                    if (!existing.ConsumesSeat && consumesSeat)
                    {
                        await EnforceSeatCapacityAsync(org, now);
                    }

                    existing.OrgRole = OrganizationRole.OrgAdmin;
                    existing.ConsumesSeat = consumesSeat;
                    existing.UpdatedAt = now;

                    AddAuditLog(
                        org.Id,
                        actorUserId,
                        normalizedEmail,
                        OrganizationAuditAction.ActivatedMember,
                        $"Promoted active member '{normalizedEmail}' to OrgAdmin.",
                        now);

                    await _context.SaveChangesAsync();
                    return (existing, null);
                }

                throw new InvalidOperationException(role == OrganizationRole.OrgAdmin
                    ? $"'{normalizedEmail}' is already an active OrgAdmin for this organization."
                    : $"'{normalizedEmail}' is already an active member of this organization.");
            }

            if (IsActivePendingInvite(existing, now))
            {
                if (role == OrganizationRole.OrgAdmin && existing.OrgRole == OrganizationRole.Employee)
                {
                    if (!existing.ConsumesSeat && consumesSeat)
                    {
                        await EnforceSeatCapacityAsync(org, now);
                    }

                    existing.OrgRole = OrganizationRole.OrgAdmin;
                    existing.ConsumesSeat = consumesSeat;
                    existing.UpdatedAt = now;

                    AddAuditLog(
                        org.Id,
                        actorUserId,
                        normalizedEmail,
                        OrganizationAuditAction.InvitedMember,
                        $"Updated pending invite for '{normalizedEmail}' to OrgAdmin.",
                        now);

                    await _context.SaveChangesAsync();
                    return (existing, null);
                }

                throw new InvalidOperationException($"An active invitation has already been sent to '{normalizedEmail}'.");
            }

            // Revoke expired pending invite before inserting replacement so filtered unique index never conflicts
            existing.Status = OrganizationMemberStatus.Revoked;
            existing.RevokedAt = now;
            existing.InviteToken = null;
            existing.InviteExpiresAt = null;
            existing.UpdatedAt = now;
            await _context.SaveChangesAsync();
        }

        if (consumesSeat)
        {
            await EnforceSeatCapacityAsync(org, now);
        }

        var existingUser = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);

        if (existingUser != null)
        {
            var member = new OrganizationMember
            {
                OrganizationId = org.Id,
                UserId = existingUser.Id,
                Email = normalizedEmail,
                OrgRole = role,
                ConsumesSeat = consumesSeat,
                Status = OrganizationMemberStatus.Active,
                InviteToken = null,
                InviteExpiresAt = null,
                AssignedByUserId = actorUserId,
                AssignedAt = now,
                CreatedAt = now
            };

            _context.OrganizationMembers.Add(member);
            AddAuditLog(
                org.Id,
                actorUserId,
                normalizedEmail,
                OrganizationAuditAction.ActivatedMember,
                $"Added and activated existing user '{normalizedEmail}' ({role}).",
                now);

            await _context.SaveChangesAsync();

            await _notificationService.NotifyUserAsync(
                existingUser.Id,
                NotificationType.Organization,
                "ორგანიზაციაში გაწევრიანება",
                role == OrganizationRole.OrgAdmin
                    ? $"თქვენ დაენიშნეთ «{org.Name}»-ის HR ადმინისტრატორად."
                    : $"თქვენ დაემატეთ «{org.Name}»-ის კორპორატიულ სასწავლო პროგრამას.",
                targetPage: role == OrganizationRole.OrgAdmin ? "company-dashboard" : "dashboard");

            return (member, null);
        }

        var inviteToken = GenerateInviteToken();
        var pendingMember = new OrganizationMember
        {
            OrganizationId = org.Id,
            UserId = null,
            Email = normalizedEmail,
            OrgRole = role,
            ConsumesSeat = consumesSeat,
            Status = OrganizationMemberStatus.PendingInvite,
            InviteToken = inviteToken,
            InviteExpiresAt = now.AddDays(7),
            AssignedByUserId = actorUserId,
            AssignedAt = now,
            CreatedAt = now
        };

        _context.OrganizationMembers.Add(pendingMember);
        AddAuditLog(
            org.Id,
            actorUserId,
            normalizedEmail,
            OrganizationAuditAction.InvitedMember,
            $"Invited '{normalizedEmail}' ({role}).",
            now);

        await _context.SaveChangesAsync();
        return (pendingMember, inviteToken);
    }

    private async Task EnforceSeatCapacityAsync(Organization org, DateTime now)
    {
        var seatMembers = await _context.OrganizationMembers
            .AsNoTracking()
            .Where(m =>
                m.OrganizationId == org.Id
                && m.ConsumesSeat
                && !m.IsDeleted
                && m.Status != OrganizationMemberStatus.Revoked)
            .ToListAsync();

        var (_, _, usedSeats) = ComputeSeatCounts(seatMembers, now);
        if (usedSeats >= org.SeatLimit)
        {
            throw new InvalidOperationException($"All {org.SeatLimit} licensed seats for '{org.Name}' are currently occupied.");
        }
    }

    private async Task<IDbContextTransaction?> BeginOrganizationLockTransactionAsync(Guid organizationId)
    {
        if (!_context.Database.IsRelational())
        {
            return null;
        }

        var transaction = await _context.Database.BeginTransactionAsync();
        try
        {
            await _context.Database.ExecuteSqlRawAsync(
                @"SELECT ""Id"" FROM ""Organizations"" WHERE ""Id"" = {0} FOR UPDATE",
                organizationId);
            return transaction;
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }

    private async Task<(Organization VerifiedOrg, List<ManagedOrganizationSummaryDto> ManagedOrgs)> ResolveAndVerifyOrgAdminAsync(
        Guid actorUserId,
        Guid? requestedOrganizationId)
    {
        var memberships = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.Organization)
            .Where(m =>
                m.UserId == actorUserId
                && m.OrgRole == OrganizationRole.OrgAdmin
                && m.Status == OrganizationMemberStatus.Active
                && !m.IsDeleted
                && m.Organization != null
                && !m.Organization.IsDeleted)
            .OrderBy(m => m.Organization!.Name)
            .ToListAsync();

        if (memberships.Count == 0)
        {
            throw new UnauthorizedAccessException("Organization administrator privileges are required.");
        }

        var distinctOrgs = memberships
            .Select(m => m.Organization!)
            .GroupBy(o => o.Id)
            .Select(g => g.First())
            .ToList();

        var managedSummaries = distinctOrgs.Select(o => new ManagedOrganizationSummaryDto
        {
            OrganizationId = o.Id,
            OrganizationName = o.Name,
            IsActive = o.IsActive,
            IncludesAiAccess = o.IncludesAiAccess,
            SeatLimit = o.SeatLimit,
            SubscriptionEndAt = o.SubscriptionEndAt
        }).ToList();

        Organization? targetOrg;
        if (requestedOrganizationId.HasValue)
        {
            targetOrg = distinctOrgs.FirstOrDefault(o => o.Id == requestedOrganizationId.Value);
            if (targetOrg == null)
            {
                throw new UnauthorizedAccessException("You are not authorized to access this organization.");
            }
        }
        else
        {
            var now = DateTime.UtcNow;
            targetOrg = distinctOrgs.FirstOrDefault(o => o.IsActive && EnsureUtc(o.SubscriptionEndAt) > now)
                ?? distinctOrgs[0];
        }

        return (targetOrg, managedSummaries);
    }

    private async Task<OrganizationSummaryDto> GetOrganizationSummaryByIdAsync(Guid organizationId)
    {
        var now = DateTime.UtcNow;
        var org = await _context.Organizations
            .AsNoTracking()
            .Include(o => o.OrganizationCourses)
            .Include(o => o.OrganizationCategories)
            .Include(o => o.Members)
                .ThenInclude(m => m.User)
            .FirstOrDefaultAsync(o => o.Id == organizationId);

        if (org == null)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        var watchStatsMap = await BuildOrganizationWatchStatsMapAsync(new[] { org });
        watchStatsMap.TryGetValue(org.Id, out var stats);
        return MapToOrganizationSummary(org, now, stats.TotalSeconds, stats.TopCourses);
    }

    private async Task<List<Guid>> ValidateSelectedCoursesAsync(OrganizationAccessType accessType, IEnumerable<Guid>? courseIds)
    {
        if (accessType != OrganizationAccessType.SelectedCourses)
        {
            return new List<Guid>();
        }

        var distinctIds = (courseIds ?? Enumerable.Empty<Guid>())
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();

        if (distinctIds.Count == 0)
        {
            throw new ArgumentException("At least one course ID must be selected when AccessType is 'SelectedCourses'.");
        }

        var existingCount = await _context.Courses
            .AsNoTracking()
            .CountAsync(c => !c.IsDeleted && distinctIds.Contains(c.Id));

        if (existingCount != distinctIds.Count)
        {
            throw new ArgumentException("One or more selected course IDs do not exist.");
        }

        return distinctIds;
    }

    private async Task<List<Guid>> ValidateSelectedCategoriesAsync(OrganizationAccessType accessType, IEnumerable<Guid>? categoryIds)
    {
        if (accessType != OrganizationAccessType.SelectedCategories)
        {
            return new List<Guid>();
        }

        var distinctIds = (categoryIds ?? Enumerable.Empty<Guid>())
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();

        if (distinctIds.Count == 0)
        {
            throw new ArgumentException("At least one category ID must be selected when AccessType is 'SelectedCategories'.");
        }

        var existingCount = await _context.Categories
            .AsNoTracking()
            .CountAsync(c => !c.IsDeleted && distinctIds.Contains(c.Id));

        if (existingCount != distinctIds.Count)
        {
            throw new ArgumentException("One or more selected category IDs do not exist.");
        }

        return distinctIds;
    }

    private void AddAuditLog(
        Guid organizationId,
        Guid actorUserId,
        string targetEmail,
        OrganizationAuditAction action,
        string details,
        DateTime now)
    {
        _context.OrganizationAuditLogs.Add(new OrganizationAuditLog
        {
            OrganizationId = organizationId,
            ActorUserId = actorUserId,
            TargetEmail = string.IsNullOrWhiteSpace(targetEmail) ? "system" : targetEmail,
            Action = action,
            Details = details,
            CreatedAt = EnsureUtc(now)
        });
    }

    private async Task TrySendInviteEmailAsync(string toEmail, string orgName, string token, string roleLabel)
    {
        try
        {
            await _emailService.SendOrganizationInviteEmailAsync(toEmail, orgName, token, roleLabel);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "[OrganizationService] Failed to send organization invite email to {Email} for '{Organization}'", toEmail, orgName);
        }
    }

    private async Task<Dictionary<Guid, (int TotalSeconds, List<OrganizationCourseWatchStatDto> TopCourses)>> BuildOrganizationWatchStatsMapAsync(
        IEnumerable<Organization> organizations)
    {
        var orgList = organizations.ToList();
        var result = new Dictionary<Guid, (int TotalSeconds, List<OrganizationCourseWatchStatDto> TopCourses)>();
        if (orgList.Count == 0)
        {
            return result;
        }

        var orgUserPairs = orgList
            .SelectMany(o => o.Members
                .Where(m => !m.IsDeleted && m.UserId.HasValue && m.Status != OrganizationMemberStatus.Revoked)
                .Select(m => new { OrgId = o.Id, UserId = m.UserId!.Value }))
            .Distinct()
            .ToList();

        var allUserIds = orgUserPairs.Select(p => p.UserId).Distinct().ToList();
        if (allUserIds.Count == 0)
        {
            return result;
        }

        var userCourseWatchRows = await _context.WatchTimeRecords
            .AsNoTracking()
            .Where(w => allUserIds.Contains(w.UserId) && w.WatchedSeconds > 0)
            .GroupBy(w => new { w.UserId, w.CourseId })
            .Select(g => new
            {
                g.Key.UserId,
                g.Key.CourseId,
                Seconds = g.Sum(x => x.WatchedSeconds)
            })
            .ToListAsync();

        if (userCourseWatchRows.Count == 0)
        {
            return result;
        }

        var courseIds = userCourseWatchRows.Select(r => r.CourseId).Distinct().ToList();
        var courseTitles = await _context.Courses
            .AsNoTracking()
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title);

        var rowsByUser = userCourseWatchRows
            .GroupBy(r => r.UserId)
            .ToDictionary(g => g.Key, g => g.ToList());

        foreach (var org in orgList)
        {
            var memberUserIds = org.Members
                .Where(m => !m.IsDeleted && m.UserId.HasValue && m.Status != OrganizationMemberStatus.Revoked)
                .Select(m => m.UserId!.Value)
                .Distinct()
                .ToList();

            var courseTotals = new Dictionary<Guid, int>();
            var totalSeconds = 0;

            foreach (var uid in memberUserIds)
            {
                if (!rowsByUser.TryGetValue(uid, out var userRows)) continue;
                foreach (var row in userRows)
                {
                    totalSeconds += row.Seconds;
                    courseTotals[row.CourseId] = courseTotals.GetValueOrDefault(row.CourseId, 0) + row.Seconds;
                }
            }

            var topCourses = courseTotals
                .OrderByDescending(kv => kv.Value)
                .Take(3)
                .Select(kv => new OrganizationCourseWatchStatDto
                {
                    CourseId = kv.Key,
                    CourseTitle = courseTitles.GetValueOrDefault(kv.Key, "კურსი"),
                    WatchedSeconds = kv.Value
                })
                .ToList();

            result[org.Id] = (totalSeconds, topCourses);
        }

        return result;
    }

    private static OrganizationSummaryDto MapToOrganizationSummary(
        Organization org,
        DateTime now,
        int totalWatchedSeconds = 0,
        List<OrganizationCourseWatchStatDto>? topWatchedCourses = null)
    {
        var members = org.Members.Where(m => !m.IsDeleted).ToList();
        var (activeSeats, pendingInvites, usedSeats) = ComputeSeatCounts(members, now);
        var (_, _, revokedCount, billableSeats, estimatedAmount) = ComputeBillingMetrics(org, members, now);

        return new OrganizationSummaryDto
        {
            Id = org.Id,
            Name = org.Name,
            SeatLimit = org.SeatLimit,
            UsedSeats = usedSeats,
            ActiveSeats = activeSeats,
            PendingInvites = pendingInvites,
            AccessType = org.AccessType.ToString(),
            SubscriptionStartAt = org.SubscriptionStartAt,
            SubscriptionEndAt = org.SubscriptionEndAt,
            IsActive = org.IsActive,
            IncludesAiAccess = org.IncludesAiAccess,
            AllowedDomain = org.AllowedDomain,
            BillingModel = org.BillingModel.ToString(),
            PricePerSeatMonthly = org.PricePerSeatMonthly,
            BillingCycle = NormalizeBillingCycle(org.BillingCycle),
            RevokedMembersCount = revokedCount,
            BillableSeatsCount = billableSeats,
            EstimatedNextInvoiceAmount = estimatedAmount,
            Currency = "GEL",
            CourseIds = org.OrganizationCourses.Select(oc => oc.CourseId).ToList(),
            CategoryIds = org.OrganizationCategories.Select(oc => oc.CategoryId).ToList(),
            TotalWatchedSeconds = totalWatchedSeconds,
            TopWatchedCourses = topWatchedCourses ?? new List<OrganizationCourseWatchStatDto>(),
            Admins = members
                .Where(m => m.OrgRole == OrganizationRole.OrgAdmin)
                .OrderBy(m => m.Status == OrganizationMemberStatus.Revoked ? 1 : 0)
                .ThenBy(m => m.Email)
                .Select(m => new OrganizationAdminItemDto
                {
                    MemberId = m.Id,
                    UserId = m.UserId,
                    Email = m.Email,
                    FullName = m.User?.FullName,
                    Status = m.Status.ToString(),
                    ConsumesSeat = m.ConsumesSeat
                })
                .ToList(),
            CreatedAt = org.CreatedAt
        };
    }

    private static OrganizationInvoiceDto MapToInvoiceDto(OrganizationInvoice invoice)
    {
        return new OrganizationInvoiceDto
        {
            Id = invoice.Id,
            OrganizationId = invoice.OrganizationId,
            InvoiceNumber = invoice.InvoiceNumber,
            BillingPeriodStart = invoice.BillingPeriodStart,
            BillingPeriodEnd = invoice.BillingPeriodEnd,
            BillingCycle = invoice.BillingCycle,
            BillingModel = invoice.BillingModel.ToString(),
            BillableSeatsCount = invoice.BillableSeatsCount,
            ActiveSeatsSnapshot = invoice.ActiveSeatsSnapshot,
            PendingSeatsSnapshot = invoice.PendingSeatsSnapshot,
            RevokedSeatsSnapshot = invoice.RevokedSeatsSnapshot,
            UnitPricePerSeat = invoice.UnitPricePerSeat,
            TotalAmount = invoice.TotalAmount,
            Currency = invoice.Currency,
            Status = invoice.Status.ToString(),
            PaidAt = invoice.PaidAt,
            PaymentReference = invoice.PaymentReference,
            Notes = invoice.Notes,
            CreatedAt = invoice.CreatedAt
        };
    }

    private static (
        int ActiveSeats,
        int PendingInvites,
        int RevokedSeatsCount,
        int BillableSeatsCount,
        decimal EstimatedAmount) ComputeBillingMetrics(
        Organization org,
        IEnumerable<OrganizationMember> members,
        DateTime now)
    {
        var memberList = members as IList<OrganizationMember> ?? members.ToList();
        var (activeSeats, pendingInvites, _) = ComputeSeatCounts(memberList, now);
        var revokedSeatsCount = memberList.Count(m =>
            !m.IsDeleted && m.ConsumesSeat && m.Status == OrganizationMemberStatus.Revoked);

        var billableSeats = org.BillingModel == OrganizationBillingModel.ActiveSeatMetered
            ? activeSeats
            : org.SeatLimit;

        var isAnnual = string.Equals(NormalizeBillingCycle(org.BillingCycle), "annual", StringComparison.OrdinalIgnoreCase);
        var cycleMultiplier = isAnnual ? 12m : 1m;
        var estimatedAmount = Math.Round(
            billableSeats * Math.Max(0m, org.PricePerSeatMonthly) * cycleMultiplier,
            2,
            MidpointRounding.AwayFromZero);

        return (activeSeats, pendingInvites, revokedSeatsCount, billableSeats, estimatedAmount);
    }

    private static OrganizationBillingModel ParseBillingModel(string? rawBillingModel)
    {
        if (string.IsNullOrWhiteSpace(rawBillingModel))
        {
            return OrganizationBillingModel.PrepaidSeats;
        }

        if (!Enum.TryParse<OrganizationBillingModel>(rawBillingModel.Trim(), ignoreCase: true, out var parsed)
            || !Enum.IsDefined(parsed))
        {
            throw new ArgumentException("BillingModel must be 'PrepaidSeats' or 'ActiveSeatMetered'.");
        }

        return parsed;
    }

    private static string NormalizeBillingCycle(string? rawCycle)
    {
        return string.Equals(rawCycle?.Trim(), "annual", StringComparison.OrdinalIgnoreCase)
            ? "annual"
            : "monthly";
    }

    private static OrganizationMemberDto MapToMemberDto(OrganizationMember member, string? fullName, DateTime now)
    {
        var isInviteExpired = member.Status == OrganizationMemberStatus.PendingInvite
            && member.InviteExpiresAt.HasValue
            && EnsureUtc(member.InviteExpiresAt.Value) <= now;

        return new OrganizationMemberDto
        {
            Id = member.Id,
            UserId = member.UserId,
            Email = member.Email,
            FullName = fullName,
            OrgRole = member.OrgRole.ToString(),
            ConsumesSeat = member.ConsumesSeat,
            Status = member.Status.ToString(),
            InviteExpiresAt = member.InviteExpiresAt,
            IsInviteExpired = isInviteExpired,
            AssignedAt = member.AssignedAt,
            RevokedAt = member.RevokedAt
        };
    }

    private static (int ActiveSeats, int PendingInvites, int UsedSeats) ComputeSeatCounts(
        IEnumerable<OrganizationMember> members,
        DateTime now)
    {
        var activeSeats = 0;
        var pendingInvites = 0;

        foreach (var member in members)
        {
            if (member.IsDeleted || !member.ConsumesSeat)
            {
                continue;
            }

            if (member.Status == OrganizationMemberStatus.Active)
            {
                activeSeats++;
            }
            else if (IsActivePendingInvite(member, now))
            {
                pendingInvites++;
            }
        }

        return (activeSeats, pendingInvites, activeSeats + pendingInvites);
    }

    private async Task EnsureNoOtherOrganizationConflictAsync(Guid currentOrganizationId, string normalizedEmail, DateTime now)
    {
        var otherMemberships = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.Organization)
            .Where(m =>
                m.OrganizationId != currentOrganizationId
                && m.Email.ToLower() == normalizedEmail
                && !m.IsDeleted
                && m.Status != OrganizationMemberStatus.Revoked
                && m.Organization != null
                && !m.Organization.IsDeleted)
            .ToListAsync();

        var activeOther = otherMemberships.FirstOrDefault(m => m.Status == OrganizationMemberStatus.Active);
        if (activeOther != null)
        {
            throw new InvalidOperationException(
                $"მომხმარებელი '{normalizedEmail}' უკვე არის სხვა ორგანიზაციის ({activeOther.Organization!.Name}) აქტიური წევრი. ერთდროულად ორ ორგანიზაციაში წევრობა დაუშვებელია.");
        }

        var pendingOther = otherMemberships.FirstOrDefault(m => IsActivePendingInvite(m, now));
        if (pendingOther != null)
        {
            throw new InvalidOperationException(
                $"მომხმარებელს '{normalizedEmail}' უკვე გაგზავნილი აქვს აქტიური მოწვევა სხვა ორგანიზაციიდან ({pendingOther.Organization!.Name}). ერთდროულად ორი ორგანიზაციის მოწვევა დაუშვებელია.");
        }
    }

    private static bool IsActivePendingInvite(OrganizationMember member, DateTime now)
    {
        if (member.Status != OrganizationMemberStatus.PendingInvite)
        {
            return false;
        }

        return !member.InviteExpiresAt.HasValue || EnsureUtc(member.InviteExpiresAt.Value) > now;
    }

    private static OrganizationAccessType ParseAccessType(string? rawAccessType)
    {
        if (string.IsNullOrWhiteSpace(rawAccessType)
            || !Enum.TryParse<OrganizationAccessType>(rawAccessType.Trim(), ignoreCase: true, out var parsed)
            || !Enum.IsDefined(parsed))
        {
            throw new ArgumentException("AccessType must be 'AllCourses', 'SelectedCourses', or 'SelectedCategories'.");
        }

        return parsed;
    }

    private static string NormalizeAndValidateEmail(string? rawEmail)
    {
        if (string.IsNullOrWhiteSpace(rawEmail))
        {
            throw new ArgumentException("Email address is required.");
        }

        var normalized = rawEmail.Trim().ToLowerInvariant();
        if (normalized.Contains(' ') || !MailAddress.TryCreate(normalized, out var parsed) || parsed.Address != normalized)
        {
            throw new ArgumentException($"'{rawEmail}' is not a valid email address.");
        }

        return normalized;
    }

    private static string? NormalizeDomain(string? rawDomain)
    {
        if (string.IsNullOrWhiteSpace(rawDomain))
        {
            return null;
        }

        var normalized = rawDomain.Trim().TrimStart('@').ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalized)
            || normalized.Contains(' ')
            || normalized.Contains('@')
            || !normalized.Contains('.')
            || normalized.StartsWith('.')
            || normalized.EndsWith('.'))
        {
            throw new ArgumentException("AllowedDomain must be a valid domain name (e.g., 'company.ge' or '@company.ge').");
        }

        return normalized;
    }

    private static void ValidateAllowedDomain(string normalizedEmail, string? allowedDomain)
    {
        var normalizedDomain = NormalizeDomain(allowedDomain);
        if (string.IsNullOrEmpty(normalizedDomain))
        {
            return;
        }

        if (!normalizedEmail.EndsWith("@" + normalizedDomain, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                $"Email '{normalizedEmail}' is not permitted. Only '@{normalizedDomain}' corporate addresses are allowed.");
        }
    }

    private static string GenerateInviteToken()
    {
        var tokenBytes = new byte[32];
        RandomNumberGenerator.Fill(tokenBytes);
        return Convert.ToHexString(tokenBytes).ToLowerInvariant();
    }

    private static DateTime EnsureUtc(DateTime value)
    {
        return value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
    }
}
