using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Service providing Gemini-powered AI tutoring, lesson summaries, quiz explanations, and quota management.
/// </summary>
public interface IAiAssistantService
{
    Task<AiStatusDto> GetUserStatusAsync(Guid userId);
    Task<AiResponseDto> ChatAsync(Guid userId, AiChatRequestDto dto);
    Task<AiResponseDto> SummarizeLessonAsync(Guid userId, AiSummarizeRequestDto dto);
    Task<AiResponseDto> ExplainQuizMistakesAsync(Guid userId, AiExplainQuizRequestDto dto);
    Task<AiAdminSettingsDto> GetAdminSettingsAsync();
    Task<AiAdminSettingsDto> UpdateAdminSettingsAsync(UpdateAiAdminSettingsDto dto);

    // Video Analysis & Smart Timestamp Notes
    Task<LessonAiAnalysisDto?> GetLessonAnalysisAsync(Guid userId, Guid lessonId);
    Task<LessonAiAnalysisDto> AnalyzeLessonVideoAsync(Guid userId, Guid lessonId, AnalyzeLessonVideoRequestDto dto);
    Task<LessonCheatSheetDto> GetOrGenerateLessonCheatSheetAsync(Guid userId, Guid lessonId);
    Task<LessonStudyMaterialsDto> GetOrGenerateLessonStudyMaterialsAsync(Guid userId, Guid lessonId, bool forceRefresh = false);
    Task<LessonAiAnalysisDto> AnalyzeVideoUrlAsync(Guid userId, ExtractVideoUrlRequestDto dto);
    Task PreAnalyzeCourseVideosAsync(Guid courseId, Guid triggeredByUserId);
    Task<AiResponseDto> GenerateTimestampNoteAsync(Guid userId, Guid lessonId, int seconds);

    // Personalized Student Course Project & Tailored Practical Tasks
    Task<StudentCourseProjectDto?> GetCourseProjectAsync(Guid userId, Guid courseId);
    Task<List<SuggestedProjectIdeaDto>> SuggestCourseProjectsAsync(Guid userId, Guid courseId);
    Task<StudentCourseProjectDto> SaveCourseProjectAsync(Guid userId, Guid courseId, SaveStudentCourseProjectDto dto);

    Task<StudentLessonTaskDto?> GetLessonTaskAsync(Guid userId, Guid lessonId);
    Task<StudentLessonTaskDto> GenerateLessonTaskAsync(Guid userId, Guid lessonId);
    Task EnsureLessonQuizBankAsync(Guid lessonId, Guid userId);
    Task<List<CourseSearchResultDto>> SearchCourseContentAsync(Guid userId, Guid courseId, string query);
    Task<StudentLessonTaskDto> SubmitLessonTaskAsync(Guid userId, Guid lessonId, SubmitLessonTaskDto dto);

    // AI Quiz Generation from Video Analysis (Student practice & Instructor course builder)
    Task<GeneratedLessonQuizDto> GenerateLessonQuizAsync(Guid userId, Guid? lessonId, GenerateQuizRequestDto dto);
}
