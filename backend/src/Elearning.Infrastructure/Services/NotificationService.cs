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

    public async Task<NotificationListResponseDto> GetUserNotificationsAsync(
        Guid userId,
        int limit = 30,
        CancellationToken ct = default)
    {
        var clampedLimit = Math.Clamp(limit, 1, 100);

        var unreadCount = await _context.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, ct);

        var items = await _context.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId)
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
        return await _context.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, ct);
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
            .Where(u => !u.IsDeleted)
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

    private static string Truncate(string value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }
}
