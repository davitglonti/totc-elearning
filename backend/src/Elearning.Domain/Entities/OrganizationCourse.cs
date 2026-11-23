namespace Elearning.Domain.Entities;

/// <summary>
/// Join entity linking a B2B organization to a specifically licensed course when AccessType is SelectedCourses.
/// </summary>
public class OrganizationCourse
{
    public Guid OrganizationId { get; set; }
    public Organization? Organization { get; set; }

    public Guid CourseId { get; set; }
    public Course? Course { get; set; }
}
