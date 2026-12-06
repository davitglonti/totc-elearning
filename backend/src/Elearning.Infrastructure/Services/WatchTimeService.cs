using System.Globalization;
using System.Text.Json;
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
        //    record per-day watch activity for weekly goals for every authorized course viewer (including Admin/Instructor),
        //    while excluding Admin, course Author, and non-enrolled/unsubscribed Free Preview viewers from WatchTimeRecords & payout pools.
        var now = DateTime.UtcNow;
        var lastWatchedPositionSeconds = await UpsertLessonProgressPositionAsync(
            userId,
            lessonId,
            watchedSeconds,
            currentPositionSeconds,
            trackPersonalSeconds: isInstructorOrAdmin,
            now);

        if (hasAccess)
        {
            var offsetMinutes = NormalizeTimezoneOffset(user.TimezoneOffsetMinutes);
            var localDateKey = now.AddMinutes(offsetMinutes).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            await UpsertUserDailyWatchTimeAsync(userId, localDateKey, watchedSeconds, now);
        }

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

    private async Task UpsertUserDailyWatchTimeAsync(
        Guid userId,
        string dateKey,
        int watchedSeconds,
        DateTime now)
    {
        if (_context.Database.IsRelational())
        {
            var dailyQuery = _context.UserDailyWatchTimes
                .Where(d => d.UserId == userId && d.DateKey == dateKey);

            var updatedRows = await dailyQuery.ExecuteUpdateAsync(s => s
                .SetProperty(d => d.WatchedSeconds, d => d.WatchedSeconds + watchedSeconds)
                .SetProperty(d => d.UpdatedAt, (DateTime?)now));

            if (updatedRows == 0)
            {
                _context.UserDailyWatchTimes.Add(new UserDailyWatchTime
                {
                    UserId = userId,
                    DateKey = dateKey,
                    WatchedSeconds = watchedSeconds,
                    CreatedAt = now
                });
            }
            return;
        }

        var existingDaily = await _context.UserDailyWatchTimes
            .FirstOrDefaultAsync(d => d.UserId == userId && d.DateKey == dateKey);

        if (existingDaily != null)
        {
            existingDaily.WatchedSeconds += watchedSeconds;
            existingDaily.UpdatedAt = now;
        }
        else
        {
            _context.UserDailyWatchTimes.Add(new UserDailyWatchTime
            {
                UserId = userId,
                DateKey = dateKey,
                WatchedSeconds = watchedSeconds,
                CreatedAt = now
            });
        }
    }

    private static int NormalizeTimezoneOffset(int offsetMinutes) =>
        Math.Clamp(offsetMinutes, -720, 840);

    private static DateTime EnsureUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

    private static readonly string[] GeorgianDayLabels =
    {
        "ორშ", "სამ", "ოთხ", "ხუთ", "პარ", "შაბ", "კვი"
    };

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

        var userLessonProgresses = await _context.LessonProgresses
            .AsNoTracking()
            .Where(lp => lp.UserId == userId && lp.Lesson != null && lp.Lesson.Section != null)
            .Select(lp => new
            {
                CourseId = lp.Lesson!.Section!.CourseId,
                lp.LessonId,
                lp.IsCompleted,
                lp.LastWatchedPositionSeconds,
                lp.PersonalWatchedSeconds,
                ActivityAt = lp.UpdatedAt ?? lp.CreatedAt
            })
            .ToListAsync();

        var secondsByCourse = new Dictionary<Guid, int>();
        foreach (var r in records)
        {
            secondsByCourse[r.CourseId] = secondsByCourse.GetValueOrDefault(r.CourseId) + r.WatchedSeconds;
        }
        foreach (var p in userLessonProgresses)
        {
            if (p.PersonalWatchedSeconds > 0)
            {
                secondsByCourse[p.CourseId] = secondsByCourse.GetValueOrDefault(p.CourseId) + p.PersonalWatchedSeconds;
            }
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
            .Include(c => c.Instructor)
            .Include(c => c.Sections).ThenInclude(s => s.Lessons)
            .Where(c => courseIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id);

        var userCompletedLessonIds = userLessonProgresses
            .Where(lp => lp.IsCompleted)
            .Select(lp => lp.LessonId)
            .ToHashSet();

        var progressByLessonId = userLessonProgresses
            .GroupBy(lp => lp.LessonId)
            .ToDictionary(
                g => g.Key,
                g => g.OrderByDescending(x => x.ActivityAt).First());

        var latestRecordByCourse = records
            .GroupBy(r => r.CourseId)
            .ToDictionary(
                g => g.Key,
                g => g.OrderByDescending(r => r.CreatedAt).First());

        var latestProgressByCourse = userLessonProgresses
            .GroupBy(lp => lp.CourseId)
            .ToDictionary(
                g => g.Key,
                g => g.OrderByDescending(lp => lp.ActivityAt).First());

        var courseStats = courseGroups.Select(cg =>
        {
            courses.TryGetValue(cg.CourseId, out var c);
            var orderedLessons = c?.Sections?
                .OrderBy(s => s.OrderIndex)
                .SelectMany(s => s.Lessons.OrderBy(l => l.OrderIndex))
                .ToList() ?? new List<Elearning.Domain.Entities.Lesson>();
            var lessonsById = orderedLessons.ToDictionary(l => l.Id);
            var totalLessons = orderedLessons.Count;
            var completedCount = orderedLessons.Count(l => userCompletedLessonIds.Contains(l.Id));
            var percent = totalLessons > 0 ? (int)Math.Round((double)completedCount / totalLessons * 100.0) : 0;

            latestRecordByCourse.TryGetValue(cg.CourseId, out var latestRec);
            latestProgressByCourse.TryGetValue(cg.CourseId, out var latestProg);

            Elearning.Domain.Entities.Lesson? resumeLesson = null;
            if (latestRec != null && lessonsById.TryGetValue(latestRec.LessonId, out var recLesson))
            {
                resumeLesson = recLesson;
            }
            if (latestProg != null && lessonsById.TryGetValue(latestProg.LessonId, out var progLesson))
            {
                if (resumeLesson == null || latestRec == null || (latestProg.ActivityAt >= latestRec.CreatedAt && latestProg.LastWatchedPositionSeconds > 0))
                {
                    resumeLesson = progLesson;
                }
            }
            resumeLesson ??= orderedLessons.FirstOrDefault(l => !userCompletedLessonIds.Contains(l.Id))
                ?? orderedLessons.FirstOrDefault();

            var lastWatchedPositionSeconds = 0;
            if (resumeLesson != null && progressByLessonId.TryGetValue(resumeLesson.Id, out var resumeProg))
            {
                lastWatchedPositionSeconds = resumeProg.LastWatchedPositionSeconds;
            }

            var lastWatchedAt = latestRec != null && latestProg != null
                ? (latestRec.CreatedAt >= latestProg.ActivityAt ? latestRec.CreatedAt : latestProg.ActivityAt)
                : (latestRec?.CreatedAt ?? latestProg?.ActivityAt);

            return new StudentCourseWatchStatDto
            {
                CourseId = cg.CourseId,
                CourseTitle = c?.Title ?? "Course",
                ThumbnailUrl = c?.ThumbnailUrl,
                InstructorName = c?.Instructor?.FullName ?? string.Empty,
                WatchedSeconds = cg.Seconds,
                WatchedHours = Math.Round((double)cg.Seconds / 3600.0, 1),
                CompletedLessonsCount = completedCount,
                TotalLessonsCount = totalLessons,
                ProgressPercentage = percent,
                LastWatchedLessonId = resumeLesson?.Id,
                LastWatchedLessonTitle = resumeLesson?.Title,
                LastWatchedPositionSeconds = lastWatchedPositionSeconds,
                LastWatchedLessonDurationMinutes = resumeLesson?.DurationMinutes ?? 0,
                LastWatchedVideoUrl = resumeLesson?.VideoUrl,
                LastWatchedAt = lastWatchedAt
            };
        }).ToList();

        // Compute accurate day-by-day breakdown for the CURRENT week (Mon–Sun) in the user's timezone.
        // Never leak cumulative all-time PersonalWatchedSeconds or prior weeks' records into this week's chart.
        var userPrefs = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.WeeklyGoalMinutes, u.TimezoneOffsetMinutes })
            .FirstOrDefaultAsync();

        var weeklyGoalMinutes = userPrefs != null && userPrefs.WeeklyGoalMinutes >= 30
            ? userPrefs.WeeklyGoalMinutes
            : 300;
        var offsetMinutes = userPrefs != null
            ? NormalizeTimezoneOffset(userPrefs.TimezoneOffsetMinutes)
            : 240;

        var localNow = DateTime.UtcNow.AddMinutes(offsetMinutes);
        var localToday = localNow.Date;
        var daysSinceMonday = ((int)localToday.DayOfWeek + 6) % 7;
        var weekStartLocal = localToday.AddDays(-daysSinceMonday);
        var weekEndLocalExclusive = weekStartLocal.AddDays(7);
        var weekStartUtc = DateTime.SpecifyKind(weekStartLocal.AddMinutes(-offsetMinutes), DateTimeKind.Utc);
        var weekEndUtc = DateTime.SpecifyKind(weekEndLocalExclusive.AddMinutes(-offsetMinutes), DateTimeKind.Utc);

        var weekDateKeys = Enumerable.Range(0, 7)
            .Select(i => weekStartLocal.AddDays(i).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            .ToList();

        var dailyLogMap = await _context.UserDailyWatchTimes
            .AsNoTracking()
            .Where(d => d.UserId == userId && weekDateKeys.Contains(d.DateKey))
            .ToDictionaryAsync(d => d.DateKey, d => d.WatchedSeconds);

        // Also map current-week WatchTimeRecords by local date so historical student watch records
        // from earlier days of the current week appear accurately by day without double-counting.
        var recordDayMap = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var r in records)
        {
            var createdUtc = EnsureUtc(r.CreatedAt);
            if (createdUtc >= weekStartUtc && createdUtc < weekEndUtc)
            {
                var key = createdUtc.AddMinutes(offsetMinutes).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                recordDayMap[key] = recordDayMap.GetValueOrDefault(key) + r.WatchedSeconds;
            }
        }

        var weeklyBreakdown = new List<DailyWatchStatDto>(7);
        for (int i = 0; i < 7; i++)
        {
            var dayDate = weekStartLocal.AddDays(i);
            var key = weekDateKeys[i];
            var fromDailyLog = dailyLogMap.GetValueOrDefault(key);
            var fromRecords = recordDayMap.GetValueOrDefault(key);
            var daySeconds = Math.Max(fromDailyLog, fromRecords);

            weeklyBreakdown.Add(new DailyWatchStatDto
            {
                Date = key,
                DayOfWeekIndex = i,
                DayLabel = GeorgianDayLabels[i],
                WatchedSeconds = daySeconds,
                WatchedMinutes = Math.Round(daySeconds / 60.0, 1),
                IsToday = dayDate == localToday
            });
        }

        var weeklyWatchSeconds = weeklyBreakdown.Sum(d => d.WatchedSeconds);
        var weeklyWatchHours = Math.Round(weeklyWatchSeconds / 3600.0, 2);
        var weeklyGoalSeconds = weeklyGoalMinutes * 60;
        var weeklyProgressPercent = weeklyGoalSeconds > 0
            ? Math.Min(100, (int)Math.Round((double)weeklyWatchSeconds / weeklyGoalSeconds * 100.0))
            : 0;
        var weeklyRemainingSeconds = Math.Max(0, weeklyGoalSeconds - weeklyWatchSeconds);

        // Compute daily study streak (consecutive calendar days with validated watch time or completed lessons/quizzes)
        var allDailyLogs = await _context.UserDailyWatchTimes
            .AsNoTracking()
            .Where(d => d.UserId == userId && d.WatchedSeconds > 0)
            .Select(d => d.DateKey)
            .ToListAsync();

        var studyDates = new SortedSet<DateTime>();
        foreach (var dateKey in allDailyLogs)
        {
            if (DateTime.TryParseExact(dateKey, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedDate))
            {
                studyDates.Add(parsedDate.Date);
            }
        }
        foreach (var r in records.Where(r => r.WatchedSeconds > 0))
        {
            studyDates.Add(EnsureUtc(r.CreatedAt).AddMinutes(offsetMinutes).Date);
        }

        var passedQuizzesCount = await _context.QuizAttempts
            .AsNoTracking()
            .Where(qa => qa.UserId == userId && qa.Passed)
            .Select(qa => qa.QuizId)
            .Distinct()
            .CountAsync();

        var certificatesCount = await _context.Certificates
            .AsNoTracking()
            .CountAsync(cert => cert.UserId == userId);

        var lessonNotesCount = await _context.LessonNotes
            .AsNoTracking()
            .CountAsync(note => note.UserId == userId);

        var flashcardReviewsCount = await _context.StudentFlashcards
            .AsNoTracking()
            .CountAsync(fc => fc.UserId == userId && (fc.Repetitions > 0 || fc.LastReviewedAt != null));

        var lessonRatingsCount = await _context.LessonRatings
            .AsNoTracking()
            .CountAsync(lr => lr.UserId == userId);

        var aiRequestsCount = await _context.AiUsageLogs
            .AsNoTracking()
            .CountAsync(al => al.UserId == userId);

        var completedCoursesCount = courseStats.Count(cs => cs.TotalLessonsCount > 0 && cs.CompletedLessonsCount >= cs.TotalLessonsCount);

        var achievementRewardsJson = await _context.SiteSettings
            .AsNoTracking()
            .Where(s => s.Key == "SiteSetting:AchievementRewards")
            .Select(s => s.Value)
            .FirstOrDefaultAsync();

        var studiedToday = studyDates.Contains(localToday);
        var currentStreakDays = 0;
        var streakAnchor = studiedToday
            ? localToday
            : (studyDates.Contains(localToday.AddDays(-1)) ? localToday.AddDays(-1) : (DateTime?)null);

        if (streakAnchor.HasValue)
        {
            var cursor = streakAnchor.Value;
            while (studyDates.Contains(cursor))
            {
                currentStreakDays++;
                cursor = cursor.AddDays(-1);
            }
        }

        var longestStreakDays = 0;
        var runningStreak = 0;
        DateTime? prevDate = null;
        foreach (var d in studyDates)
        {
            runningStreak = prevDate.HasValue && (d - prevDate.Value).Days == 1
                ? runningStreak + 1
                : 1;
            if (runningStreak > longestStreakDays)
            {
                longestStreakDays = runningStreak;
            }
            prevDate = d;
        }

        var totalCompletedLessonsCount = userCompletedLessonIds.Count;
        var bestStreakMetric = Math.Max(currentStreakDays, longestStreakDays);
        var watchedCoursesCount = courseGroups.Count;
        var totalWatchMinutes = totalSeconds / 60;
        var activeStudyDaysTotal = studyDates.Count;

        static StudentAchievementBadgeDto BuildAchievement(
            string key,
            string title,
            string description,
            string category,
            int xpReward,
            string actionKey,
            string actionLabel,
            int current,
            int target,
            bool levelUnlocked = true)
        {
            var safeTarget = Math.Max(1, target);
            var clamped = Math.Min(safeTarget, Math.Max(0, current));
            var unlocked = levelUnlocked && current >= safeTarget;
            return new StudentAchievementBadgeDto
            {
                Key = key,
                Title = title,
                Description = description,
                Category = category,
                XpReward = xpReward,
                ActionKey = actionKey,
                ActionLabel = actionLabel,
                Unlocked = unlocked,
                ProgressCurrent = levelUnlocked ? (unlocked ? safeTarget : clamped) : 0,
                ProgressTarget = safeTarget,
                ProgressPercent = levelUnlocked
                    ? (unlocked ? 100 : (int)Math.Round((double)clamped / safeTarget * 100.0))
                    : 0
            };
        }

        // Parse Admin-configurable rewards per level (defaulting to open/pending until configured)
        var rewardConfigMap = new Dictionary<int, (bool Enabled, string Type, string Title, string Description, int Value)>();
        if (!string.IsNullOrWhiteSpace(achievementRewardsJson))
        {
            try
            {
                using var doc = JsonDocument.Parse(achievementRewardsJson);
                if (doc.RootElement.ValueKind == JsonValueKind.Array)
                {
                    foreach (var el in doc.RootElement.EnumerateArray())
                    {
                        var lvlNum = el.TryGetProperty("levelNumber", out var ln) && ln.TryGetInt32(out var lni) ? lni : 0;
                        if (lvlNum <= 0) continue;
                        var enabled = el.TryGetProperty("rewardEnabled", out var re) && re.ValueKind == JsonValueKind.True;
                        var rType = el.TryGetProperty("rewardType", out var rt) ? (rt.GetString() ?? "open") : "open";
                        var rTitle = el.TryGetProperty("rewardTitle", out var rti) ? (rti.GetString() ?? string.Empty) : string.Empty;
                        var rDesc = el.TryGetProperty("rewardDescription", out var rde) ? (rde.GetString() ?? string.Empty) : string.Empty;
                        var rVal = el.TryGetProperty("rewardValue", out var rva) && rva.TryGetInt32(out var rvai) ? rvai : 0;
                        rewardConfigMap[lvlNum] = (enabled, rType, rTitle, rDesc, rVal);
                    }
                }
            }
            catch
            {
                // Ignore malformed JSON and fall back to default open rewards
            }
        }

        var levelDefs = new (int LevelNumber, string Title, string Subtitle, Func<bool, List<StudentAchievementBadgeDto>> BuildQuests)[]
        {
            (1, "დამწყები მკვლევარი", "10 საბაზისო დავალება პლატფორმაზე პირველი ნაბიჯებისთვის", (isUnlocked) => new List<StudentAchievementBadgeDto>
            {
                BuildAchievement("l1_watch_5m", "პირველი 5 წუთი", "უყურეთ ვიდეო-ლექციებს მინიმუმ 5 წუთი", "onboarding", 25, "continue-course", "ლექციის გახსნა", totalWatchMinutes, 5, isUnlocked),
                BuildAchievement("l1_watch_15m", "15 წუთი სწავლაში", "დააგროვეთ 15 წუთი სასწავლო დრო", "onboarding", 35, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 15, isUnlocked),
                BuildAchievement("l1_watch_30m", "ნახევარი საათი", "დააგროვეთ 30 წუთი სასწავლო დრო", "onboarding", 45, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 30, isUnlocked),
                BuildAchievement("l1_lesson_1", "პირველი ლექცია", "დაასრულეთ პირველი ლექცია", "mastery", 40, "continue-course", "ლექციის დასრულება", totalCompletedLessonsCount, 1, isUnlocked),
                BuildAchievement("l1_lesson_2", "2 ლექცია", "წარმატებით დაასრულეთ 2 ლექცია", "mastery", 50, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 2, isUnlocked),
                BuildAchievement("l1_course_1", "პირველი კურსი", "დაიწყეთ სწავლა მინიმუმ 1 კურსში", "onboarding", 30, "courses", "კურსების ნახვა", watchedCoursesCount, 1, isUnlocked),
                BuildAchievement("l1_days_2", "2 აქტიური დღე", "ისწავლეთ სულ მცირე 2 სხვადასხვა დღეს", "streak", 40, "continue-course", "სწავლა დღეს", activeStudyDaysTotal, 2, isUnlocked),
                BuildAchievement("l1_note_1", "პირველი ჩანიშვნა", "შეინახეთ 1 სასწავლო ჩანიშვნა ლექციაში", "mastery", 35, "continue-course", "ჩანიშვნის დამატება", lessonNotesCount, 1, isUnlocked),
                BuildAchievement("l1_quiz_1", "პირველი ქვიზი", "წარმატებით ჩააბარეთ 1 ქვიზი", "mastery", 50, "continue-course", "ქვიზზე გადასვლა", passedQuizzesCount, 1, isUnlocked),
                BuildAchievement("l1_rate_1", "პირველი შეფასება", "შეაფასეთ 1 ლექცია ვარსკვლავებით", "onboarding", 30, "continue-course", "ლექციის შეფასება", lessonRatingsCount, 1, isUnlocked),
            }),
            (2, "აქტიური სტუდენტი", "12 დავალება სწავლის რიტმისა და პრაქტიკის გასაძლიერებლად", (isUnlocked) => new List<StudentAchievementBadgeDto>
            {
                BuildAchievement("l2_watch_60m", "1 საათი ცოდნაში", "დააგროვეთ 60 წუთი ვიდეო-ლექციებში", "mastery", 60, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 60, isUnlocked),
                BuildAchievement("l2_watch_120m", "2 საათი ცოდნაში", "დააგროვეთ 120 წუთი სწავლაში", "mastery", 80, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 120, isUnlocked),
                BuildAchievement("l2_lesson_4", "4 ლექციის ეტაპი", "დაასრულეთ 4 ლექცია", "mastery", 60, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 4, isUnlocked),
                BuildAchievement("l2_lesson_6", "6 ლექციის ეტაპი", "დაასრულეთ 6 ლექცია", "mastery", 75, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 6, isUnlocked),
                BuildAchievement("l2_course_2", "2 კურსის მკვლევარი", "ისწავლეთ 2 განსხვავებულ კურსში", "onboarding", 60, "courses", "კურსების ნახვა", watchedCoursesCount, 2, isUnlocked),
                BuildAchievement("l2_streak_3", "3-დღიანი სტრიქი", "ისწავლეთ ზედიზედ 3 დღე", "streak", 80, "continue-course", "რიტმის შენარჩუნება", bestStreakMetric, 3, isUnlocked),
                BuildAchievement("l2_days_4", "4 აქტიური დღე", "დააგროვეთ სულ 4 აქტიური სასწავლო დღე", "streak", 60, "continue-course", "სწავლა დღეს", activeStudyDaysTotal, 4, isUnlocked),
                BuildAchievement("l2_note_3", "3 კონსპექტი", "შეინახეთ მინიმუმ 3 სასწავლო ჩანიშვნა", "mastery", 65, "continue-course", "ჩანიშვნის დამატება", lessonNotesCount, 3, isUnlocked),
                BuildAchievement("l2_quiz_2", "2 ჩაბარებული ქვიზი", "წარმატებით ჩააბარეთ 2 განსხვავებული ქვიზი", "mastery", 75, "continue-course", "ქვიზზე გადასვლა", passedQuizzesCount, 2, isUnlocked),
                BuildAchievement("l2_flash_3", "3 ფლეშბარათი", "გადაიმეორეთ მინიმუმ 3 AI ფლეშბარათი", "mastery", 60, "continue-course", "ფლეშბარათები", flashcardReviewsCount, 3, isUnlocked),
                BuildAchievement("l2_rate_2", "აქტიური შემფასებელი", "შეაფასეთ 2 ლექცია", "onboarding", 45, "continue-course", "ლექციის შეფასება", lessonRatingsCount, 2, isUnlocked),
                BuildAchievement("l2_week_50", "კვირის ნახევარი", "შეასრულეთ კვირის მიზნის მინიმუმ 50%", "goal", 70, "settings-goal", "მიზნის ნახვა", weeklyProgressPercent, 50, isUnlocked),
            }),
            (3, "პრაქტიკოსი", "12 დავალება სიღრმისეული ცოდნისა და სტაბილური პროგრესისთვის", (isUnlocked) => new List<StudentAchievementBadgeDto>
            {
                BuildAchievement("l3_watch_240m", "4 საათი პრაქტიკაში", "დააგროვეთ 4 საათი (240 წთ) სწავლა", "mastery", 90, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 240, isUnlocked),
                BuildAchievement("l3_watch_360m", "6 საათი პრაქტიკაში", "დააგროვეთ 6 საათი (360 წთ) სწავლა", "mastery", 110, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 360, isUnlocked),
                BuildAchievement("l3_lesson_10", "10 ლექციის ეტაპი", "დაასრულეთ 10 ლექცია", "mastery", 100, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 10, isUnlocked),
                BuildAchievement("l3_lesson_14", "14 ლექციის ეტაპი", "დაასრულეთ 14 ლექცია", "mastery", 115, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 14, isUnlocked),
                BuildAchievement("l3_course_3", "3 კურსის ოსტატი", "ისწავლეთ 3 განსხვავებულ კურსში", "onboarding", 90, "courses", "კურსების ნახვა", watchedCoursesCount, 3, isUnlocked),
                BuildAchievement("l3_streak_5", "5-დღიანი სტრიქი", "ისწავლეთ ზედიზედ 5 დღე", "streak", 120, "continue-course", "რიტმის შენარჩუნება", bestStreakMetric, 5, isUnlocked),
                BuildAchievement("l3_days_7", "7 აქტიური დღე", "დააგროვეთ სულ 7 აქტიური დღე", "streak", 90, "continue-course", "სწავლა დღეს", activeStudyDaysTotal, 7, isUnlocked),
                BuildAchievement("l3_note_5", "5 კონსპექტი", "შეინახეთ 5 ჩანიშვნა ლექციებში", "mastery", 85, "continue-course", "ჩანიშვნის დამატება", lessonNotesCount, 5, isUnlocked),
                BuildAchievement("l3_quiz_4", "4 ჩაბარებული ქვიზი", "ჩააბარეთ 4 განსხვავებული ქვიზი", "mastery", 110, "continue-course", "ქვიზზე გადასვლა", passedQuizzesCount, 4, isUnlocked),
                BuildAchievement("l3_flash_8", "8 ფლეშბარათი", "გადაიმეორეთ 8 AI ფლეშბარათი", "mastery", 90, "continue-course", "ფლეშბარათები", flashcardReviewsCount, 8, isUnlocked),
                BuildAchievement("l3_rate_4", "4 ლექციის შეფასება", "დატოვეთ შეფასება 4 ლექციაზე", "onboarding", 70, "continue-course", "ლექციის შეფასება", lessonRatingsCount, 4, isUnlocked),
                BuildAchievement("l3_week_100", "კვირის მიზანი 100%", "შეასრულეთ მიმდინარე კვირის მიზანი სრულად", "goal", 120, "settings-goal", "მიზნის ნახვა", weeklyProgressPercent, 100, isUnlocked),
            }),
            (4, "პროფესიონალი", "14 დავალება სრული კურსის დახურვისა და სერტიფიცირებისთვის", (isUnlocked) => new List<StudentAchievementBadgeDto>
            {
                BuildAchievement("l4_watch_600m", "10 საათი ცოდნაში", "დააგროვეთ 10 საათი (600 წთ) სწავლა", "mastery", 140, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 600, isUnlocked),
                BuildAchievement("l4_watch_720m", "12 საათი ცოდნაში", "დააგროვეთ 12 საათი (720 წთ) სწავლა", "mastery", 160, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 720, isUnlocked),
                BuildAchievement("l4_lesson_18", "18 ლექციის ეტაპი", "დაასრულეთ 18 ლექცია", "mastery", 130, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 18, isUnlocked),
                BuildAchievement("l4_lesson_22", "22 ლექციის ეტაპი", "დაასრულეთ 22 ლექცია", "mastery", 150, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 22, isUnlocked),
                BuildAchievement("l4_course_done_1", "დასრულებული კურსი", "დახურეთ მინიმუმ 1 კურსი 100%-ით", "certificate", 180, "continue-course", "კურსის დასრულება", completedCoursesCount, 1, isUnlocked),
                BuildAchievement("l4_cert_1", "პირველი სერტიფიკატი", "მოიპოვეთ 1 ოფიციალური სერტიფიკატი", "certificate", 200, "certificates", "სერტიფიკატები", certificatesCount, 1, isUnlocked),
                BuildAchievement("l4_course_4", "4 კურსის გამოცდილება", "ისწავლეთ 4 განსხვავებულ კურსში", "onboarding", 120, "courses", "კურსების ნახვა", watchedCoursesCount, 4, isUnlocked),
                BuildAchievement("l4_streak_7", "7-დღიანი სტრიქი", "შეინარჩუნეთ სტრიქი 7 დღე ზედიზედ", "streak", 160, "continue-course", "რიტმის შენარჩუნება", bestStreakMetric, 7, isUnlocked),
                BuildAchievement("l4_days_12", "12 აქტიური დღე", "დააგროვეთ სულ 12 აქტიური დღე", "streak", 130, "continue-course", "სწავლა დღეს", activeStudyDaysTotal, 12, isUnlocked),
                BuildAchievement("l4_note_10", "10 კონსპექტი", "შეინახეთ 10 სასწავლო ჩანიშვნა", "mastery", 120, "continue-course", "ჩანიშვნის დამატება", lessonNotesCount, 10, isUnlocked),
                BuildAchievement("l4_quiz_7", "7 ჩაბარებული ქვიზი", "წარმატებით ჩააბარეთ 7 ქვიზი", "mastery", 150, "continue-course", "ქვიზზე გადასვლა", passedQuizzesCount, 7, isUnlocked),
                BuildAchievement("l4_flash_15", "15 ფლეშბარათი", "გადაიმეორეთ 15 AI ფლეშბარათი", "mastery", 130, "continue-course", "ფლეშბარათები", flashcardReviewsCount, 15, isUnlocked),
                BuildAchievement("l4_rate_6", "6 ლექციის შეფასება", "შეაფასეთ 6 ლექცია", "onboarding", 100, "continue-course", "ლექციის შეფასება", lessonRatingsCount, 6, isUnlocked),
                BuildAchievement("l4_ai_10", "AI პრაქტიკოსი", "გამოიყენეთ AI ასისტენტი 10-ჯერ", "mastery", 120, "continue-course", "AI სტუდია", aiRequestsCount, 10, isUnlocked),
            }),
            (5, "TOTC ექსპერტი", "15 ელიტური დავალება მაქსიმალური ოსტატობისა და სერტიფიცირებისთვის", (isUnlocked) => new List<StudentAchievementBadgeDto>
            {
                BuildAchievement("l5_watch_1080m", "18 საათი ცოდნაში", "დააგროვეთ 18 საათი (1080 წთ) სწავლა", "mastery", 200, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 1080, isUnlocked),
                BuildAchievement("l5_watch_1500m", "25 საათი ცოდნაში", "დააგროვეთ 25 საათი (1500 წთ) სწავლა", "mastery", 250, "continue-course", "ყურების გაგრძელება", totalWatchMinutes, 1500, isUnlocked),
                BuildAchievement("l5_lesson_30", "30 ლექციის ეტაპი", "დაასრულეთ 30 ლექცია", "mastery", 180, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 30, isUnlocked),
                BuildAchievement("l5_lesson_40", "40 ლექციის ეტაპი", "დაასრულეთ 40 ლექცია", "mastery", 220, "continue-course", "შემდეგი ლექცია", totalCompletedLessonsCount, 40, isUnlocked),
                BuildAchievement("l5_course_done_2", "2 სრული კურსი", "დაასრულეთ მინიმუმ 2 კურსი 100%-ით", "certificate", 250, "continue-course", "კურსის დასრულება", completedCoursesCount, 2, isUnlocked),
                BuildAchievement("l5_cert_2", "ორმაგი სერტიფიკატი", "მოიპოვეთ 2 ოფიციალური სერტიფიკატი", "certificate", 300, "certificates", "სერტიფიკატები", certificatesCount, 2, isUnlocked),
                BuildAchievement("l5_course_5", "5 კურსის ოსტატი", "ისწავლეთ 5 განსხვავებულ კურსში", "onboarding", 180, "courses", "კურსების ნახვა", watchedCoursesCount, 5, isUnlocked),
                BuildAchievement("l5_streak_14", "14-დღიანი სტრიქი", "შეინარჩუნეთ სტრიქი 14 დღე ზედიზედ", "streak", 260, "continue-course", "რიტმის შენარჩუნება", bestStreakMetric, 14, isUnlocked),
                BuildAchievement("l5_days_20", "20 აქტიური დღე", "დააგროვეთ სულ 20 აქტიური დღე", "streak", 200, "continue-course", "სწავლა დღეს", activeStudyDaysTotal, 20, isUnlocked),
                BuildAchievement("l5_note_15", "15 კონსპექტი", "შეინახეთ 15 სასწავლო ჩანიშვნა", "mastery", 180, "continue-course", "ჩანიშვნის დამატება", lessonNotesCount, 15, isUnlocked),
                BuildAchievement("l5_quiz_12", "12 ჩაბარებული ქვიზი", "ჩააბარეთ 12 განსხვავებული ქვიზი", "mastery", 220, "continue-course", "ქვიზზე გადასვლა", passedQuizzesCount, 12, isUnlocked),
                BuildAchievement("l5_flash_25", "25 ფლეშბარათი", "გადაიმეორეთ 25 AI ფლეშბარათი", "mastery", 190, "continue-course", "ფლეშბარათები", flashcardReviewsCount, 25, isUnlocked),
                BuildAchievement("l5_rate_10", "10 ლექციის შეფასება", "შეაფასეთ 10 ლექცია", "onboarding", 150, "continue-course", "ლექციის შეფასება", lessonRatingsCount, 10, isUnlocked),
                BuildAchievement("l5_ai_25", "AI მენტორის ოსტატი", "გამოიყენეთ AI ასისტენტი 25-ჯერ", "mastery", 190, "continue-course", "AI სტუდია", aiRequestsCount, 25, isUnlocked),
                BuildAchievement("l5_week_100", "უწყვეტი კვირა", "შეასრულეთ კვირის მიზანი 100%-ით", "goal", 200, "settings-goal", "მიზნის ნახვა", weeklyProgressPercent, 100, isUnlocked),
            }),
        };

        var levels = new List<AchievementLevelDto>(levelDefs.Length);
        var previousLevelCompleted = true; // Level 1 always starts unlocked
        var bonusAiDailyLimit = 0;

        foreach (var def in levelDefs)
        {
            var isUnlocked = previousLevelCompleted;
            var quests = def.BuildQuests(isUnlocked);
            var completedQuests = quests.Count(q => q.Unlocked);
            var totalQuests = quests.Count;
            var isCompleted = isUnlocked && totalQuests > 0 && completedQuests >= totalQuests;
            var progressPct = isUnlocked && totalQuests > 0
                ? (int)Math.Round((double)completedQuests / totalQuests * 100.0)
                : 0;

            var hasRewardCfg = rewardConfigMap.TryGetValue(def.LevelNumber, out var rc);
            var rewardEnabled = hasRewardCfg && rc.Enabled;
            var rewardType = hasRewardCfg && !string.IsNullOrWhiteSpace(rc.Type) ? rc.Type : "open";
            var rewardTitle = hasRewardCfg && !string.IsNullOrWhiteSpace(rc.Title)
                ? rc.Title
                : "ჯილდო მალე დაემატება";
            var rewardDesc = hasRewardCfg && !string.IsNullOrWhiteSpace(rc.Description)
                ? rc.Description
                : "დონის დახურვის ჯილდო ადმინისტრატორის მიერ იქნება დანიშნული";
            var rewardVal = hasRewardCfg ? rc.Value : 0;

            if (isCompleted && rewardEnabled && string.Equals(rewardType, "ai_limit", StringComparison.OrdinalIgnoreCase) && rewardVal > 0)
            {
                bonusAiDailyLimit += rewardVal;
            }

            levels.Add(new AchievementLevelDto
            {
                LevelNumber = def.LevelNumber,
                Title = def.Title,
                Subtitle = def.Subtitle,
                IsUnlocked = isUnlocked,
                IsCompleted = isCompleted,
                CompletedQuestsCount = completedQuests,
                TotalQuestsCount = totalQuests,
                ProgressPercent = progressPct,
                RewardEnabled = rewardEnabled,
                RewardType = rewardType,
                RewardTitle = rewardTitle,
                RewardDescription = rewardDesc,
                RewardValue = rewardVal,
                Quests = quests
            });

            previousLevelCompleted = isCompleted;
        }

        // Current active level starts at Level 1 and only advances sequentially when prior level's quests are completed
        var currentLevel = levels.LastOrDefault(l => l.IsUnlocked) ?? levels[0];
        var achievements = currentLevel.Quests;

        var totalXp = levels
            .SelectMany(l => l.Quests)
            .Where(q => q.Unlocked)
            .Sum(q => q.XpReward);
        var nextLevelMinXp = levels
            .Where(l => l.LevelNumber > currentLevel.LevelNumber)
            .Select(l => l.Quests.Sum(q => q.XpReward))
            .FirstOrDefault();

        return new StudentWatchStatsDto
        {
            TotalWatchSeconds = totalSeconds,
            TotalWatchHours = totalHours,
            MostWatchedCourseTitle = mostWatchedTitle,
            MostWatchedCourseSeconds = mostWatchedSeconds,
            CourseStats = courseStats,
            WeeklyGoalMinutes = weeklyGoalMinutes,
            WeeklyWatchSeconds = weeklyWatchSeconds,
            WeeklyWatchHours = weeklyWatchHours,
            WeeklyProgressPercent = weeklyProgressPercent,
            WeeklyRemainingSeconds = weeklyRemainingSeconds,
            WeekStartDate = weekDateKeys[0],
            WeekEndDate = weekDateKeys[6],
            WeeklyBreakdown = weeklyBreakdown,
            CurrentStreakDays = currentStreakDays,
            LongestStreakDays = longestStreakDays,
            StudiedToday = studiedToday,
            ActiveStudyDaysCount = studyDates.Count,
            TotalXp = totalXp,
            LevelNumber = currentLevel.LevelNumber,
            LevelTitle = currentLevel.Title,
            CurrentLevelMinXp = 0,
            NextLevelXp = currentLevel.Quests.Sum(q => q.XpReward) + nextLevelMinXp,
            LevelProgressPercent = currentLevel.ProgressPercent,
            BonusAiDailyLimit = bonusAiDailyLimit,
            Levels = levels,
            Achievements = achievements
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
