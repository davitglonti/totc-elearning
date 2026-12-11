using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements administrator telemetry, user account management, and course approval moderation.
/// </summary>
public class AdminService : IAdminService
{
    private readonly ElearningDbContext _context;
    private readonly IRefundService _refundService;
    private readonly INotificationService _notificationService;
    private readonly IEmailService? _emailService;

    public AdminService(
        ElearningDbContext context,
        IRefundService? refundService = null,
        INotificationService? notificationService = null,
        IEmailService? emailService = null)
    {
        _context = context;
        _refundService = refundService ?? new RefundService(_context);
        _notificationService = notificationService ?? new NotificationService(_context);
        _emailService = emailService;
    }

    public async Task<AdminStatsDto> GetStatsAsync()
    {
        var totalUsers = await _context.Users.CountAsync();
        var totalInstructors = await _context.Users.CountAsync(u => u.Role == UserRole.Instructor);
        var totalStudents = await _context.Users.CountAsync(u => u.Role == UserRole.Student);
        var proSubscribers = await _context.Users.CountAsync(u => u.IsSubscribed);
        var now = DateTime.UtcNow;
        var totalOrganizations = await _context.Organizations.CountAsync(o => !o.IsDeleted);
        var organizationStudentsCount = await _context.OrganizationMembers
            .Where(m =>
                !m.IsDeleted
                && m.ConsumesSeat
                && m.Status == OrganizationMemberStatus.Active
                && m.Organization != null
                && !m.Organization.IsDeleted
                && m.Organization.IsActive
                && m.Organization.SubscriptionStartAt <= now
                && m.Organization.SubscriptionEndAt > now)
            .CountAsync();
        var totalCourses = await _context.Courses.CountAsync();
        var publishedCourses = await _context.Courses.CountAsync(c => c.IsPublished && c.ApprovalStatus == "Approved");
        var pendingApprovals = await _context.Courses.CountAsync(c => c.ApprovalStatus == "PendingApproval");
        var totalEnrollments = await _context.Enrollments.CountAsync();
        var totalRevenue = await _context.Orders
            .Where(o => o.PaymentStatus == PaymentStatus.Paid)
            .SumAsync(o => (decimal?)o.Amount) ?? 0m;
        var totalOrders = await _context.Orders.CountAsync();

        return new AdminStatsDto
        {
            TotalUsers = totalUsers,
            TotalInstructors = totalInstructors,
            TotalStudents = totalStudents,
            ProSubscribers = proSubscribers,
            TotalOrganizations = totalOrganizations,
            OrganizationStudentsCount = organizationStudentsCount,
            TotalCourses = totalCourses,
            PublishedCourses = publishedCourses,
            PendingApprovals = pendingApprovals,
            TotalEnrollments = totalEnrollments,
            TotalRevenue = totalRevenue,
            TotalOrders = totalOrders,
            DbEngine = "EF Core 9 (Enterprise Clean Architecture)",
            ServerStatus = "Healthy (200 OK)",
            ServerTime = DateTime.UtcNow
        };
    }

    public async Task<List<AdminUserListItemDto>> GetUsersAsync()
    {
        var users = await _context.Users
            .AsNoTracking()
            .Include(u => u.AuthoredCourses)
            .Include(u => u.Enrollments)
            .OrderByDescending(u => u.CreatedAt)
            .ToListAsync();

        var userWatchStats = await _context.WatchTimeRecords
            .AsNoTracking()
            .GroupBy(w => w.UserId)
            .Select(g => new
            {
                UserId = g.Key,
                TotalSeconds = g.Sum(x => x.WatchedSeconds)
            })
            .ToDictionaryAsync(x => x.UserId, x => x.TotalSeconds);

        var mostWatchedCourses = await _context.WatchTimeRecords
            .AsNoTracking()
            .GroupBy(w => new { w.UserId, w.CourseId })
            .Select(g => new
            {
                g.Key.UserId,
                g.Key.CourseId,
                TotalSeconds = g.Sum(x => x.WatchedSeconds)
            })
            .OrderByDescending(x => x.TotalSeconds)
            .ToListAsync();

        var topCourseByUser = mostWatchedCourses
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => g.First().CourseId);

