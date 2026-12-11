using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

public class NotificationService : INotificationService
{
    private readonly ElearningDbContext _context;

    public NotificationService(ElearningDbContext context)
    {
        _context = context;
    }

    private async Task<DateTime?> GetUserCreatedAtUtcAsync(Guid userId, CancellationToken ct)
    {
        var createdAt = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => (DateTime?)u.CreatedAt)
            .FirstOrDefaultAsync(ct);

        return createdAt.HasValue
            ? DateTime.SpecifyKind(createdAt.Value, DateTimeKind.Utc)
            : null;
    }

    public async Task<NotificationListResponseDto> GetUserNotificationsAsync(
        Guid userId,
        int limit = 30,
        CancellationToken ct = default)
    {
        var clampedLimit = Math.Clamp(limit, 1, 100);
        var createdAfter = await GetUserCreatedAtUtcAsync(userId, ct);

        var query = _context.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId && (!createdAfter.HasValue || n.CreatedAt >= createdAfter.Value));

        var unreadCount = await query.CountAsync(n => !n.IsRead, ct);

        var items = await query
            .OrderByDescending(n => n.CreatedAt)
            .Take(clampedLimit)
            .Select(n => new NotificationDto
            {
                Id = n.Id,
                Type = n.Type.ToString(),
                Title = n.Title,
                Message = n.Message,
                CourseId = n.CourseId,
                TargetPage = n.TargetPage,
                IsRead = n.IsRead,
                CreatedAt = DateTime.SpecifyKind(n.CreatedAt, DateTimeKind.Utc)
            })
            .ToListAsync(ct);

        return new NotificationListResponseDto
        {
            UnreadCount = unreadCount,
            Items = items
        };
    }

    public async Task<int> GetUnreadCountAsync(Guid userId, CancellationToken ct = default)
    {
        var createdAfter = await GetUserCreatedAtUtcAsync(userId, ct);
        return await _context.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead && (!createdAfter.HasValue || n.CreatedAt >= createdAfter.Value), ct);
    }

    public async Task<bool> MarkAsReadAsync(Guid userId, Guid notificationId, CancellationToken ct = default)
    {
        var notification = await _context.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId, ct);

        if (notification == null)
            return false;

        if (!notification.IsRead)
        {
            notification.IsRead = true;
            notification.ReadAt = DateTime.UtcNow;
            await _context.SaveChangesAsync(ct);
        }

        return true;
    }

    public async Task<int> MarkAllAsReadAsync(Guid userId, CancellationToken ct = default)
    {
        var unread = await _context.Notifications
            .Where(n => n.UserId == userId && !n.IsRead)
            .ToListAsync(ct);

        if (unread.Count == 0)
            return 0;

        var now = DateTime.UtcNow;
        foreach (var item in unread)
        {
            item.IsRead = true;
            item.ReadAt = now;
        }

        await _context.SaveChangesAsync(ct);
        return unread.Count;
    }

    public async Task NotifyUserAsync(
        Guid userId,
        NotificationType type,
        string title,
        string message,
        Guid? courseId = null,
        string? targetPage = null,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var notification = new Notification
        {
            UserId = userId,
            Type = type,
            Title = Truncate(title, 200),
            Message = Truncate(message, 1000),
            CourseId = courseId,
            TargetPage = string.IsNullOrWhiteSpace(targetPage) ? null : Truncate(targetPage, 64),
            IsRead = false,
            CreatedAt = now
        };

        _context.Notifications.Add(notification);
        await _context.SaveChangesAsync(ct);
    }

    public async Task NotifyAllUsersAsync(
        NotificationType type,
        string title,
        string message,
        Guid? courseId = null,
        string? targetPage = null,
        CancellationToken ct = default)
    {
        var userIds = await _context.Users
            .AsNoTracking()
            .Where(u => !u.IsDeleted && !u.IsSuspended && u.IsEmailVerified)
            .Select(u => u.Id)
            .ToListAsync(ct);

        if (userIds.Count == 0)
            return;

        var now = DateTime.UtcNow;
        var safeTitle = Truncate(title, 200);
        var safeMessage = Truncate(message, 1000);
        var safeTarget = string.IsNullOrWhiteSpace(targetPage) ? null : Truncate(targetPage, 64);

        var notifications = userIds.Select(uid => new Notification
        {
            UserId = uid,
            Type = type,
            Title = safeTitle,
            Message = safeMessage,
            CourseId = courseId,
            TargetPage = safeTarget,
            IsRead = false,
            CreatedAt = now
        }).ToList();

        await _context.Notifications.AddRangeAsync(notifications, ct);
        await _context.SaveChangesAsync(ct);
    }

    public async Task NotifyAdminsAsync(
        NotificationType type,
        string title,
        string message,
        Guid? courseId = null,
        string? targetPage = "admin",
        CancellationToken ct = default)
    {
        var adminIds = await _context.Users
            .AsNoTracking()
            .Where(u => !u.IsDeleted && u.Role == UserRole.Admin)
            .Select(u => u.Id)
            .ToListAsync(ct);

        if (adminIds.Count == 0)
            return;

        var now = DateTime.UtcNow;
        var safeTitle = Truncate(title, 200);
        var safeMessage = Truncate(message, 1000);
        var safeTarget = string.IsNullOrWhiteSpace(targetPage) ? null : Truncate(targetPage, 64);

        var notifications = adminIds.Select(uid => new Notification
        {
            UserId = uid,
            Type = type,
            Title = safeTitle,
            Message = safeMessage,
            CourseId = courseId,
            TargetPage = safeTarget,
            IsRead = false,
            CreatedAt = now
        }).ToList();

        await _context.Notifications.AddRangeAsync(notifications, ct);
        await _context.SaveChangesAsync(ct);
    }

    public async Task NotifyCourseStudentsAsync(
        Guid courseId,
        NotificationType type,
        string title,
        string message,
        string? targetPage = "course-detail",
        TimeSpan? deduplicateWindow = null,
        CancellationToken ct = default)
    {
        if (courseId == Guid.Empty)
            return;

        var now = DateTime.UtcNow;
        if (deduplicateWindow.HasValue && deduplicateWindow.Value > TimeSpan.Zero)
        {
            var cutoff = now - deduplicateWindow.Value;
            var recentExists = await _context.Notifications
                .AsNoTracking()
                .AnyAsync(n => n.CourseId == courseId && n.Type == type && n.CreatedAt >= cutoff, ct);
            if (recentExists)
                return;
        }

        var enrolledIds = await _context.Enrollments
            .AsNoTracking()
            .Where(e => e.CourseId == courseId)
            .Select(e => e.UserId)
            .ToListAsync(ct);

        var startedIds = await _context.UserCourseStarts
            .AsNoTracking()
            .Where(s => s.CourseId == courseId)
            .Select(s => s.UserId)
            .ToListAsync(ct);

        var targetUserIds = enrolledIds.Concat(startedIds).Distinct().ToList();
        if (targetUserIds.Count == 0)
            return;

        var safeTitle = Truncate(title, 200);
        var safeMessage = Truncate(message, 1000);
        var safeTarget = string.IsNullOrWhiteSpace(targetPage) ? null : Truncate(targetPage, 64);

        var notifications = targetUserIds.Select(uid => new Notification
        {
            UserId = uid,
            Type = type,
            Title = safeTitle,
            Message = safeMessage,
            CourseId = courseId,
            TargetPage = safeTarget,
            IsRead = false,
            CreatedAt = now
        }).ToList();

        await _context.Notifications.AddRangeAsync(notifications, ct);
        await _context.SaveChangesAsync(ct);
    }

    private static string Truncate(string value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }
}
