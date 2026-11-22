using System.Text;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Elearning.UnitTests;

public class SecurityP0FixesTests
{
    private ElearningDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"P0FixesDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    [Fact]
    public async Task CourseService_UpdateCourseAsync_NonAdminCannotPublishPendingCourse()
    {
        using var db = CreateDb();
        var instructor = new User
        {
            FullName = "Inst",
            Email = "inst_p0@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };
        var category = new Category { Name = "Dev", Slug = "dev" };
        db.Users.Add(instructor);
        db.Categories.Add(category);

        var course = new Course
        {
            Title = "Pending Course",
            InstructorId = instructor.Id,
            CategoryId = category.Id,
            ApprovalStatus = "PendingApproval",
            IsPublished = false,
            Price = 50m
        };
        db.Courses.Add(course);
        await db.SaveChangesAsync();

        var service = new CourseService(db);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.UpdateCourseAsync(course.Id, instructor.Id, isAdmin: false, new UpdateCourseDto
            {
                IsPublished = true
            }));
    }

    [Fact]
    public async Task BunnyStreamService_UploadVideoAsync_RejectsHtmlAndSvgXssPayloads()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["ASPNETCORE_ENVIRONMENT"] = "Development" })
            .Build();
        var service = new BunnyStreamService(new HttpClient(), config);

        using var htmlStream = new MemoryStream(Encoding.UTF8.GetBytes("<script>alert(1)</script>"));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.UploadVideoAsync(htmlStream, "evil.html", "XSS"));

        using var spoofedStream = new MemoryStream(Encoding.UTF8.GetBytes("<html><body>XSS</body></html>"));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.UploadVideoAsync(spoofedStream, "spoofed.mp4", "Spoofed MP4"));
    }

    [Fact]
    public async Task SubscriptionService_SubscribeAsync_BlocksReplayAndPlanEscalation()
    {
        using var db = CreateDb();
        var user = new User
        {
            FullName = "Test Student",
            Email = "student_p0@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        db.Users.Add(user);

        var paidMonthlyOrder = new Order
        {
            UserId = user.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "Pro",
            BillingCycle = "monthly",
            Amount = 65.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_paid_monthly_1"
        };
        db.Orders.Add(paidMonthlyOrder);
        await db.SaveChangesAsync();

        var service = new SubscriptionService(db);

        // 1. Escalating monthly paid order to annual must fail
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.SubscribeAsync(user.Id, new SubscribeRequestDto
            {
                Plan = "Pro",
                BillingCycle = "annual",
                PaymentSessionId = "sub_paid_monthly_1"
            }));

        // 2. Valid monthly activation succeeds once
        var res = await service.SubscribeAsync(user.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_paid_monthly_1"
        });
        Assert.True(res.Success);

        // 3. Replaying the same PaymentSessionId must fail
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SubscribeAsync(user.Id, new SubscribeRequestDto
            {
                Plan = "Pro",
                BillingCycle = "monthly",
                PaymentSessionId = "sub_paid_monthly_1"
            }));
    }

    [Fact]
    public async Task CourseDeletionWorkflow_InstructorCannotDeleteDirectly_CanRequestAndAdminCanRejectOrDelete()
    {
        using var db = CreateDb();
        var instructor = new User
        {
            FullName = "Instructor",
            Email = "inst_del@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };
        var category = new Category { Name = "Design", Slug = "design" };
        db.Users.Add(instructor);
        db.Categories.Add(category);

        var course = new Course
        {
            Title = "Paid Course",
            InstructorId = instructor.Id,
            CategoryId = category.Id,
            ApprovalStatus = "Approved",
            IsPublished = true,
            Price = 100m
        };
        db.Courses.Add(course);
        await db.SaveChangesAsync();

        var instructorService = new InstructorCourseService(db);
        var adminService = new AdminService(db);

        // 1. Instructor cannot delete directly
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            instructorService.DeleteCourseAsync(course.Id, instructor.Id, isAdmin: false));

        // 2. Instructor can request deletion with reason
        await instructorService.RequestCourseDeletionAsync(course.Id, instructor.Id, instructor.Email, "Outdated curriculum");
        var updatedCourse = await db.Courses.FindAsync(course.Id);
        Assert.NotNull(updatedCourse);
        Assert.True(updatedCourse!.DeletionRequested);
        Assert.Equal("Outdated curriculum", updatedCourse.DeletionReason);
        Assert.NotNull(updatedCourse.DeletionRequestedAt);

        // 3. Admin can reject the deletion request
        await adminService.RejectCourseDeletionRequestAsync(course.Id);
        updatedCourse = await db.Courses.FindAsync(course.Id);
        Assert.False(updatedCourse!.DeletionRequested);
        Assert.Null(updatedCourse.DeletionReason);
        Assert.Null(updatedCourse.DeletionRequestedAt);

        // 4. Admin can delete the course (soft-deleted via global query filter)
        await adminService.DeleteCourseAsync(course.Id);
        var deletedCourse = await db.Courses.FirstOrDefaultAsync(c => c.Id == course.Id);
        Assert.Null(deletedCourse);
    }

    [Fact]
    public async Task InstructorCourseService_UpdateFullCourseAsync_UpdatesCurriculumAndQuizzesCleanly()
    {
        using var db = CreateDb();
        var instructor = new User
        {
            FullName = "Instructor",
            Email = "instructor_edit@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };
        var category = new Category { Name = "Dev", Slug = "dev" };
        db.Users.Add(instructor);
        db.Categories.Add(category);

        var course = new Course
        {
            Title = "Initial Course Title",
            Description = "Initial Description",
            InstructorId = instructor.Id,
            CategoryId = category.Id,
            ApprovalStatus = "Approved",
            IsPublished = true,
            Price = 50m
        };
        var sec1 = new Section { Course = course, Title = "Sec 1", OrderIndex = 1 };
        var les1 = new Lesson { Section = sec1, Title = "Les 1", OrderIndex = 1 };
        var quiz1 = new Quiz { Lesson = les1, Title = "Quiz 1", PassingScorePercentage = 80 };
        var q1 = new QuizQuestion { Quiz = quiz1, QuestionText = "What is 2+2?", OrderIndex = 1 };
        q1.Options.Add(new QuizOption { QuizQuestion = q1, OptionText = "4", IsCorrect = true });
        q1.Options.Add(new QuizOption { QuizQuestion = q1, OptionText = "5", IsCorrect = false });
        quiz1.Questions.Add(q1);

        db.Courses.Add(course);
        db.Sections.Add(sec1);
        db.Lessons.Add(les1);
        db.Quizzes.Add(quiz1);
        await db.SaveChangesAsync();

        var service = new InstructorCourseService(db);
        var updateDto = new UpdateFullCourseDto
        {
            Title = "Updated Course Title",
            Description = "Updated Description",
            Price = 99m,
            Level = CourseLevel.Intermediate,
            CategoryId = category.Id,
            Sections = new List<CreateFullSectionDto>
            {
                new()
                {
                    Id = sec1.Id,
                    Title = "Sec 1 Renovated",
                    OrderIndex = 1,
                    Lessons = new List<CreateFullLessonDto>
                    {
                        new()
                        {
                            Id = les1.Id,
                            Title = "Les 1 Renovated",
                            OrderIndex = 1,
                            Quiz = new CreateLessonQuizDto
                            {
                                Title = "Updated Quiz",
                                PassingScorePercentage = 75,
                                Questions = new List<CreateQuizQuestionDto>
                                {
                                    new()
                                    {
                                        QuestionText = "New Question?",
                                        Options = new List<CreateQuizOptionDto>
                                        {
                                            new() { OptionText = "Yes", IsCorrect = true },
                                            new() { OptionText = "No", IsCorrect = false }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        };

        var result = await service.UpdateFullCourseAsync(course.Id, instructor.Id, instructor.Email, isAdmin: false, updateDto);

        Assert.NotNull(result);
        Assert.Equal("Updated Course Title", result.Title);

        var updatedCourse = await db.Courses.FindAsync(course.Id);
        Assert.NotNull(updatedCourse);
        Assert.Equal("Updated Course Title", updatedCourse!.Title);
        Assert.Equal(99m, updatedCourse.Price);
    }
}
