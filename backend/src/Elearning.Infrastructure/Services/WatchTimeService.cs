using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements watch-time heartbeat processing, anti-cheat validation,
/// student learning telemetry, and instructor subscription revenue pool distributions.
/// </summary>
public class WatchTimeService : IWatchTimeService
{
    private readonly ElearningDbContext _context;
    private readonly ISettingsService? _settingsService;
    private readonly ICourseAccessService _courseAccessService;

    public WatchTimeService(
        ElearningDbContext context,
        ISettingsService? settingsService = null,
        ICourseAccessService? courseAccessService = null)
    {
        _context = context;
        _settingsService = settingsService;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
    }

    /// <summary>
    /// Processes video playback heartbeat telemetry for an authenticated, authorized user.
    /// Anti-cheat: enforces 0 &lt; watchedSeconds &lt;= 30, validates playback position and lesson-to-course ownership,
    /// verifies course availability and legitimate access, and never auto-creates enrollments.
    /// Updates or inserts WatchTimeRecord, updates LessonProgress, and increments existing enrollment watch time.
    /// </summary>
    public async Task<RecordWatchTimeResponseDto> RecordWatchTimeAsync(
        Guid userId,
        Guid courseId,
        Guid lessonId,
        int watchedSeconds,
        int? currentPositionSeconds = null)
    {
        // 1. Anti-cheat numeric bounds and required identifier validation
        ValidateRecordWatchTimeInput(userId, courseId, lessonId, watchedSeconds, currentPositionSeconds);

        // 2. Verify authenticated user exists
        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user == null)
        {
            throw new UnauthorizedAccessException("Authenticated user not found.");
        }

