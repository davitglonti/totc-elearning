using Elearning.Application.Interfaces;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// In-memory single-stream concurrency guard per user account.
/// Allows seamless lesson switching within the same browser tab (same SessionId)
/// while blocking simultaneous video playback from a second device or browser tab.
/// </summary>
public class PlaybackSessionService : IPlaybackSessionService
{
    private const int DefaultHeartbeatIntervalSeconds = 8;
    private const int DefaultLeaseSeconds = 25;
    private static readonly TimeSpan LeaseDuration = TimeSpan.FromSeconds(DefaultLeaseSeconds);

    private sealed record ActiveLease(
        string SessionId,
        string? MountId,
        Guid? CourseId,
        Guid? LessonId,
        DateTime LastSeenUtc
    );

    private readonly object _sync = new();
    private readonly Dictionary<Guid, ActiveLease> _leases = new();
    private readonly Func<DateTime> _utcNow;

    public PlaybackSessionService() : this(() => DateTime.UtcNow)
    {
    }

    public PlaybackSessionService(Func<DateTime> utcNow)
    {
        _utcNow = utcNow;
    }

    public PlaybackSessionResult Heartbeat(Guid userId, PlaybackHeartbeatRequest request)
    {
        var sessionId = (request.SessionId ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(sessionId))
        {
            return new PlaybackSessionResult(
                Allowed: false,
                Code: "INVALID_SESSION",
                Message: "სესიის იდენტიფიკატორი ვერ მოიძებნა.",
                HeartbeatIntervalSeconds: DefaultHeartbeatIntervalSeconds,
                LeaseSeconds: DefaultLeaseSeconds);
        }

        var now = _utcNow();
        lock (_sync)
        {
            PruneExpiredLocked(now);

            if (_leases.TryGetValue(userId, out var existing))
            {
                var isActive = (now - existing.LastSeenUtc) <= LeaseDuration;
                var isDifferentSession = !string.Equals(existing.SessionId, sessionId, StringComparison.Ordinal);

                if (isActive && isDifferentSession && !request.ForceTakeover)
                {
                    return new PlaybackSessionResult(
                        Allowed: false,
                        Code: "CONCURRENT_PLAYBACK",
                        Message: "ერთი მოწყობილობით უკვე ხდება ვიდეოს ყურება. ერთდროულად ყურება დაშვებულია მხოლოდ 1 მოწყობილობიდან.",
                        HeartbeatIntervalSeconds: DefaultHeartbeatIntervalSeconds,
                        LeaseSeconds: DefaultLeaseSeconds);
                }
            }

            _leases[userId] = new ActiveLease(
                SessionId: sessionId,
                MountId: string.IsNullOrWhiteSpace(request.MountId) ? null : request.MountId.Trim(),
                CourseId: request.CourseId,
                LessonId: request.LessonId,
                LastSeenUtc: now);

            return new PlaybackSessionResult(
                Allowed: true,
                Code: null,
                Message: null,
                HeartbeatIntervalSeconds: DefaultHeartbeatIntervalSeconds,
                LeaseSeconds: DefaultLeaseSeconds);
        }
    }

    public void Release(Guid userId, PlaybackReleaseRequest request)
    {
        var sessionId = (request.SessionId ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(sessionId)) return;

        var mountId = string.IsNullOrWhiteSpace(request.MountId) ? null : request.MountId.Trim();

        lock (_sync)
        {
            if (!_leases.TryGetValue(userId, out var existing)) return;
            if (!string.Equals(existing.SessionId, sessionId, StringComparison.Ordinal)) return;

            // If MountId is specified and a newer mount on the same tab has already taken over,
            // do not accidentally release the newer mount's lease.
            if (mountId != null &&
                existing.MountId != null &&
                !string.Equals(existing.MountId, mountId, StringComparison.Ordinal))
            {
                return;
            }

            _leases.Remove(userId);
        }
    }

    private void PruneExpiredLocked(DateTime now)
    {
        if (_leases.Count < 100) return;

        var expiredKeys = new List<Guid>();
        foreach (var kvp in _leases)
        {
            if ((now - kvp.Value.LastSeenUtc) > LeaseDuration)
            {
                expiredKeys.Add(kvp.Key);
            }
        }

        foreach (var key in expiredKeys)
        {
            _leases.Remove(key);
        }
    }
}
