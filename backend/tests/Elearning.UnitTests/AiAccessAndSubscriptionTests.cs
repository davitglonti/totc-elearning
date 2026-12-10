using System.Net;
using System.Text;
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

public class AiAccessAndSubscriptionTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"AiAccessDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private sealed class StubCourseAccessService : ICourseAccessService
    {
        public Task<bool> HasCourseAccessAsync(Guid userId, Guid courseId) => Task.FromResult(true);
        public Task<(bool HasAllCourses, HashSet<Guid> SelectedCourseIds, HashSet<Guid> SelectedCategoryIds)> GetOrganizationCourseAccessAsync(Guid userId)
            => Task.FromResult((false, new HashSet<Guid>(), new HashSet<Guid>()));
    }

    private sealed class StubSettingsService : ISettingsService
    {
        private readonly string _membershipJson;
        public StubSettingsService(string membershipJson) => _membershipJson = membershipJson;

        public Task<SiteSettingsDto> GetSettingsAsync() => Task.FromResult(new SiteSettingsDto
        {
            MembershipContentJson = _membershipJson
        });

        public Task<SiteSettingsDto> UpdateSettingsAsync(UpdateSiteSettingsDto dto) => throw new NotImplementedException();
    }

    [Fact]
    public async Task SubscribeAsync_SimpleProPlan_GrantsCourseAccessButNotAiAccess()
    {
        using var context = CreateDbContext();
        var user = new User { Email = "pro-only@test.ge", FullName = "Pro Student", PasswordHash = "x", Role = UserRole.Student };
        context.Users.Add(user);
        context.Orders.Add(new Order
        {
            UserId = user.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "Pro",
            BillingCycle = "monthly",
            Amount = 65.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_pro_only"
        });
        await context.SaveChangesAsync();

        var subService = new SubscriptionService(context);
        var result = await subService.SubscribeAsync(user.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_pro_only"
        });

        result.Success.Should().BeTrue();
        result.User!.IsSubscribed.Should().BeTrue();
        result.User.HasAiSubscription.Should().BeFalse();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "AIzaTestKey12345" })
            .Build();
        var aiService = new AiAssistantService(
            context,
            new HttpClient(),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        var status = await aiService.GetUserStatusAsync(user.Id);
        status.HasAccess.Should().BeFalse();

        var act = async () => await aiService.ChatAsync(user.Id, new AiChatRequestDto { Message = "გამარჯობა" });
        await act.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*Pro + AI*");
    }

    [Fact]
    public async Task SubscribeAsync_ProAiPlan_GrantsBothCourseAndAiAccess()
    {
        using var context = CreateDbContext();
        var user = new User { Email = "pro-ai@test.ge", FullName = "Pro AI Student", PasswordHash = "x", Role = UserRole.Student };
        context.Users.Add(user);
        context.Orders.Add(new Order
        {
            UserId = user.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "ProAI",
            BillingCycle = "monthly",
            Amount = 85.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_pro_ai"
        });
        await context.SaveChangesAsync();

        var subService = new SubscriptionService(context);
        var result = await subService.SubscribeAsync(user.Id, new SubscribeRequestDto
        {
            Plan = "ProAI",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_pro_ai"
        });

        result.User!.IsSubscribed.Should().BeTrue();
        result.User.HasAiSubscription.Should().BeTrue();
        result.User.AiSubscriptionPlan.Should().Be("ProAI");

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "AIzaTestKey12345" })
            .Build();
        var aiService = new AiAssistantService(
            context,
            new HttpClient(),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        var status = await aiService.GetUserStatusAsync(user.Id);
        status.HasAccess.Should().BeTrue();
    }

    [Fact]
    public async Task SubscribeAsync_AiAddonPlan_UsesCmsAddonPriceAndGrantsOnlyAiAccess()
    {
        using var context = CreateDbContext();
        var user = new User { Email = "addon@test.ge", FullName = "Addon Student", PasswordHash = "x", Role = UserRole.Student };
        context.Users.Add(user);
        context.Orders.Add(new Order
        {
            UserId = user.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "AiAddon",
            BillingCycle = "monthly",
            Amount = 12.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_ai_addon"
        });
        await context.SaveChangesAsync();

        var cmsJson = JsonSerializer.Serialize(new
        {
            plans = new[] { new { planId = "Pro", monthlyPrice = 65m, annualFullPrice = 588m } },
            aiSection = new { isEnabled = true, monthlyAddonPrice = 12m, annualMonthlyAddonPrice = 10m }
        });
        var subService = new SubscriptionService(context, new StubSettingsService(cmsJson));

        var result = await subService.SubscribeAsync(user.Id, new SubscribeRequestDto
        {
            Plan = "AiAddon",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_ai_addon"
        });

        result.Success.Should().BeTrue();
        result.User!.IsSubscribed.Should().BeFalse();
        result.User.HasAiSubscription.Should().BeTrue();
        result.User.AiSubscriptionPlan.Should().Be("AiAddon");
    }

    [Fact]
    public async Task SubscribeAsync_AnnualProPlan_ComputesAnnualTotalFromAnnualMonthlyPrice()
    {
        using var context = CreateDbContext();
        var user = new User { Email = "annualpro@test.ge", FullName = "Annual Student", PasswordHash = "x", Role = UserRole.Student };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        var cmsJson = JsonSerializer.Serialize(new
        {
            plans = new[] { new { planId = "Pro", monthlyPrice = 37m, annualMonthlyPrice = 28m, annualFullPrice = 588m } }
        });
        var subService = new SubscriptionService(context, new StubSettingsService(cmsJson));

        var act = () => subService.SubscribeAsync(user.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "annual"
        });

        var ex = await act.Should().ThrowAsync<SubscriptionPaymentRequiredException>();
        ex.Which.Amount.Should().Be(336.00m);
    }

    [Fact]
    public async Task SearchCourseContentAsync_FindsMatchesPast8000CharsInTranscriptFileWithExactTimestamps()
    {
        using var context = CreateDbContext();
        var user = new User { Email = "searcher@test.ge", FullName = "Search Student", PasswordHash = "x", Role = UserRole.Student };
        var course = new Course { Title = "UI/UX Course", Price = 0, IsOpenAccess = true };
        var section = new Section { CourseId = course.Id, Course = course, Title = "UI/UX", OrderIndex = 1 };
        var lesson = new Lesson
        {
            SectionId = section.Id,
            Section = section,
            Title = "UI/UX შესავალი",
            VideoUrl = "/api/media/secure/sample.mp4",
            OrderIndex = 1
        };

        var tempFile = Path.Combine(Path.GetTempPath(), $"transcript_search_test_{Guid.NewGuid():N}.txt");
        try
        {
            var padding = string.Concat(Enumerable.Repeat("[01:00] შესავალი ტექსტი დიზაინის საფუძვლებზე და სტრუქტურაზე.\n", 200));
            var fullTranscript = padding
                + "[19:29] ხო, შემდეგი არის უკვე მომხმარებლის კონტროლი.\n"
                + "[19:32] ეხლა მომხმარებლის კონტროლი რას გულისხმობს?\n";
            await File.WriteAllTextAsync(tempFile, fullTranscript);

            var analysis = new LessonAiAnalysis
            {
                LessonId = lesson.Id,
                SourceType = "Video",
                Summary = "UI/UX საფუძვლები",
                TopicsAndKeyPoints = "მომხმარებლის კონტროლი, იერარქია",
                TranscriptFilePath = tempFile,
                TranscriptText = fullTranscript[..4000]
            };

            context.Users.Add(user);
            context.Courses.Add(course);
            context.Sections.Add(section);
            context.Lessons.Add(lesson);
            context.LessonAiAnalyses.Add(analysis);
            await context.SaveChangesAsync();

            var config = new ConfigurationBuilder().Build();
            var aiService = new AiAssistantService(
                context,
                new HttpClient(),
                config,
                new StubCourseAccessService(),
                NullLogger<AiAssistantService>.Instance);

            var results = await aiService.SearchCourseContentAsync(user.Id, course.Id, "მომხმარებლის კონტროლი");

            results.Should().Contain(r => r.MatchType == "transcript" && r.TimestampLabel == "19:29" && r.Seconds == 1169);
            results.Should().Contain(r => r.MatchType == "transcript" && r.TimestampLabel == "19:32" && r.Seconds == 1172);
            results.First().MatchType.Should().Be("transcript");
        }
        finally
        {
            if (File.Exists(tempFile)) File.Delete(tempFile);
        }
    }

    private sealed class MockGeminiHandler : HttpMessageHandler
    {
        private readonly Queue<string> _jsonReplies;
        public List<string> CapturedBodies { get; } = new();

        public MockGeminiHandler(params string[] jsonReplies)
            => _jsonReplies = new Queue<string>(jsonReplies);

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            if (request.Content != null)
                CapturedBodies.Add(await request.Content.ReadAsStringAsync(cancellationToken));

            var text = _jsonReplies.Count > 0 ? _jsonReplies.Dequeue() : "{}";
            var geminiPayload = JsonSerializer.Serialize(new
            {
                candidates = new[]
                {
                    new
                    {
                        content = new
                        {
                            parts = new[] { new { text } }
                        }
                    }
                }
            });

            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(geminiPayload, Encoding.UTF8, "application/json")
            };
        }
    }

    [Fact]
    public async Task VideoAnalysis_PersonalProject_TailoredTask_And_QuizGeneration_Workflow_WorksEndToEnd()
    {
        using var context = CreateDbContext();
        var instructor = new User { Email = "inst@test.ge", FullName = "Instructor", PasswordHash = "x", Role = UserRole.Instructor };
        var studentProOnly = new User { Email = "noai@test.ge", FullName = "No AI", PasswordHash = "x", Role = UserRole.Student, IsSubscribed = true, HasAiSubscription = false };
        var studentWithAi = new User { Email = "withai@test.ge", FullName = "With AI", PasswordHash = "x", Role = UserRole.Student, IsSubscribed = true, HasAiSubscription = true, AiSubscriptionPlan = "ProAI" };
        context.Users.AddRange(instructor, studentProOnly, studentWithAi);

        var cat = new Category { Name = "Dev", Slug = "dev" };
        context.Categories.Add(cat);

        var course = new Course
        {
            Title = "ASP.NET Core API Development",
            Description = "Build modern APIs",
            CategoryId = cat.Id,
            InstructorId = instructor.Id,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        context.Courses.Add(course);

        var section = new Section { CourseId = course.Id, Title = "Controllers", OrderIndex = 1 };
        context.Sections.Add(section);

        var lesson = new Lesson
        {
            SectionId = section.Id,
            Title = "REST Endpoints & Routing",
            DurationMinutes = 12,
            ContentText = "Attribute routing and HTTP verbs",
            OrderIndex = 1
        };
        context.Lessons.Add(lesson);
        await context.SaveChangesAsync();

        var analysisJson = JsonSerializer.Serialize(new
        {
            transcript = "[00:15] ვიდეოში ისმის REST API ენდპოინტების ახსნა.",
            summary = "ამ ვიდეოში განხილულია REST API ენდპოინტები და როუტინგი.",
            topicsAndKeyPoints = "HTTP GET/POST, Route ატრიბუტები",
            practiceConcept = "REST ენდპოინტის აგება",
            keyTimestamps = new[]
            {
                new { timestamp = "01:15", seconds = 75, title = "Route ატრიბუტი", note = "ძირითადი წესი" }
            }
        });

        var taskJson = JsonSerializer.Serialize(new
        {
            taskTitle = "მუსიკალური სტრიმინგ აპის Playlist API",
            taskInstructions = "1. შექმენით GET /api/playlists ენდპოინტი თქვენს მუსიკალურ აპში."
        });

        var quizJson = JsonSerializer.Serialize(new
        {
            title = "AI ტესტი: REST Routing",
            questions = new[]
            {
                new
                {
                    questionText = "რომელი ატრიბუტი გამოიყენება GET მოთხოვნისთვის?",
                    options = new[] { "[HttpGet]", "[HttpPost]", "[HttpPut]", "[HttpDelete]" },
                    correctIndex = 0,
                    explanation = "GET მოთხოვნებს ამუშავებს [HttpGet]."
                }
            }
        });

        var handler = new MockGeminiHandler(analysisJson, taskJson, quizJson);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "AIzaTestKey12345" })
            .Build();

        var aiService = new AiAssistantService(
            context,
            new HttpClient(handler),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        // 1. Plain Pro student without AI is blocked from video analysis & tasks
        var blockedAct = async () => await aiService.AnalyzeLessonVideoAsync(studentProOnly.Id, lesson.Id, new AnalyzeLessonVideoRequestDto());
        await blockedAct.Should().ThrowAsync<UnauthorizedAccessException>();

        // 2. Pro+AI student saves personalized project (NOT a Todo app)
        var savedProject = await aiService.SaveCourseProjectAsync(studentWithAi.Id, course.Id, new SaveStudentCourseProjectDto
        {
            ProjectTitle = "მუსიკალური სტრიმინგ პლატფორმა",
            ProjectDescription = "პლეილისტები და ტრეკების ფლეიერი"
        });
        savedProject.ProjectTitle.Should().Be("მუსიკალური სტრიმინგ პლატფორმა");

        // 3. Video analysis succeeds, saves transcript file, and caches in DB
        var analyzed = await aiService.AnalyzeLessonVideoAsync(studentWithAi.Id, lesson.Id, new AnalyzeLessonVideoRequestDto
        {
            ManualTranscript = "[00:15] ვიდეოში ისმის REST API ენდპოინტების ახსნა."
        });
        analyzed.KeyTimestamps.Should().HaveCount(1);
        analyzed.KeyTimestamps[0].Seconds.Should().Be(75);
        analyzed.TranscriptText.Should().Contain("REST API");
        analyzed.TranscriptFileName.Should().StartWith("transcript_");
        (await context.LessonAiAnalyses.CountAsync(a => a.LessonId == lesson.Id)).Should().Be(1);

        // 4. Tailored lesson task adapts to student's chosen project
        var generatedTask = await aiService.GenerateLessonTaskAsync(studentWithAi.Id, lesson.Id);
        generatedTask.ProjectTitleSnapshot.Should().Be("მუსიკალური სტრიმინგ პლატფორმა");
        generatedTask.TaskTitle.Should().Contain("Playlist");
        System.Text.RegularExpressions.Regex.Unescape(handler.CapturedBodies[1]).Should().Contain("მუსიკალური სტრიმინგ პლატფორმა");

        // 5. Quiz generator produces structured questions from the video analysis
        var quiz = await aiService.GenerateLessonQuizAsync(studentWithAi.Id, lesson.Id, new GenerateQuizRequestDto { QuestionCount = 4 });
        quiz.Questions.Should().HaveCount(1);
        quiz.Questions[0].CorrectIndex.Should().Be(0);
    }

    [Fact]
    public async Task QuizService_With25QuestionBank_Draws15RandomQuestions_AndScores15SubmittedAnswers()
    {
        using var context = CreateDbContext();
        var instructor = new User { Id = Guid.NewGuid(), Email = "inst@totc.com", FullName = "Instructor", Role = UserRole.Instructor };
        var user = new User { Id = Guid.NewGuid(), Email = "bank@totc.com", FullName = "Bank Tester", Role = UserRole.Student };
        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = "AI Quiz Bank Course",
            Price = 0,
            InstructorId = instructor.Id,
            Instructor = instructor,
            IsPublished = true
        };
        var section = new Section { Id = Guid.NewGuid(), CourseId = course.Id, Course = course, Title = "Module 1" };
        var lesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "Lesson 1", IsFreePreview = true };

        var questions = Enumerable.Range(1, 25).Select(i => new QuizQuestion
        {
            Id = Guid.NewGuid(),
            QuestionText = $"Question {i}",
            OrderIndex = i,
            Options = new List<QuizOption>
            {
                new() { Id = Guid.NewGuid(), OptionText = $"Correct {i}", IsCorrect = true },
                new() { Id = Guid.NewGuid(), OptionText = $"Wrong {i}", IsCorrect = false }
            }
        }).ToList();

        var quiz = new Quiz
        {
            Id = Guid.NewGuid(),
            LessonId = lesson.Id,
            Lesson = lesson,
            Title = "Auto Quiz Bank",
            PassingScorePercentage = 70,
            Questions = questions
        };

        context.Users.Add(instructor);
        context.Users.Add(user);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        context.Quizzes.Add(quiz);
        await context.SaveChangesAsync();

        var enrollmentMock = new Moq.Mock<IEnrollmentService>();
        var quizService = new QuizService(context, enrollmentMock.Object, new StubCourseAccessService());

        var drawnQuiz = await quizService.GetQuizByLessonIdAsync(lesson.Id, user.Id);
        drawnQuiz.Should().NotBeNull();
        drawnQuiz!.Questions.Should().HaveCount(15);

        // Submitting fewer than 15 answers should throw ArgumentException
        var partialAnswers = drawnQuiz.Questions.Take(14).ToDictionary(q => q.Id, q => q.Options.First(o => o.OptionText.StartsWith("Correct")).Id);
        var actPartial = async () => await quizService.SubmitQuizAsync(quiz.Id, user.Id, new QuizSubmitRequestDto { Answers = partialAnswers });
        await actPartial.Should().ThrowAsync<ArgumentException>();

        // Submitting all 15 drawn questions with correct answers should pass with 100%
        var fullAnswers = drawnQuiz.Questions.ToDictionary(q => q.Id, q => q.Options.First(o => o.OptionText.StartsWith("Correct")).Id);
        var result = await quizService.SubmitQuizAsync(quiz.Id, user.Id, new QuizSubmitRequestDto { Answers = fullAnswers });
        result.Passed.Should().BeTrue();
        result.ScorePercentage.Should().Be(100);
        result.TotalQuestions.Should().Be(15);
        result.CorrectAnswersCount.Should().Be(15);
    }

    [Fact]
    public async Task SearchCourseContent_And_NoVideoGuard_WorkCorrectly()
    {
        using var context = CreateDbContext();
        var admin = new User { Id = Guid.NewGuid(), Email = "admin@totc.com", FullName = "Admin", Role = UserRole.Admin };
        var student = new User { Id = Guid.NewGuid(), Email = "searcher@totc.com", FullName = "Searcher", Role = UserRole.Student };
        var course = new Course { Id = Guid.NewGuid(), Title = "Music & Dev", Price = 0, InstructorId = admin.Id, Instructor = admin, IsPublished = true };
        var section = new Section { Id = Guid.NewGuid(), CourseId = course.Id, Course = course, Title = "Section 1", OrderIndex = 1 };
        var videoLesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "Song Lesson", VideoUrl = "/uploads/song.mp4", OrderIndex = 1 };
        var noVideoLesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "Text Only Lesson", VideoUrl = null, OrderIndex = 2 };

        var analysis = new LessonAiAnalysis
        {
            Id = Guid.NewGuid(),
            LessonId = videoLesson.Id,
            Summary = "სიმღერა თბილისზე",
            TopicsAndKeyPoints = "ციცინათელები",
            TranscriptText = "[01:49] გადახედე თბილისს, რა ლამაზად სრიალებს ციცინათელები",
            KeyTimestampsJson = JsonSerializer.Serialize(new[]
            {
                new { timestamp = "01:49", seconds = 109, title = "ციცინათელების მომენტი", note = "თბილისის ხედი" }
            }),
            SourceType = "GeminiVideoFile"
        };

        context.Users.AddRange(admin, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.AddRange(videoLesson, noVideoLesson);
        context.LessonAiAnalyses.Add(analysis);
        await context.SaveChangesAsync();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-key" })
            .Build();
        var aiService = new AiAssistantService(
            context,
            new HttpClient(new MockGeminiHandler("{}")),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        // No-video lesson should NOT generate a fake video analysis
        var noVideoAct = async () => await aiService.AnalyzeLessonVideoAsync(admin.Id, noVideoLesson.Id, new AnalyzeLessonVideoRequestDto());
        await noVideoAct.Should().ThrowAsync<InvalidOperationException>();
        (await aiService.GetLessonAnalysisAsync(admin.Id, noVideoLesson.Id)).Should().BeNull();

        // Course-wide search finds moment + transcript with exact seconds (109)
        var results = await aiService.SearchCourseContentAsync(admin.Id, course.Id, "ციცინათელები");
        results.Should().Contain(r => r.LessonId == videoLesson.Id && r.MatchType == "moment" && r.Seconds == 109);
        results.Should().Contain(r => r.LessonId == videoLesson.Id && r.MatchType == "transcript" && r.Seconds == 109);
    }

    [Fact]
    public async Task ChatAsync_WhenDailyQuotaExhausted_BlocksRequest()
    {
        using var context = CreateDbContext();
        var admin = new User { Id = Guid.NewGuid(), Email = "quota-admin@totc.com", FullName = "Admin", Role = UserRole.Admin };
        var course = new Course { Id = Guid.NewGuid(), Title = "HTML Basics", Price = 0, InstructorId = admin.Id, Instructor = admin, IsPublished = true };
        var section = new Section { Id = Guid.NewGuid(), CourseId = course.Id, Course = course, Title = "Section 1", OrderIndex = 1 };
        var lesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "Lesson 1", VideoUrl = "/uploads/l1.mp4", OrderIndex = 1 };

        context.Users.Add(admin);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        context.SiteSettings.Add(new SiteSetting
        {
            Key = "AiSettingsJson",
            Value = JsonSerializer.Serialize(new { IsEnabled = true, DailyLimitPerUser = 2, RequireAiSubscription = false, Model = "gemini-2.5-flash-lite" })
        });
        context.AiUsageLogs.AddRange(
            new AiUsageLog { Id = Guid.NewGuid(), UserId = admin.Id, ActionType = "Chat", Model = "gemini-2.5-flash-lite", CreatedAt = DateTime.UtcNow },
            new AiUsageLog { Id = Guid.NewGuid(), UserId = admin.Id, ActionType = "Chat", Model = "gemini-2.5-flash-lite", CreatedAt = DateTime.UtcNow }
        );
        await context.SaveChangesAsync();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-key" })
            .Build();
        var aiService = new AiAssistantService(
            context,
            new HttpClient(new MockGeminiHandler("{}")),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        var act = async () => await aiService.ChatAsync(admin.Id, new AiChatRequestDto
        {
            CourseId = course.Id,
            LessonId = lesson.Id,
            Message = "რა არის index.html?"
        });

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*დღიური ლიმიტი*");
    }

    [Fact]
    public async Task GetOrGenerateLessonCheatSheetAsync_CachesOnceAndServesSubsequentStudentsWithoutQuota()
    {
        using var context = CreateDbContext();
        var instructor = new User { Id = Guid.NewGuid(), Email = "cs-inst@totc.com", FullName = "Inst", Role = UserRole.Instructor };
        var student = new User { Id = Guid.NewGuid(), Email = "cs-student@totc.com", FullName = "Student", Role = UserRole.Student };
        var course = new Course { Id = Guid.NewGuid(), Title = "HTML Basics", Price = 0, InstructorId = instructor.Id, Instructor = instructor, IsPublished = true };
        var section = new Section { Id = Guid.NewGuid(), CourseId = course.Id, Course = course, Title = "Section 1", OrderIndex = 1 };
        var lesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "Intro HTML", VideoUrl = "/uploads/l1.mp4", OrderIndex = 1 };
        context.Users.AddRange(instructor, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        context.Enrollments.Add(new Enrollment { Id = Guid.NewGuid(), UserId = student.Id, CourseId = course.Id });
        context.LessonAiAnalyses.Add(new LessonAiAnalysis
        {
            Id = Guid.NewGuid(),
            LessonId = lesson.Id,
            Summary = "index.html შექმნა",
            TopicsAndKeyPoints = "UTF-8, title",
            TranscriptText = "შექმენი index.html და მიუთითე UTF-8",
            SourceType = "GeminiVideoFile"
        });
        context.SiteSettings.Add(new SiteSetting
        {
            Key = "AiSettingsJson",
            Value = JsonSerializer.Serialize(new { IsEnabled = true, DailyLimitPerUser = 1, RequireAiSubscription = false, Model = "gemini-2.5-flash-lite" })
        });
        await context.SaveChangesAsync();

        var geminiJson = "{\"title\":\"HTML კონსპექტი\",\"keyItems\":[{\"label\":\"<meta charset=\\\"UTF-8\\\">\",\"description\":\"ქართული ასოების სწორი ჩვენება\"}],\"quickRules\":[\"ყოველთვის შეინახე Ctrl+S-ით\"]}";
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-key" })
            .Build();
        var aiService = new AiAssistantService(
            context,
            new HttpClient(new MockGeminiHandler(geminiJson)),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        var first = await aiService.GetOrGenerateLessonCheatSheetAsync(instructor.Id, lesson.Id);
        first.IsCached.Should().BeFalse();
        first.Title.Should().Be("HTML კონსპექტი");
        first.KeyItems.Should().ContainSingle(i => i.Label.Contains("UTF-8"));

        // Exhaust student's quota completely — cached cheat sheet must still load with 0 tokens!
        context.AiUsageLogs.Add(new AiUsageLog { Id = Guid.NewGuid(), UserId = student.Id, ActionType = "Chat", Model = "gemini-2.5-flash-lite", CreatedAt = DateTime.UtcNow });
        await context.SaveChangesAsync();

        var second = await aiService.GetOrGenerateLessonCheatSheetAsync(student.Id, lesson.Id);
        second.IsCached.Should().BeTrue();
        second.Title.Should().Be("HTML კონსპექტი");
        second.QuickRules.Should().ContainSingle();
    }

    [Fact]
    public async Task B2BOrganizationAiAccess_GrantsAndRevokesAiProImmediatelyForActiveMembers()
    {
        using var context = CreateDbContext();
        var admin = new User { Id = Guid.NewGuid(), Email = "b2b-admin@totc.com", FullName = "SuperAdmin", Role = UserRole.Admin };
        var employee = new User { Id = Guid.NewGuid(), Email = "employee@magti.ge", FullName = "B2B Employee", Role = UserRole.Student };
        var now = DateTime.UtcNow;
        var org = new Organization
        {
            Id = Guid.NewGuid(),
            Name = "MagtiCorp",
            SeatLimit = 10,
            AccessType = OrganizationAccessType.AllCourses,
            IsActive = true,
            IncludesAiAccess = false,
            SubscriptionStartAt = now.AddDays(-5),
            SubscriptionEndAt = now.AddDays(30)
        };
        var member = new OrganizationMember
        {
            Id = Guid.NewGuid(),
            OrganizationId = org.Id,
            Organization = org,
            UserId = employee.Id,
            Email = employee.Email,
            OrgRole = OrganizationRole.Employee,
            ConsumesSeat = true,
            Status = OrganizationMemberStatus.Active
        };
        context.Users.AddRange(admin, employee);
        context.Organizations.Add(org);
        context.OrganizationMembers.Add(member);
        context.SiteSettings.Add(new SiteSetting
        {
            Key = "AiSettingsJson",
            Value = JsonSerializer.Serialize(new { IsEnabled = true, DailyLimitPerUser = 30, RequireAiSubscription = true, Model = "gemini-2.5-flash-lite" })
        });
        await context.SaveChangesAsync();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-key" })
            .Build();
        var aiService = new AiAssistantService(
            context,
            new HttpClient(new MockGeminiHandler("{}")),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        var orgService = new OrganizationService(
            context,
            new Moq.Mock<IEmailService>().Object,
            NullLogger<OrganizationService>.Instance);

        // 1. Initially IncludesAiAccess = false -> B2B employee has no AI Pro access
        var beforeStatus = await aiService.GetUserStatusAsync(employee.Id);
        beforeStatus.HasAccess.Should().BeFalse();

        // 2. SuperAdmin enables AI Pro access on the B2B organization
        var enabledSummary = await orgService.SetOrganizationAiAccessAsync(org.Id, true, admin.Id);
        enabledSummary.IncludesAiAccess.Should().BeTrue();

        var activeStatus = await aiService.GetUserStatusAsync(employee.Id);
        activeStatus.HasAccess.Should().BeTrue();

        // 3. SuperAdmin disables AI Pro access -> employee access revoked immediately
        var disabledSummary = await orgService.SetOrganizationAiAccessAsync(org.Id, false, admin.Id);
        disabledSummary.IncludesAiAccess.Should().BeFalse();

        var afterStatus = await aiService.GetUserStatusAsync(employee.Id);
        afterStatus.HasAccess.Should().BeFalse();
    }

    [Fact]
    public async Task SubmitLessonTaskAsync_GradesOutOf10_SavesImprovementAdvice_AndBlocksSecondUpload()
    {
        using var context = CreateDbContext();
        var instructor = new User { Id = Guid.NewGuid(), Email = "task-inst@totc.com", FullName = "Inst", Role = UserRole.Instructor };
        var student = new User { Id = Guid.NewGuid(), Email = "task-stu@totc.com", FullName = "Student", Role = UserRole.Student, HasAiSubscription = true };
        var course = new Course { Id = Guid.NewGuid(), Title = "JS Operators", Price = 0, InstructorId = instructor.Id, Instructor = instructor, IsPublished = true };
        var section = new Section { Id = Guid.NewGuid(), CourseId = course.Id, Course = course, Title = "Module 1", OrderIndex = 1 };
        var lesson = new Lesson { Id = Guid.NewGuid(), SectionId = section.Id, Section = section, Title = "Comparison", VideoUrl = "/uploads/v.mp4", OrderIndex = 1 };
        context.Users.AddRange(instructor, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        context.Enrollments.Add(new Enrollment { Id = Guid.NewGuid(), UserId = student.Id, CourseId = course.Id });
        context.StudentLessonTasks.Add(new StudentLessonTask
        {
            Id = Guid.NewGuid(),
            UserId = student.Id,
            LessonId = lesson.Id,
            ProjectTitleSnapshot = "Smart Cafe",
            TaskTitle = "Comparison & Boolean",
            TaskInstructions = "1. გამოიყენე === და <="
        });
        context.SiteSettings.Add(new SiteSetting
        {
            Key = "AiSettingsJson",
            Value = JsonSerializer.Serialize(new { IsEnabled = true, DailyLimitPerUser = 30, RequireAiSubscription = true, Model = "gemini-2.5-flash-lite" })
        });
        await context.SaveChangesAsync();

        var reviewJson = "{\"passed\":true,\"score\":8,\"feedback\":\"კარგად გაართვი თავი შედარების ოპერატორებს.\",\"improvementSuggestions\":\"დაამატე canOrder ცვლადი და console.log შედეგი.\"}";
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Gemini:ApiKey"] = "test-key" })
            .Build();
        var aiService = new AiAssistantService(
            context,
            new HttpClient(new MockGeminiHandler(reviewJson)),
            config,
            new StubCourseAccessService(),
            NullLogger<AiAssistantService>.Instance);

        var submitted = await aiService.SubmitLessonTaskAsync(student.Id, lesson.Id, new SubmitLessonTaskDto
        {
            Submission = "const isOpen = true; console.log(5 > 3);"
        });

        submitted.IsCompleted.Should().BeTrue();
        submitted.IsLocked.Should().BeTrue();
        submitted.ScoreOutOf10.Should().Be(8);
        submitted.AiImprovementSuggestions.Should().Contain("canOrder");

        // Second submission attempt must be rejected
        var secondAttempt = async () => await aiService.SubmitLessonTaskAsync(student.Id, lesson.Id, new SubmitLessonTaskDto
        {
            Submission = "const canOrder = true;"
        });
        await secondAttempt.Should().ThrowAsync<InvalidOperationException>();

        // Regenerate task attempt after grading must also be rejected
        var regenerateAttempt = async () => await aiService.GenerateLessonTaskAsync(student.Id, lesson.Id);
        await regenerateAttempt.Should().ThrowAsync<InvalidOperationException>();
    }
}
