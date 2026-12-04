using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Manages SM-2 Spaced Repetition Flashcards and Skill Gap Radar analytics for students.
/// </summary>
public interface IStudentLearningInsightsService
{
    Task<DailyFlashcardsResponseDto> GetDueFlashcardsAsync(Guid userId, int limit = 5);
    Task<List<FlashcardDto>> GetLessonFlashcardsAsync(Guid userId, Guid lessonId);
    Task<ReviewFlashcardResultDto> ReviewFlashcardAsync(Guid userId, Guid flashcardId, string quality);
    Task<List<FlashcardDto>> GenerateFlashcardsForLessonAsync(Guid userId, Guid lessonId);
    Task SyncQuizMistakesToFlashcardsAsync(
        Guid userId,
        Guid courseId,
        Guid lessonId,
        IReadOnlyCollection<(Guid QuestionId, string QuestionText, string CorrectAnswer, string? Explanation, string? TopicTag)> mistakes);
    Task<SkillGapRadarResponseDto> GetSkillGapRadarAsync(Guid userId, Guid? courseId = null, bool forceRefresh = false);
}
