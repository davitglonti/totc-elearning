using System.Collections.Concurrent;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Enforces the max-4 bound devices policy, tracks active devices for User Settings,
/// and computes anti-account-sharing risk telemetry for the Admin Dashboard.
/// </summary>
public class DeviceSecurityService : IDeviceSecurityService
{
    public const int MaxBoundDevices = 4;

    private static readonly ConcurrentDictionary<string, SemaphoreSlim> DeviceBindLocks = new();
    private static readonly ConcurrentDictionary<string, DateTime> DebouncedEvents = new();

    private readonly ElearningDbContext _context;
    private readonly Func<DateTime> _utcNow;

    public DeviceSecurityService(ElearningDbContext context) : this(context, () => DateTime.UtcNow)
    {
    }

    public DeviceSecurityService(ElearningDbContext context, Func<DateTime> utcNow)
    {
        _context = context;
        _utcNow = utcNow;
    }

    public async Task EnsureDeviceAllowedAndBindAsync(
        User user,
        string? deviceId,
        string? userAgent,
        string? ipAddress,
        string loginEventType,
        CancellationToken cancellationToken = default)
    {
        if (user.IsSuspended)
        {
            throw new UnauthorizedAccessException(BuildSuspensionMessage(user.SuspensionReason));
        }

        var now = _utcNow();
        var cleanDeviceId = NormalizeDeviceId(deviceId);
        var cleanIp = NormalizeIp(ipAddress);
        var (deviceName, browser, osName, deviceType) = ParseUserAgent(userAgent);

        if (!string.IsNullOrEmpty(cleanDeviceId))
        {
            var sem = DeviceBindLocks.GetOrAdd($"{user.Id}:{cleanDeviceId}", _ => new SemaphoreSlim(1, 1));
            await sem.WaitAsync(cancellationToken);
            try
            {
                var existing = await _context.UserDevices
                    .FirstOrDefaultAsync(d => d.UserId == user.Id && d.DeviceId == cleanDeviceId, cancellationToken);

                var activeCountExcludingCurrent = await _context.UserDevices
                    .CountAsync(d => d.UserId == user.Id && !d.IsRevoked && d.DeviceId != cleanDeviceId, cancellationToken);

                if (existing != null)
                {
                    if (existing.IsRevoked && user.Role != UserRole.Admin && activeCountExcludingCurrent >= MaxBoundDevices)
                    {
                        _context.UserSecurityEvents.Add(new UserSecurityEvent
                        {
                            UserId = user.Id,
                            EventType = "DEVICE_LIMIT_BLOCKED",
                            DeviceId = cleanDeviceId,
                            DeviceName = deviceName,
                            IpAddress = cleanIp,
                            Details = $"Blocked login: {activeCountExcludingCurrent}/{MaxBoundDevices} active devices already bound.",
                            CreatedAt = now
                        });
                        await _context.SaveChangesAsync(cancellationToken);

                        throw new UnauthorizedAccessException(
                            $"ამ ანგარიშზე უკვე მიბმულია მაქსიმუმ {MaxBoundDevices} მოწყობილობა. ახალი მოწყობილობით შესასვლელად ჯერ გათიშეთ ერთ-ერთი ძველი მოწყობილობა პარამეტრებიდან.");
                    }

                    existing.IsRevoked = false;
                    existing.RevokedAt = null;
                    existing.DeviceName = deviceName;
                    existing.Browser = browser;
                    existing.OsName = osName;
                    existing.DeviceType = deviceType;
                    if (!string.IsNullOrEmpty(cleanIp))
                    {
                        existing.LastIpAddress = cleanIp;
                    }
                    existing.LastActiveAt = now;
                }
                else
                {
                    if (user.Role != UserRole.Admin && activeCountExcludingCurrent >= MaxBoundDevices)
                    {
                        _context.UserSecurityEvents.Add(new UserSecurityEvent
                        {
                            UserId = user.Id,
                            EventType = "DEVICE_LIMIT_BLOCKED",
                            DeviceId = cleanDeviceId,
                            DeviceName = deviceName,
                            IpAddress = cleanIp,
                            Details = $"Blocked new device login: {activeCountExcludingCurrent}/{MaxBoundDevices} active devices already bound.",
                            CreatedAt = now
                        });
                        await _context.SaveChangesAsync(cancellationToken);

                        throw new UnauthorizedAccessException(
                            $"ამ ანგარიშზე უკვე მიბმულია მაქსიმუმ {MaxBoundDevices} მოწყობილობა. ახალი მოწყობილობით შესასვლელად ჯერ გათიშეთ ერთ-ერთი ძველი მოწყობილობა პარამეტრებიდან.");
                    }

                    _context.UserDevices.Add(new UserDevice
                    {
                        UserId = user.Id,
                        DeviceId = cleanDeviceId,
                        DeviceName = deviceName,
                        Browser = browser,
                        OsName = osName,
                        DeviceType = deviceType,
                        LastIpAddress = cleanIp,
                        FirstSeenAt = now,
                        LastActiveAt = now,
                        IsRevoked = false,
                        CreatedAt = now
                    });

                    _context.UserSecurityEvents.Add(new UserSecurityEvent
                    {
                        UserId = user.Id,
                        EventType = "DEVICE_REGISTERED",
                        DeviceId = cleanDeviceId,
                        DeviceName = deviceName,
                        IpAddress = cleanIp,
                        Details = $"ახალი მოწყობილობა დაემატა ({deviceName}).",
                        CreatedAt = now
                    });
                }
            }
            finally
            {
                sem.Release();
            }
        }

        _context.UserSecurityEvents.Add(new UserSecurityEvent
        {
            UserId = user.Id,
            EventType = string.IsNullOrWhiteSpace(loginEventType) ? "LOGIN" : loginEventType,
            DeviceId = cleanDeviceId,
            DeviceName = deviceName,
            IpAddress = cleanIp,
            Details = $"ავტორიზაცია ({deviceName}).",
            CreatedAt = now
        });

        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task<(bool Allowed, string? FailureReason)> ValidateOrTouchAuthenticatedDeviceAsync(
        Guid userId,
        bool isAdmin,
        string? deviceId,
        string? userAgent,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var cleanDeviceId = NormalizeDeviceId(deviceId);
        if (string.IsNullOrEmpty(cleanDeviceId))
        {
            return (true, null);
        }

        var now = _utcNow();
        var cleanIp = NormalizeIp(ipAddress);
        var (deviceName, browser, osName, deviceType) = ParseUserAgent(userAgent);

        var sem = DeviceBindLocks.GetOrAdd($"{userId}:{cleanDeviceId}", _ => new SemaphoreSlim(1, 1));
        await sem.WaitAsync(cancellationToken);
        try
        {
            var existing = await _context.UserDevices
                .FirstOrDefaultAsync(d => d.UserId == userId && d.DeviceId == cleanDeviceId, cancellationToken);

            if (existing != null)
            {
                if (existing.IsRevoked)
                {
                    return (false, "ეს მოწყობილობა გათიშულია. გთხოვთ შეხვიდეთ თავიდან.");
                }

                var ipChanged = !string.IsNullOrEmpty(cleanIp) &&
                                !string.Equals(existing.LastIpAddress, cleanIp, StringComparison.OrdinalIgnoreCase);
                var staleActivity = (now - existing.LastActiveAt) >= TimeSpan.FromMinutes(2);

                if (ipChanged || staleActivity)
                {
                    if (!string.IsNullOrEmpty(cleanIp))
                    {
                        existing.LastIpAddress = cleanIp;
                    }
                    existing.DeviceName = deviceName;
                    existing.Browser = browser;
                    existing.OsName = osName;
                    existing.DeviceType = deviceType;
                    existing.LastActiveAt = now;

                    if (ipChanged && ShouldLogDebounced($"ip:{userId}:{cleanIp}", TimeSpan.FromMinutes(20), now))
                    {
                        _context.UserSecurityEvents.Add(new UserSecurityEvent
                        {
                            UserId = userId,
                            EventType = "SESSION_IP_ACTIVE",
                            DeviceId = cleanDeviceId,
                            DeviceName = deviceName,
                            IpAddress = cleanIp,
                            Details = $"სესია გაგრძელდა ახალი IP მისამართიდან ({cleanIp}).",
                            CreatedAt = now
                        });
                    }

                    await _context.SaveChangesAsync(cancellationToken);
                }

                return (true, null);
            }

            // First time seeing this DeviceId on an already-authenticated token (e.g., pre-feature session or copied JWT)
            var activeCount = await _context.UserDevices
                .CountAsync(d => d.UserId == userId && !d.IsRevoked, cancellationToken);

            if (!isAdmin && activeCount >= MaxBoundDevices)
            {
                if (ShouldLogDebounced($"limit:{userId}:{cleanDeviceId}", TimeSpan.FromMinutes(2), now))
                {
                    _context.UserSecurityEvents.Add(new UserSecurityEvent
                    {
                        UserId = userId,
                        EventType = "DEVICE_LIMIT_BLOCKED",
                        DeviceId = cleanDeviceId,
                        DeviceName = deviceName,
                        IpAddress = cleanIp,
                        Details = $"უარყოფილი სესია: {activeCount}/{MaxBoundDevices} მოწყობილობის ლიმიტი ამოწურულია.",
                        CreatedAt = now
                    });
                    await _context.SaveChangesAsync(cancellationToken);
                }

                return (false, $"მიბმული მოწყობილობების ლიმიტი ({MaxBoundDevices}) ამოწურულია.");
            }

            _context.UserDevices.Add(new UserDevice
            {
                UserId = userId,
                DeviceId = cleanDeviceId,
                DeviceName = deviceName,
                Browser = browser,
                OsName = osName,
                DeviceType = deviceType,
                LastIpAddress = cleanIp,
                FirstSeenAt = now,
                LastActiveAt = now,
                IsRevoked = false,
                CreatedAt = now
            });

            _context.UserSecurityEvents.Add(new UserSecurityEvent
            {
                UserId = userId,
                EventType = "DEVICE_REGISTERED",
                DeviceId = cleanDeviceId,
                DeviceName = deviceName,
                IpAddress = cleanIp,
                Details = $"მოწყობილობა დარეგისტრირდა აქტიურ სესიაში ({deviceName}).",
                CreatedAt = now
            });

            await _context.SaveChangesAsync(cancellationToken);
            return (true, null);
        }
        finally
        {
            sem.Release();
        }
    }

    public async Task<UserDevicesOverviewDto> GetUserDevicesAsync(Guid userId, string? currentDeviceId)
    {
        var cleanCurrentId = NormalizeDeviceId(currentDeviceId);
        var devices = await _context.UserDevices
            .AsNoTracking()
            .Where(d => d.UserId == userId && !d.IsRevoked)
            .OrderByDescending(d => d.DeviceId == cleanCurrentId)
            .ThenByDescending(d => d.LastActiveAt)
            .ToListAsync();

        var mapped = devices.Select(d => MapDeviceDto(d, cleanCurrentId)).ToList();

        return new UserDevicesOverviewDto
        {
            MaxDevices = MaxBoundDevices,
            ActiveCount = mapped.Count,
            Devices = mapped
        };
    }

    public async Task<UserDevicesOverviewDto> RevokeUserDeviceAsync(Guid userId, Guid deviceRecordId, string? currentDeviceId)
    {
        var device = await _context.UserDevices
            .FirstOrDefaultAsync(d => d.Id == deviceRecordId && d.UserId == userId);

        if (device == null)
        {
            throw new KeyNotFoundException("მოწყობილობა ვერ მოიძებნა.");
        }

        var cleanCurrentId = NormalizeDeviceId(currentDeviceId);
        if (!string.IsNullOrEmpty(cleanCurrentId) &&
            string.Equals(device.DeviceId, cleanCurrentId, StringComparison.Ordinal))
        {
            throw new InvalidOperationException("მიმდინარე მოწყობილობის წაშლა აქედან შეუძლებელია — გამოიყენეთ სისტემიდან გამოსვლა.");
        }

        var now = _utcNow();
        if (!device.IsRevoked)
        {
            device.IsRevoked = true;
            device.RevokedAt = now;

            _context.UserSecurityEvents.Add(new UserSecurityEvent
            {
                UserId = userId,
                EventType = "DEVICE_REMOVED",
                DeviceId = device.DeviceId,
                DeviceName = device.DeviceName,
                IpAddress = device.LastIpAddress,
                Details = $"მომხმარებელმა წაშალა მოწყობილობა ({device.DeviceName}).",
                CreatedAt = now
            });

            await _context.SaveChangesAsync();
        }

        return await GetUserDevicesAsync(userId, currentDeviceId);
    }

    public async Task RevokeAllOtherDevicesAsync(Guid userId, string? keepDeviceId, string? ipAddress = null, string? userAgent = null)
    {
        var cleanKeepId = NormalizeDeviceId(keepDeviceId);
        var now = _utcNow();

        var otherDevices = await _context.UserDevices
            .Where(d => d.UserId == userId && !d.IsRevoked && d.DeviceId != cleanKeepId)
            .ToListAsync();

        foreach (var d in otherDevices)
        {
            d.IsRevoked = true;
            d.RevokedAt = now;
        }

        var (deviceName, _, _, _) = ParseUserAgent(userAgent);
        _context.UserSecurityEvents.Add(new UserSecurityEvent
        {
            UserId = userId,
            EventType = "LOGOUT_ALL",
            DeviceId = cleanKeepId,
            DeviceName = deviceName,
            IpAddress = NormalizeIp(ipAddress),
            Details = $"გათიშულია ყველა სხვა მოწყობილობა ({otherDevices.Count}).",
            CreatedAt = now
        });

        await _context.SaveChangesAsync();
    }

    public async Task LogSecurityEventAsync(
        Guid userId,
        string eventType,
        string? deviceId,
        string? userAgent,
        string? ipAddress,
        string? details = null,
        TimeSpan? debounceWindow = null)
    {
        var now = _utcNow();
        var cleanDeviceId = NormalizeDeviceId(deviceId);
        var cleanIp = NormalizeIp(ipAddress);

        if (debounceWindow.HasValue &&
            !ShouldLogDebounced($"{eventType}:{userId}:{cleanDeviceId}:{cleanIp}", debounceWindow.Value, now))
        {
            return;
        }

        var (deviceName, _, _, _) = ParseUserAgent(userAgent);
        _context.UserSecurityEvents.Add(new UserSecurityEvent
        {
            UserId = userId,
            EventType = eventType,
            DeviceId = cleanDeviceId,
            DeviceName = deviceName,
            IpAddress = cleanIp,
            Details = string.IsNullOrWhiteSpace(details) ? null : details.Trim()[..Math.Min(details.Trim().Length, 500)],
            CreatedAt = now
        });

        await _context.SaveChangesAsync();
    }

    public async Task<AdminSecurityOverviewDto> GetAdminSecurityOverviewAsync()
    {
        var now = _utcNow();
        var since7d = now.AddDays(-7);
        var since24h = now.AddHours(-24);

        var users = await _context.Users
            .AsNoTracking()
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.Role,
                u.AvatarUrl,
                u.IsSuspended,
                u.SuspensionReason,
                u.SuspendedAt,
                u.CreatedAt
            })
            .ToListAsync();

