namespace Elearning.Application.DTOs;

public class AiStatusDto
{
    public bool IsEnabled { get; set; }
    public bool IsConfigured { get; set; }
    public bool HasAccess { get; set; }
    public bool RequiresAiSubscription { get; set; }
    public int DailyLimitPerUser { get; set; }
    public int UsedToday { get; set; }
    public int RemainingToday { get; set; }
    public string Model { get; set; } = "gemini-3.5-flash-lite";
}

public class AiChatMessageDto
{
    public string Role { get; set; } = "user"; // "user" or "model"
    public string Text { get; set; } = string.Empty;
}

public class AiChatRequestDto
{
    public Guid? CourseId { get; set; }
    public Guid? LessonId { get; set; }
    public string Message { get; set; } = string.Empty;
    public List<AiChatMessageDto>? History { get; set; }
}

public class AiSummarizeRequestDto
{
    public Guid? CourseId { get; set; }
    public Guid LessonId { get; set; }
}

public class AiQuizMistakeDto
{
    public string QuestionText { get; set; } = string.Empty;
    public string UserAnswer { get; set; } = string.Empty;
    public string CorrectAnswer { get; set; } = string.Empty;
}

public class AiExplainQuizRequestDto
{
    public Guid? CourseId { get; set; }
    public Guid? LessonId { get; set; }
    public List<AiQuizMistakeDto> Mistakes { get; set; } = new();
}