        var topCourseIds = topCourseByUser.Values.Distinct().ToList();
        var courseTitles = await _context.Courses
            .AsNoTracking()
            .Where(c => topCourseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Title);

        var now = DateTime.UtcNow;
        var orgMemberships = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.Organization)
            .Where(m =>
                m.UserId != null
                && m.Status == OrganizationMemberStatus.Active
                && !m.IsDeleted
                && m.Organization != null
                && !m.Organization.IsDeleted)
            .Select(m => new
            {
                UserId = m.UserId!.Value,
                m.OrgRole,
                m.ConsumesSeat,
                OrgName = m.Organization!.Name,
                IsOrgCurrentlyActive = m.Organization.IsActive
                    && m.Organization.SubscriptionStartAt <= now
                    && m.Organization.SubscriptionEndAt > now
            })
            .ToListAsync();

        var orgMembershipsByUser = orgMemberships
            .GroupBy(m => m.UserId)
            .ToDictionary(g => g.Key, g => g.ToList());

        return users.Select(u =>
        {
            var userSeconds = userWatchStats.GetValueOrDefault(u.Id, 0);
            var watchHours = Math.Round((double)userSeconds / 3600.0, 1);
            string? mostWatchedTitle = null;
            if (topCourseByUser.TryGetValue(u.Id, out var cid) && courseTitles.TryGetValue(cid, out var title))
            {
                mostWatchedTitle = title;
            }

            var userOrgMemberships = orgMembershipsByUser.GetValueOrDefault(u.Id);
            var activeSeatMembership = userOrgMemberships?.FirstOrDefault(m => m.ConsumesSeat && m.IsOrgCurrentlyActive);
            var activeAdminMembership = userOrgMemberships?.FirstOrDefault(m => m.OrgRole == OrganizationRole.OrgAdmin);

            return new AdminUserListItemDto
            {
                Id = u.Id,
                FullName = u.FullName,
                Email = u.Email,
                Role = u.Role.ToString(),
                IsSubscribed = u.IsSubscribed,
                SubscriptionPlan = u.SubscriptionPlan,
                SubscriptionExpiresAt = u.SubscriptionExpiresAt,
                AvatarUrl = u.AvatarUrl,
                CreatedAt = u.CreatedAt,
                AuthoredCoursesCount = u.AuthoredCourses.Count,
                EnrollmentsCount = u.Enrollments.Count,
                TotalWatchHours = watchHours,
                MostWatchedCourseTitle = mostWatchedTitle,
                HasActiveOrganizationAccess = activeSeatMembership != null,
                OrganizationName = activeSeatMembership?.OrgName,
                IsOrgAdmin = activeAdminMembership != null,
                OrgAdminOrganizationName = activeAdminMembership?.OrgName
            };
        }).ToList();
    }

    public async Task<AdminUserListItemDto> CreateInstructorAsync(CreateInstructorDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.FullName))
            throw new ArgumentException("Full name is required.");

        if (string.IsNullOrWhiteSpace(dto.Email))
            throw new ArgumentException("Email is required.");

        if (string.IsNullOrWhiteSpace(dto.Password) || dto.Password.Length < 6)
            throw new ArgumentException("Password must be at least 6 characters long.");

        var normalizedEmail = dto.Email.Trim().ToLowerInvariant();
        var existing = await _context.Users.AnyAsync(u => u.Email.ToLower() == normalizedEmail);
        if (existing)
        {
            throw new InvalidOperationException("A user with this email address already exists.");
        }

        var defaultAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80";

        var user = new User
        {
            FullName = dto.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            Role = UserRole.Instructor,
            IsEmailVerified = true,
            AvatarUrl = !string.IsNullOrWhiteSpace(dto.AvatarUrl) ? dto.AvatarUrl.Trim() : defaultAvatar,
            Headline = !string.IsNullOrWhiteSpace(dto.Headline) ? dto.Headline.Trim() : "EdTech Instructor",
            Bio = !string.IsNullOrWhiteSpace(dto.Bio) ? dto.Bio.Trim() : "Expert instructor at UnarAi.",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        return new AdminUserListItemDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role.ToString(),
            IsSubscribed = user.IsSubscribed,
            SubscriptionPlan = user.SubscriptionPlan,
            SubscriptionExpiresAt = user.SubscriptionExpiresAt,
            AvatarUrl = user.AvatarUrl,
            CreatedAt = user.CreatedAt,
            AuthoredCoursesCount = 0,
            EnrollmentsCount = 0
        };
    }

    public async Task<bool> UpdateUserRoleAsync(Guid userId, string role, Guid? currentAdminId = null)
    {
        if (currentAdminId.HasValue && currentAdminId.Value == userId)
        {
            throw new InvalidOperationException("You cannot change your own administrator role.");
        }

        var user = await _context.Users.FindAsync(userId);
        if (user == null) throw new KeyNotFoundException("User not found.");

        if (!Enum.TryParse<UserRole>(role, true, out var parsedRole))
        {
            throw new ArgumentException($"Invalid role '{role}'. Valid roles: Student, Instructor, Admin.");
        }

        if (user.Role != parsedRole)
        {
            user.Role = parsedRole;
            user.TokenVersion++;
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
        }
        return true;
    }

    public async Task<bool> DeleteUserAsync(Guid userId, Guid currentAdminId)
    {
        if (currentAdminId == userId)
        {
            throw new InvalidOperationException("You cannot delete your own administrator account.");
        }

        var user = await _context.Users.FindAsync(userId);
        if (user == null) throw new KeyNotFoundException("User not found.");

        // Soft delete user to preserve relational order and enrollment history
        user.IsDeleted = true;
        user.DeletedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<List<AdminCourseListItemDto>> GetCoursesAsync()
    {
        return await _context.Courses
            .AsNoTracking()
            .Include(c => c.Category)
            .Include(c => c.Instructor)
            .Include(c => c.Enrollments)
            .Include(c => c.Sections)
                .ThenInclude(s => s.Lessons)
            .OrderByDescending(c => c.CreatedAt)
            .Select(c => new AdminCourseListItemDto
            {
                Id = c.Id,
                Title = c.Title,
                Description = c.Description,
                CategoryName = c.Category != null ? c.Category.Name : "Uncategorized",
                InstructorName = c.Instructor != null ? c.Instructor.FullName : "Unknown",
                InstructorEmail = c.Instructor != null ? c.Instructor.Email : "",
                Price = c.Price,
                Level = c.Level.ToString(),
                IsPublished = c.IsPublished,
                ApprovalStatus = c.ApprovalStatus,
                RejectionReason = c.RejectionReason,
                DeletionRequested = c.DeletionRequested,
                DeletionReason = c.DeletionReason,
                DeletionRequestedAt = c.DeletionRequestedAt,
                SectionsCount = c.Sections.Count,
                LessonsCount = c.Sections.Sum(s => s.Lessons.Count),
                StudentsCount = c.Enrollments.Count,
                IsPopular = c.IsPopular,
                Slug = c.Slug,
                SeoTitle = c.SeoTitle,
                SeoDescription = c.SeoDescription,
                SeoKeywords = c.SeoKeywords,
                SeoNoIndex = c.SeoNoIndex,
                ThumbnailUrl = c.ThumbnailUrl,
                CreatedAt = c.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<AdminCourseReviewDto?> GetCourseReviewAsync(Guid courseId)
    {
        var course = await _context.Courses
            .AsNoTracking()
            .Include(c => c.Category)
            .Include(c => c.Instructor)
            .Include(c => c.Enrollments)
            .Include(c => c.Sections.OrderBy(s => s.OrderIndex))
                .ThenInclude(s => s.Lessons.OrderBy(l => l.OrderIndex))
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null) return null;

        return new AdminCourseReviewDto
        {
            Id = course.Id,
            Title = course.Title,
            Description = course.Description,
            CategoryName = course.Category != null ? course.Category.Name : "Uncategorized",
            InstructorName = course.Instructor != null ? course.Instructor.FullName : "Unknown",
            InstructorEmail = course.Instructor != null ? course.Instructor.Email : "",
            Price = course.Price,
            Level = course.Level.ToString(),
            IsPublished = course.IsPublished,
            ApprovalStatus = course.ApprovalStatus,
            RejectionReason = course.RejectionReason,
            SectionsCount = course.Sections.Count,
            LessonsCount = course.Sections.Sum(s => s.Lessons.Count),
            StudentsCount = course.Enrollments.Count,
            IsPopular = course.IsPopular,
            ThumbnailUrl = course.ThumbnailUrl,
            CreatedAt = course.CreatedAt,
            Sections = course.Sections.Select(s => new SectionDto
            {
                Id = s.Id,
                Title = s.Title,
                OrderIndex = s.OrderIndex,
                Lessons = s.Lessons.Select(l => new LessonDto
                {
                    Id = l.Id,
                    Title = l.Title,
                    VideoUrl = l.VideoUrl,
                    DurationMinutes = l.DurationMinutes,
                    ContentText = l.ContentText,
                    IsFreePreview = l.IsFreePreview,
                    OrderIndex = l.OrderIndex
                }).ToList()
            }).ToList()
        };
    }

    public async Task<bool> ApproveCourseAsync(Guid courseId)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null) throw new KeyNotFoundException("Course not found.");

        var isFirstApproval = !course.ApprovedAt.HasValue;
        course.ApprovalStatus = "Approved";
        course.IsPublished = true;
        course.ApprovedAt = DateTime.UtcNow;
        course.RejectionReason = null;

        await _context.SaveChangesAsync();

        if (isFirstApproval)
        {
            await _notificationService.NotifyAllUsersAsync(
                NotificationType.CourseAdded,
                "ახალი კურსი დაემატა",
                $"პლატფორმაზე დაემატა ახალი კურსი: «{course.Title}».",
                courseId: course.Id,
                targetPage: "course-detail");
        }
        else
        {
            await _notificationService.NotifyCourseStudentsAsync(
                course.Id,
                NotificationType.CourseUpdated,
                "კურსი განახლდა",
                $"კურსი «{course.Title}» განახლდა და ხელმისაწვდომია.",
                targetPage: "course-detail",
                deduplicateWindow: TimeSpan.FromMinutes(60));
        }

        if (course.InstructorId != Guid.Empty)
        {
            await _notificationService.NotifyUserAsync(
                course.InstructorId,
                NotificationType.Moderation,
                "კურსი დამტკიცდა",
                $"თქვენი კურსი «{course.Title}» დამტკიცდა და გამოქვეყნდა პლატფორმაზე.",
                courseId: course.Id,
                targetPage: "instructor-dashboard");
        }

        return true;
    }

    public async Task<bool> RejectCourseAsync(Guid courseId, string reason)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null) throw new KeyNotFoundException("Course not found.");

        course.ApprovalStatus = "Rejected";
        course.IsPublished = false;
        course.RejectionReason = string.IsNullOrWhiteSpace(reason)
            ? "Requires revisions to meet curriculum quality standards."
            : reason.Trim();

        await _context.SaveChangesAsync();

        if (course.InstructorId != Guid.Empty)
        {
            await _notificationService.NotifyUserAsync(
                course.InstructorId,
                NotificationType.Moderation,
                "კურსი საჭიროებს კორექტირებას",
                $"კურსი «{course.Title}» უარყოფილია მოდერაციის მიერ. მიზეზი: {course.RejectionReason}",
                courseId: course.Id,
                targetPage: "instructor-dashboard");
        }

        return true;
    }

    public async Task<bool> ToggleCoursePublishAsync(Guid courseId)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null) throw new KeyNotFoundException("Course not found.");

        course.IsPublished = !course.IsPublished;
        await _context.SaveChangesAsync();

        if (course.IsPublished)
        {
            await _notificationService.NotifyCourseStudentsAsync(
                course.Id,
                NotificationType.CourseUpdated,
                "კურსი გამოქვეყნდა",
                $"კურსი «{course.Title}» ახლა ხელმისაწვდომია სასწავლო კატალოგში.",
                targetPage: "course-detail",
                deduplicateWindow: TimeSpan.FromMinutes(60));
        }

        return course.IsPublished;
    }

    public async Task<bool> ToggleCoursePopularAsync(Guid courseId)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null) throw new KeyNotFoundException("Course not found.");

        course.IsPopular = !course.IsPopular;
        course.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return course.IsPopular;
    }

    public async Task<AdminCourseSeoResponseDto> UpdateCourseSeoAsync(Guid courseId, UpdateCourseSeoDto dto)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null) throw new KeyNotFoundException("კურსი ვერ მოიძებნა.");

        string? normalizedSlug = null;
        if (!string.IsNullOrWhiteSpace(dto.Slug))
        {
            normalizedSlug = System.Text.RegularExpressions.Regex.Replace(dto.Slug.Trim().ToLowerInvariant(), @"\s+", "-");
            normalizedSlug = System.Text.RegularExpressions.Regex.Replace(normalizedSlug, @"[^\p{L}\p{N}\-]+", string.Empty);
            normalizedSlug = System.Text.RegularExpressions.Regex.Replace(normalizedSlug, @"\-\-+", "-").Trim('-');
            if (string.IsNullOrWhiteSpace(normalizedSlug))
            {
                throw new InvalidOperationException("URL Slug უნდა შეიცავდეს მინიმუმ ერთ ასოს ან ციფრს.");
            }
            if (normalizedSlug.Length > 220)
            {
                normalizedSlug = normalizedSlug[..220].TrimEnd('-');
            }

            var slugTaken = await _context.Courses
                .AsNoTracking()
                .AnyAsync(c => c.Id != courseId && !c.IsDeleted && c.Slug == normalizedSlug);
            if (slugTaken)
            {
                throw new InvalidOperationException($"Slug „{normalizedSlug}“ უკვე გამოყენებულია სხვა კურსზე.");
            }
        }

        static string? CleanOptional(string? value, int maxLen)
        {
            if (string.IsNullOrWhiteSpace(value)) return null;
            var trimmed = value.Trim();
            return trimmed.Length <= maxLen ? trimmed : trimmed[..maxLen];
        }

        course.Slug = normalizedSlug;
        course.SeoTitle = CleanOptional(dto.SeoTitle, 160);
        course.SeoDescription = CleanOptional(dto.SeoDescription, 320);
        course.SeoKeywords = CleanOptional(dto.SeoKeywords, 300);
        course.SeoNoIndex = dto.SeoNoIndex;
        course.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return new AdminCourseSeoResponseDto
        {
            CourseId = course.Id,
            Slug = course.Slug,
            SeoTitle = course.SeoTitle,
            SeoDescription = course.SeoDescription,
            SeoKeywords = course.SeoKeywords,
            SeoNoIndex = course.SeoNoIndex
        };
    }

    public async Task<bool> RejectCourseDeletionRequestAsync(Guid courseId)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null) throw new KeyNotFoundException("Course not found.");

        course.DeletionRequested = false;
        course.DeletionReason = null;
        course.DeletionRequestedAt = null;
        course.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<bool> DeleteCourseAsync(Guid courseId)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null) throw new KeyNotFoundException("Course not found.");

        // Soft delete course to maintain relational integrity with orders and completed enrollments
        course.IsDeleted = true;
        course.DeletedAt = DateTime.UtcNow;
        course.DeletionRequested = false;

        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<List<AdminOrderListItemDto>> GetOrdersAsync()
    {
        var orders = await _context.Orders
            .AsNoTracking()
            .Include(o => o.User)
            .Include(o => o.Course)
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync();

        if (orders.Count == 0)
        {
            return new List<AdminOrderListItemDto>();
        }

        var missingCourseIds = orders
            .Where(o => o.Course == null && o.CourseId.HasValue && o.CourseId.Value != Guid.Empty)
            .Select(o => o.CourseId!.Value)
            .Distinct()
            .ToList();

        var fallbackCourseTitles = missingCourseIds.Count > 0
            ? await _context.Courses
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(c => missingCourseIds.Contains(c.Id))
                .ToDictionaryAsync(c => c.Id, c => c.Title)
            : new Dictionary<Guid, string>();

        var eligibilities = await _refundService.EvaluateOrdersEligibilityBatchAsync(orders);

        return orders.Select(o =>
        {
            var el = eligibilities.GetValueOrDefault(o.Id) ?? new RefundEligibilityDto();
            var itemTitle = o.Course != null
                ? o.Course.Title
                : (o.CourseId.HasValue && fallbackCourseTitles.TryGetValue(o.CourseId.Value, out var title)
                    ? title
                    : (o.OrderType ?? "Subscription"));

            return new AdminOrderListItemDto
            {
                Id = o.Id,
                CourseId = o.CourseId,
                UserFullName = o.User != null ? o.User.FullName : "Unknown",
                UserEmail = o.User != null ? o.User.Email : "Unknown",
                ItemTitle = itemTitle,
                OrderType = o.OrderType ?? "Purchase",
                Amount = o.Amount,
                Currency = o.Currency,
                PaymentStatus = o.PaymentStatus.ToString(),
                TransactionId = o.TransactionId,
                CreatedAt = o.CreatedAt,
                WatchedSeconds = el.WatchedSeconds,
                ConsumptionPercent = el.ConsumptionPercent,
                HasCertificate = el.HasCertificate,
                HasPassedQuiz = el.HasPassedQuiz,
                HasDownloadedResources = el.HasDownloadedResources,
                RefundPolicyAccepted = o.RefundPolicyAccepted,
                RefundPolicyAcceptedAt = o.RefundPolicyAcceptedAt,
                RefundStatus = o.RefundStatus.ToString(),
                RefundReason = o.RefundReason,
                RefundRequestedAt = o.RefundRequestedAt,
                RefundAdminNote = o.RefundAdminNote,
                IsRefundEligible = el.IsEligible,
                RefundBlockReasonCode = el.BlockReasonCode,
                RefundBlockReason = el.BlockReason,
                IsBufferCleared = el.IsBufferCleared,
                BufferDaysRemaining = el.DaysRemaining
            };
        }).ToList();
    }

    public async Task<List<AdminCertificateItemDto>> GetCertificatesAsync(string? search = null)
    {
        var query = _context.Certificates
            .AsNoTracking()
            .Include(c => c.User)
            .Include(c => c.Course).ThenInclude(c => c!.Instructor)
            .OrderByDescending(c => c.IssuedAt)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(c =>
                c.CertificateNumber.ToLower().Contains(term) ||
                c.VerificationHash.ToLower().Contains(term) ||
                (c.User != null && (c.User.FullName.ToLower().Contains(term) || c.User.Email.ToLower().Contains(term))) ||
                (c.Course != null && c.Course.Title.ToLower().Contains(term)));
        }

        return await query
            .Take(200)
            .Select(c => new AdminCertificateItemDto
            {
                Id = c.Id,
                CertificateNumber = c.CertificateNumber,
                VerificationHash = c.VerificationHash,
                UserId = c.UserId,
                StudentName = c.User != null ? c.User.FullName : "Unknown",
                StudentEmail = c.User != null ? c.User.Email : string.Empty,
                CourseId = c.CourseId,
                CourseTitle = c.Course != null ? c.Course.Title : "Course",
                InstructorName = c.Course != null && c.Course.Instructor != null ? c.Course.Instructor.FullName : "UnarAi",
                IssuedAt = c.IssuedAt
            })
            .ToListAsync();
    }

    public async Task<bool> RevokeCertificateAsync(Guid certificateId)
    {
        var cert = await _context.Certificates.FirstOrDefaultAsync(c => c.Id == certificateId)
            ?? throw new KeyNotFoundException("Certificate not found.");

        cert.IsDeleted = true;
        cert.DeletedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<List<AdminReviewItemDto>> GetReviewsAsync(string? search = null)
    {
        var query = _context.Reviews
            .AsNoTracking()
            .Include(r => r.User)
            .Include(r => r.Course)
            .OrderByDescending(r => r.CreatedAt)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(r =>
                r.Comment.ToLower().Contains(term) ||
                (r.User != null && (r.User.FullName.ToLower().Contains(term) || r.User.Email.ToLower().Contains(term))) ||
                (r.Course != null && r.Course.Title.ToLower().Contains(term)));
        }

        return await query
            .Take(200)
            .Select(r => new AdminReviewItemDto
            {
                Id = r.Id,
                CourseId = r.CourseId,
                CourseTitle = r.Course != null ? r.Course.Title : "Course",
                UserId = r.UserId,
                UserName = r.User != null ? r.User.FullName : "Unknown",
                UserEmail = r.User != null ? r.User.Email : string.Empty,
                Rating = r.Rating,
                Comment = r.Comment,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<bool> DeleteReviewAsync(Guid reviewId)
    {
        var review = await _context.Reviews.FirstOrDefaultAsync(r => r.Id == reviewId)
            ?? throw new KeyNotFoundException("Review not found.");

        review.IsDeleted = true;
        review.DeletedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<AdminBroadcastResultDto> SendBroadcastAsync(AdminBroadcastRequestDto dto)
    {
        var title = (dto.Title ?? string.Empty).Trim();
        var message = (dto.Message ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("შეტყობინების სათაური სავალდებულოა.");
        if (string.IsNullOrWhiteSpace(message))
            throw new ArgumentException("შეტყობინების ტექსტი სავალდებულოა.");

        var audience = (dto.Audience ?? "All").Trim();
        var channel = (dto.Channel ?? "Both").Trim();
        var sendInApp = string.Equals(channel, "InApp", StringComparison.OrdinalIgnoreCase)
            || string.Equals(channel, "Both", StringComparison.OrdinalIgnoreCase);
        var sendEmail = string.Equals(channel, "Email", StringComparison.OrdinalIgnoreCase)
            || string.Equals(channel, "Both", StringComparison.OrdinalIgnoreCase);

        if (!sendInApp && !sendEmail)
            throw new ArgumentException("გთხოვთ აირჩიოთ გაგზავნის არხი (პლატფორმა, ელ-ფოსტა ან ორივე).");

        var now = DateTime.UtcNow;
        var usersQuery = _context.Users.AsNoTracking().Where(u => !u.IsDeleted && !u.IsSuspended && u.IsEmailVerified);

        if (string.Equals(audience, "Students", StringComparison.OrdinalIgnoreCase))
        {
            usersQuery = usersQuery.Where(u => u.Role == UserRole.Student);
        }
        else if (string.Equals(audience, "Instructors", StringComparison.OrdinalIgnoreCase))
        {
            usersQuery = usersQuery.Where(u => u.Role == UserRole.Instructor);
        }
        else if (string.Equals(audience, "Pro", StringComparison.OrdinalIgnoreCase))
        {
            usersQuery = usersQuery.Where(u => u.IsSubscribed && (u.SubscriptionExpiresAt == null || u.SubscriptionExpiresAt > now));
        }
        else if (string.Equals(audience, "B2B", StringComparison.OrdinalIgnoreCase))
        {
            var b2bUserIds = _context.OrganizationMembers
                .AsNoTracking()
                .Where(m => !m.IsDeleted
                    && m.UserId.HasValue
                    && m.Status == OrganizationMemberStatus.Active
                    && m.Organization != null
                    && !m.Organization.IsDeleted
                    && m.Organization.IsActive
                    && m.Organization.SubscriptionEndAt > now)
                .Select(m => m.UserId!.Value);
            usersQuery = usersQuery.Where(u => b2bUserIds.Contains(u.Id));
        }

        var recipients = await usersQuery
            .Select(u => new { u.Id, u.Email, u.FullName })
            .ToListAsync();

        var notificationsSent = 0;
        if (sendInApp && recipients.Count > 0)
        {
            var safeTitle = title.Length > 200 ? title[..200] : title;
            var safeMessage = message.Length > 1000 ? message[..1000] : message;
            var safeTarget = string.IsNullOrWhiteSpace(dto.TargetPage)
                ? null
                : (dto.TargetPage.Trim().Length > 64 ? dto.TargetPage.Trim()[..64] : dto.TargetPage.Trim());

            var batch = recipients.Select(r => new Notification
            {
                UserId = r.Id,
                Type = NotificationType.Announcement,
                Title = safeTitle,
                Message = safeMessage,
                TargetPage = safeTarget,
                IsRead = false,
                CreatedAt = now
            }).ToList();

            await _context.Notifications.AddRangeAsync(batch);
            await _context.SaveChangesAsync();
            notificationsSent = batch.Count;
        }

        var emailsSent = 0;
        var emailFailures = 0;
        if (sendEmail && _emailService != null && recipients.Count > 0)
        {
            foreach (var r in recipients)
            {
                if (string.IsNullOrWhiteSpace(r.Email)) continue;
                try
                {
                    await _emailService.SendBroadcastEmailAsync(r.Email, r.FullName, title, message);
                    emailsSent++;
                }
                catch
                {
                    emailFailures++;
                }
            }
        }
        else if (sendEmail && _emailService == null)
        {
            emailFailures = recipients.Count;
        }

        return new AdminBroadcastResultDto
        {
            TargetUsers = recipients.Count,
            NotificationsSent = notificationsSent,
            EmailsSent = emailsSent,
            EmailFailures = emailFailures,
            Audience = audience,
            Channel = channel
        };
    }
}
