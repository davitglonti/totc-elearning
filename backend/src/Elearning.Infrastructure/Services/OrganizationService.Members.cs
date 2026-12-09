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

public partial class OrganizationService
{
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
