using System.ComponentModel.DataAnnotations;

namespace Elearning.Application.DTOs;

/// <summary>
/// Payload sent by the video player heartbeat telemetry.
/// User identity is always resolved server-side from validated JWT claims and never accepted in the payload.
/// </summary>
public class RecordWatchTimeDto
{
    [Required]
    public Guid CourseId { get; set; }

    [Required]
    public Guid LessonId { get; set; }

    [Range(1, 30, ErrorMessage = "Watched seconds must be between 1 and 30 seconds per heartbeat.")]
    public int WatchedSeconds { get; set; }

    [Range(0, 86400, ErrorMessage = "Playback position must be between 0 and 86400 seconds.")]
    public int? CurrentPositionSeconds { get; set; }
}

public class RecordWatchTimeResponseDto
{
    public bool Success { get; set; } = true;
    public int RecordedSeconds { get; set; }
    public int TotalWatchedSeconds { get; set; }
    public int LastWatchedPositionSeconds { get; set; }
    public string Message { get; set; } = "Watch time recorded successfully.";
}

/// <summary>
/// Student watch time telemetry and progress metrics.
/// </summary>
public class StudentWatchStatsDto
{
    public int TotalWatchSeconds { get; set; }
    public double TotalWatchHours { get; set; }
    public string? MostWatchedCourseTitle { get; set; }
    public int MostWatchedCourseSeconds { get; set; }
    public List<StudentCourseWatchStatDto> CourseStats { get; set; } = new();

    // Weekly Study Goal & Day-by-Day Breakdown for the Current Week (Mon–Sun)
    public int WeeklyGoalMinutes { get; set; } = 300;
    public int WeeklyWatchSeconds { get; set; }
    public double WeeklyWatchHours { get; set; }
    public int WeeklyProgressPercent { get; set; }
    public int WeeklyRemainingSeconds { get; set; }
    public string WeekStartDate { get; set; } = string.Empty;
    public string WeekEndDate { get; set; } = string.Empty;
    public List<DailyWatchStatDto> WeeklyBreakdown { get; set; } = new();

    // Daily Study Streak & Gamification Achievements
    public int CurrentStreakDays { get; set; }
    public int LongestStreakDays { get; set; }
    public bool StudiedToday { get; set; }
    public int ActiveStudyDaysCount { get; set; }
    public int TotalXp { get; set; }
    public int LevelNumber { get; set; } = 1;
    public string LevelTitle { get; set; } = "დამწყები მკვლევარი";
    public int CurrentLevelMinXp { get; set; }
    public int NextLevelXp { get; set; } = 200;
    public int LevelProgressPercent { get; set; }
    public int BonusAiDailyLimit { get; set; }
    public List<AchievementLevelDto> Levels { get; set; } = new();
    public List<StudentAchievementBadgeDto> Achievements { get; set; } = new();
}

public class AchievementLevelDto
{
    public int LevelNumber { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public bool IsUnlocked { get; set; }
    public bool IsCompleted { get; set; }
    public int CompletedQuestsCount { get; set; }
    public int TotalQuestsCount { get; set; }
    public int ProgressPercent { get; set; }
    public bool RewardEnabled { get; set; }
    public string RewardType { get; set; } = "open"; // "open" | "ai_limit" | "custom"
    public string RewardTitle { get; set; } = string.Empty;
    public string RewardDescription { get; set; } = string.Empty;
    public int RewardValue { get; set; }
    public List<StudentAchievementBadgeDto> Quests { get; set; } = new();
}

public class StudentAchievementBadgeDto
{
    public string Key { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public int XpReward { get; set; }
    public string ActionKey { get; set; } = string.Empty;
    public string ActionLabel { get; set; } = string.Empty;
    public bool Unlocked { get; set; }
    public int ProgressCurrent { get; set; }
    public int ProgressTarget { get; set; }
    public int ProgressPercent { get; set; }
}

public class DailyWatchStatDto
{
    public string Date { get; set; } = string.Empty;
    public int DayOfWeekIndex { get; set; } // 0 = Monday .. 6 = Sunday
    public string DayLabel { get; set; } = string.Empty;
    public int WatchedSeconds { get; set; }
    public double WatchedMinutes { get; set; }
    public bool IsToday { get; set; }
}

public class StudentCourseWatchStatDto
{
    public Guid CourseId { get; set; }
    public string CourseTitle { get; set; } = string.Empty;
    public string? ThumbnailUrl { get; set; }
    public string? InstructorName { get; set; }
    public int WatchedSeconds { get; set; }
    public double WatchedHours { get; set; }
    public int CompletedLessonsCount { get; set; }
    public int TotalLessonsCount { get; set; }
    public int ProgressPercentage { get; set; }
    public Guid? LastWatchedLessonId { get; set; }
    public string? LastWatchedLessonTitle { get; set; }
    public int LastWatchedPositionSeconds { get; set; }
    public int LastWatchedLessonDurationMinutes { get; set; }
    public string? LastWatchedVideoUrl { get; set; }
    public DateTime? LastWatchedAt { get; set; }
}

/// <summary>
/// Platform-wide watch time telemetry & instructor pool distribution for Administrators.
/// </summary>
public class AdminWatchTimeAnalyticsDto
{
    public int TotalPlatformWatchSeconds { get; set; }
    public double TotalPlatformWatchHours { get; set; }
    public decimal SubscriptionPoolTotal { get; set; }
    public List<TopCourseWatchDto> TopCoursesByWatchTime { get; set; } = new();
    public List<InstructorPayoutShareDto> InstructorPayoutShares { get; set; } = new();
}

public class TopCourseWatchDto
{
    public Guid CourseId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Instructor { get; set; } = string.Empty;
    public double WatchHours { get; set; }
    public int WatchedSeconds { get; set; }
    public int StudentsCount { get; set; }
}

public class InstructorPayoutShareDto
{
    public Guid InstructorId { get; set; }
    public string InstructorName { get; set; } = string.Empty;
    public string InstructorEmail { get; set; } = string.Empty;
    public double WatchHours { get; set; }
    public int WatchedSeconds { get; set; }
    public double PercentageShare { get; set; }
    public decimal EstimatedPayoutFromPool { get; set; }
}

/// <summary>
/// Instructor watch time telemetry and estimated pool earnings breakdown.
/// </summary>
public class InstructorWatchTimeEarningsDto
{
    public Guid InstructorId { get; set; }
    public double TotalInstructorWatchHours { get; set; }
    public int TotalInstructorWatchSeconds { get; set; }
    public double PercentageOfPlatformPool { get; set; }
    public decimal EstimatedSubscriptionEarnings { get; set; }
    public decimal PlatformPoolTotal { get; set; }
    public List<InstructorCourseWatchBreakdownDto> CourseBreakdown { get; set; } = new();
}

public class InstructorCourseWatchBreakdownDto
{
    public Guid CourseId { get; set; }
    public string CourseTitle { get; set; } = string.Empty;
    public string? ThumbnailUrl { get; set; }
    public int WatchedSeconds { get; set; }
    public double WatchedHours { get; set; }
    public int StudentsCount { get; set; }
    public decimal EstimatedEarnings { get; set; }
}
