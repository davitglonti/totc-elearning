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
public partial class OrganizationService : IOrganizationService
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

}
