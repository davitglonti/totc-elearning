using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Service managing administrator telemetry, user roles, course catalog moderation, and financial records.
/// </summary>
public interface IAdminService
{
    Task<AdminStatsDto> GetStatsAsync();
    Task<List<AdminUserListItemDto>> GetUsersAsync();
    Task<AdminUserListItemDto> CreateInstructorAsync(CreateInstructorDto dto);
    Task<bool> UpdateUserRoleAsync(Guid userId, string role, Guid? currentAdminId = null);
    Task<bool> DeleteUserAsync(Guid userId, Guid currentAdminId);
    Task<List<AdminCourseListItemDto>> GetCoursesAsync();
    Task<AdminCourseReviewDto?> GetCourseReviewAsync(Guid courseId);
    Task<bool> ApproveCourseAsync(Guid courseId);
    Task<bool> RejectCourseAsync(Guid courseId, string reason);
    Task<bool> ToggleCoursePublishAsync(Guid courseId);
    Task<bool> ToggleCoursePopularAsync(Guid courseId);
    Task<AdminCourseSeoResponseDto> UpdateCourseSeoAsync(Guid courseId, UpdateCourseSeoDto dto);
    Task<bool> RejectCourseDeletionRequestAsync(Guid courseId);
    Task<bool> DeleteCourseAsync(Guid courseId);
    Task<List<AdminOrderListItemDto>> GetOrdersAsync();
    Task<List<AdminCertificateItemDto>> GetCertificatesAsync(string? search = null);
    Task<bool> RevokeCertificateAsync(Guid certificateId);
    Task<List<AdminReviewItemDto>> GetReviewsAsync(string? search = null);
    Task<bool> DeleteReviewAsync(Guid reviewId);
    Task<AdminBroadcastResultDto> SendBroadcastAsync(AdminBroadcastRequestDto dto);
}
