using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Stores a student's chosen personalized real-world project for a course so AI assignments adapt to their interest.
/// </summary>
public class StudentCourseProject : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid CourseId { get; set; }
    public Course? Course { get; set; }

    public string ProjectTitle { get; set; } = string.Empty;
    public string ProjectDescription { get; set; } = string.Empty;
}
