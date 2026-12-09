using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Public endpoints for browsing courses, searching, filtering, and syllabus inspection.
/// </summary>
public class CoursesController : BaseApiController
{
    private readonly ICourseService _courseService;
    private readonly ICourseAccessService? _courseAccessService;

    public CoursesController(ICourseService courseService, ICourseAccessService? courseAccessService = null)
    {
        _courseService = courseService;
        _courseAccessService = courseAccessService;
    }

    /// <summary>
    /// Retrieve courses with text search, category filtering, level, sorting, and pagination.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<CourseDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCourses([FromQuery] CourseFilterParams filterParams)
    {
        var result = await _courseService.GetCoursesAsync(filterParams);

        if (CurrentUserId.HasValue && _courseAccessService != null && result.Items.Count > 0)
        {
            var userId = CurrentUserId.Value;
            var clonedItems = new List<CourseDto>(result.Items.Count);
            foreach (var item in result.Items)
            {
                var hasAccess = await _courseAccessService.HasCourseAccessAsync(userId, item.Id);
                clonedItems.Add(new CourseDto
                {
                    Id = item.Id,
                    Title = item.Title,
                    Description = item.Description,
                    ThumbnailUrl = item.ThumbnailUrl,
                    Price = item.Price,
                    Level = item.Level,
                    CategoryName = item.CategoryName,
                    CategoryId = item.CategoryId,
                    InstructorName = item.InstructorName,
                    InstructorAvatar = item.InstructorAvatar,
                    InstructorId = item.InstructorId,
                    InstructorEmail = item.InstructorEmail,
                    AverageRating = item.AverageRating,
                    ReviewsCount = item.ReviewsCount,
                    LessonAverageRating = item.LessonAverageRating,
                    LessonRatingsCount = item.LessonRatingsCount,
                    TotalDurationMinutes = item.TotalDurationMinutes,
                    StudentsCount = item.StudentsCount,
                    IsPopular = item.IsPopular,
                    IsOpenAccess = item.IsOpenAccess,
                    HasAccess = hasAccess,
                    Slug = item.Slug,
                    SeoTitle = item.SeoTitle,
                    SeoDescription = item.SeoDescription,
                    SeoKeywords = item.SeoKeywords,
                    SeoNoIndex = item.SeoNoIndex,
                    CreatedAt = item.CreatedAt
                });
            }

            return Ok(new PagedResult<CourseDto>
            {
                Items = clonedItems,
                TotalCount = result.TotalCount,
                Page = result.Page,
                PageSize = result.PageSize
            });
        }

        return Ok(result);
    }

    /// <summary>
    /// Get full course details, syllabus sections, lessons preview, and reviews.
    /// </summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(CourseDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCourseById(Guid id)
    {
        var course = await _courseService.GetCourseByIdAsync(id, CurrentUserId, CurrentUserEmail);
        if (course == null) return NotFound(new { message = "Course not found." });

        return Ok(course);
    }
}
