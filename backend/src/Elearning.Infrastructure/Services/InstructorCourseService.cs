using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements instructor course authoring, multi-section/lesson curriculum orchestration,
/// moderation workflow gating, and instructor performance summaries.
/// </summary>
public class InstructorCourseService : IInstructorCourseService
{
    private readonly ElearningDbContext _context;
    private readonly IRefundService _refundService;
    private readonly INotificationService _notificationService;

    public InstructorCourseService(
        ElearningDbContext context,
        IRefundService? refundService = null,
        INotificationService? notificationService = null)
    {
        _context = context;
        _refundService = refundService ?? new RefundService(_context);
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    public async Task<InstructorSummaryDto> GetMyInstructorCoursesAsync(Guid userId, string? userEmail)
    {
        var instructor = await ResolveInstructorAsync(userId, userEmail);

        var query = _context.Courses
            .AsNoTracking()
            .Include(c => c.Category)
            .Include(c => c.Instructor)
            .Include(c => c.Enrollments)
            .Include(c => c.Reviews)
            .Include(c => c.Sections)
                .ThenInclude(s => s.Lessons)
            .AsQueryable();

        // Show ONLY courses authored by this specific user (even when logged in as Admin)
        query = query.Where(c => c.InstructorId == instructor.Id);

        var courses = await query.OrderByDescending(c => c.CreatedAt).ToListAsync();
        var instructorCourseIds = courses.Select(c => c.Id).ToList();

        var lessonRatingByCourse = instructorCourseIds.Count > 0
            ? await _context.LessonRatings
                .AsNoTracking()
                .Where(lr => instructorCourseIds.Contains(lr.CourseId))
                .GroupBy(lr => lr.CourseId)
                .Select(g => new
                {
                    CourseId = g.Key,
                    AverageRating = g.Average(x => (double)x.Rating),
                    RatingsCount = g.Count()
                })
                .ToDictionaryAsync(x => x.CourseId)
            : new();

        var courseItems = courses.Select(c =>
        {
            var totalLessons = c.Sections.Sum(s => s.Lessons.Count);
            var studentsCount = c.Enrollments.Count;
            var revenue = studentsCount * c.Price;
            var avgRating = c.Reviews.Count > 0 ? c.Reviews.Average(r => r.Rating) : 5.0;
            lessonRatingByCourse.TryGetValue(c.Id, out var lessonRatingAgg);

            return new InstructorCourseItemDto
            {
                Id = c.Id,
                Title = c.Title,
                Description = c.Description,
                ThumbnailUrl = c.ThumbnailUrl,
                Price = c.Price,
                Level = c.Level.ToString(),
                CategoryName = c.Category != null ? c.Category.Name : "General",
                CategoryId = c.CategoryId,
                InstructorId = c.InstructorId,
                InstructorName = c.Instructor?.FullName ?? instructor.FullName,
                InstructorEmail = c.Instructor?.Email ?? instructor.Email,
                IsPublished = c.IsPublished,
                ApprovalStatus = c.ApprovalStatus,
                RejectionReason = c.RejectionReason,
                DeletionRequested = c.DeletionRequested,
                DeletionReason = c.DeletionReason,
                DeletionRequestedAt = c.DeletionRequestedAt,
                SectionsCount = c.Sections.Count,
                LessonsCount = totalLessons,
                StudentsCount = studentsCount,
                Revenue = revenue,
                Rating = Math.Round(avgRating, 1),
                LessonAverageRating = lessonRatingAgg != null ? Math.Round(lessonRatingAgg.AverageRating, 1) : 0.0,
                LessonRatingsCount = lessonRatingAgg?.RatingsCount ?? 0,
                CreatedAt = c.CreatedAt
            };
        }).ToList();

        var totalCoursesCount = courseItems.Count;
        var totalLessonsCount = courseItems.Sum(c => c.LessonsCount);
        var totalStudentsCount = courseItems.Sum(c => c.StudentsCount);
        var totalRevenueAmount = courseItems.Sum(c => c.Revenue);
        var overallRating = courseItems.Count > 0 ? courseItems.Average(c => c.Rating) : 5.0;

        decimal clearedRevenue = 0m;
        decimal bufferedRevenue = 0m;
        int earlyReleasedOrdersCount = 0;
        int refundedOrdersCount = 0;

        if (instructorCourseIds.Count > 0)
        {
            var courseOrders = await _context.Orders
                .AsNoTracking()
                .Where(o => !o.IsDeleted
                    && o.CourseId.HasValue
                    && instructorCourseIds.Contains(o.CourseId.Value)
                    && (o.PaymentStatus == PaymentStatus.Paid || o.PaymentStatus == PaymentStatus.Refunded))
                .ToListAsync();

            refundedOrdersCount = courseOrders.Count(o => o.PaymentStatus == PaymentStatus.Refunded);

            var paidOrders = courseOrders
                .Where(o => o.PaymentStatus == PaymentStatus.Paid)
                .ToList();

            if (paidOrders.Count > 0)
            {
                var eligibilities = await _refundService.EvaluateOrdersEligibilityBatchAsync(paidOrders);
                foreach (var order in paidOrders)
                {
                    if (!eligibilities.TryGetValue(order.Id, out var el))
                    {
                        continue;
                    }

                    if (el.IsBufferCleared)
                    {
                        clearedRevenue += order.Amount;
                        if (el.DaysRemaining > 0)
                        {
                            earlyReleasedOrdersCount++;
                        }
                    }
                    else
                    {
                        bufferedRevenue += order.Amount;
                    }
                }
            }
        }

        return new InstructorSummaryDto
        {
            TotalCourses = totalCoursesCount,
            TotalLessons = totalLessonsCount,
            TotalStudents = totalStudentsCount,
            TotalRevenue = totalRevenueAmount,
            ClearedRevenue = clearedRevenue,
            BufferedRevenue = bufferedRevenue,
            EarlyReleasedOrdersCount = earlyReleasedOrdersCount,
            RefundedOrdersCount = refundedOrdersCount,
            AverageRating = Math.Round(overallRating, 1),
            Courses = courseItems
        };
    }

    public async Task<InstructorCourseItemDto> CreateFullCourseAsync(
        Guid userId, 
        string? userEmail, 
        bool isAdmin, 
        CreateFullCourseDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Title))
            throw new ArgumentException("Course title is required.");

