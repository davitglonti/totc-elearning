using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Service managing real-time watch time tracking, anti-cheat validation,
/// student telemetry analytics, and instructor subscription pool payout shares.
/// </summary>
public interface IWatchTimeService
{
    /// <summary>
    /// Records heartbeats from active video playback with anti-cheat validation.
    /// Updates lesson progress, student enrollment watch time, and inserts/updates watch records.
    /// </summary>
    Task<RecordWatchTimeResponseDto> RecordWatchTimeAsync(Guid userId, Guid courseId, Guid lessonId, int watchedSeconds, int? currentPositionSeconds = null);

    /// <summary>
    /// Retrieves personalized watch time statistics and course progression metrics for a student.
    /// </summary>
    Task<StudentWatchStatsDto> GetStudentWatchStatsAsync(Guid userId);

    /// <summary>
    /// Computes platform-wide watch time telemetry, top watched courses, and proportional instructor payouts.
    /// </summary>
    Task<AdminWatchTimeAnalyticsDto> GetAdminWatchTimeAnalyticsAsync(DateTime? fromDate = null, DateTime? toDate = null, decimal? customPoolAmount = null);

    /// <summary>
    /// Calculates an instructor's total watch hours, platform pool percentage share, and estimated subscription earnings.
    /// </summary>
    Task<InstructorWatchTimeEarningsDto> GetInstructorWatchTimeEarningsAsync(Guid instructorId, decimal? customPoolAmount = null);
}
