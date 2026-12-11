using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements course catalog querying, search, filtering, and authoring.
/// </summary>
public class CourseService : ICourseService
{
    public const string CatalogCacheVersionKey = "catalog_version";

    private readonly ElearningDbContext _context;
    private readonly IMemoryCache? _cache;
    private readonly ICourseAccessService _courseAccessService;
    private readonly INotificationService _notificationService;

    public CourseService(
        ElearningDbContext context,
        IMemoryCache? cache = null,
        ICourseAccessService? courseAccessService = null,
        INotificationService? notificationService = null)
    {
        _context = context;
        _cache = cache;
        _courseAccessService = courseAccessService ?? new CourseAccessService(_context);
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    public async Task<PagedResult<CourseDto>> GetCoursesAsync(CourseFilterParams filter)
    {
        var cacheVersion = _cache?.GetOrCreate(CatalogCacheVersionKey, _ => Guid.NewGuid().ToString("N")) ?? "0";
        var cacheKey = $"catalog_{cacheVersion}_{filter.Category}_{filter.Level}_{filter.MinPrice}_{filter.MaxPrice}_{filter.MinRating}_{filter.Duration}_{filter.PopularOnly}_{filter.SortBy}_{filter.Page}_{filter.PageSize}_{filter.Search}";
        if (_cache != null && _cache.TryGetValue(cacheKey, out PagedResult<CourseDto>? cached) && cached != null)
        {
            return cached;
        }

        var baseQuery = _context.Courses
            .AsNoTracking()
            .Where(c => c.IsPublished && c.ApprovalStatus == "Approved");

        // Search text in Title, Description, or Instructor
        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var search = filter.Search.Trim().ToLower();
            baseQuery = baseQuery.Where(c => c.Title.ToLower().Contains(search) ||
                                             c.Description.ToLower().Contains(search) ||
                                             (c.Instructor != null && c.Instructor.FullName.ToLower().Contains(search)));
        }

        // Category filter (slug or name)
        if (!string.IsNullOrWhiteSpace(filter.Category) && filter.Category != "All")
        {
            var cat = filter.Category.Trim().ToLower();
            baseQuery = baseQuery.Where(c => c.Category != null && (c.Category.Slug.ToLower() == cat || c.Category.Name.ToLower() == cat));
        }

        // Level filter
        if (filter.Level.HasValue)
        {
            baseQuery = baseQuery.Where(c => c.Level == filter.Level.Value);
        }

        // Price range
        if (filter.MinPrice.HasValue)
            baseQuery = baseQuery.Where(c => c.Price >= filter.MinPrice.Value);
        if (filter.MaxPrice.HasValue)
            baseQuery = baseQuery.Where(c => c.Price <= filter.MaxPrice.Value);

        // Rating filter (matches AverageRating calculation: 5.0 default when no reviews)
        if (filter.MinRating.HasValue && filter.MinRating.Value > 0)
        {
            var minRating = filter.MinRating.Value;
            baseQuery = baseQuery.Where(c =>
                (!c.Reviews.Any() && 5.0 >= minRating) ||
                (c.Reviews.Any() && c.Reviews.Average(r => (double)r.Rating) >= minRating));
        }

        // Duration bucket filter (total duration across sections & lessons in minutes)
        if (!string.IsNullOrWhiteSpace(filter.Duration))
        {
            var durationKey = filter.Duration.Trim().ToLowerInvariant();
            baseQuery = durationKey switch
            {
                "short" => baseQuery.Where(c => (c.Sections.SelectMany(s => s.Lessons).Sum(l => (int?)l.DurationMinutes) ?? 0) <= 300),
                "medium" => baseQuery.Where(c =>
                    (c.Sections.SelectMany(s => s.Lessons).Sum(l => (int?)l.DurationMinutes) ?? 0) > 300 &&
                    (c.Sections.SelectMany(s => s.Lessons).Sum(l => (int?)l.DurationMinutes) ?? 0) <= 1200),
                "long" => baseQuery.Where(c => (c.Sections.SelectMany(s => s.Lessons).Sum(l => (int?)l.DurationMinutes) ?? 0) > 1200),
                _ => baseQuery
            };
        }

        // Popular / Bestseller filter
        if (filter.PopularOnly == true)
        {
            baseQuery = baseQuery.Where(c => c.IsPopular);
        }

        var totalCount = await baseQuery.CountAsync();
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 50);

