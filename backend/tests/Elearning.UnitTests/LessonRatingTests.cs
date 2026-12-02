using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Xunit;

namespace Elearning.UnitTests;

public class LessonRatingTests
{
    private static ElearningDbContext CreateInMemoryDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: $"LessonRatingDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static async Task<(User Instructor, User Student1, User Student2, Category Category, Course Course, Section Section, Lesson Lesson1, Lesson Lesson2)>
        SeedCourseGraphAsync(ElearningDbContext db, bool enrollStudent1 = true, bool enrollStudent2 = true, bool lesson1FreePreview = false)
    {
        var instructor = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Prof. Ada",
            Email = "ada@totc.ge",
            Role = UserRole.Instructor
        };
        var student1 = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Nino Student",
            Email = "nino@totc.ge",
            Role = UserRole.Student
        };
        var student2 = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Giorgi Student",
            Email = "giorgi@totc.ge",
            Role = UserRole.Student
        };
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Programming",
            Slug = "programming"
        };
        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = "ASP.NET Core Live Systems",
            Description = "Deep dive into real-time APIs",
            Price = 99m,
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        var section = new Section
        {
            Id = Guid.NewGuid(),
            CourseId = course.Id,
            Title = "Module 1",
            OrderIndex = 1
        };
        var lesson1 = new Lesson
        {
            Id = Guid.NewGuid(),
            SectionId = section.Id,
            Title = "SSE & Channels",
            DurationMinutes = 18,
            IsFreePreview = lesson1FreePreview,
            OrderIndex = 1
        };
        var lesson2 = new Lesson
        {
            Id = Guid.NewGuid(),
            SectionId = section.Id,
            Title = "EF Core Migrations",
            DurationMinutes = 22,
            IsFreePreview = false,
            OrderIndex = 2
        };

        db.Users.AddRange(instructor, student1, student2);
        db.Categories.Add(category);
        db.Courses.Add(course);
        db.Sections.Add(section);
        db.Lessons.AddRange(lesson1, lesson2);

        if (enrollStudent1)
        {
            db.Enrollments.Add(new Enrollment { UserId = student1.Id, CourseId = course.Id });
        }

        if (enrollStudent2)
        {
            db.Enrollments.Add(new Enrollment { UserId = student2.Id, CourseId = course.Id });
        }

        await db.SaveChangesAsync();
        return (instructor, student1, student2, category, course, section, lesson1, lesson2);
    }

    [Fact]
    public async Task UpsertLessonRatingAsync_LessonNotCompleted_ThrowsLessonRatingNotCompletedException()
    {
        using var db = CreateInMemoryDbContext();
        var (_, student1, _, _, _, _, lesson1, _) = await SeedCourseGraphAsync(db);
        var service = new LessonRatingService(db);

        // Enrolled, but LessonProgress does not exist / IsCompleted is false
        db.LessonProgresses.Add(new LessonProgress
        {
            UserId = student1.Id,
            LessonId = lesson1.Id,
            IsCompleted = false,
            LastWatchedPositionSeconds = 120
        });
        await db.SaveChangesAsync();

        var act = async () => await service.UpsertLessonRatingAsync(
            lesson1.Id,
            student1.Id,
            new UpsertLessonRatingDto { Rating = 5, Comment = "Great!" });

        await act.Should().ThrowAsync<LessonRatingNotCompletedException>()
            .WithMessage(LessonRatingService.LessonNotCompletedMessage);

        (await db.LessonRatings.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task UpsertLessonRatingAsync_WithoutCourseAccess_ThrowsUnauthorizedAccessException()
    {
        using var db = CreateInMemoryDbContext();
        var (_, student1, _, _, _, _, lesson1, _) = await SeedCourseGraphAsync(db, enrollStudent1: false);
        var service = new LessonRatingService(db);

        var act = async () => await service.UpsertLessonRatingAsync(
            lesson1.Id,
            student1.Id,
            new UpsertLessonRatingDto { Rating = 4 });

        await act.Should().ThrowAsync<UnauthorizedAccessException>();
    }

    [Fact]
    public async Task UpsertLessonRatingAsync_AfterCompletion_SavesAndPublishesLiveEvent()
    {
        using var db = CreateInMemoryDbContext();
        var (_, student1, _, _, course, _, lesson1, _) = await SeedCourseGraphAsync(db);
        var broadcaster = new LessonRatingBroadcaster();
        var service = new LessonRatingService(db, broadcaster: broadcaster);

        db.LessonProgresses.Add(new LessonProgress
        {
            UserId = student1.Id,
            LessonId = lesson1.Id,
            IsCompleted = true,
            CompletedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        using var subscription = broadcaster.Subscribe(course.Id);

        var result = await service.UpsertLessonRatingAsync(
            lesson1.Id,
            student1.Id,
            new UpsertLessonRatingDto { Rating = 5, Comment = "  ძალიან გასაგები ლექცია იყო  " });

        result.LessonId.Should().Be(lesson1.Id);
        result.CourseId.Should().Be(course.Id);
        result.MyRating.Should().Be(5);
        result.MyComment.Should().Be("ძალიან გასაგები ლექცია იყო");
        result.AverageRating.Should().Be(5.0);
        result.RatingsCount.Should().Be(1);
        result.Distribution["5"].Should().Be(1);
        result.Distribution["1"].Should().Be(0);
        result.UpdatedAt.Should().NotBeNull();

        subscription.Reader.TryRead(out var liveEvent).Should().BeTrue();
        liveEvent!.LessonId.Should().Be(lesson1.Id);
        liveEvent.CourseId.Should().Be(course.Id);
        liveEvent.AverageRating.Should().Be(5.0);
        liveEvent.RatingsCount.Should().Be(1);
    }

    [Fact]
    public async Task UpsertLessonRatingAsync_IdempotentUpdate_OverwritesPreviousRatingAndUpdatesAggregates()
    {
        using var db = CreateInMemoryDbContext();
        var (_, student1, student2, _, course, _, lesson1, _) = await SeedCourseGraphAsync(db);
        var service = new LessonRatingService(db);

        db.LessonProgresses.AddRange(
            new LessonProgress { UserId = student1.Id, LessonId = lesson1.Id, IsCompleted = true, CompletedAt = DateTime.UtcNow },
            new LessonProgress { UserId = student2.Id, LessonId = lesson1.Id, IsCompleted = true, CompletedAt = DateTime.UtcNow });
        await db.SaveChangesAsync();

        await service.UpsertLessonRatingAsync(lesson1.Id, student1.Id, new UpsertLessonRatingDto { Rating = 3, Comment = "Initial" });
        await service.UpsertLessonRatingAsync(lesson1.Id, student2.Id, new UpsertLessonRatingDto { Rating = 4, Comment = "Good" });

        // Student1 updates rating from 3 -> 5
        var updated = await service.UpsertLessonRatingAsync(lesson1.Id, student1.Id, new UpsertLessonRatingDto { Rating = 5, Comment = "Updated after rewatch" });

        var persisted = await db.LessonRatings.Where(lr => lr.LessonId == lesson1.Id).ToListAsync();
        persisted.Should().HaveCount(2);

        updated.MyRating.Should().Be(5);
        updated.MyComment.Should().Be("Updated after rewatch");
        updated.RatingsCount.Should().Be(2);
        updated.AverageRating.Should().Be(4.5);
        updated.CourseId.Should().Be(course.Id);
        updated.Distribution.Should().BeEquivalentTo(new Dictionary<string, int>
        {
            ["1"] = 0,
            ["2"] = 0,
            ["3"] = 0,
            ["4"] = 1,
            ["5"] = 1
        });
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(6)]
    [InlineData(99)]
    public async Task UpsertLessonRatingAsync_InvalidRating_ThrowsArgumentOutOfRangeException(int invalidRating)
    {
        using var db = CreateInMemoryDbContext();
        var (_, student1, _, _, _, _, lesson1, _) = await SeedCourseGraphAsync(db);
        var service = new LessonRatingService(db);

        var act = async () => await service.UpsertLessonRatingAsync(
            lesson1.Id,
            student1.Id,
            new UpsertLessonRatingDto { Rating = invalidRating });

        await act.Should().ThrowAsync<ArgumentOutOfRangeException>();
    }

    [Fact]
    public async Task UpsertLessonRatingAsync_CommentOver500Chars_ThrowsArgumentException()
    {
        using var db = CreateInMemoryDbContext();
        var (_, student1, _, _, _, _, lesson1, _) = await SeedCourseGraphAsync(db);
        var service = new LessonRatingService(db);

        var act = async () => await service.UpsertLessonRatingAsync(
            lesson1.Id,
            student1.Id,
            new UpsertLessonRatingDto { Rating = 5, Comment = new string('a', 501) });

        await act.Should().ThrowAsync<ArgumentException>();
    }

    [Fact]
    public void Broadcaster_DeliversToMultipleSubscribers_AndFiltersByCourseId()
    {
        var broadcaster = new LessonRatingBroadcaster();
        var courseA = Guid.NewGuid();
        var courseB = Guid.NewGuid();

        using var allSub = broadcaster.Subscribe();
        using var courseASub1 = broadcaster.Subscribe(courseA);
        using var courseASub2 = broadcaster.Subscribe(courseA);
        using var courseBSub = broadcaster.Subscribe(courseB);

        var ev = new LessonRatingLiveEvent
        {
            LessonId = Guid.NewGuid(),
            CourseId = courseA,
            AverageRating = 4.8,
            RatingsCount = 12,
            UpdatedAt = DateTime.UtcNow
        };

        broadcaster.Publish(ev);

        allSub.Reader.TryRead(out var receivedAll).Should().BeTrue();
        receivedAll.Should().BeEquivalentTo(ev);

        courseASub1.Reader.TryRead(out var receivedA1).Should().BeTrue();
        receivedA1.Should().BeEquivalentTo(ev);

        courseASub2.Reader.TryRead(out var receivedA2).Should().BeTrue();
        receivedA2.Should().BeEquivalentTo(ev);

        courseBSub.Reader.TryRead(out _).Should().BeFalse();
    }

    [Fact]
    public async Task GetLessonRatingAsync_ReflectsCanRateAndAnonymousSummary()
    {
        using var db = CreateInMemoryDbContext();
        var (_, student1, student2, _, _, _, lesson1, _) = await SeedCourseGraphAsync(db);
        var service = new LessonRatingService(db);

        db.LessonProgresses.Add(new LessonProgress { UserId = student1.Id, LessonId = lesson1.Id, IsCompleted = true });
        await db.SaveChangesAsync();

        await service.UpsertLessonRatingAsync(lesson1.Id, student1.Id, new UpsertLessonRatingDto { Rating = 4, Comment = "Nice" });

        // Anonymous caller
        var anon = await service.GetLessonRatingAsync(lesson1.Id, null);
        anon.CanRate.Should().BeFalse();
        anon.MyRating.Should().BeNull();
        anon.AverageRating.Should().Be(4.0);
        anon.RatingsCount.Should().Be(1);

        // Enrolled student2 who has NOT completed lesson1
        var incomplete = await service.GetLessonRatingAsync(lesson1.Id, student2.Id);
        incomplete.CanRate.Should().BeFalse();
        incomplete.MyRating.Should().BeNull();
        incomplete.AverageRating.Should().Be(4.0);

        // Student1 who completed & rated lesson1
        var completed = await service.GetLessonRatingAsync(lesson1.Id, student1.Id);
        completed.CanRate.Should().BeTrue();
        completed.MyRating.Should().Be(4);
        completed.MyComment.Should().Be("Nice");
    }

    [Fact]
    public async Task EnrichedDtos_ExposeLessonRatingAggregates_AndInvalidateCatalogCache()
    {
        using var db = CreateInMemoryDbContext();
        var (instructor, student1, student2, _, course, _, lesson1, lesson2) = await SeedCourseGraphAsync(db);
        using var memoryCache = new MemoryCache(new MemoryCacheOptions());

        db.LessonProgresses.AddRange(
            new LessonProgress { UserId = student1.Id, LessonId = lesson1.Id, IsCompleted = true },
            new LessonProgress { UserId = student2.Id, LessonId = lesson1.Id, IsCompleted = true },
            new LessonProgress { UserId = student1.Id, LessonId = lesson2.Id, IsCompleted = true });
        await db.SaveChangesAsync();

        var courseService = new CourseService(db, memoryCache);
        var enrollmentService = new EnrollmentService(db);
        var instructorService = new InstructorCourseService(db);
        var ratingService = new LessonRatingService(db, cache: memoryCache);

        // Prime IMemoryCache before ratings exist
        var initialCatalog = await courseService.GetCoursesAsync(new CourseFilterParams());
        initialCatalog.Items.Should().ContainSingle();
        initialCatalog.Items[0].LessonAverageRating.Should().Be(0.0);
        initialCatalog.Items[0].LessonRatingsCount.Should().Be(0);

        // Submit ratings: lesson1 -> (5, 4) avg 4.5, lesson2 -> (3) avg 3.0 => course lesson avg 4.0 (3 ratings)
        await ratingService.UpsertLessonRatingAsync(lesson1.Id, student1.Id, new UpsertLessonRatingDto { Rating = 5, Comment = "Great" });
        await ratingService.UpsertLessonRatingAsync(lesson1.Id, student2.Id, new UpsertLessonRatingDto { Rating = 4 });
        await ratingService.UpsertLessonRatingAsync(lesson2.Id, student1.Id, new UpsertLessonRatingDto { Rating = 3 });

        // Catalog cache should be invalidated and return fresh lesson rating aggregates
        var updatedCatalog = await courseService.GetCoursesAsync(new CourseFilterParams());
        updatedCatalog.Items[0].LessonAverageRating.Should().Be(4.0);
        updatedCatalog.Items[0].LessonRatingsCount.Should().Be(3);

        // CourseDetailDto & LessonDto
        var detail = await courseService.GetCourseByIdAsync(course.Id, student1.Id);
        detail.Should().NotBeNull();
        detail!.LessonAverageRating.Should().Be(4.0);
        detail.LessonRatingsCount.Should().Be(3);
        detail.Sections[0].Lessons[0].AverageRating.Should().Be(4.5);
        detail.Sections[0].Lessons[0].RatingsCount.Should().Be(2);
        detail.Sections[0].Lessons[1].AverageRating.Should().Be(3.0);
        detail.Sections[0].Lessons[1].RatingsCount.Should().Be(1);

        // CourseLearnDto & LessonLearnDto
        var learn = await enrollmentService.GetCourseLearningContentAsync(course.Id, student1.Id);
        var learnLesson1 = learn.Sections[0].Lessons[0];
        learnLesson1.AverageRating.Should().Be(4.5);
        learnLesson1.RatingsCount.Should().Be(2);
        learnLesson1.MyRating.Should().Be(5);
        learnLesson1.MyComment.Should().Be("Great");

        // InstructorCourseItemDto
        var instructorSummary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        instructorSummary.Courses.Should().ContainSingle();
        instructorSummary.Courses[0].LessonAverageRating.Should().Be(4.0);
        instructorSummary.Courses[0].LessonRatingsCount.Should().Be(3);
    }
}
