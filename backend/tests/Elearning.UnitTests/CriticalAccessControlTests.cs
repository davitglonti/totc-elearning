using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Moq;
using Xunit;

namespace Elearning.UnitTests;

public class CriticalAccessControlTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: $"CriticalAccess_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static (User instructor, User admin, User student, User proSubscriber, Category category) SeedStandardActors(ElearningDbContext context)
    {
        var instructor = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Author Instructor",
            Email = "author@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };
        var admin = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Platform Admin",
            Email = "admin@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Admin
        };
        var student = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Regular Student",
            Email = "student@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Student,
            IsSubscribed = false
        };
        var proSubscriber = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Pro Subscriber",
            Email = "pro@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Student,
            IsSubscribed = true,
            SubscriptionExpiresAt = DateTime.UtcNow.AddMonths(1)
        };
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Engineering",
            Slug = "engineering"
        };

        context.Users.AddRange(instructor, admin, student, proSubscriber);
        context.Categories.Add(category);
        return (instructor, admin, student, proSubscriber, category);
    }

    private static (Course course, Section section, Lesson lesson) SeedCourseWithFreePreviewLesson(
        ElearningDbContext context,
        Guid instructorId,
        Guid categoryId,
        bool isPublished,
        string approvalStatus,
        decimal price = 99m)
    {
        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = $"Course ({approvalStatus}, pub={isPublished})",
            Description = "Confidential curriculum",
            CategoryId = categoryId,
            InstructorId = instructorId,
            Price = price,
            IsPublished = isPublished,
            ApprovalStatus = approvalStatus
        };
        var section = new Section
        {
            Id = Guid.NewGuid(),
            CourseId = course.Id,
            Course = course,
            Title = "Module 1",
            OrderIndex = 1
        };
        var lesson = new Lesson
        {
            Id = Guid.NewGuid(),
            SectionId = section.Id,
            Section = section,
            Title = "Preview Lesson",
            VideoUrl = "https://cdn.totc.ge/secret-preview.mp4",
            ContentText = "Secret lecture notes",
            IsFreePreview = true,
            OrderIndex = 1
        };

        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        return (course, section, lesson);
    }

    // ==================== C-03 Tests ====================

    [Theory]
    [InlineData(false, "Approved")]         // Draft
    [InlineData(false, "PendingApproval")]  // Pending
    [InlineData(true, "PendingApproval")]   // Published flag set, not yet approved
    [InlineData(false, "Rejected")]         // Rejected
    [InlineData(true, "Rejected")]          // Published flag set, rejected
    public async Task C03_GetCourseByIdAsync_UnpublishedCourse_ReturnsNullForAnonymousStudentAndProSubscriber(
        bool isPublished,
        string approvalStatus)
    {
        await using var context = CreateDbContext();
        var (instructor, _, student, proSubscriber, category) = SeedStandardActors(context);
        var (course, _, _) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, isPublished, approvalStatus);
        await context.SaveChangesAsync();

        var service = new CourseService(context);

        var anonResult = await service.GetCourseByIdAsync(course.Id, null, null);
        var studentResult = await service.GetCourseByIdAsync(course.Id, student.Id, student.Email);
        var proResult = await service.GetCourseByIdAsync(course.Id, proSubscriber.Id, proSubscriber.Email);

        anonResult.Should().BeNull();
        studentResult.Should().BeNull();
        proResult.Should().BeNull();
    }

    [Theory]
    [InlineData(false, "Approved")]         // Draft
    [InlineData(false, "PendingApproval")]  // Pending
    [InlineData(false, "Rejected")]         // Rejected
    public async Task C03_GetCourseByIdAsync_UnpublishedCourse_SucceedsForAuthorAndAdmin(
        bool isPublished,
        string approvalStatus)
    {
        await using var context = CreateDbContext();
        var (instructor, admin, _, _, category) = SeedStandardActors(context);
        var (course, _, _) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, isPublished, approvalStatus);
        await context.SaveChangesAsync();

        var service = new CourseService(context);

        var authorResult = await service.GetCourseByIdAsync(course.Id, instructor.Id, instructor.Email);
        var adminResult = await service.GetCourseByIdAsync(course.Id, admin.Id, admin.Email);

        authorResult.Should().NotBeNull();
        authorResult!.Id.Should().Be(course.Id);
        authorResult.Sections.SelectMany(s => s.Lessons).Should().ContainSingle(l => l.VideoUrl == "https://cdn.totc.ge/secret-preview.mp4");

        adminResult.Should().NotBeNull();
        adminResult!.Id.Should().Be(course.Id);
    }

    // ==================== C-04 Tests ====================

    [Theory]
    [InlineData(false, "Approved")]         // Draft
    [InlineData(false, "PendingApproval")]  // Pending
    [InlineData(false, "Rejected")]         // Rejected
    public async Task C04_GetCourseLearningContentAsync_UnpublishedCourse_BlocksStudentAndProSubscriber_AllowsAuthorAndAdmin(
        bool isPublished,
        string approvalStatus)
    {
        await using var context = CreateDbContext();
        var (instructor, admin, student, proSubscriber, category) = SeedStandardActors(context);
        var (course, _, _) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, isPublished, approvalStatus);
        await context.SaveChangesAsync();

        var service = new EnrollmentService(context);

        var studentAct = async () => await service.GetCourseLearningContentAsync(course.Id, student.Id, student.Email);
        var proAct = async () => await service.GetCourseLearningContentAsync(course.Id, proSubscriber.Id, proSubscriber.Email);

        await studentAct.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*not currently published*");
        await proAct.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*not currently published*");

        var authorContent = await service.GetCourseLearningContentAsync(course.Id, instructor.Id, instructor.Email);
        var adminContent = await service.GetCourseLearningContentAsync(course.Id, admin.Id, admin.Email);

        authorContent.CourseId.Should().Be(course.Id);
        adminContent.CourseId.Should().Be(course.Id);
    }

    [Theory]
    [InlineData(false, "Approved")]         // Draft
    [InlineData(false, "PendingApproval")]  // Pending
    [InlineData(false, "Rejected")]         // Rejected
    public async Task C04_EnrollUserAsync_UnpublishedCourse_BlocksStudentAndProSubscriber(
        bool isPublished,
        string approvalStatus)
    {
        await using var context = CreateDbContext();
        var (instructor, _, student, proSubscriber, category) = SeedStandardActors(context);
        var (course, _, _) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, isPublished, approvalStatus, price: 0m);
        await context.SaveChangesAsync();

        var service = new EnrollmentService(context);

        var studentAct = async () => await service.EnrollUserAsync(student.Id, course.Id);
        var proAct = async () => await service.EnrollUserAsync(proSubscriber.Id, course.Id);

        await studentAct.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*unpublished or deleted*");
        await proAct.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*unpublished or deleted*");

        var enrollments = await context.Enrollments.Where(e => e.CourseId == course.Id).ToListAsync();
        enrollments.Should().BeEmpty();
    }

    [Fact]
    public async Task C04_CompleteLessonAsync_UnpublishedCourse_BlocksProSubscriberBeforeAutoEnrollment()
    {
        await using var context = CreateDbContext();
        var (instructor, _, _, proSubscriber, category) = SeedStandardActors(context);
        var (course, _, lesson) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, isPublished: false, approvalStatus: "PendingApproval");
        await context.SaveChangesAsync();

        var service = new EnrollmentService(context);

        var act = async () => await service.CompleteLessonAsync(lesson.Id, proSubscriber.Id, new CompleteLessonDto { MarkAsComplete = true });

        await act.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*not currently published*");

        (await context.Enrollments.AnyAsync(e => e.UserId == proSubscriber.Id && e.CourseId == course.Id)).Should().BeFalse();
        (await context.LessonProgresses.AnyAsync(lp => lp.UserId == proSubscriber.Id && lp.LessonId == lesson.Id)).Should().BeFalse();
    }

    [Fact]
    public async Task C04_GetUserCoursesAsync_ProSubscriber_DoesNotAutoAddUnstartedCourses_AndExcludesDraftPendingAndRejectedCourses()
    {
        await using var context = CreateDbContext();
        var (instructor, _, _, proSubscriber, category) = SeedStandardActors(context);
        var (publishedCourse, _, publishedLesson) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, true, "Approved");
        var (draftCourse, _, draftLesson) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, false, "Approved");
        var (pendingCourse, _, pendingLesson) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, true, "PendingApproval");
        var (rejectedCourse, _, rejectedLesson) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, true, "Rejected");
        await context.SaveChangesAsync();

        var service = new EnrollmentService(context);

        // Newly added/published courses must NOT automatically appear in My Courses before the student starts them
        var initialCourses = await service.GetUserCoursesAsync(proSubscriber.Id);
        initialCourses.Should().BeEmpty();

        // Start the published course and simulate stale progress rows on draft/pending/rejected
        await service.EnrollUserAsync(proSubscriber.Id, publishedCourse.Id);
        context.LessonProgresses.AddRange(
            new LessonProgress { UserId = proSubscriber.Id, LessonId = draftLesson.Id, IsCompleted = true },
            new LessonProgress { UserId = proSubscriber.Id, LessonId = pendingLesson.Id, IsCompleted = true },
            new LessonProgress { UserId = proSubscriber.Id, LessonId = rejectedLesson.Id, IsCompleted = true });
        await context.SaveChangesAsync();

        var myCourses = await service.GetUserCoursesAsync(proSubscriber.Id);

        myCourses.Should().ContainSingle(c => c.CourseId == publishedCourse.Id);
        myCourses.Should().NotContain(c => c.CourseId == draftCourse.Id || c.CourseId == pendingCourse.Id || c.CourseId == rejectedCourse.Id);
    }

    // ==================== C-05 Tests ====================

    [Fact]
    public async Task C05_SubmitQuizAsync_OrphanedQuizWithNullCourseId_ThrowsUnauthorizedAccessException()
    {
        await using var context = CreateDbContext();
        var (_, _, student, proSubscriber, _) = SeedStandardActors(context);

        var correctOpt = new QuizOption { Id = Guid.NewGuid(), OptionText = "True", IsCorrect = true };
        var question = new QuizQuestion
        {
            Id = Guid.NewGuid(),
            QuestionText = "Orphaned question?",
            Options = new List<QuizOption> { correctOpt }
        };
        var orphanQuiz = new Quiz
        {
            Id = Guid.NewGuid(),
            LessonId = null,
            SectionId = null,
            Title = "Orphan Quiz",
            PassingScorePercentage = 70,
            Questions = new List<QuizQuestion> { question }
        };

        context.Quizzes.Add(orphanQuiz);
        await context.SaveChangesAsync();

        var enrollmentMock = new Mock<IEnrollmentService>();
        var quizService = new QuizService(context, enrollmentMock.Object);
        var request = new QuizSubmitRequestDto
        {
            Answers = new Dictionary<Guid, Guid> { { question.Id, correctOpt.Id } }
        };

        var studentAct = async () => await quizService.SubmitQuizAsync(orphanQuiz.Id, student.Id, request);
        var proAct = async () => await quizService.SubmitQuizAsync(orphanQuiz.Id, proSubscriber.Id, request);

        await studentAct.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*Cannot verify course enrollment*");
        await proAct.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*Cannot verify course enrollment*");

        (await context.QuizAttempts.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task C05_QuizService_UnpublishedCourse_BlocksStudentAndProSubscriberEvenOnFreePreviewLesson()
    {
        await using var context = CreateDbContext();
        var (instructor, _, student, proSubscriber, category) = SeedStandardActors(context);
        var (_, _, lesson) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, isPublished: false, approvalStatus: "PendingApproval");

        var correctOpt = new QuizOption { Id = Guid.NewGuid(), OptionText = "Right", IsCorrect = true };
        var question = new QuizQuestion
        {
            Id = Guid.NewGuid(),
            QuestionText = "Unpublished quiz?",
            Options = new List<QuizOption> { correctOpt }
        };
        var quiz = new Quiz
        {
            Id = Guid.NewGuid(),
            LessonId = lesson.Id,
            Lesson = lesson,
            Title = "Pending Course Quiz",
            PassingScorePercentage = 70,
            Questions = new List<QuizQuestion> { question }
        };
        context.Quizzes.Add(quiz);
        await context.SaveChangesAsync();

        var enrollmentMock = new Mock<IEnrollmentService>();
        var quizService = new QuizService(context, enrollmentMock.Object);
        var request = new QuizSubmitRequestDto
        {
            Answers = new Dictionary<Guid, Guid> { { question.Id, correctOpt.Id } }
        };

        var getAct = async () => await quizService.GetQuizByLessonIdAsync(lesson.Id, proSubscriber.Id);
        var submitAct = async () => await quizService.SubmitQuizAsync(quiz.Id, student.Id, request);

        await getAct.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*not currently published*");
        await submitAct.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*not currently published*");
    }

    // ==================== C-06 Tests ====================

    [Fact]
    public async Task C06_IssueCertificateAsync_UnenrolledStudentCompletingFreePreviewLesson_ThrowsUnauthorizedAccessException()
    {
        await using var context = CreateDbContext();
        var (instructor, _, student, _, category) = SeedStandardActors(context);
        var (course, _, lesson) = SeedCourseWithFreePreviewLesson(context, instructor.Id, category.Id, isPublished: true, approvalStatus: "Approved", price: 150m);

        // Unenrolled student completed the single free-preview lesson
        context.LessonProgresses.Add(new LessonProgress
        {
            UserId = student.Id,
            LessonId = lesson.Id,
            IsCompleted = true,
            CompletedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();

        var certService = new CertificateService(context);

        var act = async () => await certService.IssueCertificateAsync(student.Id, course.Id);

        await act.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*Active course enrollment is required*");

        (await context.Certificates.CountAsync(c => c.UserId == student.Id && c.CourseId == course.Id)).Should().Be(0);
    }

    [Fact]
    public async Task C06_IssueCertificateAsync_EnrolledStudentOnEmptyCourse_ThrowsInvalidOperationException()
    {
        await using var context = CreateDbContext();
        var (instructor, _, student, _, category) = SeedStandardActors(context);

        var emptyCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Empty Shell Course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        context.Courses.Add(emptyCourse);
        context.Enrollments.Add(new Enrollment
        {
            UserId = student.Id,
            CourseId = emptyCourse.Id,
            EnrolledAt = DateTime.UtcNow,
            IsCompleted = false
        });
        await context.SaveChangesAsync();

        var certService = new CertificateService(context);

        var act = async () => await certService.IssueCertificateAsync(student.Id, emptyCourse.Id);

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*no lessons or assessments*");

        (await context.Certificates.CountAsync(c => c.UserId == student.Id && c.CourseId == emptyCourse.Id)).Should().Be(0);
    }
}
