using Elearning.Application.Interfaces;
using Elearning.Infrastructure.Services;
using Xunit;

namespace Elearning.UnitTests;

public class PlaybackSessionServiceTests
{
    [Fact]
    public void Heartbeat_BlocksSecondDevice_WhileFirstLeaseIsActive()
    {
        var now = new DateTime(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc);
        var service = new PlaybackSessionService(() => now);
        var userId = Guid.NewGuid();

        var first = service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-1", "mount-1"));
        Assert.True(first.Allowed);

        now = now.AddSeconds(10);
        var second = service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-2", "mount-2"));
        Assert.False(second.Allowed);
        Assert.Equal("CONCURRENT_PLAYBACK", second.Code);
        Assert.Contains("ერთი მოწყობილობით უკვე ხდება", second.Message);
    }

    [Fact]
    public void Heartbeat_AllowsSameTabSwitchingLessons_AndIgnoresStaleMountRelease()
    {
        var now = new DateTime(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc);
        var service = new PlaybackSessionService(() => now);
        var userId = Guid.NewGuid();

        Assert.True(service.Heartbeat(userId, new PlaybackHeartbeatRequest("tab-1", "lesson-mount-1")).Allowed);
        Assert.True(service.Heartbeat(userId, new PlaybackHeartbeatRequest("tab-1", "lesson-mount-2")).Allowed);

        // Stale release from lesson 1 must not clear lesson 2's lease
        service.Release(userId, new PlaybackReleaseRequest("tab-1", "lesson-mount-1"));

        var otherDevice = service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-2", "mount-x"));
        Assert.False(otherDevice.Allowed);
    }

    [Fact]
    public void Heartbeat_AllowsSecondDevice_AfterReleaseOrLeaseExpiryOrForceTakeover()
    {
        var now = new DateTime(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc);
        var service = new PlaybackSessionService(() => now);
        var userId = Guid.NewGuid();

        Assert.True(service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-1", "m1")).Allowed);

        // Force takeover switches active owner to device-2 and blocks device-1 on next heartbeat
        Assert.True(service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-2", "m2", ForceTakeover: true)).Allowed);
        Assert.False(service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-1", "m1")).Allowed);

        // Releasing device-2 immediately frees device-1
        service.Release(userId, new PlaybackReleaseRequest("device-2", "m2"));
        Assert.True(service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-1", "m1")).Allowed);

        // Lease expiry (>25s) frees device-2 automatically
        now = now.AddSeconds(30);
        Assert.True(service.Heartbeat(userId, new PlaybackHeartbeatRequest("device-2", "m2")).Allowed);
    }
}
