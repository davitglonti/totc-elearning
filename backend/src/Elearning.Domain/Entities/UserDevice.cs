using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Represents a trusted browser/device bound to a user account (max 4 active devices per account).
/// </summary>
public class UserDevice : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public string DeviceId { get; set; } = string.Empty;
    public string DeviceName { get; set; } = string.Empty;
    public string Browser { get; set; } = string.Empty;
    public string OsName { get; set; } = string.Empty;
    public string DeviceType { get; set; } = "Desktop";
    public string LastIpAddress { get; set; } = string.Empty;

    public DateTime FirstSeenAt { get; set; } = DateTime.UtcNow;
    public DateTime LastActiveAt { get; set; } = DateTime.UtcNow;
    public bool IsRevoked { get; set; } = false;
    public DateTime? RevokedAt { get; set; }
}
