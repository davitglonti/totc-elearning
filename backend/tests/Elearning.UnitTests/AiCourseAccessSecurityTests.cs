using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Elearning.UnitTests;

public class AiCourseAccessSecurityTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"AiSecDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static IConfiguration CreateConfig()
    {
        return new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Gemini:ApiKey"] = "test-gemini-key",
                ["Gemini:Model"] = "gemini-2.5-flash"
            })
            .Build();
    }

    private static async Task<(User AiOnlyStudent, Course FreeCourse, Lesson PaidLesson)> SeedScenarioAsync(ElearningDbContext context)
    {
        var category = new Category { Id = Guid.NewGuid(), Name = "Dev", Slug = "dev" };
        var instructor = new User { Id = Guid.NewGuid(), FullName = "Inst", Email = "inst@unarai.com", PasswordHash = "h", Role = UserRole.Instructor };
        var aiOnlyStudent = new User
        {
            Id = Guid.NewGuid(),
            FullName = "AI Only",
            Email = "aionly@unarai.com",
            PasswordHash = "h",
            Role = UserRole.Student,
            HasAiSubscription = true,
            AiSubscriptionExpiresAt = DateTime.UtcNow.AddDays(30)
        };

        var freeCourse = new Course { Id = Guid.NewGuid(), Title = "Free", Description = "D", InstructorId = instructor.Id, CategoryId = category.Id, Price = 0m, IsPublished = true };
        var paidCourse = new Course { Id = Guid.NewGuid(), Title = "Paid", Description = "D", InstructorId = instructor.Id, CategoryId = category.Id, Price = 200m, IsPublished = true };

        var paidSection = new Section { Id = Guid.NewGuid(), CourseId = paidCourse.Id, Title = "Sec 1", OrderIndex = 1 };
        var paidLesson = new Lesson { Id = Guid.NewGuid(), SectionId = paidSection.Id, Title = "Paid Lesson", DurationMinutes = 10, OrderIndex = 1, IsFreePreview = false };

        context.Categories.Add(category);
        context.Users.AddRange(instructor, aiOnlyStudent);
        context.Courses.AddRange(freeCourse, paidCourse);
        context.Sections.Add(paidSection);
        context.Lessons.Add(paidLesson);
        context.Enrollments.Add(new Enrollment { UserId = aiOnlyStudent.Id, CourseId = freeCourse.Id, EnrolledAt = DateTime.UtcNow });
        context.SiteSettings.Add(new SiteSetting
        {
            Key = "AiSettingsJson",
            Value = JsonSerializer.Serialize(new { isEnabled = true, requireAiSubscription = true, dailyLimitPerUser = 50, model = "gemini-2.5-flash" })
        });
        await context.SaveChangesAsync();

        return (aiOnlyStudent, freeCourse, paidLesson);
    }

    [Fact]
    public async Task AiAssistant_ChatSummarizeAndExplainQuiz_BlockUnpurchasedLessonEvenWithNullOrSpoofedCourseId()
    {
        await using var context = CreateDbContext();
        var (student, freeCourse, paidLesson) = await SeedScenarioAsync(context);

        var config = CreateConfig();
        var courseAccess = new CourseAccessService(context);
        var aiService = new AiAssistantService(
            context,
            new HttpClient(),
            config,
            courseAccess,
            NullLogger<AiAssistantService>.Instance);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => aiService.ChatAsync(student.Id, new AiChatRequestDto
        {
            CourseId = null,
            LessonId = paidLesson.Id,
            Message = "რაზეა ეს გაკვეთილი?"
        }));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => aiService.ChatAsync(student.Id, new AiChatRequestDto
        {
            CourseId = freeCourse.Id, // spoofed owned courseId
            LessonId = paidLesson.Id,
            Message = "რაზეა ეს გაკვეთილი?"
        }));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => aiService.SummarizeLessonAsync(student.Id, new AiSummarizeRequestDto
        {
            CourseId = freeCourse.Id,
            LessonId = paidLesson.Id
        }));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => aiService.ExplainQuizMistakesAsync(student.Id, new AiExplainQuizRequestDto
        {
            CourseId = null,
            LessonId = paidLesson.Id,
            Mistakes = new List<AiQuizMistakeDto>
            {
                new() { QuestionText = "Q1", UserAnswer = "A", CorrectAnswer = "B" }
            }
        }));
    }

    [Fact]
    public async Task Flashcards_GetAndGenerateForLesson_BlockUnpurchasedPaidCourseEvenWithAiSubscription()
    {
        await using var context = CreateDbContext();
        var (student, _, paidLesson) = await SeedScenarioAsync(context);

        var config = CreateConfig();
        var courseAccess = new CourseAccessService(context);
        var aiService = new AiAssistantService(
            context,
            new HttpClient(),
            config,
            courseAccess,
            NullLogger<AiAssistantService>.Instance);

        var insightsService = new StudentLearningInsightsService(
            context,
            aiService,
            new HttpClient(),
            config,
            courseAccess);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            insightsService.GetLessonFlashcardsAsync(student.Id, paidLesson.Id));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            insightsService.GenerateFlashcardsForLessonAsync(student.Id, paidLesson.Id));
    }
}
