using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements student learning dashboard, enrollment verification, and progress tracking.
/// </summary>
public class EnrollmentService : IEnrollmentService
{
    private readonly ElearningDbContext _context;
    private readonly ICertificateService? _certificateService;
    private readonly ICourseAccessService _courseAccessService;
    private readonly INotificationService _notificationService;

    public EnrollmentService(
        ElearningDbContext context,
        ICertificateService? certificateService = null,
        ICourseAccessService? courseAccessService = null,
        INotificationService? notificationService = null)
    {
        _context = context;
        _certificateService = certificateService;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    public async Task<List<MyCourseDto>> GetUserCoursesAsync(Guid userId)
    {
        var user = await _context.Users.FindAsync(userId);
        var isSubscribed = user != null && user.IsSubscribed && (user.SubscriptionExpiresAt == null || user.SubscriptionExpiresAt > DateTime.UtcNow);
        var (hasAllOrgCourses, selectedOrgCourseIds, selectedOrgCategoryIds) = user != null
            ? await _courseAccessService.GetOrganizationCourseAccessAsync(userId)
            : (false, new HashSet<Guid>(), new HashSet<Guid>());

        var enrollments = await _context.Enrollments
            .Include(e => e.Course).ThenInclude(c => c!.Instructor)
            .Include(e => e.Course).ThenInclude(c => c!.Sections).ThenInclude(s => s.Lessons)
            .Where(e => e.UserId == userId)
            .OrderByDescending(e => e.EnrolledAt)
            .ToListAsync();

        var userLessonProgresses = await _context.LessonProgresses
            .Where(lp => lp.UserId == userId && lp.IsCompleted)
            .Select(lp => lp.LessonId)
            .ToListAsync();

        var result = new List<MyCourseDto>();
        var enrolledCourseIds = new HashSet<Guid>();

        foreach (var e in enrollments)
        {
            if (e.Course == null) continue;
            enrolledCourseIds.Add(e.CourseId);

            var allLessonIds = e.Course.Sections.SelectMany(s => s.Lessons).Select(l => l.Id).ToList();
            var totalLessons = allLessonIds.Count;
            var completedCount = allLessonIds.Count(id => userLessonProgresses.Contains(id));
            var percentage = totalLessons > 0 ? (int)Math.Round((double)completedCount / totalLessons * 100) : 0;

            result.Add(new MyCourseDto
            {
                CourseId = e.CourseId,
                Title = e.Course.Title,
                ThumbnailUrl = e.Course.ThumbnailUrl,
                InstructorName = e.Course.Instructor?.FullName ?? string.Empty,
                EnrolledAt = e.EnrolledAt,
                CompletedLessonsCount = completedCount,
                TotalLessonsCount = totalLessons,
                ProgressPercentage = percentage,
                IsCompleted = totalLessons > 0 ? completedCount == totalLessons : e.IsCompleted,
                IsProAccess = isSubscribed || hasAllOrgCourses || selectedOrgCourseIds.Contains(e.CourseId)
            });
        }

        // Include courses where the user has explicitly started (Pro/B2B) or has active progress, watch time, quizzes, certificates, or course projects
        var startedCourseEntries = await _context.UserCourseStarts
            .AsNoTracking()
            .Where(s => s.UserId == userId)
            .Select(s => new { s.CourseId, s.StartedAt })
            .ToListAsync();
        var startedDateByCourse = startedCourseEntries
            .GroupBy(x => x.CourseId)
            .ToDictionary(g => g.Key, g => g.Max(x => x.StartedAt));

        var progressCourseIds = await _context.LessonProgresses
            .AsNoTracking()
            .Where(lp => lp.UserId == userId && lp.Lesson != null && lp.Lesson.Section != null)
            .Select(lp => lp.Lesson!.Section!.CourseId)
            .Distinct()
            .ToListAsync();
        var watchCourseIds = await _context.WatchTimeRecords
            .AsNoTracking()
            .Where(w => w.UserId == userId)
            .Select(w => w.CourseId)
            .Distinct()
            .ToListAsync();
        var certCourseIds = await _context.Certificates
            .AsNoTracking()
            .Where(cert => cert.UserId == userId)
            .Select(cert => cert.CourseId)
            .Distinct()
            .ToListAsync();
        var projectCourseIds = await _context.StudentCourseProjects
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => p.CourseId)
            .Distinct()
            .ToListAsync();
        var quizAttemptCourseIds = await _context.QuizAttempts
            .AsNoTracking()
            .Where(qa => qa.UserId == userId && qa.Quiz != null)
            .Select(qa => qa.Quiz!.Lesson != null && qa.Quiz.Lesson.Section != null
                ? qa.Quiz.Lesson.Section.CourseId
                : (qa.Quiz.Section != null ? qa.Quiz.Section.CourseId : Guid.Empty))
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToListAsync();
        var quizSessionCourseIds = await _context.QuizSessions
            .AsNoTracking()
            .Where(qs => qs.UserId == userId && qs.Quiz != null)
            .Select(qs => qs.Quiz!.Lesson != null && qs.Quiz.Lesson.Section != null
                ? qs.Quiz.Lesson.Section.CourseId
                : (qs.Quiz.Section != null ? qs.Quiz.Section.CourseId : Guid.Empty))
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToListAsync();

        var activeCourseIds = startedDateByCourse.Keys
            .Concat(progressCourseIds)
            .Concat(watchCourseIds)
            .Concat(certCourseIds)
            .Concat(projectCourseIds)
            .Concat(quizAttemptCourseIds)
            .Concat(quizSessionCourseIds)
            .Where(id => id != Guid.Empty && !enrolledCourseIds.Contains(id))
            .Distinct()
            .ToList();

        if (activeCourseIds.Count > 0)
        {
            var isAdminUser = user?.Role == UserRole.Admin;
            var activeCourses = await _context.Courses
                .AsNoTracking()
                .Include(c => c.Instructor)
                .Include(c => c.Sections).ThenInclude(s => s.Lessons)
                .Where(c => !c.IsDeleted && activeCourseIds.Contains(c.Id))
                .ToListAsync();

            foreach (var c in activeCourses)
            {
                var isPublishedApproved = c.IsPublished && string.Equals(c.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase);
                var isAuthor = c.InstructorId == userId;
                var hasAccess = isAdminUser || isAuthor || (isPublishedApproved && await _courseAccessService.HasCourseAccessAsync(userId, c.Id));
                if (!hasAccess) continue;

                var allLessonIds = c.Sections.SelectMany(s => s.Lessons).Select(l => l.Id).ToList();
                var totalLessons = allLessonIds.Count;
                var completedCount = allLessonIds.Count(id => userLessonProgresses.Contains(id));
                var percentage = totalLessons > 0 ? (int)Math.Round((double)completedCount / totalLessons * 100) : 0;

                result.Add(new MyCourseDto
                {
                    CourseId = c.Id,
                    Title = c.Title,
                    ThumbnailUrl = c.ThumbnailUrl,
                    InstructorName = c.Instructor?.FullName ?? string.Empty,
                    EnrolledAt = startedDateByCourse.TryGetValue(c.Id, out var startedAt) ? startedAt : DateTime.UtcNow,
                    CompletedLessonsCount = completedCount,
                    TotalLessonsCount = totalLessons,
                    ProgressPercentage = percentage,
                    IsCompleted = totalLessons > 0 && completedCount == totalLessons,
                    IsProAccess = isAdminUser || isSubscribed || hasAllOrgCourses || selectedOrgCourseIds.Contains(c.Id) || selectedOrgCategoryIds.Contains(c.CategoryId)
                });
            }
        }

        return result.OrderByDescending(c => c.EnrolledAt).ToList();
    }