public class AiResponseDto
{
    public string Reply { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public int UsedToday { get; set; }
    public int RemainingToday { get; set; }
    public int DailyLimitPerUser { get; set; }
}

public class AiAdminSettingsDto
{
    public bool IsEnabled { get; set; } = true;
    public string Model { get; set; } = "gemini-3.5-flash-lite";
    public int DailyLimitPerUser { get; set; } = 30;
    public bool RequireAiSubscription { get; set; } = true;
    public string SystemPrompt { get; set; } = string.Empty;
    public bool HasApiKey { get; set; }
    public string MaskedApiKey { get; set; } = string.Empty;
    public int TotalRequestsToday { get; set; }
    public int TotalRequestsAllTime { get; set; }
}

public class UpdateAiAdminSettingsDto
{
    public bool IsEnabled { get; set; } = true;
    public string Model { get; set; } = "gemini-3.5-flash-lite";
    public int DailyLimitPerUser { get; set; } = 30;
    public bool RequireAiSubscription { get; set; } = true;
    public string? SystemPrompt { get; set; }
    public string? ApiKey { get; set; }
}

public class VideoKeyTimestampDto
{
    public string Timestamp { get; set; } = "00:00";
    public int Seconds { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Note { get; set; } = string.Empty;
}

public class CheatSheetItemDto
{
    public string Label { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class LessonCheatSheetDto
{
    public Guid LessonId { get; set; }
    public string Title { get; set; } = string.Empty;
    public List<CheatSheetItemDto> KeyItems { get; set; } = new();
    public List<string> QuickRules { get; set; } = new();
    public bool IsCached { get; set; }
}

public class LessonAiAnalysisDto
{
    public Guid LessonId { get; set; }
    public string Summary { get; set; } = string.Empty;
    public string TopicsAndKeyPoints { get; set; } = string.Empty;
    public string TranscriptText { get; set; } = string.Empty;
    public string? TranscriptFileName { get; set; }
    public string PracticeConcept { get; set; } = string.Empty;
    public List<VideoKeyTimestampDto> KeyTimestamps { get; set; } = new();
    public LessonCheatSheetDto? CheatSheet { get; set; }
    public LessonStudyMaterialsDto? StudyMaterials { get; set; }
    public string SourceType { get; set; } = "LessonContext";
    public DateTime AnalyzedAt { get; set; }
}

public class StudyExampleItemDto
{
    public string Title { get; set; } = string.Empty;
    public string Kind { get; set; } = "case"; // "code" | "case" | "template" | "comparison"
    public string Summary { get; set; } = string.Empty;
    public string? CodeSnippet { get; set; }
    public string? CodeLanguage { get; set; }
    public string? BadExample { get; set; }
    public string? GoodExample { get; set; }
    public List<string> Steps { get; set; } = new();
    public string? AnswerOrResult { get; set; }
    public string? Explanation { get; set; }
}

public class StudyPitfallItemDto
{
    public string Mistake { get; set; } = string.Empty;
    public string Fix { get; set; } = string.Empty;
}

public class StudyTermItemDto
{
    public string Term { get; set; } = string.Empty;
    public string Explanation { get; set; } = string.Empty;
    public string? SearchHint { get; set; }
}

public class LessonStudyMaterialsDto
{
    public Guid LessonId { get; set; }
    public string DomainType { get; set; } = "general"; // "programming" | "design" | "business" | "general"
    public string Title { get; set; } = string.Empty;
    public List<StudyExampleItemDto> Examples { get; set; } = new();
    public List<StudyPitfallItemDto> CommonPitfalls { get; set; } = new();
    public List<StudyTermItemDto> KeyTerms { get; set; } = new();
    public bool IsCached { get; set; }
}

public class AnalyzeLessonVideoRequestDto
{
    public bool ForceRefresh { get; set; } = false;
    public string? ManualTranscript { get; set; }
    public string? VideoUrl { get; set; }
    public string? LessonTitle { get; set; }
    public int? DurationMinutes { get; set; }
}

public class ExtractVideoUrlRequestDto
{
    public string VideoUrl { get; set; } = string.Empty;
    public string? LessonTitle { get; set; }
    public int DurationMinutes { get; set; } = 10;
}

public class StudentCourseProjectDto
{
    public Guid CourseId { get; set; }
    public string ProjectTitle { get; set; } = string.Empty;
    public string ProjectDescription { get; set; } = string.Empty;
    public DateTime UpdatedAt { get; set; }
}

public class SaveStudentCourseProjectDto
{
    public string ProjectTitle { get; set; } = string.Empty;
    public string ProjectDescription { get; set; } = string.Empty;
}

public class SuggestedProjectIdeaDto
{
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Difficulty { get; set; } = "საშუალო";
}

public class StudentLessonTaskDto
{
    public Guid LessonId { get; set; }
    public string ProjectTitleSnapshot { get; set; } = string.Empty;
    public string TaskTitle { get; set; } = string.Empty;
    public string TaskInstructions { get; set; } = string.Empty;
    public string? StudentSubmission { get; set; }
    public string? AiFeedback { get; set; }
    public int? ScoreOutOf10 { get; set; }
    public string? AiImprovementSuggestions { get; set; }
    public bool IsCompleted { get; set; }
    public bool IsLocked { get; set; }
    public DateTime? CompletedAt { get; set; }
}

public class SubmitLessonTaskDto
{
    public string Submission { get; set; } = string.Empty;
}

public class GeneratedQuizQuestionDto
{
    public string QuestionText { get; set; } = string.Empty;
    public List<string> Options { get; set; } = new();
    public int CorrectIndex { get; set; }
    public string Explanation { get; set; } = string.Empty;
}

public class GeneratedLessonQuizDto
{
    public Guid LessonId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? TranscriptText { get; set; }
    public List<GeneratedQuizQuestionDto> Questions { get; set; } = new();
}

public class GenerateQuizRequestDto
{
    public int QuestionCount { get; set; } = 4;
    public string? FallbackTitle { get; set; }
    public string? FallbackVideoUrl { get; set; }
    public string? FallbackContentText { get; set; }
}

public class GenerateTimestampNoteRequestDto
{
    public int Seconds { get; set; }
}

public class CourseSearchResultDto
{
    public Guid LessonId { get; set; }
    public string LessonTitle { get; set; } = string.Empty;
    public string SectionTitle { get; set; } = string.Empty;
    public string MatchType { get; set; } = "transcript";
    public string Snippet { get; set; } = string.Empty;
    public string? TimestampLabel { get; set; }
    public int? Seconds { get; set; }
}