        var instructor = await ResolveInstructorAsync(userId, userEmail);

        // Verify or fallback category
        Category? category = null;
        if (dto.CategoryId != Guid.Empty)
        {
            category = await _context.Categories.FindAsync(dto.CategoryId);
        }
        if (category == null)
        {
            category = await _context.Categories.FirstOrDefaultAsync();
            if (category == null)
            {
                category = new Category { Name = "General Development", Slug = "development" };
                _context.Categories.Add(category);
                await _context.SaveChangesAsync();
            }
        }

        var isUserAdmin = instructor.Role == UserRole.Admin || isAdmin;
        var approvalStatus = isUserAdmin ? "Approved" : "PendingApproval";
        var isPublished = isUserAdmin ? dto.IsPublished : false;

        var course = new Course
        {
            Title = dto.Title.Trim(),
            Description = dto.Description?.Trim() ?? string.Empty,
            ThumbnailUrl = string.IsNullOrWhiteSpace(dto.ThumbnailUrl) ? "/assets/explore_row_1.png" : dto.ThumbnailUrl.Trim(),
            Price = dto.Price >= 0 ? dto.Price : 49m,
            Level = dto.Level,
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            ApprovalStatus = approvalStatus,
            IsPublished = isPublished,
            IsOpenAccess = dto.IsOpenAccess,
            CreatedAt = DateTime.UtcNow
        };

