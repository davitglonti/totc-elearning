using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Per-user, per-calendar-day watch time log used to accurately power weekly study goal progress
/// and day-by-day charts (Mon–Sun) without leaking all-time cumulative totals into a single week or day.
/// </summary>
public class UserDailyWatchTime : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    /// <summary>
    /// Calendar date in yyyy-MM-dd format computed in the user's configured timezone (default UTC+4 Tbilisi).
    /// </summary>
    public string DateKey { get; set; } = string.Empty;

    /// <summary>
    /// Validated video playback seconds watched by this user on this specific calendar date.
    /// </summary>
    public int WatchedSeconds { get; set; }
}
