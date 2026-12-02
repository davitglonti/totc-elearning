using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Tracks per-user AI assistant requests for daily quota enforcement and admin analytics.
/// </summary>
public class AiUsageLog : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid? CourseId { get; set; }
    public Guid? LessonId { get; set; }

    public string ActionType { get; set; } = "Chat"; // "Chat", "Summarize", "ExplainQuiz"
    public string Model { get; set; } = string.Empty;
    public int PromptTokens { get; set; }
    public int CompletionTokens { get; set; }
}
