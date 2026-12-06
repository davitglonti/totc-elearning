using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Audit telemetry event for account-sharing risk scoring and admin security monitoring.
/// </summary>
public class UserSecurityEvent : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public string EventType { get; set; } = string.Empty;
    public string? DeviceId { get; set; }
    public string? DeviceName { get; set; }
    public string? IpAddress { get; set; }
    public string? Details { get; set; }
}
