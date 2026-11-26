using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Service encapsulating video access validation and DRM signed playback delivery.
/// </summary>
public class VideoService : IVideoService
{
    private readonly ElearningDbContext _context;
    private readonly IBunnyStreamService _bunnyStreamService;
    private readonly ICourseAccessService _courseAccessService;

    public VideoService(
        ElearningDbContext context,
        IBunnyStreamService bunnyStreamService,
        ICourseAccessService? courseAccessService = null)
    {
        _context = context;
        _bunnyStreamService = bunnyStreamService;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
    }

    public async Task<SignedVideoPlaybackDto> GetAuthorizedPlaybackAsync(
        Guid userId, 
        string videoGuid, 
        Guid? courseId = null, 
        int ttlSeconds = 7200)
    {
        if (string.IsNullOrWhiteSpace(videoGuid))
        {
            throw new KeyNotFoundException("Lesson or video not found.");
        }

        var cleanGuid = videoGuid.Trim();

        // 1. Locate the lesson and its parent section (strictly scoped when courseId is provided)
        Lesson? lesson = null;
        var query = _context.Lessons.Include(l => l.Section).AsNoTracking().AsQueryable();

        if (courseId.HasValue)
        {
            lesson = await query.FirstOrDefaultAsync(l =>
                l.Section != null && l.Section.CourseId == courseId.Value &&
                (l.Id.ToString() == cleanGuid ||
                 (l.VideoUrl != null && (l.VideoUrl == cleanGuid || l.VideoUrl.EndsWith("/" + cleanGuid) || l.VideoUrl.Contains("/" + cleanGuid + "?")))));
        }
        else
        {
            lesson = await query.FirstOrDefaultAsync(l =>
                l.Id.ToString() == cleanGuid ||
                (l.VideoUrl != null && (l.VideoUrl == cleanGuid || l.VideoUrl.EndsWith("/" + cleanGuid) || l.VideoUrl.Contains("/" + cleanGuid + "?"))));
        }

        if (lesson == null || lesson.Section == null)
        {
            throw new KeyNotFoundException("Lesson or video not found.");
        }

        var resolvedVideoId = !string.IsNullOrWhiteSpace(lesson.VideoUrl) ? lesson.VideoUrl : cleanGuid;
        if (Guid.TryParse(cleanGuid, out _) && lesson.Id.ToString() != cleanGuid && !cleanGuid.StartsWith("/"))
        {
            resolvedVideoId = cleanGuid;
        }
        else if (!string.IsNullOrWhiteSpace(lesson.VideoUrl) && lesson.VideoUrl.Contains("iframe.mediadelivery.net/embed/"))
        {
            var seg = lesson.VideoUrl.Split('?')[0].TrimEnd('/').Split('/').LastOrDefault();
            if (!string.IsNullOrWhiteSpace(seg)) resolvedVideoId = seg;
        }

        // 2. Validate parent course existence & caller visibility (never leak draft/pending/rejected courses)
        var parentCourseId = lesson.Section.CourseId;
        var course = await _context.Courses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == parentCourseId);
        if (course == null || course.IsDeleted)
        {
            throw new KeyNotFoundException("Lesson or video not found.");
        }

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
        {
            throw new UnauthorizedAccessException("User not found.");
        }

        var isAdmin = user.Role == UserRole.Admin;
        var isAuthor = course.InstructorId == user.Id;
        if (!isAuthor && !string.IsNullOrWhiteSpace(user.Email) && course.InstructorId != Guid.Empty)
        {
            var instructorEmail = await _context.Users
                .AsNoTracking()
                .Where(u => u.Id == course.InstructorId)
                .Select(u => u.Email)
                .FirstOrDefaultAsync();
            isAuthor = !string.IsNullOrWhiteSpace(instructorEmail)
                && string.Equals(instructorEmail, user.Email, StringComparison.OrdinalIgnoreCase);
        }

        var isPubliclyApproved = !course.IsDeleted
            && course.IsPublished
            && string.Equals(course.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase);

        if (!isPubliclyApproved && !isAdmin && !isAuthor)
        {
            throw new KeyNotFoundException("Lesson or video not found.");
        }

        // 3. Authorization Rule A: Free preview lessons on published+approved courses are accessible to authenticated users
        if (lesson.IsFreePreview)
        {
            return _bunnyStreamService.GenerateSignedPlayback(resolvedVideoId, ttlSeconds);
        }

        // 4. Authorization Rules B/C/D + B2B: Admin, course instructor, enrolled student, active Pro subscriber, or B2B licensed member
        if (await _courseAccessService.HasCourseAccessAsync(user.Id, parentCourseId))
        {
            return _bunnyStreamService.GenerateSignedPlayback(resolvedVideoId, ttlSeconds);
        }

        // 5. Deny access if none of the above criteria are satisfied
        throw new UnauthorizedAccessException("Active enrollment or subscription required to stream this video.");
    }
}
