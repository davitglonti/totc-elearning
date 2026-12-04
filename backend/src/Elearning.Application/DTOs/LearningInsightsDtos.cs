namespace Elearning.Application.DTOs;

public class FlashcardDto
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public string CourseTitle { get; set; } = string.Empty;
    public Guid LessonId { get; set; }
    public string LessonTitle { get; set; } = string.Empty;
    public string Question { get; set; } = string.Empty;
    public string Answer { get; set; } = string.Empty;
    public string? Explanation { get; set; }
    public string? TopicTag { get; set; }
    public int? TimestampSeconds { get; set; }
    public string? TimestampLabel { get; set; }
    public string SourceType { get; set; } = "QuizMistake";
    public int Repetitions { get; set; }
    public int IntervalDays { get; set; }
    public double EaseFactor { get; set; } = 2.5;
    public DateTime NextReviewAt { get; set; }
    public string? LastQuality { get; set; }
    public int LapseCount { get; set; }
    public bool IsDue { get; set; }
}

public class DailyFlashcardsResponseDto
{
    public bool HasAiAccess { get; set; }
    public bool IsTeaserOnly { get; set; }
    public int DueTodayCount { get; set; }
    public int ReviewedTodayCount { get; set; }
    public int DailyGoalCount { get; set; } = 5;
    public int TotalCardsCount { get; set; }
    public int StreakDays { get; set; }
    public List<FlashcardDto> Cards { get; set; } = new();
}

public class ReviewFlashcardRequestDto
{
    public string Quality { get; set; } = "easy"; // "again" | "hard" | "easy"
}

public class ReviewFlashcardResultDto
{
    public FlashcardDto Card { get; set; } = new();
    public int ReviewedTodayCount { get; set; }
    public int DailyGoalCount { get; set; } = 5;
    public int RemainingDueCount { get; set; }
    public int StreakDays { get; set; }
}

public class SkillGapTopicDto
{
    public string TopicName { get; set; } = string.Empty;
    public int MasteryPercentage { get; set; }
    public string Status { get; set; } = "improving"; // "strong" | "improving" | "weak"
    public int AttemptsCount { get; set; }
    public int MistakesCount { get; set; }
    public int LapsesCount { get; set; }
    public Guid CourseId { get; set; }
    public string CourseTitle { get; set; } = string.Empty;
    public Guid LessonId { get; set; }
    public string LessonTitle { get; set; } = string.Empty;
    public int TimestampSeconds { get; set; }
    public string TimestampLabel { get; set; } = "00:00";
    public string Advice { get; set; } = string.Empty;
}

public class SkillGapRadarResponseDto
{
    public bool HasAiAccess { get; set; }
    public int OverallMasteryPercentage { get; set; }
    public int TotalTopicsAnalyzed { get; set; }
    public int StrongTopicsCount { get; set; }
    public int WeakTopicsCount { get; set; }
    public string AiSummary { get; set; } = string.Empty;
    public DateTime GeneratedAt { get; set; }
    public bool IsCached { get; set; }
    public List<SkillGapTopicDto> Topics { get; set; } = new();
    public List<SkillGapTopicDto> StrongTopics { get; set; } = new();
    public List<SkillGapTopicDto> WeakTopics { get; set; } = new();
}
