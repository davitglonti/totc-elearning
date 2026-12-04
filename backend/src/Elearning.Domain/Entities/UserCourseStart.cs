using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Tracks when a student explicitly starts or opens a course unlocked via Pro subscription or B2B access,
/// without persisting a permanent lifetime Enrollment row.
/// </summary>
public class UserCourseStart : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid CourseId { get; set; }
    public Course? Course { get; set; }

    public DateTime StartedAt { get; set; } = DateTime.UtcNow;
}
