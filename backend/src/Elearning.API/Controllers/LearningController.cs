using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Endpoints powering the interactive student learning experience and lesson progression.
/// </summary>
[Authorize]
public class LearningController : BaseApiController
{
    private readonly IEnrollmentService _enrollmentService;
    private readonly IWatchTimeService _watchTimeService;

    public LearningController(IEnrollmentService enrollmentService, IWatchTimeService watchTimeService)
    {
        _enrollmentService = enrollmentService;
        _watchTimeService = watchTimeService;
    }

    /// <summary>
    /// Retrieve full course syllabus and unlocked lesson video streams for enrolled students.
    /// </summary>
    [HttpGet("/api/courses/{courseId:guid}/learn")]
    [ProducesResponseType(typeof(CourseLearnDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCourseContent(Guid courseId)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        try
        {
            var content = await _enrollmentService.GetCourseLearningContentAsync(courseId, CurrentUserId.Value, CurrentUserEmail);
            return Ok(content);
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Mark a lesson complete or update last watched position in seconds.
    /// </summary>
    [HttpPost("/api/lessons/{lessonId:guid}/complete")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CompleteLesson(Guid lessonId, [FromBody] CompleteLessonDto dto)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        try
        {
            var result = await _enrollmentService.CompleteLessonAsync(lessonId, CurrentUserId.Value, dto);
            return Ok(new { success = result, message = "Lesson progress recorded successfully." });
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Processes video playback heartbeat telemetry for authorized students and free previews.
    /// Anti-cheat validated: 1 to 30 seconds per heartbeat.
    /// </summary>
    [HttpPost("watch-time")]
    [ProducesResponseType(typeof(RecordWatchTimeResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RecordWatchTime([FromBody] RecordWatchTimeDto dto)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        if (dto.CourseId == Guid.Empty)
        {
            return BadRequest(new { message = "Valid CourseId is required." });
        }

        if (dto.LessonId == Guid.Empty)
        {
            return BadRequest(new { message = "Valid LessonId is required." });
        }

        try
        {
            var result = await _watchTimeService.RecordWatchTimeAsync(
                CurrentUserId.Value,
                dto.CourseId,
                dto.LessonId,
                dto.WatchedSeconds,
                dto.CurrentPositionSeconds);

            return Ok(result);
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (ArgumentOutOfRangeException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Retrieve learning telemetry and watch statistics for the authenticated student.
    /// </summary>
    [HttpGet("student-stats")]
    [ProducesResponseType(typeof(StudentWatchStatsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetStudentStats()
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        var stats = await _watchTimeService.GetStudentWatchStatsAsync(CurrentUserId.Value);
        return Ok(stats);
    }

    /// <summary>
    /// Retrieve the authenticated user's personal timestamped notes for a specific lesson.
    /// </summary>
    [HttpGet("/api/lessons/{lessonId:guid}/notes")]
    [ProducesResponseType(typeof(List<LessonNoteDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetLessonNotes(Guid lessonId)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        try
        {
            var notes = await _enrollmentService.GetLessonNotesAsync(lessonId, CurrentUserId.Value);
            return Ok(notes);
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Create a new personal timestamped note for a specific lesson.
    /// </summary>
    [HttpPost("/api/lessons/{lessonId:guid}/notes")]
    [ProducesResponseType(typeof(LessonNoteDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> AddLessonNote(Guid lessonId, [FromBody] CreateLessonNoteDto dto)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        try
        {
            var created = await _enrollmentService.AddLessonNoteAsync(lessonId, CurrentUserId.Value, dto);
            return StatusCode(StatusCodes.Status201Created, created);
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    /// <summary>
    /// Delete a personal timestamped note belonging to the authenticated user.
    /// </summary>
    [HttpDelete("/api/lessons/{lessonId:guid}/notes/{noteId:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteLessonNote(Guid lessonId, Guid noteId)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        try
        {
            await _enrollmentService.DeleteLessonNoteAsync(lessonId, noteId, CurrentUserId.Value);
            return Ok(new { success = true });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }
}
