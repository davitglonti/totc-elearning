using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Stores an AI-generated practical task for a student on a specific lesson tailored to their personal course project.
/// </summary>
public class StudentLessonTask : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid LessonId { get; set; }
    public Lesson? Lesson { get; set; }

    public string ProjectTitleSnapshot { get; set; } = string.Empty;
    public string TaskTitle { get; set; } = string.Empty;
    public string TaskInstructions { get; set; } = string.Empty;
    public string? StudentSubmission { get; set; }
    public string? AiFeedback { get; set; }
    public int? ScoreOutOf10 { get; set; }
    public string? AiImprovementSuggestions { get; set; }
    public bool IsCompleted { get; set; } = false;
    public DateTime? CompletedAt { get; set; }
}
