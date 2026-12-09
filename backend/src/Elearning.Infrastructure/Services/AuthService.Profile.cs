using System.Security.Cryptography;
using System.Text;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Google.Apis.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Elearning.Infrastructure.Services;

public partial class AuthService
{
    public async Task<UserProfileDto> GetProfileAsync(Guid userId)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User profile not found.");
        }

        await EnsureUserReferralCodeAsync(user);
        return await MapToProfileAsync(user);
    }

    public async Task<UserProfileDto> UpdateProfileAsync(Guid userId, UpdateProfileDto dto)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User not found.");
        }

        if (!string.IsNullOrWhiteSpace(dto.FullName))
            user.FullName = dto.FullName.Trim();

        if (dto.AvatarUrl != null)
            user.AvatarUrl = string.IsNullOrWhiteSpace(dto.AvatarUrl) ? null : dto.AvatarUrl.Trim();

        if (dto.Headline != null)
            user.Headline = dto.Headline.Trim();

        if (dto.Bio != null)
            user.Bio = dto.Bio.Trim();

        if (dto.Education != null)
            user.Education = dto.Education.Trim();

        if (dto.Experience != null)
            user.Experience = dto.Experience.Trim();

        if (dto.Website != null)
            user.Website = dto.Website.Trim();

        if (dto.WeeklyGoalMinutes.HasValue)
        {
            if (dto.WeeklyGoalMinutes.Value < 30 || dto.WeeklyGoalMinutes.Value > 4200)
            {
                throw new ArgumentOutOfRangeException(nameof(dto.WeeklyGoalMinutes), "კვირის მიზანი უნდა იყოს 0.5-დან 70 საათამდე (30–4200 წუთი).");
            }
            user.WeeklyGoalMinutes = dto.WeeklyGoalMinutes.Value;
        }

        if (dto.TimezoneOffsetMinutes.HasValue)
        {
            if (dto.TimezoneOffsetMinutes.Value < -720 || dto.TimezoneOffsetMinutes.Value > 840)
            {
                throw new ArgumentOutOfRangeException(nameof(dto.TimezoneOffsetMinutes), "დროის სარტყელის მნიშვნელობა არასწორია.");
            }
            user.TimezoneOffsetMinutes = dto.TimezoneOffsetMinutes.Value;
        }

        if (dto.DefaultPlaybackSpeed.HasValue)
        {
            if (dto.DefaultPlaybackSpeed.Value < 0.5 || dto.DefaultPlaybackSpeed.Value > 2.0)
            {
                throw new ArgumentOutOfRangeException(nameof(dto.DefaultPlaybackSpeed), "ვიდეოს სიჩქარე უნდა იყოს 0.5x-დან 2.0x-მდე.");
            }
            user.DefaultPlaybackSpeed = Math.Round(dto.DefaultPlaybackSpeed.Value, 2);
        }

        if (dto.AutoPlayNextLesson.HasValue)
            user.AutoPlayNextLesson = dto.AutoPlayNextLesson.Value;

        if (dto.EmailNotificationsEnabled.HasValue)
            user.EmailNotificationsEnabled = dto.EmailNotificationsEnabled.Value;

        if (dto.WeeklyGoalReminderEnabled.HasValue)
            user.WeeklyGoalReminderEnabled = dto.WeeklyGoalReminderEnabled.Value;

        if (dto.CourseUpdatesEnabled.HasValue)
            user.CourseUpdatesEnabled = dto.CourseUpdatesEnabled.Value;

        var passwordChanged = false;
        if (!string.IsNullOrWhiteSpace(dto.NewPassword))
        {
            if (dto.NewPassword.Length < 6)
            {
                throw new InvalidOperationException("ახალი პაროლი უნდა შედგებოდეს მინიმუმ 6 სიმბოლოსგან.");
            }
            if (string.IsNullOrWhiteSpace(dto.CurrentPassword) || !BCrypt.Net.BCrypt.Verify(dto.CurrentPassword, user.PasswordHash))
            {
                throw new InvalidOperationException("მიმდინარე პაროლი არასწორია.");
            }
            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
            user.TokenVersion++;
            user.UpdatedAt = DateTime.UtcNow;
            passwordChanged = true;
        }

        await _context.SaveChangesAsync();
        var profile = await MapToProfileAsync(user);
        if (passwordChanged)
        {
            profile.NewToken = _tokenService?.GenerateToken(user);
        }
        return profile;
    }

    public async Task<InstructorPublicProfileDto> GetInstructorPublicProfileAsync(string idOrName)
    {
        var cleanTerm = (idOrName ?? string.Empty).Trim().ToLower();
        User? user = null;

        if (Guid.TryParse(idOrName, out var guidId))
        {
            user = await _context.Users
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Category)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Reviews)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Enrollments)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Sections)
                        .ThenInclude(s => s.Lessons)
                .FirstOrDefaultAsync(u => u.Id == guidId && u.Role == UserRole.Instructor);
        }

        if (user == null)
        {
            user = await _context.Users
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Category)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Reviews)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Enrollments)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Sections)
                        .ThenInclude(s => s.Lessons)
                .FirstOrDefaultAsync(u => u.Role == UserRole.Instructor && 
                    (u.FullName.ToLower() == cleanTerm || u.Email.ToLower() == cleanTerm));
        }

        // Fuzzy fallback: e.g. "sophia" or "lina" or "marcus" in full name
        if (user == null && cleanTerm.Length >= 3)
        {
            user = await _context.Users
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Category)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Reviews)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Enrollments)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Sections)
                        .ThenInclude(s => s.Lessons)
                .FirstOrDefaultAsync(u => u.Role == UserRole.Instructor && u.FullName.ToLower().Contains(cleanTerm));
        }

        // Strictly enforce that only Instructors are returned; non-instructors (Students, Admins) throw 404
        if (user == null || user.Role != UserRole.Instructor)
        {
            throw new KeyNotFoundException($"Instructor '{idOrName}' was not found.");
        }

        var authored = user.AuthoredCourses
            .Where(c => !c.IsDeleted
                && c.IsPublished
                && string.Equals(c.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase))
            .ToList();
        var allReviews = authored.SelectMany(c => c.Reviews).ToList();
        var totalStudents = authored.Sum(c => c.Enrollments.Count);
        var avgRating = allReviews.Any() ? Math.Round(allReviews.Average(r => r.Rating), 1) : 4.9;

        var courseDtos = authored.Select(c => new CourseDto
        {
            Id = c.Id,
            Title = c.Title,
            Description = c.Description,
            ThumbnailUrl = c.ThumbnailUrl,
            Price = c.Price,
            Level = c.Level.ToString(),
            CategoryName = c.Category?.Name ?? "General",
            CategoryId = c.CategoryId,
            InstructorName = user.FullName,
            InstructorAvatar = user.AvatarUrl,
            InstructorId = user.Id,
            InstructorEmail = string.Empty, // Do not expose private account email to public course viewers
            AverageRating = c.Reviews.Any() ? Math.Round(c.Reviews.Average(r => r.Rating), 1) : 5.0,
            ReviewsCount = c.Reviews.Count,
            TotalDurationMinutes = c.Sections.SelectMany(s => s.Lessons).Sum(l => l.DurationMinutes),
            StudentsCount = c.Enrollments.Count,
            Slug = c.Slug,
            SeoTitle = c.SeoTitle,
            SeoDescription = c.SeoDescription,
            SeoKeywords = c.SeoKeywords,
            SeoNoIndex = c.SeoNoIndex,
            CreatedAt = c.CreatedAt
        }).ToList();

        return new InstructorPublicProfileDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = null, // Strictly nullify private login email for public unauthenticated callers
            Role = user.Role.ToString(),
            AvatarUrl = user.AvatarUrl ?? "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80",
            Headline = !string.IsNullOrWhiteSpace(user.Headline) 
                ? user.Headline 
                : "Principal EdTech Instructor & Curriculum Specialist",
            Bio = !string.IsNullOrWhiteSpace(user.Bio) 
                ? user.Bio 
                : "Passionate educator with years of industry and academic experience empowering students with hands-on, modern practical knowledge.",
            Education = !string.IsNullOrWhiteSpace(user.Education)
                ? user.Education
                : "M.S. in Computer Science & Applied Information Systems",
            Experience = !string.IsNullOrWhiteSpace(user.Experience)
                ? user.Experience
                : "10+ years leading cross-functional engineering teams, mentoring students, and designing interactive curricula.",
            Website = user.Website,
            CreatedAt = user.CreatedAt,
            CoursesCount = authored.Count,
            StudentsCount = totalStudents,
            AverageRating = avgRating,
            ReviewsCount = allReviews.Count,
            AuthoredCourses = courseDtos
        };
    }

    /// <summary>
    /// Links any non-expired pending organization invitations matching the authenticated user's normalized email
    /// (and never allows an invite token to hijack another email's seat), activating membership without altering User.Role or User.IsSubscribed.
    /// </summary>
    private async Task LinkPendingOrganizationInvitesAsync(User user, string? inviteToken)
    {
        if (string.IsNullOrWhiteSpace(user.Email))
        {
            return;
        }

        var normalizedEmail = user.Email.Trim().ToLowerInvariant();
        var cleanToken = inviteToken?.Trim();
        var now = DateTime.UtcNow;

        var candidateInvites = await _context.OrganizationMembers
            .Include(m => m.Organization)
            .Where(m =>
                !m.IsDeleted
                && m.Status == OrganizationMemberStatus.PendingInvite
                && (m.Email.ToLower() == normalizedEmail || (!string.IsNullOrEmpty(cleanToken) && m.InviteToken == cleanToken))
                && m.Organization != null
                && !m.Organization.IsDeleted
                && m.Organization.IsActive
                && m.Organization.SubscriptionEndAt > now)
            .ToListAsync();

        var matchingInvites = candidateInvites
            .Where(m =>
                string.Equals(m.Email.Trim(), normalizedEmail, StringComparison.OrdinalIgnoreCase)
                && (m.InviteExpiresAt == null || EnsureUtc(m.InviteExpiresAt.Value) > now))
            .ToList();

        if (matchingInvites.Count == 0)
        {
            return;
        }

        // Enforce 1 user = max 1 active organization even if legacy concurrent invites exist
        var alreadyActiveOrg = await _context.OrganizationMembers
            .AsNoTracking()
            .AnyAsync(m =>
                !m.IsDeleted
                && m.Status == OrganizationMemberStatus.Active
                && (m.UserId == user.Id || m.Email.ToLower() == normalizedEmail));

        if (alreadyActiveOrg)
        {
            return;
        }

        var selectedInvite = (!string.IsNullOrEmpty(cleanToken)
                ? matchingInvites.FirstOrDefault(m => m.InviteToken == cleanToken)
                : null)
            ?? matchingInvites.OrderByDescending(m => m.CreatedAt).First();

        selectedInvite.UserId = user.Id;
        selectedInvite.Status = OrganizationMemberStatus.Active;
        selectedInvite.InviteToken = null;
        selectedInvite.InviteExpiresAt = null;
        selectedInvite.UpdatedAt = now;

        _context.OrganizationAuditLogs.Add(new OrganizationAuditLog
        {
            OrganizationId = selectedInvite.OrganizationId,
            ActorUserId = user.Id,
            TargetEmail = normalizedEmail,
            Action = OrganizationAuditAction.ActivatedMember,
            Details = $"Activated {selectedInvite.OrgRole} membership for '{normalizedEmail}'.",
            CreatedAt = now
        });

        await _context.SaveChangesAsync();
    }

    private async Task<UserProfileDto> MapToProfileAsync(User user)
    {
        var now = DateTime.UtcNow;
        var activeMemberships = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.Organization)
            .Where(m =>
                m.UserId == user.Id
                && m.Status == OrganizationMemberStatus.Active
                && !m.IsDeleted
                && m.Organization != null
                && !m.Organization.IsDeleted)
            .OrderBy(m => m.Organization!.Name)
            .ToListAsync();

        var managedOrganizations = activeMemberships
            .Where(m => m.OrgRole == OrganizationRole.OrgAdmin)
            .Select(m => m.Organization!)
            .GroupBy(o => o.Id)
            .Select(g => g.First())
            .Select(o => new ManagedOrganizationSummaryDto
            {
                OrganizationId = o.Id,
                OrganizationName = o.Name,
                IsActive = o.IsActive,
                IncludesAiAccess = o.IncludesAiAccess,
                SeatLimit = o.SeatLimit,
                SubscriptionEndAt = o.SubscriptionEndAt
            })
            .ToList();

        var activeCourseOrg = activeMemberships
            .Where(m =>
                m.ConsumesSeat
                && m.Organization!.IsActive
                && EnsureUtc(m.Organization.SubscriptionStartAt) <= now
                && EnsureUtc(m.Organization.SubscriptionEndAt) > now)
            .Select(m => m.Organization!)
            .FirstOrDefault();

        var activeAiOrg = activeMemberships
            .Where(m =>
                (m.ConsumesSeat || m.OrgRole == OrganizationRole.OrgAdmin)
                && m.Organization!.IsActive
                && m.Organization.IncludesAiAccess
                && EnsureUtc(m.Organization.SubscriptionStartAt) <= now
                && EnsureUtc(m.Organization.SubscriptionEndAt) > now)
            .OrderByDescending(m => m.Organization!.SubscriptionEndAt)
            .Select(m => m.Organization!)
            .FirstOrDefault();

        var personalAiActive = user.HasAiSubscription && (user.AiSubscriptionExpiresAt == null || user.AiSubscriptionExpiresAt > now);
        var hasEffectiveAiSubscription = personalAiActive || activeAiOrg != null;

        var successfulReferralsCount = await _context.Users
            .AsNoTracking()
            .CountAsync(u => u.ReferredByUserId == user.Id && u.ReferralRewardClaimed);

        return new UserProfileDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role.ToString(),
            AvatarUrl = user.AvatarUrl,
            Headline = user.Headline,
            Bio = user.Bio,
            Education = user.Education,
            Experience = user.Experience,
            Website = user.Website,
            IsSubscribed = user.IsSubscribed && (user.SubscriptionExpiresAt == null || user.SubscriptionExpiresAt > now),
            SubscriptionPlan = user.SubscriptionPlan,
            SubscriptionExpiresAt = user.SubscriptionExpiresAt,
            HasAiSubscription = hasEffectiveAiSubscription,
            AiSubscriptionPlan = personalAiActive
                ? user.AiSubscriptionPlan
                : (activeAiOrg != null ? "B2B Enterprise AI Pro" : user.AiSubscriptionPlan),
            AiSubscriptionExpiresAt = personalAiActive
                ? user.AiSubscriptionExpiresAt
                : (activeAiOrg?.SubscriptionEndAt ?? user.AiSubscriptionExpiresAt),
            ReferralCode = user.ReferralCode,
            HasPendingReferralBonus = user.ReferredByUserId.HasValue && !user.ReferralRewardClaimed,
            ReferralRewardClaimed = user.ReferralRewardClaimed,
            SuccessfulReferralsCount = successfulReferralsCount,
            CreatedAt = user.CreatedAt,
            IsOrgAdmin = managedOrganizations.Count > 0,
            HasActiveOrganizationAccess = activeCourseOrg != null,
            ActiveOrganizationName = activeCourseOrg?.Name,
            ManagedOrganizations = managedOrganizations,
            WeeklyGoalMinutes = user.WeeklyGoalMinutes > 0 ? user.WeeklyGoalMinutes : 300,
            TimezoneOffsetMinutes = user.TimezoneOffsetMinutes,
            DefaultPlaybackSpeed = user.DefaultPlaybackSpeed >= 0.5 && user.DefaultPlaybackSpeed <= 2.0 ? user.DefaultPlaybackSpeed : 1.0,
            AutoPlayNextLesson = user.AutoPlayNextLesson,
            EmailNotificationsEnabled = user.EmailNotificationsEnabled,
            WeeklyGoalReminderEnabled = user.WeeklyGoalReminderEnabled,
            CourseUpdatesEnabled = user.CourseUpdatesEnabled
        };
    }

}
