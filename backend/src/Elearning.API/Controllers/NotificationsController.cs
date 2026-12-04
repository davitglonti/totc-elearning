using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

[Authorize]
public class NotificationsController : BaseApiController
{
    private readonly INotificationService _notificationService;

    public NotificationsController(INotificationService notificationService)
    {
        _notificationService = notificationService;
    }

    [HttpGet]
    public async Task<IActionResult> GetNotifications([FromQuery] int limit = 30, CancellationToken ct = default)
    {
        if (!CurrentUserId.HasValue)
            return Unauthorized();

        var result = await _notificationService.GetUserNotificationsAsync(CurrentUserId.Value, limit, ct);
        return Ok(result);
    }

    [HttpGet("unread-count")]
    public async Task<IActionResult> GetUnreadCount(CancellationToken ct = default)
    {
        if (!CurrentUserId.HasValue)
            return Unauthorized();

        var count = await _notificationService.GetUnreadCountAsync(CurrentUserId.Value, ct);
        return Ok(new { unreadCount = count });
    }

    [HttpPost("{id:guid}/read")]
    public async Task<IActionResult> MarkAsRead(Guid id, CancellationToken ct = default)
    {
        if (!CurrentUserId.HasValue)
            return Unauthorized();

        var found = await _notificationService.MarkAsReadAsync(CurrentUserId.Value, id, ct);
        if (!found)
            return NotFound(new { message = "Notification not found." });

        return Ok(new { success = true });
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllAsRead(CancellationToken ct = default)
    {
        if (!CurrentUserId.HasValue)
            return Unauthorized();

        var markedCount = await _notificationService.MarkAllAsReadAsync(CurrentUserId.Value, ct);
        return Ok(new { success = true, markedCount });
    }
}