        var activeDevicesByUser = await _context.UserDevices
            .AsNoTracking()
            .Where(d => !d.IsRevoked)
            .GroupBy(d => d.UserId)
            .Select(g => new
            {
                UserId = g.Key,
                Count = g.Count(),
                LastIp = g.OrderByDescending(x => x.LastActiveAt).Select(x => x.LastIpAddress).FirstOrDefault(),
                LastActiveAt = g.Max(x => (DateTime?)x.LastActiveAt)
            })
            .ToDictionaryAsync(x => x.UserId);

        var recentEvents = await _context.UserSecurityEvents
            .AsNoTracking()
            .Where(e => e.CreatedAt >= since7d)
            .Select(e => new
            {
                e.UserId,
                e.EventType,
                e.IpAddress,
                e.CreatedAt
            })
            .ToListAsync();

        var eventsByUser = recentEvents.GroupBy(e => e.UserId).ToDictionary(g => g.Key, g => g.ToList());

        var accounts = new List<AdminSuspiciousUserDto>();
        foreach (var u in users)
        {
            activeDevicesByUser.TryGetValue(u.Id, out var devInfo);
            eventsByUser.TryGetValue(u.Id, out var userEvents);

            var activeDevicesCount = devInfo?.Count ?? 0;
            var concurrentBlocks = userEvents?.Count(e => e.EventType == "CONCURRENT_PLAYBACK_BLOCKED") ?? 0;
            var takeovers = userEvents?.Count(e => e.EventType == "PLAYBACK_TAKEOVER") ?? 0;
            var deviceLimitBlocks = userEvents?.Count(e => e.EventType == "DEVICE_LIMIT_BLOCKED") ?? 0;

            var uniqueIps7d = userEvents?
                .Where(e => !string.IsNullOrWhiteSpace(e.IpAddress))
                .Select(e => e.IpAddress!)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Count() ?? 0;

            var uniqueIps24h = userEvents?
                .Where(e => e.CreatedAt >= since24h && !string.IsNullOrWhiteSpace(e.IpAddress))
                .Select(e => e.IpAddress!)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Count() ?? 0;

            var lastEventAt = userEvents?.Max(e => (DateTime?)e.CreatedAt);
            var lastEventIp = userEvents?
                .OrderByDescending(e => e.CreatedAt)
                .Select(e => e.IpAddress)
                .FirstOrDefault(ip => !string.IsNullOrWhiteSpace(ip));

            var (score, level, reasons) = ComputeRisk(
                activeDevicesCount,
                uniqueIps24h,
                uniqueIps7d,
                concurrentBlocks,
                takeovers,
                deviceLimitBlocks,
                u.IsSuspended);

            if (score == 0 && activeDevicesCount == 0 && !u.IsSuspended && (userEvents == null || userEvents.Count == 0))
            {
                continue;
            }

            accounts.Add(new AdminSuspiciousUserDto
            {
                UserId = u.Id,
                FullName = u.FullName,
                Email = u.Email,
                Role = u.Role.ToString(),
                AvatarUrl = u.AvatarUrl,
                IsSuspended = u.IsSuspended,
                SuspensionReason = u.SuspensionReason,
                SuspendedAt = u.SuspendedAt,
                RiskScore = score,
                RiskLevel = level,
                RiskReasons = reasons,
                ActiveDevicesCount = activeDevicesCount,
                MaxDevices = MaxBoundDevices,
                UniqueIps24h = uniqueIps24h,
                UniqueIps7d = uniqueIps7d,
                ConcurrentBlocks7d = concurrentBlocks,
                Takeovers7d = takeovers,
                DeviceLimitBlocks7d = deviceLimitBlocks,
                LastIpAddress = devInfo?.LastIp ?? lastEventIp,
                LastActivityAt = devInfo?.LastActiveAt ?? lastEventAt
            });
        }

