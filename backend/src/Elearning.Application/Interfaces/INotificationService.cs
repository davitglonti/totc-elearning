using Elearning.Application.DTOs;
using Elearning.Domain.Enums;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Manages persistent in-app notifications for users.
/// </summary>
public interface INotificationService
{
    Task<NotificationListResponseDto> GetUserNotificationsAsync(Guid userId, int limit = 30, CancellationToken ct = default);
    Task<int> GetUnreadCountAsync(Guid userId, CancellationToken ct = default);
    Task<bool> MarkAsReadAsync(Guid userId, Guid notificationId, CancellationToken ct = default);
    Task<int> MarkAllAsReadAsync(Guid userId, CancellationToken ct = default);

    Task NotifyUserAsync(
        Guid userId,
        NotificationType type,
        string title,
        string message,
        Guid? courseId = null,
        string? targetPage = null,
        CancellationToken ct = default);

    Task NotifyAllUsersAsync(
        NotificationType type,
        string title,
        string message,
        Guid? courseId = null,
        string? targetPage = null,
        CancellationToken ct = default);

    Task NotifyAdminsAsync(
        NotificationType type,
        string title,
        string message,
        Guid? courseId = null,
        string? targetPage = "admin",
        CancellationToken ct = default);

    Task NotifyCourseStudentsAsync(
        Guid courseId,
        NotificationType type,
        string title,
        string message,
        string? targetPage = "course-detail",
        TimeSpan? deduplicateWindow = null,
        CancellationToken ct = default);
}
