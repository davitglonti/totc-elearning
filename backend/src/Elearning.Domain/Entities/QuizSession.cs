using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Persists an in-progress proctored quiz/exam attempt across page reloads so timers,
/// selected answers, question order, and proctoring strikes cannot be reset on refresh.
/// </summary>
public class QuizSession : BaseEntity
{
    public Guid QuizId { get; set; }
    public Quiz? Quiz { get; set; }

    public Guid UserId { get; set; }
    public User? User { get; set; }

    public DateTime StartedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public int StrikeCount { get; set; } = 0;
    public int CurrentQuestionIndex { get; set; } = 0;
    public string QuestionIdsJson { get; set; } = "[]";
    public string AnswersJson { get; set; } = "{}";
    public string Status { get; set; } = "InProgress";
    public DateTime? CompletedAt { get; set; }
}
