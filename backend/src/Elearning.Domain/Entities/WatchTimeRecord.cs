using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Telemetry record capturing validated watch time spent by a student on a lesson.
/// Powering anti-cheat verification, student learning analytics, and instructor revenue pool distributions.
/// </summary>
public class WatchTimeRecord : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid CourseId { get; set; }
    public Course? Course { get; set; }

    public Guid LessonId { get; set; }
    public Lesson? Lesson { get; set; }

    public Guid InstructorId { get; set; }
    public User? Instructor { get; set; }

    public int WatchedSeconds { get; set; }
}
