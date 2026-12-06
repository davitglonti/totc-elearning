namespace Elearning.Application.DTOs;

public class UserDeviceDto
{
    public Guid Id { get; set; }
    public string DeviceId { get; set; } = string.Empty;
    public string DeviceName { get; set; } = string.Empty;
    public string Browser { get; set; } = string.Empty;
    public string OsName { get; set; } = string.Empty;
    public string DeviceType { get; set; } = "Desktop";
    public string LastIpAddress { get; set; } = string.Empty;
    public DateTime FirstSeenAt { get; set; }
    public DateTime LastActiveAt { get; set; }
    public bool IsCurrentDevice { get; set; }
    public bool IsRevoked { get; set; }
    public DateTime? RevokedAt { get; set; }
}

public class UserDevicesOverviewDto
{
    public int MaxDevices { get; set; } = 4;
    public int ActiveCount { get; set; }
    public List<UserDeviceDto> Devices { get; set; } = new();
}

public class UserSecurityEventDto
{
    public Guid Id { get; set; }
    public string EventType { get; set; } = string.Empty;
    public string EventLabel { get; set; } = string.Empty;
    public string? DeviceId { get; set; }
    public string? DeviceName { get; set; }
    public string? IpAddress { get; set; }
    public string? Details { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class AdminSecuritySummaryDto
{
    public int TotalMonitoredAccounts { get; set; }
    public int HighRiskUsersCount { get; set; }
    public int MediumRiskUsersCount { get; set; }
    public int ConcurrentBlocks7d { get; set; }
    public int Takeovers7d { get; set; }
    public int DeviceLimitBlocks7d { get; set; }
    public int SuspendedAccountsCount { get; set; }
}

public class AdminSuspiciousUserDto
{
    public Guid UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public bool IsSuspended { get; set; }
    public string? SuspensionReason { get; set; }
    public DateTime? SuspendedAt { get; set; }
    public int RiskScore { get; set; }
    public string RiskLevel { get; set; } = "Low";
    public List<string> RiskReasons { get; set; } = new();
    public int ActiveDevicesCount { get; set; }
    public int MaxDevices { get; set; } = 4;
    public int UniqueIps24h { get; set; }
    public int UniqueIps7d { get; set; }
    public int ConcurrentBlocks7d { get; set; }
    public int Takeovers7d { get; set; }
    public int DeviceLimitBlocks7d { get; set; }
    public string? LastIpAddress { get; set; }
    public DateTime? LastActivityAt { get; set; }
}

public class AdminSecurityOverviewDto
{
    public AdminSecuritySummaryDto Summary { get; set; } = new();
    public List<AdminSuspiciousUserDto> Accounts { get; set; } = new();
}

public class AdminUserSecurityDetailDto
{
    public AdminSuspiciousUserDto UserSummary { get; set; } = new();
    public List<UserDeviceDto> Devices { get; set; } = new();
    public List<UserSecurityEventDto> RecentEvents { get; set; } = new();
}

public class SuspendUserRequestDto
{
    public bool Suspend { get; set; }
    public string? Reason { get; set; }
}
