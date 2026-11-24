namespace Elearning.Application.Interfaces;

/// <summary>
/// Unified course authorization service evaluating admin/instructor ownership,
/// personal Pro subscriptions, individual enrollments, and active B2B organization licenses.
/// </summary>
public interface ICourseAccessService
{
    Task<bool> HasCourseAccessAsync(Guid userId, Guid courseId);
    Task<(bool HasAllCourses, HashSet<Guid> SelectedCourseIds, HashSet<Guid> SelectedCategoryIds)> GetOrganizationCourseAccessAsync(Guid userId);
}
