using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Spaced-repetition flashcard generated automatically from quiz mistakes or lesson AI video analyses.
/// Scheduled via SM-2 intervals so students retain studied concepts daily.
/// </summary>
public class StudentFlashcard : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid CourseId { get; set; }
    public Course? Course { get; set; }

    public Guid LessonId { get; set; }
    public Lesson? Lesson { get; set; }

    public Guid? SourceQuestionId { get; set; }

    public string Question { get; set; } = string.Empty;
    public string Answer { get; set; } = string.Empty;
    public string? Explanation { get; set; }
    public string? TopicTag { get; set; }
    public int? TimestampSeconds { get; set; }
    public string SourceType { get; set; } = "QuizMistake"; // "QuizMistake" | "VideoAnalysis" | "Manual"

    // SM-2 Spaced Repetition state
    public int Repetitions { get; set; } = 0;
    public int IntervalDays { get; set; } = 0;
    public double EaseFactor { get; set; } = 2.5;
    public DateTime NextReviewAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastReviewedAt { get; set; }
    public string? LastQuality { get; set; } // "again" | "hard" | "easy"
    public int LapseCount { get; set; } = 0;
}