        // Add sections and lessons if provided
        int sectionOrder = 1;
        if (dto.Sections != null && dto.Sections.Count > 0)
        {
            foreach (var sDto in dto.Sections)
            {
                var section = new Section
                {
                    Title = string.IsNullOrWhiteSpace(sDto.Title) ? $"Module {sectionOrder}" : sDto.Title.Trim(),
                    OrderIndex = sDto.OrderIndex > 0 ? sDto.OrderIndex : sectionOrder++
                };

                int lessonOrder = 1;
                if (sDto.Lessons != null && sDto.Lessons.Count > 0)
                {
                    foreach (var lDto in sDto.Lessons)
                    {
                        var lesson = new Lesson
                        {
                            Title = string.IsNullOrWhiteSpace(lDto.Title) ? $"Lesson {lessonOrder}" : lDto.Title.Trim(),
                            VideoUrl = string.IsNullOrWhiteSpace(lDto.VideoUrl) 
                                ? null 
                                : lDto.VideoUrl.Trim(),
                            DurationMinutes = lDto.DurationMinutes > 0 ? lDto.DurationMinutes : 15,
                            ContentText = lDto.ContentText ?? string.Empty,
                            IsFreePreview = lDto.IsFreePreview,
                            LessonType = string.IsNullOrWhiteSpace(lDto.LessonType) ? "Video" : lDto.LessonType,
                            OrderIndex = lDto.OrderIndex > 0 ? lDto.OrderIndex : lessonOrder++,
                            ResourcesJson = lDto.Resources != null && lDto.Resources.Count > 0 
                                ? System.Text.Json.JsonSerializer.Serialize(lDto.Resources) 
                                : null
                        };

                        if (lDto.Quiz != null && lDto.Quiz.Questions != null && lDto.Quiz.Questions.Count > 0)
                        {
                            var quiz = new Quiz
                            {
                                LessonId = lesson.Id,
                                Title = string.IsNullOrWhiteSpace(lDto.Quiz.Title) ? $"{lesson.Title} Quiz" : lDto.Quiz.Title.Trim(),
                                Description = lDto.Quiz.Description ?? "Test your understanding of this lecture.",
                                PassingScorePercentage = lDto.Quiz.PassingScorePercentage > 0 ? lDto.Quiz.PassingScorePercentage : 70
                            };

                            int qIdx = 1;
                            foreach (var qDto in lDto.Quiz.Questions)
                            {
                                var question = new QuizQuestion
                                {
                                    QuizId = quiz.Id,
                                    QuestionText = qDto.QuestionText.Trim(),
                                    Explanation = qDto.Explanation ?? string.Empty,
                                    OrderIndex = qIdx++
                                };

                                foreach (var optDto in qDto.Options)
                                {
                                    question.Options.Add(new QuizOption
                                    {
                                        QuizQuestionId = question.Id,
                                        OptionText = optDto.OptionText.Trim(),
                                        IsCorrect = optDto.IsCorrect
                                    });
                                }

                                quiz.Questions.Add(question);
                            }

                            lesson.Quiz = quiz;
                        }

                        section.Lessons.Add(lesson);
                    }
                }

                course.Sections.Add(section);
            }
        }
        else
        {
            var defaultSection = new Section
            {
                Title = "Module 1: Introduction & Foundations",
                OrderIndex = 1
            };
            defaultSection.Lessons.Add(new Lesson
            {
                Title = "Course Welcome & Overview",
                VideoUrl = null,
                DurationMinutes = 10,
                ContentText = "Welcome to the course. Here are the tools and prerequisites.",
                IsFreePreview = true,
                LessonType = "Video",
                OrderIndex = 1
            });
            course.Sections.Add(defaultSection);
        }

        _context.Courses.Add(course);
        await _context.SaveChangesAsync();

        if (course.IsPublished)
        {
            await _notificationService.NotifyAllUsersAsync(
                NotificationType.CourseAdded,
                "ახალი კურსი დაემატა",
                $"პლატფორმაზე დაემატა ახალი კურსი: «{course.Title}».",
                courseId: course.Id,
                targetPage: "course-detail");
        }
        else if (course.ApprovalStatus == "PendingApproval")
        {
            await _notificationService.NotifyAdminsAsync(
                NotificationType.Moderation,
                "ახალი კურსი მოდერაციაზე",
                $"ინსტრუქტორმა ({instructor.FullName}) წარადგინა კურსი «{course.Title}» დასამტკიცებლად.",
                courseId: course.Id,
                targetPage: "admin");
        }

