using System.Globalization;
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
            bool? unlockedOverride = null)
        {
            var safeTarget = Math.Max(1, target);
            var clamped = Math.Min(safeTarget, Math.Max(0, current));
            var unlocked = unlockedOverride ?? (current >= safeTarget);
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
                ProgressCurrent = unlocked ? safeTarget : clamped,
                ProgressTarget = safeTarget,
                ProgressPercent = unlocked ? 100 : (int)Math.Round((double)clamped / safeTarget * 100.0)
            };
        }

        var achievements = new List<StudentAchievementBadgeDto>
        {
            BuildAchievement(
                "first_step",
                "პირველი ნაბიჯი",
                "დაიწყეთ სწავლა ან დაასრულეთ პირველი ლექცია",
                "onboarding",
                50,
                "continue-course",
                "ლექციის გახსნა",
                totalSeconds >= 60 || totalCompletedLessonsCount >= 1 ? 1 : 0,
                1),
            BuildAchievement(
                "streak_3",
                "3-დღიანი სტრიქი",
                "ისწავლეთ ზედიზედ მინიმუმ 3 დღე",
                "streak",
                75,
                "continue-course",
                "სწავლის გაგრძელება",
                bestStreakMetric,
                3),
            BuildAchievement(
                "streak_7",
                "კვირის რიტმი",
                "შეინარჩუნეთ სწავლის სტრიქი 7 დღე",
                "streak",
                150,
                "continue-course",
                "რიტმის შენარჩუნება",
                bestStreakMetric,
                7),
            BuildAchievement(
                "weekly_goal",
                "კვირის მიზანი",
                "შეასრულეთ მიმდინარე კვირის სასწავლო მიზანი",
                "goal",
                100,
                "settings-goal",
                "მიზნის ნახვა",
                weeklyProgressPercent,
                100),
            BuildAchievement(
                "watch_hours_5",
                "5 საათი ცოდნაში",
                "დააგროვეთ 5+ საათი ვიდეო-ლექციების ყურებაში",
                "mastery",
                120,
                "continue-course",
                "ყურების გაგრძელება",
                totalWatchMinutes,
                300),
            BuildAchievement(
                "lessons_10",
                "10 ლექციის ეტაპი",
                "წარმატებით დაასრულეთ მინიმუმ 10 ლექცია",
                "mastery",
                100,
                "continue-course",
                "შემდეგი ლექცია",
                totalCompletedLessonsCount,
                10),
            BuildAchievement(
                "quiz_master",
                "ქვიზების ოსტატი",
                "წარმატებით ჩააბარეთ 3 განსხვავებული ქვიზი",
                "mastery",
                120,
                "continue-course",
                "ქვიზზე გადასვლა",
                passedQuizzesCount,
                3),
            BuildAchievement(
                "note_taker",
                "კონსპექტების ავტორი",
                "შეინახეთ მინიმუმ 3 სასწავლო ჩანიშვნა ლექციებში",
                "mastery",
                80,
                "continue-course",
                "ჩანიშვნის დამატება",
                lessonNotesCount,
                3),
            BuildAchievement(
                "multi_explorer",
                "მრავალმხრივი მკვლევარი",
                "ისწავლეთ მინიმუმ 3 განსხვავებულ კურსში",
                "onboarding",
                90,
                "courses",
                "კურსების ნახვა",
                watchedCoursesCount,
                3),
            BuildAchievement(
                "certified_pro",
                "სერტიფიცირებული",
                "მოიპოვეთ პირველი ოფიციალური სერტიფიკატი",
                "certificate",
                200,
                "certificates",
                "სერტიფიკატები",
                certificatesCount,
                1)
        };

        // Compute deterministic student XP & career-focused rank level
        var unlockedBadgeXp = achievements.Where(a => a.Unlocked).Sum(a => a.XpReward);
        var totalXp = totalWatchMinutes
            + (totalCompletedLessonsCount * 25)
            + (passedQuizzesCount * 40)
            + (certificatesCount * 150)
            + unlockedBadgeXp;

        var levelTiers = new (int Level, int MinXp, int NextXp, string Title)[]
        {
            (1, 0, 200, "დამწყები მკვლევარი"),
            (2, 200, 500, "აქტიური სტუდენტი"),
            (3, 500, 1000, "პრაქტიკოსი"),
            (4, 1000, 2000, "პროფესიონალი"),
            (5, 2000, 4000, "სენიორ სპეციალისტი"),
            (6, 4000, 4000, "TOTC ექსპერტი")
        };

        var currentTier = levelTiers.Last(t => totalXp >= t.MinXp);
        var levelProgressPercent = currentTier.NextXp > currentTier.MinXp
            ? Math.Min(100, (int)Math.Round((double)(totalXp - currentTier.MinXp) / (currentTier.NextXp - currentTier.MinXp) * 100.0))
            : 100;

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
            LevelNumber = currentTier.Level,
            LevelTitle = currentTier.Title,
            CurrentLevelMinXp = currentTier.MinXp,
            NextLevelXp = currentTier.NextXp,
            LevelProgressPercent = levelProgressPercent,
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