    public async Task<CourseLearnDto> GetCourseLearningContentAsync(Guid courseId, Guid userId, string? userEmail = null)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null && !string.IsNullOrWhiteSpace(userEmail))
        {
            user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == userEmail.ToLower());
        }

        var course = await _context.Courses
            .Include(c => c.Instructor)
            .Include(c => c.Sections.OrderBy(s => s.OrderIndex))
                .ThenInclude(s => s.Lessons.OrderBy(l => l.OrderIndex))
                    .ThenInclude(l => l.Quiz)
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        var isInstructorOrAdmin = IsInstructorOrAdmin(user, course);

        if (!IsCoursePublished(course) && !isInstructorOrAdmin)
        {
            throw new UnauthorizedAccessException("This course is not currently published.");
        }

        // Access is granted if user is the course instructor, admin, individually enrolled, active Pro subscriber, or B2B licensed
        var isEnrolled = isInstructorOrAdmin || (user != null && await _courseAccessService.HasCourseAccessAsync(user.Id, courseId));

        var progressUserId = user?.Id ?? userId;
        var userProgressMap = await _context.LessonProgresses
            .Where(lp => lp.UserId == progressUserId)
            .ToDictionaryAsync(lp => lp.LessonId, lp => lp);

        var courseLessonRatings = await _context.LessonRatings
            .AsNoTracking()
            .Where(lr => lr.CourseId == courseId)
            .Select(lr => new { lr.LessonId, lr.UserId, lr.Rating, lr.Comment })
            .ToListAsync();

        var lessonRatingsByLesson = courseLessonRatings
            .GroupBy(lr => lr.LessonId)
            .ToDictionary(
                g => g.Key,
                g =>
                {
                    var mine = g.FirstOrDefault(x => x.UserId == progressUserId);
                    return (
                        AverageRating: Math.Round(g.Average(x => (double)x.Rating), 1),
                        RatingsCount: g.Count(),
                        MyRating: mine?.Rating,
                        MyComment: mine?.Comment
                    );
                });

        var allLessons = course.Sections.SelectMany(s => s.Lessons).ToList();
        var completedLessons = allLessons.Count(l => userProgressMap.TryGetValue(l.Id, out var p) && p.IsCompleted);
        var progressPercent = allLessons.Count > 0 ? (int)Math.Round((double)completedLessons / allLessons.Count * 100) : 0;

        return new CourseLearnDto
        {
            CourseId = course.Id,
            Title = course.Title,
            Description = course.Description,
            ProgressPercentage = progressPercent,
            IsOpenAccess = course.IsOpenAccess,
            Sections = course.Sections.Select(s => new SectionLearnDto
            {
                Id = s.Id,
                Title = s.Title,
                OrderIndex = s.OrderIndex,
                Lessons = s.Lessons.Select(l =>
                {
                    var hasProgress = userProgressMap.TryGetValue(l.Id, out var lp);
                    var canAccess = isEnrolled || l.IsFreePreview;
                    lessonRatingsByLesson.TryGetValue(l.Id, out var ratingInfo);

                    List<LessonResourceDto> resourcesList = new();
                    if (!string.IsNullOrWhiteSpace(l.ResourcesJson))
                    {
                        try
                        {
                            resourcesList = System.Text.Json.JsonSerializer.Deserialize<List<LessonResourceDto>>(
                                l.ResourcesJson, 
                                new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new();
                        }
                        catch { }
                    }

                    return new LessonLearnDto
                    {
                        Id = l.Id,
                        Title = l.Title,
                        VideoUrl = canAccess ? l.VideoUrl : null,
                        DurationMinutes = l.DurationMinutes,
                        ContentText = canAccess ? l.ContentText : "Enroll to view this lesson content.",
                        IsFreePreview = l.IsFreePreview,
                        OrderIndex = l.OrderIndex,
                        LessonType = l.LessonType ?? "Video",
                        HasQuiz = l.Quiz != null,
                        IsCompleted = hasProgress && lp!.IsCompleted,
                        LastWatchedPositionSeconds = hasProgress ? lp!.LastWatchedPositionSeconds : 0,
                        AverageRating = ratingInfo.AverageRating,
                        RatingsCount = ratingInfo.RatingsCount,
                        MyRating = ratingInfo.MyRating,
                        MyComment = ratingInfo.MyComment,
                        Resources = canAccess ? resourcesList : new List<LessonResourceDto>()
                    };
                }).ToList()
            }).ToList()
        };
    }

    public async Task<bool> CompleteLessonAsync(Guid lessonId, Guid userId, CompleteLessonDto dto)
    {
        var lesson = await _context.Lessons
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
                    .ThenInclude(c => c!.Instructor)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null)
            throw new KeyNotFoundException("Lesson not found.");

        var lessonCourse = lesson.Section?.Course;
        var user = await _context.Users.FindAsync(userId);
        var isInstructorOrAdmin = lessonCourse != null && IsInstructorOrAdmin(user, lessonCourse);

        if (lessonCourse == null || (!IsCoursePublished(lessonCourse) && !isInstructorOrAdmin))
        {
            throw new UnauthorizedAccessException("This course is not currently published.");
        }

        var courseId = lesson.Section!.CourseId;

        var hasAccess = isInstructorOrAdmin || await _courseAccessService.HasCourseAccessAsync(userId, courseId);

        if (!hasAccess && !lesson.IsFreePreview)
        {
            throw new UnauthorizedAccessException("You must be enrolled in the course to complete lessons.");
        }

        // Academic Integrity: verify attached quiz is passed before allowing lesson completion
        if (dto.MarkAsComplete)
        {
            var hasAttachedQuiz = await _context.Quizzes.AnyAsync(q => q.LessonId == lessonId);
            if (hasAttachedQuiz)
            {
                var hasPassedQuiz = await _context.QuizAttempts
                    .AnyAsync(qa => qa.Quiz!.LessonId == lessonId && qa.UserId == userId && qa.Passed);

                if (!hasPassedQuiz)
                {
                    throw new InvalidOperationException("This lesson contains a required quiz. You must achieve a passing score on the quiz to complete this lesson.");
                }
            }
        }

        // Enforce Sequential Lesson Progression: all prior lessons in curriculum order must be completed first
        // (Bypassed if course author enabled IsOpenAccess)
        var course = await _context.Courses.FindAsync(courseId);
        if (dto.MarkAsComplete && (course == null || !course.IsOpenAccess))
        {
            var courseLessons = await _context.Lessons
                .Where(l => l.Section!.CourseId == courseId)
                .OrderBy(l => l.Section!.OrderIndex)
                .ThenBy(l => l.OrderIndex)
                .Select(l => l.Id)
                .ToListAsync();

            var currentLessonIndex = courseLessons.IndexOf(lessonId);
            if (currentLessonIndex > 0)
            {
                var priorLessonIds = courseLessons.Take(currentLessonIndex).ToList();
                var completedPriorCount = await _context.LessonProgresses
                    .CountAsync(lp => lp.UserId == userId && lp.IsCompleted && priorLessonIds.Contains(lp.LessonId));

                if (completedPriorCount < priorLessonIds.Count)
                {
                    throw new InvalidOperationException("Sequential lesson progression enforced. You must complete preceding lessons before completing this lesson.");
                }
            }
        }

        await using var transaction = _context.Database.IsRelational() && _context.Database.CurrentTransaction == null
            ? await _context.Database.BeginTransactionAsync()
            : null;

        try
        {
            var progress = await _context.LessonProgresses.FirstOrDefaultAsync(lp => lp.LessonId == lessonId && lp.UserId == userId);
            if (progress == null)
            {
                progress = new LessonProgress
                {
                    LessonId = lessonId,
                    UserId = userId,
                    IsCompleted = dto.MarkAsComplete,
                    LastWatchedPositionSeconds = dto.LastWatchedPositionSeconds,
                    CompletedAt = dto.MarkAsComplete ? DateTime.UtcNow : null
                };
                _context.LessonProgresses.Add(progress);
            }
            else
            {
                progress.LastWatchedPositionSeconds = dto.LastWatchedPositionSeconds;
                if (dto.MarkAsComplete && !progress.IsCompleted)
                {
                    progress.IsCompleted = true;
                    progress.CompletedAt = DateTime.UtcNow;
                }
            }

            // Persist lesson progress before querying completed counts so the newly completed final lesson is included.
            await _context.SaveChangesAsync();

            // Check if all lessons are now complete to mark enrollment completed (if present) and issue Certificate
            if (hasAccess && dto.MarkAsComplete)
            {
                var allLessonIds = await _context.Lessons
                    .Where(l => l.Section!.CourseId == courseId)
                    .Select(l => l.Id)
                    .ToListAsync();

                var completedLessonCount = await _context.LessonProgresses
                    .CountAsync(lp => lp.UserId == userId && lp.IsCompleted && allLessonIds.Contains(lp.LessonId));

                if (allLessonIds.Count > 0 && completedLessonCount >= allLessonIds.Count)
                {
                    // Verify all course assessments/quizzes/final exams are passed before completing enrollment and issuing certificate
                    var sectionIds = await _context.Sections
                        .Where(s => s.CourseId == courseId)
                        .Select(s => s.Id)
                        .ToListAsync();

                    var allCourseQuizzes = await _context.Quizzes
                        .Where(q => (q.LessonId != null && allLessonIds.Contains(q.LessonId.Value)) ||
                                    (q.SectionId != null && sectionIds.Contains(q.SectionId.Value)))
                        .ToListAsync();

                    var allQuizzesPassed = true;
                    if (allCourseQuizzes.Count > 0)
                    {
                        var quizIds = allCourseQuizzes.Select(q => q.Id).ToList();
                        var passedQuizIds = await _context.QuizAttempts
                            .Where(qa => qa.UserId == userId && qa.Passed && quizIds.Contains(qa.QuizId))
                            .Select(qa => qa.QuizId)
                            .Distinct()
                            .ToListAsync();

                        allQuizzesPassed = allCourseQuizzes.All(q => passedQuizIds.Contains(q.Id));
                    }

                    if (allQuizzesPassed)
                    {
                        var hasCompletionChanges = false;
                        var enrollment = await _context.Enrollments.FirstOrDefaultAsync(e => e.CourseId == courseId && e.UserId == userId);
                        if (enrollment != null && !enrollment.IsCompleted)
                        {
                            enrollment.IsCompleted = true;
                            enrollment.CompletedAt = DateTime.UtcNow;
                            hasCompletionChanges = true;
                        }

                        // Automatically generate Certificate upon 100% course and assessment completion
                        var certExists = await _context.Certificates.AnyAsync(c => c.UserId == userId && c.CourseId == courseId);
                        if (!certExists)
                        {
                            var certificate = _certificateService != null
                                ? _certificateService.CreateCertificateEntity(userId, courseId)
                                : CertificateService.BuildCertificateEntity(userId, courseId);
                            _context.Certificates.Add(certificate);
                            hasCompletionChanges = true;
                        }

                        if (hasCompletionChanges)
                        {
                            await _context.SaveChangesAsync();
                        }
                    }
                }
            }

            if (transaction != null)
            {
                await transaction.CommitAsync();
            }

            return true;
        }
        catch
        {
            if (transaction != null)
            {
                await transaction.RollbackAsync();
            }
            throw;
        }
    }

    public async Task<bool> EnrollUserAsync(Guid userId, Guid courseId)
    {
        var course = await _context.Courses.FirstOrDefaultAsync(c => c.Id == courseId);
        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        if (!IsCoursePublished(course))
            throw new InvalidOperationException("Cannot enroll in an unpublished or deleted course.");

        var alreadyEnrolled = await _context.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == courseId);
        if (alreadyEnrolled)
            return true; // Already active

        // If the course is paid (Price > 0), distinguish permanent paid-order purchases from dynamic Pro/B2B/Admin/Author access.
        // Pro and B2B users explicitly start a course via UserCourseStart without creating a permanent lifetime Enrollment row.
        if (course.Price > 0)
        {
            var user = await _context.Users.FindAsync(userId);
            var isSubscribed = user != null && user.IsSubscribed && (user.SubscriptionExpiresAt == null || user.SubscriptionExpiresAt > DateTime.UtcNow);
            var isInstructorOrAdmin = user != null && (user.Role == UserRole.Admin || course.InstructorId == user.Id);

            var hasPaidOrder = _context.Orders.Local.Any(o => o.UserId == userId && o.CourseId == courseId && o.PaymentStatus == PaymentStatus.Paid)
                || await _context.Orders.AnyAsync(o => o.UserId == userId && o.CourseId == courseId && o.PaymentStatus == PaymentStatus.Paid);

            if (!hasPaidOrder)
            {
                var hasDynamicAccess = isSubscribed || isInstructorOrAdmin || await _courseAccessService.HasCourseAccessAsync(userId, courseId);
                if (!hasDynamicAccess)
                {
                    throw new UnauthorizedAccessException("This is a paid course. Enrollment requires an active Pro subscription or a completed paid order.");
                }

                await RecordUserCourseStartAsync(userId, courseId);
                return true;
            }
        }

        _context.Enrollments.Add(new Enrollment
        {
            UserId = userId,
            CourseId = courseId,
            EnrolledAt = DateTime.UtcNow,
            IsCompleted = false
        });

        await _context.SaveChangesAsync();

        if (course.InstructorId != Guid.Empty && course.InstructorId != userId)
        {
            var studentName = await _context.Users.AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => u.FullName)
                .FirstOrDefaultAsync();
            await _notificationService.NotifyUserAsync(
                course.InstructorId,
                NotificationType.Enrollment,
                "ახალი ჩარიცხვა კურსზე",
                $"{(string.IsNullOrWhiteSpace(studentName) ? "სტუდენტი" : studentName)} ჩაეწერა თქვენს კურსში: «{course.Title}».",
                courseId: courseId,
                targetPage: "instructor-dashboard");
        }

        return true;
    }

    private async Task RecordUserCourseStartAsync(Guid userId, Guid courseId)
    {
        var alreadyStarted = await _context.UserCourseStarts
            .AnyAsync(s => s.UserId == userId && s.CourseId == courseId);

        if (!alreadyStarted)
        {
            _context.UserCourseStarts.Add(new UserCourseStart
            {
                UserId = userId,
                CourseId = courseId,
                StartedAt = DateTime.UtcNow
            });
            await _context.SaveChangesAsync();
        }
    }

    public async Task<List<ReviewDto>> GetCourseReviewsAsync(Guid courseId)
    {
        return await _context.Reviews
            .Include(r => r.User)
            .Where(r => r.CourseId == courseId)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new ReviewDto
            {
                Id = r.Id,
                UserId = r.UserId,
                UserName = r.User != null ? r.User.FullName : "Student",
                UserAvatar = r.User != null ? r.User.AvatarUrl : null,
                Rating = r.Rating,
                Comment = r.Comment,
                CreatedAt = r.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<ReviewDto> AddCourseReviewAsync(Guid courseId, Guid userId, CreateReviewDto dto)
    {
        var hasAccess = await _courseAccessService.HasCourseAccessAsync(userId, courseId);
        if (!hasAccess)
            throw new UnauthorizedAccessException("Only enrolled students can review this course.");

        var review = new Review
        {
            CourseId = courseId,
            UserId = userId,
            Rating = dto.Rating,
            Comment = dto.Comment.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _context.Reviews.Add(review);
        await _context.SaveChangesAsync();

        await _context.Entry(review).Reference(r => r.User).LoadAsync();

        var courseInfo = await _context.Courses.AsNoTracking()
            .Where(c => c.Id == courseId)
            .Select(c => new { c.Title, c.InstructorId })
            .FirstOrDefaultAsync();
        if (courseInfo != null && courseInfo.InstructorId != Guid.Empty && courseInfo.InstructorId != userId)
        {
            await _notificationService.NotifyUserAsync(
                courseInfo.InstructorId,
                NotificationType.Review,
                $"ახალი შეფასება ({dto.Rating}★)",
                $"{review.User?.FullName ?? "სტუდენტი"}-მა შეაფასა კურსი «{courseInfo.Title}».",
                courseId: courseId,
                targetPage: "course-detail");
        }

        return new ReviewDto
        {
            Id = review.Id,
            UserId = review.UserId,
            UserName = review.User?.FullName ?? "Student",
            UserAvatar = review.User?.AvatarUrl,
            Rating = review.Rating,
            Comment = review.Comment,
            CreatedAt = review.CreatedAt
        };
    }

    public async Task<List<LessonNoteDto>> GetLessonNotesAsync(Guid lessonId, Guid userId)
    {
        await EnsureLessonNotesAccessAsync(lessonId, userId);

        return await _context.LessonNotes
            .AsNoTracking()
            .Where(n => n.LessonId == lessonId && n.UserId == userId)
            .OrderByDescending(n => n.CreatedAt)
            .Select(n => new LessonNoteDto
            {
                Id = n.Id,
                LessonId = n.LessonId,
                VideoTimestampSeconds = n.VideoTimestampSeconds,
                Content = n.Content,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync();
    }

    public async Task<LessonNoteDto> AddLessonNoteAsync(Guid lessonId, Guid userId, CreateLessonNoteDto dto)
    {
        var content = dto.Content?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(content))
            throw new ArgumentException("Note content cannot be empty.");
        if (content.Length > 2000)
            throw new ArgumentException("Note content cannot exceed 2000 characters.");

        await EnsureLessonNotesAccessAsync(lessonId, userId);

        var note = new LessonNote
        {
            LessonId = lessonId,
            UserId = userId,
            VideoTimestampSeconds = Math.Max(0, dto.VideoTimestampSeconds),
            Content = content,
            CreatedAt = DateTime.UtcNow
        };

        _context.LessonNotes.Add(note);
        await _context.SaveChangesAsync();

        return new LessonNoteDto
        {
            Id = note.Id,
            LessonId = note.LessonId,
            VideoTimestampSeconds = note.VideoTimestampSeconds,
            Content = note.Content,
            CreatedAt = note.CreatedAt
        };
    }

    public async Task<bool> DeleteLessonNoteAsync(Guid lessonId, Guid noteId, Guid userId)
    {
        var note = await _context.LessonNotes
            .FirstOrDefaultAsync(n => n.Id == noteId && n.LessonId == lessonId && n.UserId == userId);

        if (note == null)
            throw new KeyNotFoundException("Lesson note not found.");

        note.IsDeleted = true;
        note.DeletedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return true;
    }

    private async Task EnsureLessonNotesAccessAsync(Guid lessonId, Guid userId)
    {
        var lesson = await _context.Lessons
            .AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
                    .ThenInclude(c => c!.Instructor)
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null)
            throw new KeyNotFoundException("Lesson not found.");

        var lessonCourse = lesson.Section?.Course;
        var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        var isInstructorOrAdmin = lessonCourse != null && IsInstructorOrAdmin(user, lessonCourse);

        if (lessonCourse == null || (!IsCoursePublished(lessonCourse) && !isInstructorOrAdmin))
            throw new UnauthorizedAccessException("This course is not currently published.");

        if (isInstructorOrAdmin || lesson.IsFreePreview)
            return;

        var hasAccess = await _courseAccessService.HasCourseAccessAsync(userId, lessonCourse.Id);
        if (!hasAccess)
            throw new UnauthorizedAccessException("You must be enrolled in the course to manage lesson notes.");
    }

    private static bool IsCoursePublished(Course course) =>
        !course.IsDeleted
        && course.IsPublished
        && string.Equals(course.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase);

    private static bool IsInstructorOrAdmin(User? user, Course course) =>
        user != null && (
            user.Role == UserRole.Admin
            || course.InstructorId == user.Id
            || (!string.IsNullOrWhiteSpace(user.Email)
                && course.Instructor != null
                && string.Equals(course.Instructor.Email, user.Email, StringComparison.OrdinalIgnoreCase)));
}
