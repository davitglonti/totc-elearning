using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Endpoints for completion-gated 5-star per-lesson ratings and live SSE rating updates.
/// </summary>
public class LessonRatingsController : BaseApiController
{
    private static readonly JsonSerializerOptions SseJsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan KeepaliveInterval = TimeSpan.FromSeconds(25);

    private readonly ILessonRatingService _lessonRatingService;
    private readonly ILessonRatingBroadcaster _broadcaster;

    public LessonRatingsController(
        ILessonRatingService lessonRatingService,
        ILessonRatingBroadcaster broadcaster)
    {
        _lessonRatingService = lessonRatingService;
        _broadcaster = broadcaster;
    }

    /// <summary>
    /// Submit or update the authenticated student's 5-star rating for a completed lesson.
    /// </summary>
    [Authorize]
    [HttpPut("/api/lessons/{lessonId:guid}/rating")]
    [ProducesResponseType(typeof(LessonRatingSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpsertLessonRating(
        Guid lessonId,
        [FromBody] UpsertLessonRatingDto dto,
        CancellationToken cancellationToken)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty)
        {
            return Unauthorized();
        }

        try
        {
            var result = await _lessonRatingService.UpsertLessonRatingAsync(
                lessonId,
                CurrentUserId.Value,
                dto,
                cancellationToken);

            return Ok(result);
        }
        catch (LessonRatingNotCompletedException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message, message = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message, message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { error = ex.Message, message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { error = ex.Message, message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve live aggregate rating summary, distribution, and current user's rating/eligibility for a lesson.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("/api/lessons/{lessonId:guid}/rating")]
    [ProducesResponseType(typeof(LessonRatingDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetLessonRating(Guid lessonId, CancellationToken cancellationToken)
    {
        try
        {
            var result = await _lessonRatingService.GetLessonRatingAsync(
                lessonId,
                CurrentUserId,
                CurrentUserEmail,
                cancellationToken);

            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { error = ex.Message, message = ex.Message });
        }
    }

    /// <summary>
    /// Server-Sent Events (SSE) stream pushing real-time per-lesson rating updates.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("/api/ratings/stream")]
    public async Task StreamLessonRatings([FromQuery] Guid? courseId)
    {
        var cancellationToken = HttpContext.RequestAborted;

        HttpContext.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();
        Response.Headers.CacheControl = "no-cache";
        Response.Headers["X-Accel-Buffering"] = "no";
        Response.ContentType = "text/event-stream; charset=utf-8";

        try
        {
            await Response.WriteAsync(": connected\n\n", cancellationToken);
            await Response.Body.FlushAsync(cancellationToken);

            using var subscription = _broadcaster.Subscribe(courseId);

            while (!cancellationToken.IsCancellationRequested)
            {
                bool hasData;
                try
                {
                    using var keepaliveCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                    keepaliveCts.CancelAfter(KeepaliveInterval);
                    hasData = await subscription.Reader.WaitToReadAsync(keepaliveCts.Token);
                }
                catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    await Response.WriteAsync(": keepalive\n\n", cancellationToken);
                    await Response.Body.FlushAsync(cancellationToken);
                    continue;
                }

                if (!hasData)
                {
                    break;
                }

                while (subscription.Reader.TryRead(out var ratingEvent))
                {
                    var payload = JsonSerializer.Serialize(ratingEvent, SseJsonOptions);
                    await Response.WriteAsync($"event: lesson-rating\ndata: {payload}\n\n", cancellationToken);
                }

                await Response.Body.FlushAsync(cancellationToken);
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Client disconnected cleanly
        }
    }
}
