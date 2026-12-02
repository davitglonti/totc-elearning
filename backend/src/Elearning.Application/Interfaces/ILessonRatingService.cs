using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Service for submitting, updating, and querying completion-gated 5-star per-lesson ratings.
/// </summary>
public interface ILessonRatingService
{
    Task<LessonRatingSummaryDto> UpsertLessonRatingAsync(
        Guid lessonId,
        Guid userId,
        UpsertLessonRatingDto dto,
        CancellationToken cancellationToken = default);

    Task<LessonRatingDetailDto> GetLessonRatingAsync(
        Guid lessonId,
        Guid? userId,
        string? userEmail = null,
        CancellationToken cancellationToken = default);
}

public class LessonRatingNotCompletedException : UnauthorizedAccessException
{
    public LessonRatingNotCompletedException(string message) : base(message) { }
}
