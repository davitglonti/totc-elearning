using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Gemini-powered AI Mentor endpoints for students and AI configuration endpoints for Admins.
/// </summary>
[Authorize]
public class AiController : BaseApiController
{
    private readonly IAiAssistantService _aiService;
    private readonly IStudentLearningInsightsService _insightsService;

    public AiController(IAiAssistantService aiService, IStudentLearningInsightsService insightsService)
    {
        _aiService = aiService;
        _insightsService = insightsService;
    }

    /// <summary>
    /// Returns AI assistant availability, subscription access, and daily quota status for the authenticated user.
    /// </summary>
    [HttpGet("status")]
    [ProducesResponseType(typeof(AiStatusDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStatus()
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();
        var status = await _aiService.GetUserStatusAsync(CurrentUserId.Value);
        return Ok(status);
    }

    /// <summary>
    /// Multi-turn AI mentor chat grounded in the active course, video analysis, and student's chosen project.
    /// </summary>
    [HttpPost("chat")]
    [ProducesResponseType(typeof(AiResponseDto), StatusCodes.Status200OK)]
    public Task<IActionResult> Chat([FromBody] AiChatRequestDto dto)
        => ExecuteAiActionAsync(() => _aiService.ChatAsync(CurrentUserId!.Value, dto));

    /// <summary>
    /// Generates a structured Georgian summary and key takeaways for a lesson.
    /// </summary>
    [HttpPost("summarize")]
    [ProducesResponseType(typeof(AiResponseDto), StatusCodes.Status200OK)]
    public Task<IActionResult> SummarizeLesson([FromBody] AiSummarizeRequestDto dto)
        => ExecuteAiActionAsync(() => _aiService.SummarizeLessonAsync(CurrentUserId!.Value, dto));

    /// <summary>
    /// Explains wrong quiz answers in Georgian for the authenticated student.
    /// </summary>
    [HttpPost("explain-quiz")]
    [ProducesResponseType(typeof(AiResponseDto), StatusCodes.Status200OK)]
    public Task<IActionResult> ExplainQuiz([FromBody] AiExplainQuizRequestDto dto)
        => ExecuteAiActionAsync(() => _aiService.ExplainQuizMistakesAsync(CurrentUserId!.Value, dto));

    /// <summary>
    /// Retrieves cached AI video analysis for a lesson if already analyzed.
    /// </summary>
    [HttpGet("lessons/{lessonId:guid}/analysis")]
    [ProducesResponseType(typeof(LessonAiAnalysisDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLessonAnalysis(Guid lessonId)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();
        return await ExecuteAiActionAsync(async () =>
        {
            var res = await _aiService.GetLessonAnalysisAsync(CurrentUserId.Value, lessonId);
            return (object?)res;
        });
    }

    /// <summary>
    /// Analyzes the lesson video (via Gemini Files API when MP4 is available, or lesson context) and caches timestamps & topics.
    /// </summary>
    [HttpPost("lessons/{lessonId:guid}/analyze")]
    [ProducesResponseType(typeof(LessonAiAnalysisDto), StatusCodes.Status200OK)]
    public Task<IActionResult> AnalyzeLessonVideo(Guid lessonId, [FromBody] AnalyzeLessonVideoRequestDto? dto)
        => ExecuteAiActionAsync(() => _aiService.AnalyzeLessonVideoAsync(CurrentUserId!.Value, lessonId, dto ?? new AnalyzeLessonVideoRequestDto()));

    /// <summary>
    /// Returns the cached lesson cheat sheet, or generates and caches it once for all students.
    /// </summary>
    [HttpGet("lessons/{lessonId:guid}/cheat-sheet")]
    [ProducesResponseType(typeof(LessonCheatSheetDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GetOrGenerateLessonCheatSheet(Guid lessonId)
        => ExecuteAiActionAsync(() => _aiService.GetOrGenerateLessonCheatSheetAsync(CurrentUserId!.Value, lessonId));

    /// <summary>
    /// Returns cached adaptive study materials &amp; practical examples for a lesson, or generates and caches them once for all students.
    /// </summary>
    [HttpGet("lessons/{lessonId:guid}/study-materials")]
    [ProducesResponseType(typeof(LessonStudyMaterialsDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GetOrGenerateLessonStudyMaterials(Guid lessonId, [FromQuery] bool forceRefresh = false)
        => ExecuteAiActionAsync(() => _aiService.GetOrGenerateLessonStudyMaterialsAsync(CurrentUserId!.Value, lessonId, forceRefresh));

    /// <summary>
    /// Extracts transcript and runs AI analysis directly from an uploaded video URL (for instructors before saving a lesson).
    /// </summary>
    [Authorize(Roles = "Instructor,Admin")]
    [HttpPost("video/analyze-url")]
    [ProducesResponseType(typeof(LessonAiAnalysisDto), StatusCodes.Status200OK)]
    public Task<IActionResult> AnalyzeVideoUrl([FromBody] ExtractVideoUrlRequestDto dto)
        => ExecuteAiActionAsync(() => _aiService.AnalyzeVideoUrlAsync(CurrentUserId!.Value, dto));

    /// <summary>
    /// Generates a short timestamped note based on the analyzed video at the specified second.
    /// </summary>
    [HttpPost("lessons/{lessonId:guid}/timestamp-note")]
    [ProducesResponseType(typeof(AiResponseDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GenerateTimestampNote(Guid lessonId, [FromBody] GenerateTimestampNoteRequestDto dto)
        => ExecuteAiActionAsync(() => _aiService.GenerateTimestampNoteAsync(CurrentUserId!.Value, lessonId, dto.Seconds));

    /// <summary>
    /// Gets the student's chosen personalized course project.
    /// </summary>
    [HttpGet("courses/{courseId:guid}/project")]
    [ProducesResponseType(typeof(StudentCourseProjectDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCourseProject(Guid courseId)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();
        return await ExecuteAiActionAsync(async () => (object?)await _aiService.GetCourseProjectAsync(CurrentUserId.Value, courseId));
    }

    /// <summary>
    /// Suggests creative, non-generic project ideas tailored to the course syllabus.
    /// </summary>
    [HttpPost("courses/{courseId:guid}/project/suggest")]
    [ProducesResponseType(typeof(List<SuggestedProjectIdeaDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> SuggestCourseProjects(Guid courseId)
        => ExecuteAiActionAsync(() => _aiService.SuggestCourseProjectsAsync(CurrentUserId!.Value, courseId));

    /// <summary>
    /// Saves or updates the student's chosen personalized project for a course.
    /// </summary>
    [HttpPut("courses/{courseId:guid}/project")]
    [ProducesResponseType(typeof(StudentCourseProjectDto), StatusCodes.Status200OK)]
    public Task<IActionResult> SaveCourseProject(Guid courseId, [FromBody] SaveStudentCourseProjectDto dto)
        => ExecuteAiActionAsync(() => _aiService.SaveCourseProjectAsync(CurrentUserId!.Value, courseId, dto));

    /// <summary>
    /// Gets the student's existing AI practical task for a lesson.
    /// </summary>
    [HttpGet("lessons/{lessonId:guid}/task")]
    [ProducesResponseType(typeof(StudentLessonTaskDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLessonTask(Guid lessonId)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();
        return await ExecuteAiActionAsync(async () => (object?)await _aiService.GetLessonTaskAsync(CurrentUserId.Value, lessonId));
    }

    /// <summary>
    /// Generates a practical assignment for the lesson grounded in the video analysis and tailored to the student's project.
    /// </summary>
    [HttpPost("lessons/{lessonId:guid}/task/generate")]
    [ProducesResponseType(typeof(StudentLessonTaskDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GenerateLessonTask(Guid lessonId)
        => ExecuteAiActionAsync(() => _aiService.GenerateLessonTaskAsync(CurrentUserId!.Value, lessonId));

    /// <summary>
    /// Submits the student's practical task solution for AI review and feedback.
    /// </summary>
    [HttpPost("lessons/{lessonId:guid}/task/submit")]
    [ProducesResponseType(typeof(StudentLessonTaskDto), StatusCodes.Status200OK)]
    public Task<IActionResult> SubmitLessonTask(Guid lessonId, [FromBody] SubmitLessonTaskDto dto)
        => ExecuteAiActionAsync(() => _aiService.SubmitLessonTaskAsync(CurrentUserId!.Value, lessonId, dto));

    /// <summary>
    /// Generates interactive quiz questions from the lesson's video analysis (for student practice or course authoring).
    /// </summary>
    [HttpPost("lessons/{lessonId:guid}/quiz/generate")]
    [ProducesResponseType(typeof(GeneratedLessonQuizDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GenerateLessonQuiz(Guid lessonId, [FromBody] GenerateQuizRequestDto? dto)
        => ExecuteAiActionAsync(() => _aiService.GenerateLessonQuizAsync(CurrentUserId!.Value, lessonId, dto ?? new GenerateQuizRequestDto()));

    /// <summary>
    /// Generates quiz questions from draft lesson metadata before a lesson is saved.
    /// </summary>
    [HttpPost("quiz/generate")]
    [ProducesResponseType(typeof(GeneratedLessonQuizDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GenerateDraftQuiz([FromBody] GenerateQuizRequestDto dto)
        => ExecuteAiActionAsync(() => _aiService.GenerateLessonQuizAsync(CurrentUserId!.Value, null, dto));

    /// <summary>
    /// Admin-only endpoint to retrieve AI settings, masked API key, and usage counters.
    /// </summary>
    [Authorize(Roles = "Admin")]
    [HttpGet("admin/settings")]
    [ProducesResponseType(typeof(AiAdminSettingsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAdminSettings()
    {
        var settings = await _aiService.GetAdminSettingsAsync();
        return Ok(settings);
    }

    /// <summary>
    /// Searches across all lessons, extracted video transcripts, summaries, and key moments within a course.
    /// </summary>
    [HttpGet("courses/{courseId:guid}/search")]
    [ProducesResponseType(typeof(List<CourseSearchResultDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> SearchCourseContent(Guid courseId, [FromQuery] string? q)
        => ExecuteAiActionAsync(() => _aiService.SearchCourseContentAsync(CurrentUserId!.Value, courseId, q ?? string.Empty));

    /// <summary>
    /// Returns today's due SM-2 spaced-repetition flashcards (default 5 cards) and daily review stats.
    /// </summary>
    [HttpGet("flashcards/due")]
    [ProducesResponseType(typeof(DailyFlashcardsResponseDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GetDueFlashcards([FromQuery] int limit = 5)
        => ExecuteAiActionAsync(() => _insightsService.GetDueFlashcardsAsync(CurrentUserId!.Value, limit));

    /// <summary>
    /// Records a student's SM-2 flashcard review quality ('again', 'hard', or 'easy') and reschedules NextReviewAt.
    /// </summary>
    [HttpPost("flashcards/{flashcardId:guid}/review")]
    [ProducesResponseType(typeof(ReviewFlashcardResultDto), StatusCodes.Status200OK)]
    public Task<IActionResult> ReviewFlashcard(Guid flashcardId, [FromBody] ReviewFlashcardRequestDto dto)
        => ExecuteAiActionAsync(() => _insightsService.ReviewFlashcardAsync(CurrentUserId!.Value, flashcardId, dto?.Quality ?? "easy"));

    /// <summary>
    /// Returns existing spaced-repetition flashcards for a specific lesson.
    /// </summary>
    [HttpGet("lessons/{lessonId:guid}/flashcards")]
    [ProducesResponseType(typeof(List<FlashcardDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetLessonFlashcards(Guid lessonId)
        => ExecuteAiActionAsync(() => _insightsService.GetLessonFlashcardsAsync(CurrentUserId!.Value, lessonId));

    /// <summary>
    /// Generates AI spaced-repetition flashcards from a lesson's cached video analysis / quiz bank.
    /// </summary>
    [HttpPost("lessons/{lessonId:guid}/flashcards/generate")]
    [ProducesResponseType(typeof(List<FlashcardDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GenerateLessonFlashcards(Guid lessonId)
        => ExecuteAiActionAsync(() => _insightsService.GenerateFlashcardsForLessonAsync(CurrentUserId!.Value, lessonId));

    /// <summary>
    /// Returns the student's Skill Gap Radar (strong & weak topics) with direct lesson + video timestamp links.
    /// </summary>
    [HttpGet("skill-gap")]
    [ProducesResponseType(typeof(SkillGapRadarResponseDto), StatusCodes.Status200OK)]
    public Task<IActionResult> GetSkillGapRadar([FromQuery] Guid? courseId = null, [FromQuery] bool forceRefresh = false)
        => ExecuteAiActionAsync(() => _insightsService.GetSkillGapRadarAsync(CurrentUserId!.Value, courseId, forceRefresh));

    /// <summary>
    /// Admin-only endpoint to update Gemini model, API key, daily limits, and subscription gating.
    /// </summary>
    [Authorize(Roles = "Admin")]
    [HttpPut("admin/settings")]
    [ProducesResponseType(typeof(AiAdminSettingsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateAdminSettings([FromBody] UpdateAiAdminSettingsDto dto)
    {
        var updated = await _aiService.UpdateAdminSettingsAsync(dto);
        return Ok(updated);
    }

    private async Task<IActionResult> ExecuteAiActionAsync<T>(Func<Task<T>> action)
    {
        if (!CurrentUserId.HasValue || CurrentUserId.Value == Guid.Empty) return Unauthorized();

        try
        {
            var result = await action();
            return Ok(result);
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message, requiresAiSubscription = true });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
