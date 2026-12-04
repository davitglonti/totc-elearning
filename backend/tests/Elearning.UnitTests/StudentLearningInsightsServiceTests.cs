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
using Moq;
using Xunit;

namespace Elearning.UnitTests;

public class StudentLearningInsightsServiceTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"InsightsTests_{Guid.NewGuid()}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static StudentLearningInsightsService CreateService(ElearningDbContext context, bool hasAiAccess = true)
    {
        var aiMock = new Mock<IAiAssistantService>();
        aiMock.Setup(a => a.GetUserStatusAsync(It.IsAny<Guid>()))
            .ReturnsAsync(new AiStatusDto { HasAccess = hasAiAccess, IsEnabled = true });

        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>()).Build();
        return new StudentLearningInsightsService(context, aiMock.Object, new HttpClient(), config);
    }

    [Fact]
    public async Task Flashcards_Sm2ReviewScheduling_UpdatesIntervalsLapsesAndStreak()
    {
        using var context = CreateDbContext();
        var instructor = new User { Id = Guid.NewGuid(), Email = "inst@totc.ge", FullName = "Inst", Role = UserRole.Instructor };
        var student = new User { Id = Guid.NewGuid(), Email = "stu@totc.ge", FullName = "Stu", Role = UserRole.Student };
        var course = new Course { Id = Guid.NewGuid(), Title = "Web Dev", InstructorId = instructor.Id, Instructor = instructor, IsPublished = true, ApprovalStatus = "Approved" };
        var section = new Section { Id = Guid.NewGuid(), CourseId = course.Id, Course = course, Title = "HTML Basics" };
        var lesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "DOM Tree" };

        context.Users.AddRange(instructor, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        await context.SaveChangesAsync();

        var service = CreateService(context, hasAiAccess: true);
        var qId = Guid.NewGuid();
        await service.SyncQuizMistakesToFlashcardsAsync(student.Id, course.Id, lesson.Id, new[]
        {
            (qId, "What is the DOM?", "Document Object Model", "Tree representation of HTML.", (string?)"HTML Basics")
        });

        var due = await service.GetDueFlashcardsAsync(student.Id, 5);
        due.Cards.Should().HaveCount(1);
        due.DueTodayCount.Should().Be(1);

        var cardId = due.Cards[0].Id;

        // First review: 'again' -> 1 day interval, lapse count incremented
        var resAgain = await service.ReviewFlashcardAsync(student.Id, cardId, "again");
        resAgain.Card.IntervalDays.Should().Be(1);
        resAgain.Card.LapseCount.Should().Be(1);
        resAgain.ReviewedTodayCount.Should().Be(1);
        resAgain.StreakDays.Should().Be(1);

        // Next review: 'easy' -> 3 days interval, then 7 days on second 'easy'
        var resEasy1 = await service.ReviewFlashcardAsync(student.Id, cardId, "easy");
        resEasy1.Card.IntervalDays.Should().Be(3);
        resEasy1.Card.Repetitions.Should().Be(1);

        var resEasy2 = await service.ReviewFlashcardAsync(student.Id, cardId, "easy");
        resEasy2.Card.IntervalDays.Should().Be(7);
        resEasy2.Card.Repetitions.Should().Be(2);
    }

    [Fact]
    public async Task SkillGapRadar_AggregatesMasteryMatchesTimestamps_AndCachesSnapshot()
    {
        using var context = CreateDbContext();
        var instructor = new User { Id = Guid.NewGuid(), Email = "inst2@totc.ge", FullName = "Inst", Role = UserRole.Instructor };
        var student = new User { Id = Guid.NewGuid(), Email = "stu2@totc.ge", FullName = "Stu", Role = UserRole.Student };
        var course = new Course { Id = Guid.NewGuid(), Title = "AWS Cloud", InstructorId = instructor.Id, Instructor = instructor, IsPublished = true, ApprovalStatus = "Approved" };
        var section = new Section { Id = Guid.NewGuid(), CourseId = course.Id, Course = course, Title = "Networking" };
        var weakLesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "VPC & Subnets" };
        var strongLesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "IAM Roles" };

        var weakQ = new QuizQuestion { Id = Guid.NewGuid(), QuestionText = "How do VPC route tables work?", OrderIndex = 1 };
        var weakRight = new QuizOption { Id = Guid.NewGuid(), OptionText = "Route traffic", IsCorrect = true, QuizQuestion = weakQ };
        var weakWrong = new QuizOption { Id = Guid.NewGuid(), OptionText = "Store files", IsCorrect = false, QuizQuestion = weakQ };
        weakQ.Options.Add(weakRight);
        weakQ.Options.Add(weakWrong);

        var weakQuiz = new Quiz { Id = Guid.NewGuid(), LessonId = weakLesson.Id, Lesson = weakLesson, Title = "VPC Quiz", Questions = new List<QuizQuestion> { weakQ } };
        var strongQuiz = new Quiz { Id = Guid.NewGuid(), LessonId = strongLesson.Id, Lesson = strongLesson, Title = "IAM Quiz" };

        context.Users.AddRange(instructor, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.AddRange(weakLesson, strongLesson);
        context.Quizzes.AddRange(weakQuiz, strongQuiz);

        context.LessonAiAnalyses.Add(new LessonAiAnalysis
        {
            LessonId = weakLesson.Id,
            Summary = "VPC routing overview",
            KeyTimestampsJson = JsonSerializer.Serialize(new[]
            {
                new { seconds = 255, title = "VPC route tables explained", description = "Public and private routing" }
            })
        });

        context.QuizAttempts.Add(new QuizAttempt
        {
            QuizId = weakQuiz.Id,
            UserId = student.Id,
            ScorePercentage = 35,
            Passed = false,
            AnswersJson = JsonSerializer.Serialize(new Dictionary<Guid, Guid> { { weakQ.Id, weakWrong.Id } })
        });
        context.QuizAttempts.Add(new QuizAttempt
        {
            QuizId = strongQuiz.Id,
            UserId = student.Id,
            ScorePercentage = 95,
            Passed = true,
            AnswersJson = "{}"
        });
        await context.SaveChangesAsync();

        var service = CreateService(context, hasAiAccess: true);
        var radar1 = await service.GetSkillGapRadarAsync(student.Id);

        radar1.IsCached.Should().BeFalse();
        radar1.Topics.Should().HaveCount(2);
        radar1.WeakTopics.Should().ContainSingle(t => t.LessonId == weakLesson.Id && t.TimestampSeconds == 255 && t.TimestampLabel == "04:15");
        radar1.StrongTopics.Should().ContainSingle(t => t.LessonId == strongLesson.Id && t.MasteryPercentage == 95);

        // Second call without new attempts should return cached snapshot
        var radar2 = await service.GetSkillGapRadarAsync(student.Id);
        radar2.IsCached.Should().BeTrue();
        radar2.Topics.Should().HaveCount(2);
    }
}