        // Sorting
        var sortedQuery = filter.SortBy?.ToLower() switch
        {
            "newest" => baseQuery.OrderByDescending(c => c.CreatedAt),
            "price_asc" => baseQuery.OrderBy(c => c.Price),
            "price_desc" => baseQuery.OrderByDescending(c => c.Price),
            "duration_asc" => baseQuery.OrderBy(c => c.Sections.SelectMany(s => s.Lessons).Sum(l => (int?)l.DurationMinutes) ?? 0),
            "duration_desc" => baseQuery.OrderByDescending(c => c.Sections.SelectMany(s => s.Lessons).Sum(l => (int?)l.DurationMinutes) ?? 0),
            "rating" => baseQuery.OrderByDescending(c => c.Reviews.Any() ? c.Reviews.Average(r => r.Rating) : 0).ThenByDescending(c => c.Enrollments.Count),
            _ => baseQuery.OrderByDescending(c => c.IsPopular)
                          .ThenByDescending(c => c.Enrollments.Count)
                          .ThenByDescending(c => c.Reviews.Any() ? c.Reviews.Average(r => r.Rating) : 0)
                          .ThenByDescending(c => c.CreatedAt) // default "popular"
        };

        var items = await sortedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new CourseDto
            {
                Id = c.Id,
                Title = c.Title,
                Description = c.Description,
                ThumbnailUrl = c.ThumbnailUrl,
                Price = c.Price,
                Level = c.Level.ToString(),
                CategoryName = c.Category != null ? c.Category.Name : string.Empty,
                CategoryId = c.CategoryId,
                InstructorName = c.Instructor != null ? c.Instructor.FullName : string.Empty,
                InstructorAvatar = c.Instructor != null ? c.Instructor.AvatarUrl : null,
                InstructorId = c.InstructorId,
                InstructorEmail = string.Empty, // Do not expose private account email in public catalog
                AverageRating = c.Reviews.Any() ? Math.Round(c.Reviews.Average(r => r.Rating), 1) : 5.0,
                ReviewsCount = c.Reviews.Count,
                TotalDurationMinutes = c.Sections.SelectMany(s => s.Lessons).Sum(l => (int?)l.DurationMinutes) ?? 0,
                StudentsCount = c.Enrollments.Count,
                IsPopular = c.IsPopular,
                IsOpenAccess = c.IsOpenAccess,
                Slug = c.Slug,
                SeoTitle = c.SeoTitle,
                SeoDescription = c.SeoDescription,
                SeoKeywords = c.SeoKeywords,
                SeoNoIndex = c.SeoNoIndex,
                CreatedAt = c.CreatedAt
            })
            .ToListAsync();

        if (items.Count > 0)
        {
            var courseIds = items.Select(i => i.Id).ToList();
            var ratingAggregates = await _context.LessonRatings
                .AsNoTracking()
                .Where(lr => courseIds.Contains(lr.CourseId))
                .GroupBy(lr => lr.CourseId)
                .Select(g => new
                {
                    CourseId = g.Key,
                    AverageRating = g.Average(x => (double)x.Rating),
                    RatingsCount = g.Count()
                })
                .ToDictionaryAsync(x => x.CourseId);

            foreach (var item in items)
            {
                if (ratingAggregates.TryGetValue(item.Id, out var agg))
                {
                    item.LessonAverageRating = Math.Round(agg.AverageRating, 1);
                    item.LessonRatingsCount = agg.RatingsCount;
                }
            }
        }

        var result = new PagedResult<CourseDto>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        };

        _cache?.Set(cacheKey, result, TimeSpan.FromSeconds(60));
        return result;
    }

    public async Task<CourseDetailDto?> GetCourseByIdAsync(Guid courseId, Guid? currentUserId, string? currentUserEmail = null)
    {
        var course = await _context.Courses
            .AsNoTracking()
            .AsSplitQuery()
            .Include(c => c.Category)
            .Include(c => c.Instructor)
            .Include(c => c.Sections.OrderBy(s => s.OrderIndex))
                .ThenInclude(s => s.Lessons.OrderBy(l => l.OrderIndex))
            .Include(c => c.Reviews.OrderByDescending(r => r.CreatedAt)).ThenInclude(r => r.User)
            .Include(c => c.Enrollments)
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null) return null;

        User? user = null;
        if (currentUserId.HasValue)
        {
            user = await _context.Users.FindAsync(currentUserId.Value);
        }
        if (user == null && !string.IsNullOrWhiteSpace(currentUserEmail))
        {
            user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == currentUserEmail.ToLower());
        }

        var isInstructorOrAdmin = user != null && (user.Role == Domain.Enums.UserRole.Admin || course.InstructorId == user.Id || (!string.IsNullOrWhiteSpace(user.Email) && course.Instructor != null && course.Instructor.Email.ToLower() == user.Email.ToLower()));
        var isPubliclyPublished = !course.IsDeleted
            && course.IsPublished
            && string.Equals(course.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase);

        if (!isPubliclyPublished && !isInstructorOrAdmin)
        {
            return null;
        }

        var isEnrolled = isInstructorOrAdmin || (user != null && await _courseAccessService.HasCourseAccessAsync(user.Id, courseId));

        var courseLessonRatings = await _context.LessonRatings
            .AsNoTracking()
            .Where(lr => lr.CourseId == courseId)
            .Select(lr => new { lr.LessonId, lr.Rating })
            .ToListAsync();

        var lessonRatingMap = courseLessonRatings
            .GroupBy(lr => lr.LessonId)
            .ToDictionary(
                g => g.Key,
                g => (AverageRating: Math.Round(g.Average(x => (double)x.Rating), 1), RatingsCount: g.Count()));

        var courseLessonRatingsCount = courseLessonRatings.Count;
        var courseLessonAverageRating = courseLessonRatingsCount > 0
            ? Math.Round(courseLessonRatings.Average(x => (double)x.Rating), 1)
            : 0.0;

        var dto = new CourseDetailDto
        {
            Id = course.Id,
            Title = course.Title,
            Description = course.Description,
            ThumbnailUrl = course.ThumbnailUrl,
            Price = course.Price,
            Level = course.Level.ToString(),
            CategoryName = course.Category?.Name ?? string.Empty,
            CategoryId = course.CategoryId,
            InstructorName = course.Instructor?.FullName ?? string.Empty,
            InstructorAvatar = course.Instructor?.AvatarUrl,
            InstructorId = course.InstructorId,
            InstructorEmail = string.Empty, // Do not expose private account email in public course detail
            AverageRating = course.Reviews.Any() ? Math.Round(course.Reviews.Average(r => r.Rating), 1) : 5.0,
            ReviewsCount = course.Reviews.Count,
            LessonAverageRating = courseLessonAverageRating,
            LessonRatingsCount = courseLessonRatingsCount,
            TotalDurationMinutes = course.Sections.SelectMany(s => s.Lessons).Sum(l => l.DurationMinutes),
            StudentsCount = course.Enrollments.Count,
            IsPopular = course.IsPopular,
            IsOpenAccess = course.IsOpenAccess,
            Slug = course.Slug,
            SeoTitle = course.SeoTitle,
            SeoDescription = course.SeoDescription,
            SeoKeywords = course.SeoKeywords,
            SeoNoIndex = course.SeoNoIndex,
            CreatedAt = course.CreatedAt,
            IsEnrolled = isEnrolled,
            Sections = course.Sections.Select(s => new SectionDto
            {
                Id = s.Id,
                Title = s.Title,
                OrderIndex = s.OrderIndex,
                Lessons = s.Lessons.Select(l =>
                {
                    lessonRatingMap.TryGetValue(l.Id, out var lessonRating);
                    return new LessonDto
                    {
                        Id = l.Id,
                        Title = l.Title,
                        VideoUrl = (isEnrolled || l.IsFreePreview) ? l.VideoUrl : null,
                        DurationMinutes = l.DurationMinutes,
                        ContentText = (isEnrolled || l.IsFreePreview) ? l.ContentText : null,
                        IsFreePreview = l.IsFreePreview,
                        OrderIndex = l.OrderIndex,
                        AverageRating = lessonRating.AverageRating,
                        RatingsCount = lessonRating.RatingsCount
                    };
                }).ToList()
            }).ToList(),
            RecentReviews = course.Reviews.Take(5).Select(r => new ReviewDto
            {
                Id = r.Id,
                UserId = r.UserId,
                UserName = r.User?.FullName ?? "Student",
                UserAvatar = r.User?.AvatarUrl,
                Rating = r.Rating,
                Comment = r.Comment,
                CreatedAt = r.CreatedAt
            }).ToList()
        };

        return dto;
    }

    public async Task<List<CategoryDto>> GetCategoriesAsync()
    {
        return await _context.Categories
            .AsNoTracking()
            .Select(c => new CategoryDto
            {
                Id = c.Id,
                Name = c.Name,
                Slug = c.Slug,
                IconUrl = c.IconUrl,
                CoursesCount = c.Courses.Count(course => !course.IsDeleted && course.IsPublished && course.ApprovalStatus == "Approved")
            })
            .ToListAsync();
    }

    public async Task<CategoryDto> CreateCategoryAsync(CreateCategoryDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
            throw new ArgumentException("Category name is required.");

        var slug = string.IsNullOrWhiteSpace(dto.Slug)
            ? dto.Name.Trim().ToLower().Replace(" ", "-").Replace("/", "-")
            : dto.Slug.Trim().ToLower();

        var existingSlug = await _context.Categories.AnyAsync(c => c.Slug == slug);
        if (existingSlug)
        {
            slug = $"{slug}-{Guid.NewGuid().ToString("N")[..4]}";
        }

        var category = new Category
        {
            Name = dto.Name.Trim(),
            Slug = slug,
            IconUrl = dto.IconUrl?.Trim()
        };

        _context.Categories.Add(category);
        await _context.SaveChangesAsync();

        return new CategoryDto
        {
            Id = category.Id,
            Name = category.Name,
            Slug = category.Slug,
            IconUrl = category.IconUrl,
            CoursesCount = 0
        };
    }

    public async Task<CategoryDto> UpdateCategoryAsync(Guid id, UpdateCategoryDto dto)
    {
        var category = await _context.Categories
            .Include(c => c.Courses)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (category == null)
            throw new KeyNotFoundException("Category not found.");

        if (!string.IsNullOrWhiteSpace(dto.Name))
            category.Name = dto.Name.Trim();

        if (!string.IsNullOrWhiteSpace(dto.Slug))
        {
            var slug = dto.Slug.Trim().ToLower();
            var slugInUse = await _context.Categories.AnyAsync(c => c.Id != id && c.Slug == slug);
            if (slugInUse)
                throw new InvalidOperationException($"Slug '{slug}' is already in use by another category.");
            category.Slug = slug;
        }

        if (dto.IconUrl != null)
            category.IconUrl = dto.IconUrl.Trim();

        category.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return new CategoryDto
        {
            Id = category.Id,
            Name = category.Name,
            Slug = category.Slug,
            IconUrl = category.IconUrl,
            CoursesCount = category.Courses.Count(c => c.IsPublished)
        };
    }

    public async Task<bool> DeleteCategoryAsync(Guid id)
    {
        var category = await _context.Categories
            .Include(c => c.Courses)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (category == null)
            throw new KeyNotFoundException("Category not found.");

        if (category.Courses.Any(c => !c.IsDeleted))
            throw new InvalidOperationException($"Cannot delete category '{category.Name}' because {category.Courses.Count(c => !c.IsDeleted)} course(s) are assigned to it.");

        _context.Categories.Remove(category);
        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<bool> ToggleCoursePopularAsync(Guid courseId)
    {
        var course = await _context.Courses.FirstOrDefaultAsync(c => c.Id == courseId);
        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        course.IsPopular = !course.IsPopular;
        course.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return course.IsPopular;
    }

    public async Task<CourseDto> CreateCourseAsync(Guid instructorId, CreateCourseDto dto)
    {
        var course = new Course
        {
            Title = dto.Title.Trim(),
            Description = dto.Description.Trim(),
            ThumbnailUrl = dto.ThumbnailUrl,
            Price = dto.Price,
            Level = dto.Level,
            CategoryId = dto.CategoryId,
            InstructorId = instructorId,
            ApprovalStatus = "PendingApproval",
            IsPublished = false,
            IsOpenAccess = dto.IsOpenAccess
        };

        _context.Courses.Add(course);
        await _context.SaveChangesAsync();

        await _context.Entry(course).Reference(c => c.Category).LoadAsync();
        await _context.Entry(course).Reference(c => c.Instructor).LoadAsync();

        return MapToDto(course);
    }

    public async Task<CourseDto> UpdateCourseAsync(Guid courseId, Guid instructorId, bool isAdmin, UpdateCourseDto dto)
    {
        var course = await _context.Courses
            .Include(c => c.Category)
            .Include(c => c.Instructor)
            .FirstOrDefaultAsync(c => c.Id == courseId);

        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        if (!isAdmin && course.InstructorId != instructorId)
            throw new UnauthorizedAccessException("You are not authorized to edit this course.");

        if (!string.IsNullOrWhiteSpace(dto.Title)) course.Title = dto.Title.Trim();
        if (!string.IsNullOrWhiteSpace(dto.Description)) course.Description = dto.Description.Trim();
        if (!string.IsNullOrWhiteSpace(dto.ThumbnailUrl)) course.ThumbnailUrl = dto.ThumbnailUrl.Trim();
        if (dto.Price.HasValue) course.Price = dto.Price.Value;
        if (dto.Level.HasValue) course.Level = dto.Level.Value;
        if (dto.CategoryId.HasValue) course.CategoryId = dto.CategoryId.Value;
        if (dto.IsPublished.HasValue)
        {
            if (dto.IsPublished.Value && !isAdmin && !string.Equals(course.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Course cannot be published until it has been approved by an administrator.");
            }
            course.IsPublished = dto.IsPublished.Value;
        }
        if (dto.IsOpenAccess.HasValue) course.IsOpenAccess = dto.IsOpenAccess.Value;

        await _context.SaveChangesAsync();

        if (course.IsPublished)
        {
            await _notificationService.NotifyCourseStudentsAsync(
                course.Id,
                NotificationType.CourseUpdated,
                "კურსი განახლდა",
                $"კურსი «{course.Title}» განახლდა.",
                targetPage: "course-detail",
                deduplicateWindow: TimeSpan.FromMinutes(60));
        }

        var lessonRatings = await _context.LessonRatings
            .AsNoTracking()
            .Where(lr => lr.CourseId == course.Id)
            .Select(lr => lr.Rating)
            .ToListAsync();

        return MapToDto(
            course,
            lessonRatings.Count > 0 ? Math.Round(lessonRatings.Average(r => (double)r), 1) : 0.0,
            lessonRatings.Count);
    }

    public async Task<SectionDto> AddSectionAsync(Guid courseId, Guid instructorId, bool isAdmin, CreateSectionDto dto)
    {
        var course = await _context.Courses.FindAsync(courseId);
        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        if (!isAdmin && course.InstructorId != instructorId)
            throw new UnauthorizedAccessException("Not authorized to add sections to this course.");

        var section = new Section
        {
            CourseId = courseId,
            Title = dto.Title.Trim(),
            OrderIndex = dto.OrderIndex
        };

        _context.Sections.Add(section);
        await _context.SaveChangesAsync();

        if (course.IsPublished)
        {
            await _notificationService.NotifyCourseStudentsAsync(
                course.Id,
                NotificationType.CourseUpdated,
                "კურსი განახლდა",
                $"კურსს «{course.Title}» დაემატა ახალი მოდული: «{section.Title}».",
                targetPage: "course-detail",
                deduplicateWindow: TimeSpan.FromMinutes(60));
        }

        return new SectionDto
        {
            Id = section.Id,
            Title = section.Title,
            OrderIndex = section.OrderIndex,
            Lessons = new List<LessonDto>()
        };
    }

    public async Task<LessonDto> AddLessonAsync(Guid sectionId, Guid instructorId, bool isAdmin, CreateLessonDto dto)
    {
        var section = await _context.Sections.Include(s => s.Course).FirstOrDefaultAsync(s => s.Id == sectionId);
        if (section == null)
            throw new KeyNotFoundException("Section not found.");

        if (!isAdmin && section.Course?.InstructorId != instructorId)
            throw new UnauthorizedAccessException("Not authorized to add lessons to this course.");

        var lesson = new Lesson
        {
            SectionId = sectionId,
            Title = dto.Title.Trim(),
            VideoUrl = dto.VideoUrl,
            DurationMinutes = dto.DurationMinutes,
            ContentText = dto.ContentText,
            IsFreePreview = dto.IsFreePreview,
            OrderIndex = dto.OrderIndex
        };

        _context.Lessons.Add(lesson);
        await _context.SaveChangesAsync();

        if (section.Course != null && section.Course.IsPublished)
        {
            await _notificationService.NotifyCourseStudentsAsync(
                section.Course.Id,
                NotificationType.CourseUpdated,
                "კურსი განახლდა",
                $"კურსს «{section.Course.Title}» დაემატა ახალი გაკვეთილი: «{lesson.Title}».",
                targetPage: "course-detail",
                deduplicateWindow: TimeSpan.FromMinutes(60));
        }

        return new LessonDto
        {
            Id = lesson.Id,
            Title = lesson.Title,
            VideoUrl = lesson.VideoUrl,
            DurationMinutes = lesson.DurationMinutes,
            ContentText = lesson.ContentText,
            IsFreePreview = lesson.IsFreePreview,
            OrderIndex = lesson.OrderIndex
        };
    }

    private static CourseDto MapToDto(Course c, double lessonAverageRating = 0.0, int lessonRatingsCount = 0)
    {
        return new CourseDto
        {
            Id = c.Id,
            Title = c.Title,
            Description = c.Description,
            ThumbnailUrl = c.ThumbnailUrl,
            Price = c.Price,
            Level = c.Level.ToString(),
            CategoryName = c.Category?.Name ?? string.Empty,
            CategoryId = c.CategoryId,
            InstructorName = c.Instructor?.FullName ?? string.Empty,
            InstructorAvatar = c.Instructor?.AvatarUrl,
            InstructorId = c.InstructorId,
            InstructorEmail = string.Empty, // Do not expose private account email in public DTO mapping
            AverageRating = c.Reviews != null && c.Reviews.Any() ? Math.Round(c.Reviews.Average(r => r.Rating), 1) : 5.0,
            ReviewsCount = c.Reviews?.Count ?? 0,
            LessonAverageRating = lessonAverageRating,
            LessonRatingsCount = lessonRatingsCount,
            TotalDurationMinutes = c.Sections != null ? c.Sections.SelectMany(s => s.Lessons).Sum(l => l.DurationMinutes) : 0,
            StudentsCount = c.Enrollments?.Count ?? 0,
            IsPopular = c.IsPopular,
            IsOpenAccess = c.IsOpenAccess,
            Slug = c.Slug,
            SeoTitle = c.SeoTitle,
            SeoDescription = c.SeoDescription,
            SeoKeywords = c.SeoKeywords,
            SeoNoIndex = c.SeoNoIndex,
            CreatedAt = c.CreatedAt
        };
    }
}
