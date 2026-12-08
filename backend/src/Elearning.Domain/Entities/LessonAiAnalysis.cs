using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Cached AI analysis of a lesson's video and content (summary, topics, timestamps, practical concepts).
/// Analyzed once and reused across all students for chatting, smart notes, personalized tasks, and AI quizzes.
/// </summary>
public class LessonAiAnalysis : BaseEntity
{
    public Guid LessonId { get; set; }
    public Lesson? Lesson { get; set; }

    public string Summary { get; set; } = string.Empty;
    public string TopicsAndKeyPoints { get; set; } = string.Empty;
    public string TranscriptText { get; set; } = string.Empty;
    public string? TranscriptFilePath { get; set; }
    public string KeyTimestampsJson { get; set; } = "[]";
    public string PracticeConcept { get; set; } = string.Empty;
    public string SourceType { get; set; } = "LessonContext"; // "GeminiVideoFile" | "LessonContext" | "ManualTranscript"
    public string? AnalyzedVideoUrl { get; set; }
    public string? CheatSheetJson { get; set; }
    public string? StudyMaterialsJson { get; set; }
    public DateTime AnalyzedAt { get; set; } = DateTime.UtcNow;
}
