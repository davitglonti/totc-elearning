using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Manages completion-gated 5-star per-lesson ratings, aggregates, and live event publishing.
/// </summary>
public class LessonRatingService : ILessonRatingService
{
    public const string LessonNotCompletedMessage = "ლექციის შესაფასებლად ჯერ სრულად დაასრულეთ ის.";
    private const int MaxCommentLength = 500;

    private readonly ElearningDbContext _context;
    private readonly ICourseAccessService _courseAccessService;
    private readonly ILessonRatingBroadcaster? _broadcaster;
    private readonly IMemoryCache? _cache;

    public LessonRatingService(
        ElearningDbContext context,
        ICourseAccessService? courseAccessService = null,
        ILessonRatingBroadcaster? broadcaster = null,
        IMemoryCache? cache = null)
    {
        _context = context;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
        _broadcaster = broadcaster;
        _cache = cache;
    }

    public async Task<LessonRatingSummaryDto> UpsertLessonRatingAsync(
        Guid lessonId,
        Guid userId,
        UpsertLessonRatingDto dto,
        CancellationToken cancellationToken = default)
    {
        if (dto == null)
        {
            throw new ArgumentException("Rating payload is required.");
        }

        if (dto.Rating < 1 || dto.Rating > 5)
        {
            throw new ArgumentOutOfRangeException(nameof(dto.Rating), "შეფასება უნდა იყოს 1-დან 5 ვარსკვლავამდე.");
        }

        var normalizedComment = string.IsNullOrWhiteSpace(dto.Comment)
            ? null
            : dto.Comment.Trim();

        if (normalizedComment != null && normalizedComment.Length > MaxCommentLength)
        {
            throw new ArgumentException($"კომენტარი არ უნდა აღემატებოდეს {MaxCommentLength} სიმბოლოს.");
        }

        var lesson = await LoadLessonWithCourseAsync(lessonId, cancellationToken)
            ?? throw new KeyNotFoundException("Lesson not found.");

        var course = lesson.Section!.Course!;
        var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new UnauthorizedAccessException("მომხმარებელი ვერ მოიძებნა.");

        var isInstructorOrAdmin = IsInstructorOrAdmin(user, course);
        if (!IsCoursePublished(course) && !isInstructorOrAdmin)
        {
            throw new UnauthorizedAccessException("This course is not currently published.");
        }

        var hasAccess = isInstructorOrAdmin
            || lesson.IsFreePreview
            || await _courseAccessService.HasCourseAccessAsync(user.Id, course.Id);

        if (!hasAccess)
        {
            throw new UnauthorizedAccessException("ლექციის შესაფასებლად საჭიროა კურსზე წვდომა.");
        }

        var hasCompletedLesson = await _context.LessonProgresses
            .AsNoTracking()
            .AnyAsync(lp => lp.UserId == user.Id && lp.LessonId == lessonId && lp.IsCompleted, cancellationToken);

        if (!hasCompletedLesson)
        {
            throw new LessonRatingNotCompletedException(LessonNotCompletedMessage);
        }

        var now = DateTime.UtcNow;
        var existing = await _context.LessonRatings
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(lr => lr.UserId == user.Id && lr.LessonId == lessonId, cancellationToken);

        if (existing == null)
        {
            existing = new LessonRating
            {
                UserId = user.Id,
                LessonId = lessonId,
                CourseId = course.Id,
                Rating = dto.Rating,
                Comment = normalizedComment,
                CreatedAt = now,
                UpdatedAt = now
            };
            _context.LessonRatings.Add(existing);
        }
        else
        {
            existing.CourseId = course.Id;
            existing.Rating = dto.Rating;
            existing.Comment = normalizedComment;
            existing.IsDeleted = false;
            existing.DeletedAt = null;
            existing.UpdatedAt = now;
        }

        await _context.SaveChangesAsync(cancellationToken);

        // Ensure cached catalog pages reflect updated lesson rating aggregates immediately.
        _cache?.Set(CourseService.CatalogCacheVersionKey, Guid.NewGuid().ToString("N"));

        var (averageRating, ratingsCount, distribution, updatedAt) =
            await ComputeLessonAggregateAsync(lessonId, cancellationToken);

        var effectiveUpdatedAt = updatedAt ?? now;

        _broadcaster?.Publish(new LessonRatingLiveEvent
        {
            LessonId = lessonId,
            CourseId = course.Id,
            AverageRating = averageRating,
            RatingsCount = ratingsCount,
            UpdatedAt = effectiveUpdatedAt
        });

        return new LessonRatingSummaryDto
        {
            LessonId = lessonId,
            CourseId = course.Id,
            MyRating = existing.Rating,
            MyComment = existing.Comment,
            AverageRating = averageRating,
            RatingsCount = ratingsCount,
            Distribution = distribution,
            UpdatedAt = effectiveUpdatedAt
        };
    }

