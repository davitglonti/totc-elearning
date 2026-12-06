namespace Elearning.Application.Interfaces;

public sealed record PlaybackHeartbeatRequest(
    string SessionId,
    string? MountId = null,
    Guid? CourseId = null,
    Guid? LessonId = null,
    bool ForceTakeover = false
);

public sealed record PlaybackReleaseRequest(
    string SessionId,
    string? MountId = null
);

public sealed record PlaybackSessionResult(
    bool Allowed,
    string? Code = null,
    string? Message = null,
    int HeartbeatIntervalSeconds = 8,
    int LeaseSeconds = 25
);

/// <summary>
/// Tracks active video playback leases per user to enforce a single concurrent video stream per account.
/// </summary>
public interface IPlaybackSessionService
{
    PlaybackSessionResult Heartbeat(Guid userId, PlaybackHeartbeatRequest request);
    void Release(Guid userId, PlaybackReleaseRequest request);
}
