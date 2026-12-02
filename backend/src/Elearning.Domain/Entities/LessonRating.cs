using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Represents a student's 5-star rating and optional short feedback for a completed lesson.
/// </summary>
public class LessonRating : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid LessonId { get; set; }
    public Lesson? Lesson { get; set; }

    public Guid CourseId { get; set; }

    public int Rating { get; set; } // 1 to 5
    public string? Comment { get; set; } // Max length 500
}