    public async Task<LessonRatingDetailDto> GetLessonRatingAsync(
        Guid lessonId,
        Guid? userId,
        string? userEmail = null,
        CancellationToken cancellationToken = default)
    {
        var lesson = await LoadLessonWithCourseAsync(lessonId, cancellationToken)
            ?? throw new KeyNotFoundException("Lesson not found.");

        var course = lesson.Section!.Course!;
        User? user = null;
        if (userId.HasValue && userId.Value != Guid.Empty)
        {
            user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId.Value, cancellationToken);
        }
        if (user == null && !string.IsNullOrWhiteSpace(userEmail))
        {
            var normalizedEmail = userEmail.Trim().ToLower();
            user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail, cancellationToken);
        }

        var isInstructorOrAdmin = IsInstructorOrAdmin(user, course);
        if (!IsCoursePublished(course) && !isInstructorOrAdmin)
        {
            throw new KeyNotFoundException("Lesson not found.");
        }

        var canRate = false;
        int? myRating = null;
        string? myComment = null;

        if (user != null)
        {
            var hasAccess = isInstructorOrAdmin
                || lesson.IsFreePreview
                || await _courseAccessService.HasCourseAccessAsync(user.Id, course.Id);

            if (hasAccess)
            {
                canRate = await _context.LessonProgresses
                    .AsNoTracking()
                    .AnyAsync(lp => lp.UserId == user.Id && lp.LessonId == lessonId && lp.IsCompleted, cancellationToken);
            }

            var myRatingRow = await _context.LessonRatings
                .AsNoTracking()
                .Where(lr => lr.UserId == user.Id && lr.LessonId == lessonId)
                .Select(lr => new { lr.Rating, lr.Comment })
                .FirstOrDefaultAsync(cancellationToken);

            if (myRatingRow != null)
            {
                myRating = myRatingRow.Rating;
                myComment = myRatingRow.Comment;
            }
        }

        var (averageRating, ratingsCount, distribution, updatedAt) =
            await ComputeLessonAggregateAsync(lessonId, cancellationToken);

        return new LessonRatingDetailDto
        {
            LessonId = lessonId,
            CourseId = course.Id,
            MyRating = myRating,
            MyComment = myComment,
            CanRate = canRate,
            AverageRating = averageRating,
            RatingsCount = ratingsCount,
            Distribution = distribution,
            UpdatedAt = updatedAt
        };
    }

    private async Task<Lesson?> LoadLessonWithCourseAsync(Guid lessonId, CancellationToken cancellationToken)
    {
        return await _context.Lessons
            .AsNoTracking()
            .Include(l => l.Section)
                .ThenInclude(s => s!.Course)
                    .ThenInclude(c => c!.Instructor)
            .FirstOrDefaultAsync(l => l.Id == lessonId && l.Section != null && l.Section.Course != null, cancellationToken);
    }

    private async Task<(double AverageRating, int RatingsCount, Dictionary<string, int> Distribution, DateTime? UpdatedAt)>
        ComputeLessonAggregateAsync(Guid lessonId, CancellationToken cancellationToken)
    {
        var ratings = await _context.LessonRatings
            .AsNoTracking()
            .Where(lr => lr.LessonId == lessonId)
            .Select(lr => new { lr.Rating, lr.CreatedAt, lr.UpdatedAt })
            .ToListAsync(cancellationToken);

        var distribution = LessonRatingSummaryDto.CreateEmptyDistribution();
        if (ratings.Count == 0)
        {
            return (0.0, 0, distribution, null);
        }

        foreach (var r in ratings)
        {
            if (r.Rating is >= 1 and <= 5)
            {
                var key = r.Rating.ToString();
                distribution[key] = distribution[key] + 1;
            }
        }

        var average = Math.Round(ratings.Average(r => (double)r.Rating), 1);
        var updatedAt = ratings.Max(r => r.UpdatedAt ?? r.CreatedAt);

        return (average, ratings.Count, distribution, updatedAt);
    }

    private static bool IsCoursePublished(Course course) =>
        !course.IsDeleted
        && course.IsPublished
        && string.Equals(course.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase);

    private static bool IsInstructorOrAdmin(User? user, Course course) =>
        user != null && (
            user.Role == UserRole.Admin
            || course.InstructorId == user.Id
            || (!string.IsNullOrWhiteSpace(user.Email)
                && course.Instructor != null
                && string.Equals(course.Instructor.Email, user.Email, StringComparison.OrdinalIgnoreCase)));
}