        return new InstructorCourseItemDto
        {
            Id = course.Id,
            Title = course.Title,
            Description = course.Description,
            ThumbnailUrl = course.ThumbnailUrl,
            Price = course.Price,
            Level = course.Level.ToString(),
            CategoryName = category.Name,
            CategoryId = category.Id,
            IsPublished = course.IsPublished,
            IsOpenAccess = course.IsOpenAccess,
            ApprovalStatus = course.ApprovalStatus,
            RejectionReason = course.RejectionReason,
            SectionsCount = course.Sections.Count,
            LessonsCount = course.Sections.Sum(s => s.Lessons.Count),
            StudentsCount = 0,
            Revenue = 0,
            Rating = 5.0,
            CreatedAt = course.CreatedAt
        };
    }

    public async Task<(bool IsPublished, string Message)> TogglePublishAsync(Guid courseId, Guid userId, bool isAdmin)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        if (course.InstructorId != userId)
            throw new UnauthorizedAccessException("You are not authorized to modify this course.");

        // Enforce moderation approval guard: instructors cannot publish unapproved or rejected courses
        if (!course.IsPublished && !isAdmin && course.ApprovalStatus != "Approved")
        {
            throw new InvalidOperationException($"Course cannot be published until approved by an administrator. Current status: '{course.ApprovalStatus}'.");
        }

        course.IsPublished = !course.IsPublished;
        await _context.SaveChangesAsync();

        if (course.IsPublished)
        {
            await _notificationService.NotifyAllUsersAsync(
                NotificationType.CourseUpdated,
                "კურსი გამოქვეყნდა",
                $"კურსი «{course.Title}» ახლა ხელმისაწვდომია სასწავლო კატალოგში.",
                courseId: course.Id,
                targetPage: "course-detail");
        }

        var stateText = course.IsPublished ? "Published" : "Draft";
        return (course.IsPublished, $"Course is now {stateText}.");
    }

    public async Task RequestCourseDeletionAsync(Guid courseId, Guid userId, string? userEmail, string? reason)
    {
        var instructor = await ResolveInstructorAsync(userId, userEmail);
        var course = await _context.Courses.FirstOrDefaultAsync(c => c.Id == courseId);
        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        if (course.InstructorId != instructor.Id)
            throw new UnauthorizedAccessException("You are not authorized to request deletion for this course.");

        course.DeletionRequested = true;
        course.DeletionReason = string.IsNullOrWhiteSpace(reason) ? "ინსტრუქტორმა მოითხოვა კურსის წაშლა." : reason.Trim();
        course.DeletionRequestedAt = DateTime.UtcNow;
        course.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
    }

    public async Task DeleteCourseAsync(Guid courseId, Guid userId, bool isAdmin)
    {
        if (!isAdmin)
            throw new UnauthorizedAccessException("Only administrators can delete courses. Instructors must submit a deletion request to Admin.");

        var course = await _context.Courses.FirstOrDefaultAsync(c => c.Id == courseId);
        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        // Soft delete to protect relational consistency with existing orders and progress
        course.IsDeleted = true;
        course.DeletedAt = DateTime.UtcNow;
        course.DeletionRequested = false;
        await _context.SaveChangesAsync();
    }

    public async Task<InstructorCourseEditDto> GetFullCourseForEditAsync(
        Guid courseId, 
        Guid userId, 
        string? userEmail, 
        bool isAdmin)
    {
        var instructor = await ResolveInstructorAsync(userId, userEmail);

        var course = await _context.Courses
            .Include(c => c.Category)
            .Include(c => c.Sections.OrderBy(s => s.OrderIndex))
                .ThenInclude(s => s.Lessons.OrderBy(l => l.OrderIndex))
                    .ThenInclude(l => l.Quiz!)
                        .ThenInclude(q => q.Questions.OrderBy(qu => qu.OrderIndex))
                            .ThenInclude(qu => qu.Options)
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        if (course.InstructorId != instructor.Id)
            throw new UnauthorizedAccessException("You are not authorized to edit this course.");

        return new InstructorCourseEditDto
        {
            Id = course.Id,
            Title = course.Title,
            Description = course.Description,
            ThumbnailUrl = course.ThumbnailUrl,
            Price = course.Price,
            Level = course.Level.ToString(),
            CategoryId = course.CategoryId,
            CategoryName = course.Category?.Name ?? "General",
            IsPublished = course.IsPublished,
            IsOpenAccess = course.IsOpenAccess,
            ApprovalStatus = course.ApprovalStatus,
            RejectionReason = course.RejectionReason,
            Sections = course.Sections
                .Where(s => !s.IsDeleted)
                .Select(s => new CreateFullSectionDto
            {
                Id = s.Id,
                Title = s.Title,
                OrderIndex = s.OrderIndex,
                Lessons = s.Lessons
                    .Where(l => !l.IsDeleted)
                    .Select(l =>
                {
                    List<LessonResourceDto> resList = new();
                    if (!string.IsNullOrWhiteSpace(l.ResourcesJson))
                    {
                        try
                        {
                            resList = System.Text.Json.JsonSerializer.Deserialize<List<LessonResourceDto>>(
                                l.ResourcesJson,
                                new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new();
                        }
                        catch { }
                    }

                    CreateLessonQuizDto? quizDto = null;
                    if (l.Quiz != null && !l.Quiz.IsDeleted)
                    {
                        quizDto = new CreateLessonQuizDto
                        {
                            Id = l.Quiz.Id,
                            Title = l.Quiz.Title,
                            Description = l.Quiz.Description,
                            PassingScorePercentage = l.Quiz.PassingScorePercentage,
                            Questions = l.Quiz.Questions
                                .Where(qu => !qu.IsDeleted)
                                .Select(qu => new CreateQuizQuestionDto
                            {
                                Id = qu.Id,
                                QuestionText = qu.QuestionText,
                                Explanation = qu.Explanation,
                                OrderIndex = qu.OrderIndex,
                                Options = qu.Options
                                    .Where(o => !o.IsDeleted)
                                    .Select(o => new CreateQuizOptionDto
                                {
                                    Id = o.Id,
                                    OptionText = o.OptionText,
                                    IsCorrect = o.IsCorrect
                                }).ToList()
                            }).ToList()
                        };
                    }

                    return new CreateFullLessonDto
                    {
                        Id = l.Id,
                        Title = l.Title,
                        VideoUrl = l.VideoUrl,
                        DurationMinutes = l.DurationMinutes,
                        ContentText = l.ContentText,
                        IsFreePreview = l.IsFreePreview,
                        LessonType = l.LessonType ?? "Video",
                        OrderIndex = l.OrderIndex,
                        Resources = resList,
                        Quiz = quizDto
                    };
                }).ToList()
            }).ToList()
        };
    }

    public async Task<InstructorCourseItemDto> UpdateFullCourseAsync(
        Guid courseId, 
        Guid userId, 
        string? userEmail, 
        bool isAdmin, 
        UpdateFullCourseDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Title))
            throw new ArgumentException("Course title is required.");

        var instructor = await ResolveInstructorAsync(userId, userEmail);

        var course = await _context.Courses
            .Include(c => c.Category)
            .Include(c => c.Enrollments)
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        var isUserAdmin = instructor.Role == UserRole.Admin || isAdmin;
        if (course.InstructorId != instructor.Id)
            throw new UnauthorizedAccessException("You are not authorized to update this course.");

        // Update Category
        if (dto.CategoryId != Guid.Empty && dto.CategoryId != course.CategoryId)
        {
            var cat = await _context.Categories.FindAsync(dto.CategoryId);
            if (cat != null) course.CategoryId = cat.Id;
        }

        // Update Course Metadata
        course.Title = dto.Title.Trim();
        course.Description = dto.Description?.Trim() ?? string.Empty;
        if (!string.IsNullOrWhiteSpace(dto.ThumbnailUrl))
            course.ThumbnailUrl = dto.ThumbnailUrl.Trim();
        course.Price = dto.Price >= 0 ? dto.Price : 0m;
        course.Level = dto.Level;
        course.IsOpenAccess = dto.IsOpenAccess;

        // Non-admin edits to course content/pricing require admin re-review before staying live
        if (!isUserAdmin)
        {
            course.ApprovalStatus = "PendingApproval";
            course.IsPublished = false;
            course.RejectionReason = null;
            course.ApprovedAt = null;
        }
        else
        {
            course.IsPublished = dto.IsPublished;
        }

        // Load existing sections and lessons
        var now = DateTime.UtcNow;
        var existingSections = await _context.Sections
            .Include(s => s.Quiz!)
                .ThenInclude(q => q.Questions)
                    .ThenInclude(qu => qu.Options)
            .Include(s => s.Lessons)
                .ThenInclude(l => l.Quiz!)
                    .ThenInclude(q => q.Questions)
                        .ThenInclude(qu => qu.Options)
            .Where(s => s.CourseId == courseId)
            .ToListAsync();

        // Sync Sections and Lessons
        var incomingSections = dto.Sections ?? new List<CreateFullSectionDto>();
        var incomingSectionIds = incomingSections
            .Where(s => s.Id.HasValue && s.Id.Value != Guid.Empty)
            .Select(s => s.Id!.Value)
            .ToHashSet();

        // Soft-delete removed sections and their children without touching QuizAttempt FKs
        var sectionsToRemove = existingSections
            .Where(s => !s.IsDeleted && !incomingSectionIds.Contains(s.Id))
            .ToList();
        foreach (var sec in sectionsToRemove)
        {
            if (sec.Quiz != null)
            {
                SoftDeleteQuiz(sec.Quiz, now);
            }

            foreach (var les in sec.Lessons.Where(l => !l.IsDeleted))
            {
                SoftDeleteLesson(les, now);
            }

            sec.IsDeleted = true;
            sec.DeletedAt = now;
        }

        // Update or Add Sections
        int sOrder = 1;
        foreach (var sDto in incomingSections)
        {
            Section? section = null;
            if (sDto.Id.HasValue && sDto.Id.Value != Guid.Empty)
            {
                section = existingSections.FirstOrDefault(s => !s.IsDeleted && s.Id == sDto.Id.Value);
            }

            if (section == null)
            {
                section = new Section
                {
                    CourseId = course.Id,
                    Title = string.IsNullOrWhiteSpace(sDto.Title) ? $"Module {sOrder}" : sDto.Title.Trim(),
                    OrderIndex = sDto.OrderIndex > 0 ? sDto.OrderIndex : sOrder
                };
                _context.Sections.Add(section);
            }
            else
            {
                section.Title = string.IsNullOrWhiteSpace(sDto.Title) ? $"Module {sOrder}" : sDto.Title.Trim();
                section.OrderIndex = sDto.OrderIndex > 0 ? sDto.OrderIndex : sOrder;
            }
            sOrder++;

            // Sync Lessons for this section
            var incomingLessons = sDto.Lessons ?? new List<CreateFullLessonDto>();
            var incomingLessonIds = incomingLessons
                .Where(l => l.Id.HasValue && l.Id.Value != Guid.Empty)
                .Select(l => l.Id!.Value)
                .ToHashSet();

            var lessonsToRemove = section.Lessons
                .Where(l => !l.IsDeleted && !incomingLessonIds.Contains(l.Id))
                .ToList();
            foreach (var les in lessonsToRemove)
            {
                SoftDeleteLesson(les, now);
            }

            int lOrder = 1;
            foreach (var lDto in incomingLessons)
            {
                Lesson? lesson = null;
                if (lDto.Id.HasValue && lDto.Id.Value != Guid.Empty)
                {
                    lesson = section.Lessons.FirstOrDefault(l => !l.IsDeleted && l.Id == lDto.Id.Value);
                }

                if (lesson == null)
                {
                    lesson = new Lesson
                    {
                        SectionId = section.Id,
                        Title = string.IsNullOrWhiteSpace(lDto.Title) ? $"Lesson {lOrder}" : lDto.Title.Trim(),
                        VideoUrl = string.IsNullOrWhiteSpace(lDto.VideoUrl) 
                            ? null 
                            : lDto.VideoUrl.Trim(),
                        DurationMinutes = lDto.DurationMinutes > 0 ? lDto.DurationMinutes : 15,
                        ContentText = lDto.ContentText ?? string.Empty,
                        IsFreePreview = lDto.IsFreePreview,
                        LessonType = string.IsNullOrWhiteSpace(lDto.LessonType) ? "Video" : lDto.LessonType,
                        OrderIndex = lDto.OrderIndex > 0 ? lDto.OrderIndex : lOrder,
                        ResourcesJson = lDto.Resources != null && lDto.Resources.Count > 0 
                            ? System.Text.Json.JsonSerializer.Serialize(lDto.Resources) 
                            : null
                    };
                    _context.Lessons.Add(lesson);
                }
                else
                {
                    lesson.Title = string.IsNullOrWhiteSpace(lDto.Title) ? $"Lesson {lOrder}" : lDto.Title.Trim();
                    lesson.VideoUrl = string.IsNullOrWhiteSpace(lDto.VideoUrl) 
                        ? null 
                        : lDto.VideoUrl.Trim();
                    lesson.DurationMinutes = lDto.DurationMinutes > 0 ? lDto.DurationMinutes : 15;
                    lesson.ContentText = lDto.ContentText ?? string.Empty;
                    lesson.IsFreePreview = lDto.IsFreePreview;
                    lesson.LessonType = string.IsNullOrWhiteSpace(lDto.LessonType) ? "Video" : lDto.LessonType;
                    lesson.OrderIndex = lDto.OrderIndex > 0 ? lDto.OrderIndex : lOrder;
                    lesson.ResourcesJson = lDto.Resources != null && lDto.Resources.Count > 0 
                        ? System.Text.Json.JsonSerializer.Serialize(lDto.Resources) 
                        : null;
                }

                if (lDto.Quiz != null && lDto.Quiz.Questions != null && lDto.Quiz.Questions.Count > 0)
                {
                    await UpsertLessonQuizAsync(lesson, lDto.Quiz, now);
                }
                else if (lesson.Quiz != null)
                {
                    SoftDeleteQuiz(lesson.Quiz, now);
                }
                lOrder++;
            }
        }

        await _context.SaveChangesAsync();

        if (course.IsPublished)
        {
            await _notificationService.NotifyCourseStudentsAsync(
                course.Id,
                NotificationType.CourseUpdated,
                "კურსი განახლდა",
                $"კურსი «{course.Title}» განახლდა (დაემატა ან შეიცვალა მასალები).",
                targetPage: "course-detail",
                deduplicateWindow: TimeSpan.FromMinutes(60));
        }

        var totalLessonsCount = await _context.Lessons.CountAsync(l => l.Section != null && l.Section.CourseId == course.Id);
        var totalSectionsCount = await _context.Sections.CountAsync(s => s.CourseId == course.Id);
        var lessonRatingValues = await _context.LessonRatings
            .AsNoTracking()
            .Where(lr => lr.CourseId == course.Id)
            .Select(lr => lr.Rating)
            .ToListAsync();

        return new InstructorCourseItemDto
        {
            Id = course.Id,
            Title = course.Title,
            Description = course.Description,
            ThumbnailUrl = course.ThumbnailUrl,
            Price = course.Price,
            Level = course.Level.ToString(),
            CategoryName = course.Category?.Name ?? "General",
            CategoryId = course.CategoryId,
            InstructorId = course.InstructorId,
            InstructorName = instructor.FullName,
            InstructorEmail = instructor.Email,
            IsPublished = course.IsPublished,
            ApprovalStatus = course.ApprovalStatus,
            RejectionReason = course.RejectionReason,
            SectionsCount = totalSectionsCount,
            LessonsCount = totalLessonsCount,
            StudentsCount = course.Enrollments.Count,
            Revenue = course.Enrollments.Count * course.Price,
            Rating = 5.0,
            LessonAverageRating = lessonRatingValues.Count > 0 ? Math.Round(lessonRatingValues.Average(r => (double)r), 1) : 0.0,
            LessonRatingsCount = lessonRatingValues.Count,
            CreatedAt = course.CreatedAt
        };
    }

    private async Task UpsertLessonQuizAsync(Lesson lesson, CreateLessonQuizDto quizDto, DateTime now)
    {
        if (lesson.Quiz == null && _context.Entry(lesson).State != EntityState.Added)
        {
            // Quizzes.LessonId has a unique index without a soft-delete filter, so inspect soft-deleted slots too
            lesson.Quiz = await _context.Quizzes
                .IgnoreQueryFilters()
                .Include(q => q.Questions)
                    .ThenInclude(qu => qu.Options)
                .FirstOrDefaultAsync(q => q.LessonId == lesson.Id);
        }

        var title = string.IsNullOrWhiteSpace(quizDto.Title) ? $"{lesson.Title} Quiz" : quizDto.Title.Trim();
        var description = quizDto.Description ?? "Test your understanding of this lecture.";
        var passingScore = NormalizePassingScore(quizDto.PassingScorePercentage);

        if (lesson.Quiz == null)
        {
            lesson.Quiz = new Quiz
            {
                LessonId = lesson.Id,
                Title = title,
                Description = description,
                PassingScorePercentage = passingScore
            };
            _context.Quizzes.Add(lesson.Quiz);
        }
        else
        {
            if (lesson.Quiz.IsDeleted)
            {
                lesson.Quiz.IsDeleted = false;
                lesson.Quiz.DeletedAt = null;
            }

            lesson.Quiz.Title = title;
            lesson.Quiz.Description = description;
            lesson.Quiz.PassingScorePercentage = passingScore;
        }

        var activeQuestions = lesson.Quiz.Questions.Where(q => !q.IsDeleted).ToList();
        var incomingQuestionIds = quizDto.Questions
            .Where(q => q.Id.HasValue && q.Id.Value != Guid.Empty)
            .Select(q => q.Id!.Value)
            .ToHashSet();

        foreach (var existingQuestion in activeQuestions)
        {
            if (!incomingQuestionIds.Contains(existingQuestion.Id))
            {
                SoftDeleteQuestion(existingQuestion, now);
            }
        }

        int qIdx = 1;
        foreach (var qDto in quizDto.Questions)
        {
            QuizQuestion? question = null;
            if (qDto.Id.HasValue && qDto.Id.Value != Guid.Empty)
            {
                question = activeQuestions.FirstOrDefault(q => q.Id == qDto.Id.Value);
            }

            if (question != null)
            {
                question.QuestionText = (qDto.QuestionText ?? string.Empty).Trim();
                question.Explanation = qDto.Explanation ?? string.Empty;
                question.OrderIndex = qIdx++;

                UpsertQuestionOptions(question, qDto.Options ?? new List<CreateQuizOptionDto>(), now);
            }
            else
            {
                var newQuestion = new QuizQuestion
                {
                    QuizId = lesson.Quiz.Id,
                    QuestionText = (qDto.QuestionText ?? string.Empty).Trim(),
                    Explanation = qDto.Explanation ?? string.Empty,
                    OrderIndex = qIdx++
                };

                foreach (var optDto in qDto.Options ?? new List<CreateQuizOptionDto>())
                {
                    newQuestion.Options.Add(new QuizOption
                    {
                        QuizQuestionId = newQuestion.Id,
                        OptionText = (optDto.OptionText ?? string.Empty).Trim(),
                        IsCorrect = optDto.IsCorrect
                    });
                }

                lesson.Quiz.Questions.Add(newQuestion);
                _context.QuizQuestions.Add(newQuestion);
            }
        }
    }

    private void UpsertQuestionOptions(QuizQuestion question, List<CreateQuizOptionDto> incomingOptions, DateTime now)
    {
        var activeOptions = question.Options.Where(o => !o.IsDeleted).ToList();
        var incomingOptionIds = incomingOptions
            .Where(o => o.Id.HasValue && o.Id.Value != Guid.Empty)
            .Select(o => o.Id!.Value)
            .ToHashSet();

        foreach (var existingOpt in activeOptions)
        {
            if (!incomingOptionIds.Contains(existingOpt.Id))
            {
                existingOpt.IsDeleted = true;
                existingOpt.DeletedAt = now;
            }
        }

        foreach (var optDto in incomingOptions)
        {
            QuizOption? option = null;
            if (optDto.Id.HasValue && optDto.Id.Value != Guid.Empty)
            {
                option = activeOptions.FirstOrDefault(o => o.Id == optDto.Id.Value);
            }

            if (option != null)
            {
                option.OptionText = (optDto.OptionText ?? string.Empty).Trim();
                option.IsCorrect = optDto.IsCorrect;
            }
            else
            {
                var newOption = new QuizOption
                {
                    QuizQuestionId = question.Id,
                    OptionText = (optDto.OptionText ?? string.Empty).Trim(),
                    IsCorrect = optDto.IsCorrect
                };
                question.Options.Add(newOption);
                _context.QuizOptions.Add(newOption);
            }
        }
    }

    private static void SoftDeleteLesson(Lesson lesson, DateTime now)
    {
        if (lesson.Quiz != null)
        {
            SoftDeleteQuiz(lesson.Quiz, now);
        }

        if (!lesson.IsDeleted)
        {
            lesson.IsDeleted = true;
            lesson.DeletedAt = now;
        }
    }

    private static void SoftDeleteQuiz(Quiz quiz, DateTime now)
    {
        if (!quiz.IsDeleted)
        {
            quiz.IsDeleted = true;
            quiz.DeletedAt = now;
        }

        foreach (var question in quiz.Questions.Where(q => !q.IsDeleted))
        {
            SoftDeleteQuestion(question, now);
        }
    }

    private static void SoftDeleteQuestion(QuizQuestion question, DateTime now)
    {
        if (!question.IsDeleted)
        {
            question.IsDeleted = true;
            question.DeletedAt = now;
        }

        foreach (var opt in question.Options.Where(o => !o.IsDeleted))
        {
            opt.IsDeleted = true;
            opt.DeletedAt = now;
        }
    }

    private static int NormalizePassingScore(int passingScorePercentage) =>
        passingScorePercentage <= 0 ? 70 : Math.Clamp(passingScorePercentage, 1, 100);

    private async Task<User> ResolveInstructorAsync(Guid userId, string? userEmail)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null && !string.IsNullOrWhiteSpace(userEmail))
        {
            user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == userEmail.ToLower());
        }

        if (user == null)
        {
            throw new UnauthorizedAccessException("Session expired or user account not found. Please log out and log back in.");
        }

        return user;
    }
}
