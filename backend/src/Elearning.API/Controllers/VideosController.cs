using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Endpoints for delivering DRM tokenized video playback URLs.
/// Generates short-lived SHA-256 signed HLS, MP4, and iframe embed streams.
/// </summary>
[Authorize]
[ApiController]
[Route("api/videos")]
public class VideosController : BaseApiController
{
    private readonly IVideoService _videoService;
    private readonly IPlaybackSessionService _playbackSessionService;
    private readonly IDeviceSecurityService? _deviceSecurityService;

    public VideosController(
        IVideoService videoService,
        IPlaybackSessionService playbackSessionService,
        IDeviceSecurityService? deviceSecurityService = null)
    {
        _videoService = videoService;
        _playbackSessionService = playbackSessionService;
        _deviceSecurityService = deviceSecurityService;
    }

    /// <summary>
    /// Retrieve a time-limited (2-hour TTL) SHA-256 signed DRM playback token for a course lesson video.
    /// Access is strictly validated against course enrollment, active subscription, course authorship, or free preview.
    /// </summary>
    [HttpGet("{videoGuid}/signed-playback")]
    [ProducesResponseType(typeof(SignedVideoPlaybackDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetSignedPlayback(string videoGuid, [FromQuery] Guid? courseId = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        try
        {
            var signedPlayback = await _videoService.GetAuthorizedPlaybackAsync(CurrentUserId.Value, videoGuid, courseId);
            return Ok(signedPlayback);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                error = "Forbidden",
                message = ex.Message
            });
        }
    }

    /// <summary>
    /// Acquires or renews the single active video playback lease for the authenticated user.
    /// Returns Allowed=false when another device or browser tab is already watching.
    /// </summary>
    [HttpPost("playback-session/heartbeat")]
    [ProducesResponseType(typeof(PlaybackSessionResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> HeartbeatPlaybackSession([FromBody] PlaybackHeartbeatRequest request)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (request == null) return BadRequest(new { message = "Invalid playback session request." });

        var result = _playbackSessionService.Heartbeat(CurrentUserId.Value, request);

        if (_deviceSecurityService != null)
        {
            var (deviceId, userAgent, ipAddress) = Elearning.API.Security.HttpRequestContextHelper.Extract(HttpContext);
            if (!result.Allowed && string.Equals(result.Code, "CONCURRENT_PLAYBACK", StringComparison.Ordinal))
            {
                await _deviceSecurityService.LogSecurityEventAsync(
                    CurrentUserId.Value,
                    "CONCURRENT_PLAYBACK_BLOCKED",
                    deviceId,
                    userAgent,
                    ipAddress,
                    $"CourseId={request.CourseId}, LessonId={request.LessonId}",
                    TimeSpan.FromMinutes(2));
            }
            else if (result.Allowed && request.ForceTakeover)
            {
                await _deviceSecurityService.LogSecurityEventAsync(
                    CurrentUserId.Value,
                    "PLAYBACK_TAKEOVER",
                    deviceId,
                    userAgent,
                    ipAddress,
                    $"CourseId={request.CourseId}, LessonId={request.LessonId}",
                    TimeSpan.FromSeconds(15));
            }
        }

        return Ok(result);
    }

    /// <summary>
    /// Releases the active video playback lease when the player closes or unmounts.
    /// </summary>
    [HttpPost("playback-session/release")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public IActionResult ReleasePlaybackSession([FromBody] PlaybackReleaseRequest request)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();
        if (request != null)
        {
            _playbackSessionService.Release(CurrentUserId.Value, request);
        }

        return NoContent();
    }
}
