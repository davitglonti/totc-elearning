using Elearning.Application.DTOs;
using Elearning.Domain.Entities;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Manages trusted device limits (max 4 per user), active device listings,
/// security audit events, and admin anti-sharing risk analytics.
/// </summary>
public interface IDeviceSecurityService
{
    Task EnsureDeviceAllowedAndBindAsync(
        User user,
        string? deviceId,
        string? userAgent,
        string? ipAddress,
        string loginEventType,
        CancellationToken cancellationToken = default);

    Task<(bool Allowed, string? FailureReason)> ValidateOrTouchAuthenticatedDeviceAsync(
        Guid userId,
        bool isAdmin,
        string? deviceId,
        string? userAgent,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<UserDevicesOverviewDto> GetUserDevicesAsync(Guid userId, string? currentDeviceId);
    Task<UserDevicesOverviewDto> RevokeUserDeviceAsync(Guid userId, Guid deviceRecordId, string? currentDeviceId);
    Task RevokeAllOtherDevicesAsync(Guid userId, string? keepDeviceId, string? ipAddress = null, string? userAgent = null);

    Task LogSecurityEventAsync(
        Guid userId,
        string eventType,
        string? deviceId,
        string? userAgent,
        string? ipAddress,
        string? details = null,
        TimeSpan? debounceWindow = null);

    Task<AdminSecurityOverviewDto> GetAdminSecurityOverviewAsync();
    Task<AdminUserSecurityDetailDto> GetAdminUserSecurityDetailAsync(Guid userId);
    Task RevokeAllUserSessionsByAdminAsync(Guid userId, Guid adminId);
    Task SetUserSuspensionAsync(Guid userId, bool suspend, string? reason, Guid adminId);
}
