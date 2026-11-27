using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Stores a student's personal timestamped note for a specific lesson.
/// </summary>
public class LessonNote : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid LessonId { get; set; }
    public Lesson? Lesson { get; set; }

    public int VideoTimestampSeconds { get; set; }
    public string Content { get; set; } = string.Empty;
}