        var ordered = accounts
            .OrderByDescending(a => a.IsSuspended)
            .ThenByDescending(a => a.RiskScore)
            .ThenByDescending(a => a.ConcurrentBlocks7d + a.DeviceLimitBlocks7d)
            .ThenByDescending(a => a.LastActivityAt ?? DateTime.MinValue)
            .Take(100)
            .ToList();

        return new AdminSecurityOverviewDto
        {
            Summary = new AdminSecuritySummaryDto
            {
                TotalMonitoredAccounts = ordered.Count,
                HighRiskUsersCount = ordered.Count(a => a.RiskLevel == "High"),
                MediumRiskUsersCount = ordered.Count(a => a.RiskLevel == "Medium"),
                ConcurrentBlocks7d = recentEvents.Count(e => e.EventType == "CONCURRENT_PLAYBACK_BLOCKED"),
                Takeovers7d = recentEvents.Count(e => e.EventType == "PLAYBACK_TAKEOVER"),
                DeviceLimitBlocks7d = recentEvents.Count(e => e.EventType == "DEVICE_LIMIT_BLOCKED"),
                SuspendedAccountsCount = users.Count(u => u.IsSuspended)
            },
            Accounts = ordered
        };
    }

    public async Task<AdminUserSecurityDetailDto> GetAdminUserSecurityDetailAsync(Guid userId)
    {
        var overview = await GetAdminSecurityOverviewAsync();
        var userSummary = overview.Accounts.FirstOrDefault(a => a.UserId == userId);

        if (userSummary == null)
        {
            var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId)
                ?? throw new KeyNotFoundException("მომხმარებელი ვერ მოიძებნა.");

            userSummary = new AdminSuspiciousUserDto
            {
                UserId = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                Role = user.Role.ToString(),
                AvatarUrl = user.AvatarUrl,
                IsSuspended = user.IsSuspended,
                SuspensionReason = user.SuspensionReason,
                SuspendedAt = user.SuspendedAt,
                MaxDevices = MaxBoundDevices,
                RiskLevel = user.IsSuspended ? "High" : "Low",
                RiskScore = user.IsSuspended ? 100 : 0
            };
        }

        var devices = await _context.UserDevices
            .AsNoTracking()
            .Where(d => d.UserId == userId)
            .OrderBy(d => d.IsRevoked)
            .ThenByDescending(d => d.LastActiveAt)
            .ToListAsync();

        var events = await _context.UserSecurityEvents
            .AsNoTracking()
            .Where(e => e.UserId == userId)
            .OrderByDescending(e => e.CreatedAt)
            .Take(50)
            .ToListAsync();

        return new AdminUserSecurityDetailDto
        {
            UserSummary = userSummary,
            Devices = devices.Select(d => MapDeviceDto(d, null)).ToList(),
            RecentEvents = events.Select(e => new UserSecurityEventDto
            {
                Id = e.Id,
                EventType = e.EventType,
                EventLabel = MapEventLabel(e.EventType),
                DeviceId = e.DeviceId,
                DeviceName = e.DeviceName,
                IpAddress = e.IpAddress,
                Details = e.Details,
                CreatedAt = e.CreatedAt
            }).ToList()
        };
    }

    public async Task RevokeAllUserSessionsByAdminAsync(Guid userId, Guid adminId)
    {
        var user = await _context.Users.FindAsync(userId)
            ?? throw new KeyNotFoundException("მომხმარებელი ვერ მოიძებნა.");

        var now = _utcNow();
        user.TokenVersion++;
        user.UpdatedAt = now;

        var devices = await _context.UserDevices
            .Where(d => d.UserId == userId && !d.IsRevoked)
            .ToListAsync();

        foreach (var d in devices)
        {
            d.IsRevoked = true;
            d.RevokedAt = now;
        }

        _context.UserSecurityEvents.Add(new UserSecurityEvent
        {
            UserId = userId,
            EventType = "LOGOUT_ALL",
            Details = $"ადმინისტრატორმა ({adminId}) გააუქმა ყველა სესია და {devices.Count} მოწყობილობა.",
            CreatedAt = now
        });

        await _context.SaveChangesAsync();
    }

    public async Task SetUserSuspensionAsync(Guid userId, bool suspend, string? reason, Guid adminId)
    {
        if (userId == adminId && suspend)
        {
            throw new InvalidOperationException("საკუთარი ადმინისტრატორის ანგარიშის დაბლოკვა შეუძლებელია.");
        }

        var user = await _context.Users.FindAsync(userId)
            ?? throw new KeyNotFoundException("მომხმარებელი ვერ მოიძებნა.");

        var now = _utcNow();
        user.IsSuspended = suspend;
        user.SuspensionReason = suspend
            ? (string.IsNullOrWhiteSpace(reason) ? "საეჭვო აქტივობა / ექაუნთის გაზიარება" : reason.Trim())
            : null;
        user.SuspendedAt = suspend ? now : null;
        user.UpdatedAt = now;

        if (suspend)
        {
            user.TokenVersion++;
        }

        _context.UserSecurityEvents.Add(new UserSecurityEvent
        {
            UserId = userId,
            EventType = suspend ? "ACCOUNT_SUSPENDED" : "ACCOUNT_UNSUSPENDED",
            Details = suspend
                ? $"ანგარიში დაიბლოკა ადმინის მიერ: {user.SuspensionReason}"
                : "ანგარიში განიბლოკა ადმინის მიერ.",
            CreatedAt = now
        });

        await _context.SaveChangesAsync();
    }

    public static string BuildSuspensionMessage(string? reason) =>
        string.IsNullOrWhiteSpace(reason)
            ? "თქვენი ანგარიში დროებით შეზღუდულია უსაფრთხოების წესების დარღვევის გამო."
            : $"თქვენი ანგარიში დროებით შეზღუდულია: {reason}";

    public static (int Score, string Level, List<string> Reasons) ComputeRisk(
        int activeDevicesCount,
        int uniqueIps24h,
        int uniqueIps7d,
        int concurrentBlocks7d,
        int takeovers7d,
        int deviceLimitBlocks7d,
        bool isSuspended)
    {
        var score = 0;
        var reasons = new List<string>();

        if (concurrentBlocks7d > 0)
        {
            score += Math.Min(45, concurrentBlocks7d * 15);
            reasons.Add($"ერთდროული ყურების მცდელობა: {concurrentBlocks7d}");
        }

        if (deviceLimitBlocks7d > 0)
        {
            score += Math.Min(40, deviceLimitBlocks7d * 25);
            reasons.Add($"4-მოწყობილობის ლიმიტის გადაჭარბება: {deviceLimitBlocks7d}");
        }

        if (takeovers7d >= 2)
        {
            score += Math.Min(30, (takeovers7d - 1) * 10);
            reasons.Add($"ხშირი მოწყობილობის გადმორთვა: {takeovers7d}");
        }

        if (uniqueIps24h >= 4)
        {
            score += 30;
            reasons.Add($"{uniqueIps24h} განსხვავებული IP (24 სთ)");
        }
        else if (uniqueIps24h == 3)
        {
            score += 15;
            reasons.Add("3 განსხვავებული IP (24 სთ)");
        }

        if (uniqueIps7d >= 6)
        {
            score += 15;
            reasons.Add($"{uniqueIps7d} IP მისამართი (7 დღე)");
        }
        else if (uniqueIps7d >= 4)
        {
            score += 5;
        }

        if (activeDevicesCount >= MaxBoundDevices)
        {
            score += 10;
            reasons.Add($"მიბმულია მაქს. {activeDevicesCount}/{MaxBoundDevices} მოწყობილობა");
        }

        if (isSuspended)
        {
            score = Math.Max(score, 90);
            reasons.Insert(0, "ანგარიში დაბლოკილია");
        }

        score = Math.Clamp(score, 0, 100);
        var level = score >= 50 || isSuspended
            ? "High"
            : score >= 20
                ? "Medium"
                : "Low";

        return (score, level, reasons);
    }

    public static (string DeviceName, string Browser, string OsName, string DeviceType) ParseUserAgent(string? userAgent)
    {
        var ua = (userAgent ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(ua))
        {
            return ("უცნობი ბრაუზერი", "Unknown", "Unknown", "Desktop");
        }

        var browser = "ბრაუზერი";
        if (ua.Contains("Edg/", StringComparison.OrdinalIgnoreCase)) browser = "Edge";
        else if (ua.Contains("OPR/", StringComparison.OrdinalIgnoreCase) || ua.Contains("Opera", StringComparison.OrdinalIgnoreCase)) browser = "Opera";
        else if (ua.Contains("Chrome/", StringComparison.OrdinalIgnoreCase) && !ua.Contains("Edg/", StringComparison.OrdinalIgnoreCase)) browser = "Chrome";
        else if (ua.Contains("Firefox/", StringComparison.OrdinalIgnoreCase)) browser = "Firefox";
        else if (ua.Contains("Safari/", StringComparison.OrdinalIgnoreCase) && !ua.Contains("Chrome/", StringComparison.OrdinalIgnoreCase)) browser = "Safari";

        var osName = "Unknown OS";
        var deviceType = "Desktop";
        if (ua.Contains("iPhone", StringComparison.OrdinalIgnoreCase))
        {
            osName = "iPhone (iOS)";
            deviceType = "Mobile";
        }
        else if (ua.Contains("iPad", StringComparison.OrdinalIgnoreCase))
        {
            osName = "iPadOS";
            deviceType = "Tablet";
        }
        else if (ua.Contains("Android", StringComparison.OrdinalIgnoreCase))
        {
            osName = "Android";
            deviceType = ua.Contains("Mobile", StringComparison.OrdinalIgnoreCase) ? "Mobile" : "Tablet";
        }
        else if (ua.Contains("Windows", StringComparison.OrdinalIgnoreCase))
        {
            osName = "Windows";
        }
        else if (ua.Contains("Mac OS X", StringComparison.OrdinalIgnoreCase) || ua.Contains("Macintosh", StringComparison.OrdinalIgnoreCase))
        {
            osName = "macOS";
        }
        else if (ua.Contains("Linux", StringComparison.OrdinalIgnoreCase))
        {
            osName = "Linux";
        }

        return ($"{browser} • {osName}", browser, osName, deviceType);
    }

    private static UserDeviceDto MapDeviceDto(UserDevice d, string? currentDeviceId) => new()
    {
        Id = d.Id,
        DeviceId = d.DeviceId,
        DeviceName = d.DeviceName,
        Browser = d.Browser,
        OsName = d.OsName,
        DeviceType = d.DeviceType,
        LastIpAddress = d.LastIpAddress,
        FirstSeenAt = d.FirstSeenAt,
        LastActiveAt = d.LastActiveAt,
        IsCurrentDevice = !string.IsNullOrEmpty(currentDeviceId) && string.Equals(d.DeviceId, currentDeviceId, StringComparison.Ordinal),
        IsRevoked = d.IsRevoked,
        RevokedAt = d.RevokedAt
    };

    private static string MapEventLabel(string eventType) => eventType switch
    {
        "LOGIN" => "შესვლა (ელ-ფოსტა/პაროლი)",
        "GOOGLE_LOGIN" => "Google-ით შესვლა",
        "REGISTER" => "რეგისტრაცია",
        "DEVICE_REGISTERED" => "ახალი მოწყობილობა მიება",
        "DEVICE_LIMIT_BLOCKED" => "4 მოწყობილობის ლიმიტზე დაბლოკვა",
        "CONCURRENT_PLAYBACK_BLOCKED" => "ერთდროული ვიდეო ყურების დაბლოკვა",
        "PLAYBACK_TAKEOVER" => "სხვა მოწყობილობაზე ვიდეოს გადმორთვა",
        "DEVICE_REMOVED" => "მოწყობილობის წაშლა",
        "LOGOUT_ALL" => "ყველა სხვა სესიის გაუქმება",
        "SESSION_IP_ACTIVE" => "ახალი IP მისამართით აქტივობა",
        "ACCOUNT_SUSPENDED" => "ანგარიში დაიბლოკა",
        "ACCOUNT_UNSUSPENDED" => "ანგარიში განიბლოკა",
        _ => eventType
    };

    private static string NormalizeDeviceId(string? deviceId)
    {
        var trimmed = (deviceId ?? string.Empty).Trim();
        return trimmed.Length > 128 ? trimmed[..128] : trimmed;
    }

    private static string NormalizeIp(string? ipAddress)
    {
        var trimmed = (ipAddress ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(trimmed)) return string.Empty;
        return trimmed.Length > 64 ? trimmed[..64] : trimmed;
    }

    private static bool ShouldLogDebounced(string key, TimeSpan window, DateTime now)
    {
        if (DebouncedEvents.Count > 2000)
        {
            foreach (var k in DebouncedEvents.Keys.Take(500))
            {
                DebouncedEvents.TryRemove(k, out _);
            }
        }

        var accepted = false;
        DebouncedEvents.AddOrUpdate(
            key,
            _ =>
            {
                accepted = true;
                return now;
            },
            (_, prev) =>
            {
                if ((now - prev) >= window)
                {
                    accepted = true;
                    return now;
                }
                accepted = false;
                return prev;
            });

        return accepted;
    }
}