        // 3. Load and validate course, lesson, and strict lesson-to-course relationship
        var course = await _context.Courses
            .Include(c => c.Instructor)
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null)
        {
            throw new KeyNotFoundException("Course not found.");
        }

        var lesson = await _context.Lessons
            .Include(l => l.Section)
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == lessonId);

        if (lesson == null || lesson.Section == null)
        {
            throw new KeyNotFoundException("Lesson not found.");
        }

        if (lesson.Section.CourseId != courseId)
        {
            throw new ArgumentException("The specified lesson does not belong to the specified course.");
        }

        if (lesson.DurationMinutes > 0
            && currentPositionSeconds.HasValue
            && (long)currentPositionSeconds.Value > ((long)lesson.DurationMinutes * 60L) + 60L)
        {
            throw new ArgumentOutOfRangeException(nameof(currentPositionSeconds), "Playback position exceeds the lesson duration.");
        }

        // 4. Verify course visibility and legitimate access (preserving free previews safely without auto-enrollment)
        var isInstructorOrAdmin = IsInstructorOrAdmin(user, course);
        var isCoursePublished = IsCoursePublished(course);

        if (!isCoursePublished && !isInstructorOrAdmin)
        {
            throw new UnauthorizedAccessException("This course is not currently available.");
        }

        var hasCourseAccess = await _courseAccessService.HasCourseAccessAsync(userId, courseId);
        var hasAccess = isInstructorOrAdmin || hasCourseAccess;
        if (!hasAccess && !lesson.IsFreePreview)
        {
            throw new UnauthorizedAccessException("You do not have access to this course.");
        }

        var instructorId = course.InstructorId;

        // 5. Update LessonProgress position for all authorized viewers;
        //    exclude Admin, course Author, and non-enrolled/unsubscribed Free Preview viewers from WatchTimeRecords & payout pools.
        var now = DateTime.UtcNow;
        var lastWatchedPositionSeconds = await UpsertLessonProgressPositionAsync(
            userId,
            lessonId,
            watchedSeconds,
            currentPositionSeconds,
            trackPersonalSeconds: isInstructorOrAdmin,
            now);

        if (isInstructorOrAdmin || !hasCourseAccess)
        {
            await _context.SaveChangesAsync();

            return new RecordWatchTimeResponseDto
            {
                Success = true,
                RecordedSeconds = 0,
                TotalWatchedSeconds = 0,
                LastWatchedPositionSeconds = lastWatchedPositionSeconds,
                Message = isInstructorOrAdmin
                    ? "Playback position updated (watch time excluded for course author and administrator accounts)."
                    : "Preview playback position updated (watch time is only counted for enrolled or subscribed learners)."
            };
        }

        // 6. Update or insert WatchTimeRecord and increment existing Enrollment for student viewers
        var today = now.Date;
        var tomorrow = today.AddDays(1);
        int totalWatchedSeconds;

        if (_context.Database.IsRelational())
        {
            var recordQuery = _context.WatchTimeRecords
                .Where(w => w.UserId == userId && w.CourseId == courseId && w.LessonId == lessonId && w.CreatedAt >= today && w.CreatedAt < tomorrow);

            var updatedRecordRows = instructorId != Guid.Empty
                ? await recordQuery.ExecuteUpdateAsync(s => s
                    .SetProperty(w => w.WatchedSeconds, w => w.WatchedSeconds + watchedSeconds)
                    .SetProperty(w => w.UpdatedAt, (DateTime?)now)
                    .SetProperty(w => w.InstructorId, w => w.InstructorId == Guid.Empty ? instructorId : w.InstructorId))
                : await recordQuery.ExecuteUpdateAsync(s => s
                    .SetProperty(w => w.WatchedSeconds, w => w.WatchedSeconds + watchedSeconds)
                    .SetProperty(w => w.UpdatedAt, (DateTime?)now));

            if (updatedRecordRows == 0)
            {
                var record = new WatchTimeRecord
                {
                    UserId = userId,
                    CourseId = courseId,
                    LessonId = lessonId,
                    InstructorId = instructorId,
                    WatchedSeconds = watchedSeconds,
                    CreatedAt = now
                };
                _context.WatchTimeRecords.Add(record);
                totalWatchedSeconds = watchedSeconds;
            }
            else
            {
                totalWatchedSeconds = await recordQuery
                    .AsNoTracking()
                    .Select(w => w.WatchedSeconds)
                    .FirstOrDefaultAsync();
            }

            // Increment watch time on an existing enrollment only; never auto-create enrollments.
            await _context.Enrollments
                .Where(e => e.UserId == userId && e.CourseId == courseId)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(e => e.TotalWatchedSeconds, e => e.TotalWatchedSeconds + watchedSeconds)
                    .SetProperty(e => e.UpdatedAt, (DateTime?)now));
        }
        else
        {
            // InMemory fallback for non-relational unit tests
            var record = await _context.WatchTimeRecords
                .FirstOrDefaultAsync(w => w.UserId == userId && w.CourseId == courseId && w.LessonId == lessonId && w.CreatedAt >= today && w.CreatedAt < tomorrow);

            if (record != null)
            {
                record.WatchedSeconds += watchedSeconds;
                record.UpdatedAt = now;
                if (record.InstructorId == Guid.Empty && instructorId != Guid.Empty)
                {
                    record.InstructorId = instructorId;
                }
            }
            else
            {
                record = new WatchTimeRecord
                {
                    UserId = userId,
                    CourseId = courseId,
                    LessonId = lessonId,
                    InstructorId = instructorId,
                    WatchedSeconds = watchedSeconds,
                    CreatedAt = now
                };
                _context.WatchTimeRecords.Add(record);
            }

            // Increment watch time on an existing enrollment only; never auto-create enrollments.
            var enrollment = await _context.Enrollments
                .FirstOrDefaultAsync(e => e.UserId == userId && e.CourseId == courseId);

            if (enrollment != null)
            {
                enrollment.TotalWatchedSeconds += watchedSeconds;
                enrollment.UpdatedAt = now;
            }

            totalWatchedSeconds = record.WatchedSeconds;
        }

        await _context.SaveChangesAsync();

        return new RecordWatchTimeResponseDto
        {
            Success = true,
            RecordedSeconds = watchedSeconds,
            TotalWatchedSeconds = totalWatchedSeconds,
            LastWatchedPositionSeconds = lastWatchedPositionSeconds,
            Message = "Watch time recorded successfully."
        };
    }

    private async Task<int> UpsertLessonProgressPositionAsync(
        Guid userId,
        Guid lessonId,
        int watchedSeconds,
        int? currentPositionSeconds,
        bool trackPersonalSeconds,
        DateTime now)
    {
        var hasExplicitPosition = currentPositionSeconds.HasValue && currentPositionSeconds.Value >= 0;
        var explicitPosition = hasExplicitPosition ? currentPositionSeconds!.Value : 0;
        var personalDelta = trackPersonalSeconds ? watchedSeconds : 0;

        if (_context.Database.IsRelational())
        {
            var progressQuery = _context.LessonProgresses
                .Where(lp => lp.UserId == userId && lp.LessonId == lessonId);

            var updatedProgressRows = hasExplicitPosition
                ? await progressQuery.ExecuteUpdateAsync(s => s
                    .SetProperty(lp => lp.LastWatchedPositionSeconds, explicitPosition)
                    .SetProperty(lp => lp.PersonalWatchedSeconds, lp => lp.PersonalWatchedSeconds + personalDelta)
                    .SetProperty(lp => lp.UpdatedAt, (DateTime?)now))
                : await progressQuery.ExecuteUpdateAsync(s => s
                    .SetProperty(lp => lp.LastWatchedPositionSeconds, lp => lp.LastWatchedPositionSeconds + watchedSeconds)
                    .SetProperty(lp => lp.PersonalWatchedSeconds, lp => lp.PersonalWatchedSeconds + personalDelta)
                    .SetProperty(lp => lp.UpdatedAt, (DateTime?)now));

            if (updatedProgressRows == 0)
            {
                var initialPos = hasExplicitPosition ? explicitPosition : watchedSeconds;
                var progress = new LessonProgress
                {
                    UserId = userId,
                    LessonId = lessonId,
                    LastWatchedPositionSeconds = initialPos,
                    PersonalWatchedSeconds = personalDelta,
                    IsCompleted = false
                };
                _context.LessonProgresses.Add(progress);
                return initialPos;
            }

            return await progressQuery
                .AsNoTracking()
                .Select(lp => lp.LastWatchedPositionSeconds)
                .FirstOrDefaultAsync();
        }

        var existingProgress = await _context.LessonProgresses
            .FirstOrDefaultAsync(lp => lp.UserId == userId && lp.LessonId == lessonId);

        if (existingProgress != null)
        {
            existingProgress.LastWatchedPositionSeconds = hasExplicitPosition
                ? explicitPosition
                : existingProgress.LastWatchedPositionSeconds + watchedSeconds;
            existingProgress.PersonalWatchedSeconds += personalDelta;
            existingProgress.UpdatedAt = now;
            return existingProgress.LastWatchedPositionSeconds;
        }

        var createdPos = hasExplicitPosition ? explicitPosition : watchedSeconds;
        _context.LessonProgresses.Add(new LessonProgress
        {
            UserId = userId,
            LessonId = lessonId,
            LastWatchedPositionSeconds = createdPos,
            PersonalWatchedSeconds = personalDelta,
            IsCompleted = false
        });
        return createdPos;
    }

    private static void ValidateRecordWatchTimeInput(
        Guid userId,
        Guid courseId,
        Guid lessonId,
        int watchedSeconds,
        int? currentPositionSeconds)
    {
        if (watchedSeconds <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(watchedSeconds), "Watched seconds must be greater than 0.");
        }

        if (watchedSeconds > 30)
        {
            throw new ArgumentOutOfRangeException(nameof(watchedSeconds), "Watched seconds cannot exceed 30 seconds per heartbeat.");
        }

        if (currentPositionSeconds.HasValue && currentPositionSeconds.Value < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(currentPositionSeconds), "Playback position cannot be negative.");
        }

        if (currentPositionSeconds.HasValue && currentPositionSeconds.Value > 86400)
        {
            throw new ArgumentOutOfRangeException(nameof(currentPositionSeconds), "Playback position exceeds maximum allowed duration.");
        }

        if (userId == Guid.Empty)
        {
            throw new UnauthorizedAccessException("Authenticated user context is required.");
        }

        if (courseId == Guid.Empty)
        {
            throw new ArgumentException("Valid CourseId is required.", nameof(courseId));
        }

        if (lessonId == Guid.Empty)
        {
            throw new ArgumentException("Valid LessonId is required.", nameof(lessonId));
        }
    }

    private static bool IsCoursePublished(Course course) =>
        !course.IsDeleted
        && course.IsPublished
        && string.Equals(course.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase);

    private static bool IsInstructorOrAdmin(User user, Course course) =>
        user.Role == UserRole.Admin
        || course.InstructorId == user.Id
        || (!string.IsNullOrWhiteSpace(user.Email)
            && course.Instructor != null
            && string.Equals(course.Instructor.Email, user.Email, StringComparison.OrdinalIgnoreCase));

    /// <summary>
    /// Retrieves personal learning analytics, total watch hours, and most watched course for a student.
    /// </summary>
    public async Task<StudentWatchStatsDto> GetStudentWatchStatsAsync(Guid userId)
    {
        var records = await _context.WatchTimeRecords
            .AsNoTracking()
            .Where(w => w.UserId == userId)
            .ToListAsync();

        var personalProgressSeconds = await _context.LessonProgresses
            .AsNoTracking()
            .Where(lp => lp.UserId == userId && lp.PersonalWatchedSeconds > 0 && lp.Lesson != null && lp.Lesson.Section != null)
            .Select(lp => new
            {
                CourseId = lp.Lesson!.Section!.CourseId,
                Seconds = lp.PersonalWatchedSeconds
            })
            .ToListAsync();

        var secondsByCourse = new Dictionary<Guid, int>();
        foreach (var r in records)
        {
            secondsByCourse[r.CourseId] = secondsByCourse.GetValueOrDefault(r.CourseId) + r.WatchedSeconds;
        }
        foreach (var p in personalProgressSeconds)
        {
            secondsByCourse[p.CourseId] = secondsByCourse.GetValueOrDefault(p.CourseId) + p.Seconds;
        }

        var totalSeconds = secondsByCourse.Values.Sum();
        var totalHours = Math.Round((double)totalSeconds / 3600.0, 1);

        var courseGroups = secondsByCourse
            .Select(kv => new
            {
                CourseId = kv.Key,
                Seconds = kv.Value
            })
            .OrderByDescending(x => x.Seconds)
            .ToList();

        var mostWatched = courseGroups.FirstOrDefault();
        string? mostWatchedTitle = null;
        int mostWatchedSeconds = mostWatched?.Seconds ?? 0;

        if (mostWatched != null)
        {
            var course = await _context.Courses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == mostWatched.CourseId);
            mostWatchedTitle = course?.Title;
        }

        var courseIds = courseGroups.Select(cg => cg.CourseId).ToList();
        var courses = await _context.Courses
            .AsNoTracking()
            .Include(c => c.Sections).ThenInclude(s => s.Lessons)
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id);

        var userCompletedLessonIds = await _context.LessonProgresses
            .AsNoTracking()
            .Where(lp => lp.UserId == userId && lp.IsCompleted)
            .Select(lp => lp.LessonId)
            .ToListAsync();

        var courseStats = courseGroups.Select(cg =>
        {
            courses.TryGetValue(cg.CourseId, out var c);
            var lessonIds = c?.Sections?.SelectMany(s => s.Lessons).Select(l => l.Id).ToList() ?? new List<Guid>();
            var totalLessons = lessonIds.Count;
            var completedCount = lessonIds.Count(id => userCompletedLessonIds.Contains(id));
            var percent = totalLessons > 0 ? (int)Math.Round((double)completedCount / totalLessons * 100.0) : 0;

            return new StudentCourseWatchStatDto
            {
                CourseId = cg.CourseId,
                CourseTitle = c?.Title ?? "Course",
                ThumbnailUrl = c?.ThumbnailUrl,
                WatchedSeconds = cg.Seconds,
                WatchedHours = Math.Round((double)cg.Seconds / 3600.0, 1),
                CompletedLessonsCount = completedCount,
                TotalLessonsCount = totalLessons,
                ProgressPercentage = percent
            };
        }).ToList();

        return new StudentWatchStatsDto
        {
            TotalWatchSeconds = totalSeconds,
            TotalWatchHours = totalHours,
            MostWatchedCourseTitle = mostWatchedTitle,
            MostWatchedCourseSeconds = mostWatchedSeconds,
            CourseStats = courseStats
        };
    }

    /// <summary>
    /// Returns watch-time records eligible for platform analytics and subscription pool payouts,
    /// excluding administrators and course authors watching their own courses.
    /// </summary>
    private async Task<List<WatchTimeRecord>> GetBillableWatchTimeRecordsAsync(
        DateTime? fromDate = null,
        DateTime? toDate = null)
    {
        var query = _context.WatchTimeRecords.AsNoTracking().AsQueryable();

        if (fromDate.HasValue)
            query = query.Where(w => w.CreatedAt >= fromDate.Value);

        if (toDate.HasValue)
            query = query.Where(w => w.CreatedAt <= toDate.Value);

        var records = await query.ToListAsync();
        if (records.Count == 0)
        {
            return records;
        }

        var adminUserIds = (await _context.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Admin)
            .Select(u => u.Id)
            .ToListAsync())
            .ToHashSet();

        var courseIds = records.Select(r => r.CourseId).Distinct().ToList();
        var courseInstructors = await _context.Courses
            .AsNoTracking()
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.InstructorId);

        return records
            .Where(r =>
                !adminUserIds.Contains(r.UserId)
                && (r.InstructorId == Guid.Empty || r.UserId != r.InstructorId)
                && (!courseInstructors.TryGetValue(r.CourseId, out var ownerId) || ownerId == Guid.Empty || r.UserId != ownerId))
            .ToList();
    }

    /// <summary>
    /// Computes platform-wide watch time telemetry, top watched courses, and proportional instructor payouts.
    /// </summary>
    public async Task<AdminWatchTimeAnalyticsDto> GetAdminWatchTimeAnalyticsAsync(
        DateTime? fromDate = null,
        DateTime? toDate = null,
        decimal? customPoolAmount = null)
    {
        var records = await GetBillableWatchTimeRecordsAsync(fromDate, toDate);

        var totalPlatformSeconds = records.Sum(r => r.WatchedSeconds);
        var totalPlatformHours = Math.Round((double)totalPlatformSeconds / 3600.0, 1);

        // Calculate subscription revenue pool
        decimal totalPool;
        if (customPoolAmount.HasValue)
        {
            totalPool = customPoolAmount.Value;
        }
        else
        {
            var poolSharePercent = 80m;
            if (_settingsService != null)
            {
                var settings = await _settingsService.GetSettingsAsync();
                poolSharePercent = settings.SubscriptionPoolShare;
            }
            else
            {
                var setting = await _context.SiteSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == "SiteSetting:SubscriptionPoolShare");
                if (setting != null && decimal.TryParse(setting.Value, out var val))
                    poolSharePercent = val;
            }

            var orderQuery = _context.Orders.AsNoTracking().Where(o => o.PaymentStatus == PaymentStatus.Paid);
            if (fromDate.HasValue)
                orderQuery = orderQuery.Where(o => o.CreatedAt >= fromDate.Value);
            if (toDate.HasValue)
                orderQuery = orderQuery.Where(o => o.CreatedAt <= toDate.Value);

            var subscriptionRevenue = await orderQuery
                .Where(o => o.OrderType == "Subscription")
                .SumAsync(o => (decimal?)o.Amount) ?? 0m;

            if (subscriptionRevenue == 0m)
            {
                subscriptionRevenue = await orderQuery
                    .SumAsync(o => (decimal?)o.Amount) ?? 0m;
            }

            totalPool = subscriptionRevenue * (poolSharePercent / 100m);
        }

        // Top courses by watch time
        var topCoursesGroup = records
            .GroupBy(r => r.CourseId)
            .Select(g => new
            {
                CourseId = g.Key,
                Seconds = g.Sum(x => x.WatchedSeconds),
                DistinctStudents = g.Select(x => x.UserId).Distinct().Count()
            })
            .OrderByDescending(x => x.Seconds)
            .Take(10)
            .ToList();

        var courseIds = topCoursesGroup.Select(x => x.CourseId).ToList();
        var coursesDict = await _context.Courses
            .AsNoTracking()
            .Include(c => c.Instructor)
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id);

        var topCourses = topCoursesGroup.Select(x =>
        {
            coursesDict.TryGetValue(x.CourseId, out var c);
            return new TopCourseWatchDto
            {
                CourseId = x.CourseId,
                Title = c?.Title ?? "Course",
                Instructor = c?.Instructor?.FullName ?? "Instructor",
                WatchHours = Math.Round((double)x.Seconds / 3600.0, 1),
                WatchedSeconds = x.Seconds,
                StudentsCount = x.DistinctStudents
            };
        }).ToList();

        // Instructor payout shares
        var instructorGroups = records
            .GroupBy(r => r.InstructorId)
            .Select(g => new
            {
                InstructorId = g.Key,
                Seconds = g.Sum(x => x.WatchedSeconds)
            })
            .OrderByDescending(x => x.Seconds)
            .ToList();

        var instructorIds = instructorGroups.Select(x => x.InstructorId).ToList();
        var instructorsDict = await _context.Users
            .AsNoTracking()
            .Where(u => instructorIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id);

        var instructorPayoutShares = instructorGroups.Select(g =>
        {
            instructorsDict.TryGetValue(g.InstructorId, out var inst);
            var watchHours = Math.Round((double)g.Seconds / 3600.0, 1);
            var percentageShare = totalPlatformSeconds > 0
                ? Math.Round((double)g.Seconds / totalPlatformSeconds * 100.0, 2)
                : 0;
            var estimatedPayout = totalPlatformSeconds > 0
                ? Math.Round((decimal)g.Seconds / totalPlatformSeconds * totalPool, 2)
                : 0m;

            return new InstructorPayoutShareDto
            {
                InstructorId = g.InstructorId,
                InstructorName = inst?.FullName ?? "Instructor",
                InstructorEmail = inst?.Email ?? string.Empty,
                WatchHours = watchHours,
                WatchedSeconds = g.Seconds,
                PercentageShare = percentageShare,
                EstimatedPayoutFromPool = estimatedPayout
            };
        }).ToList();

        return new AdminWatchTimeAnalyticsDto
        {
            TotalPlatformWatchSeconds = totalPlatformSeconds,
            TotalPlatformWatchHours = totalPlatformHours,
            SubscriptionPoolTotal = totalPool,
            TopCoursesByWatchTime = topCourses,
            InstructorPayoutShares = instructorPayoutShares
        };
    }

    /// <summary>
    /// Calculates an instructor's total watch hours, platform pool percentage share, and estimated subscription earnings.
    /// </summary>
    public async Task<InstructorWatchTimeEarningsDto> GetInstructorWatchTimeEarningsAsync(
        Guid instructorId,
        decimal? customPoolAmount = null)
    {
        var allRecords = await GetBillableWatchTimeRecordsAsync();
        var totalPlatformSeconds = allRecords.Sum(r => r.WatchedSeconds);

        var instructorRecords = allRecords.Where(r => r.InstructorId == instructorId).ToList();
        var instructorSeconds = instructorRecords.Sum(r => r.WatchedSeconds);
        var instructorHours = Math.Round((double)instructorSeconds / 3600.0, 1);

        decimal totalPool;
        if (customPoolAmount.HasValue)
        {
            totalPool = customPoolAmount.Value;
        }
        else
        {
            var poolSharePercent = 80m;
            if (_settingsService != null)
            {
                var settings = await _settingsService.GetSettingsAsync();
                poolSharePercent = settings.SubscriptionPoolShare;
            }
            else
            {
                var setting = await _context.SiteSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == "SiteSetting:SubscriptionPoolShare");
                if (setting != null && decimal.TryParse(setting.Value, out var val))
                    poolSharePercent = val;
            }

            var subscriptionRevenue = await _context.Orders
                .AsNoTracking()
                .Where(o => o.PaymentStatus == PaymentStatus.Paid && o.OrderType == "Subscription")
                .SumAsync(o => (decimal?)o.Amount) ?? 0m;

            if (subscriptionRevenue == 0m)
            {
                subscriptionRevenue = await _context.Orders
                    .AsNoTracking()
                    .Where(o => o.PaymentStatus == PaymentStatus.Paid)
                    .SumAsync(o => (decimal?)o.Amount) ?? 0m;
            }

            totalPool = subscriptionRevenue * (poolSharePercent / 100m);
        }

        var percentageShare = totalPlatformSeconds > 0
            ? Math.Round((double)instructorSeconds / totalPlatformSeconds * 100.0, 2)
            : 0;
        var estimatedEarnings = totalPlatformSeconds > 0
            ? Math.Round((decimal)instructorSeconds / totalPlatformSeconds * totalPool, 2)
            : 0m;

        // Course breakdown
        var courseGroups = instructorRecords
            .GroupBy(r => r.CourseId)
            .Select(g => new
            {
                CourseId = g.Key,
                Seconds = g.Sum(x => x.WatchedSeconds),
                DistinctStudents = g.Select(x => x.UserId).Distinct().Count()
            })
            .OrderByDescending(x => x.Seconds)
            .ToList();

        var courseIds = courseGroups.Select(x => x.CourseId).ToList();
        var coursesDict = await _context.Courses
            .AsNoTracking()
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id);

        var courseBreakdown = courseGroups.Select(g =>
        {
            coursesDict.TryGetValue(g.CourseId, out var c);
            var courseHours = Math.Round((double)g.Seconds / 3600.0, 1);
            var courseEarnings = totalPlatformSeconds > 0
                ? Math.Round((decimal)g.Seconds / totalPlatformSeconds * totalPool, 2)
                : 0m;

            return new InstructorCourseWatchBreakdownDto
            {
                CourseId = g.CourseId,
                CourseTitle = c?.Title ?? "Course",
                ThumbnailUrl = c?.ThumbnailUrl,
                WatchedSeconds = g.Seconds,
                WatchedHours = courseHours,
                StudentsCount = g.DistinctStudents,
                EstimatedEarnings = courseEarnings
            };
        }).ToList();

        return new InstructorWatchTimeEarningsDto
        {
            InstructorId = instructorId,
            TotalInstructorWatchHours = instructorHours,
            TotalInstructorWatchSeconds = instructorSeconds,
            PercentageOfPlatformPool = percentageShare,
            EstimatedSubscriptionEarnings = estimatedEarnings,
            PlatformPoolTotal = totalPool,
            CourseBreakdown = courseBreakdown
        };
    }
}
