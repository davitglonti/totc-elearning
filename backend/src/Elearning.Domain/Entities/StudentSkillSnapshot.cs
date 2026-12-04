using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Cached Skill Gap Radar snapshot for a student (overall or per-course),
/// keyed by a hash of quiz attempts, flashcard lapses, and AI task evaluations to avoid redundant Gemini calls.
/// </summary>
public class StudentSkillSnapshot : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid? CourseId { get; set; }
    public Course? Course { get; set; }

    public string DataHash { get; set; } = string.Empty;
    public string TopicsJson { get; set; } = "[]";
    public string AiSummary { get; set; } = string.Empty;
    public DateTime GeneratedAt { get; set; } = DateTime.UtcNow;
}
