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
using Moq;
using Xunit;

namespace Elearning.UnitTests;

/// <summary>
/// Comprehensive end-to-end verification tests for B2B Seat-Based Organization Licensing:
/// organization provisioning, seat capacity & expiry accounting, domain allowlists,
/// strict tenant isolation (IDOR prevention), Auth invite activation & anti-hijacking,
/// dynamic access evaluation across Enrollment/Video/Quiz/Certificate/Course/Media services,
/// and immediate revocation upon seat removal or org deactivation/expiration.
/// </summary>
public class OrganizationLicensingTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: $"B2BOrgLicensing_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static IConfiguration CreateDevAuthConfiguration()
    {
        return new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ASPNETCORE_ENVIRONMENT"] = "Development",
                ["Environment"] = "Development",
                ["IsProduction"] = "false",
                ["Jwt:Secret"] = "super_secure_jwt_secret_key_minimum_32_characters_long",
                ["Jwt:Issuer"] = "TOTC-LMS",
                ["Jwt:Audience"] = "TOTC-Students",
                ["Jwt:ExpiresInDays"] = "7"
            })
            .Build();
    }

    private static OrganizationService CreateOrganizationService(
        ElearningDbContext context,
        out Mock<IEmailService> emailMock)
    {
        emailMock = new Mock<IEmailService>();
        emailMock
            .Setup(e => e.SendOrganizationInviteEmailAsync(
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string>()))
            .Returns(Task.CompletedTask);

        return new OrganizationService(context, emailMock.Object, NullLogger<OrganizationService>.Instance);
    }

    private static AuthService CreateAuthService(ElearningDbContext context)
    {
        var config = CreateDevAuthConfiguration();
        var tokenService = new TokenService(config);
        return new AuthService(context, tokenService, config);
    }

    private static Mock<IBunnyStreamService> CreateBunnyMock()
    {
        var bunnyMock = new Mock<IBunnyStreamService>();
        bunnyMock
            .Setup(b => b.GenerateSignedPlayback(It.IsAny<string>(), It.IsAny<int>()))
            .Returns((string vid, int ttl) => new SignedVideoPlaybackDto
            {
                VideoId = vid,
                EmbedUrl = $"https://iframe.mediadelivery.net/embed/123/{vid}?token=signed",
                HlsUrl = $"https://video.bunnycdn.com/play/123/{vid}/playlist.m3u8?token=signed",
                Token = "signed",
                TtlSeconds = ttl
            });
        return bunnyMock;
    }

    private static (
        EnrollmentService EnrollmentService,
        VideoService VideoService,
        QuizService QuizService,
        CertificateService CertificateService,
        CourseService CourseService,
        LocalMediaService MediaService,
        CourseAccessService CourseAccessService) CreateAccessServices(ElearningDbContext context)
    {
        var courseAccessService = new CourseAccessService(context);
        var certificateService = new CertificateService(context, courseAccessService);
        var enrollmentService = new EnrollmentService(context, certificateService, courseAccessService);
        var videoService = new VideoService(context, CreateBunnyMock().Object, courseAccessService);
        var quizService = new QuizService(context, enrollmentService, courseAccessService);
        var courseService = new CourseService(context, null, courseAccessService);
        var mediaService = new LocalMediaService(context, CreateDevAuthConfiguration(), courseAccessService);

        return (enrollmentService, videoService, quizService, certificateService, courseService, mediaService, courseAccessService);
    }

    private static async Task<User> SeedUserAsync(
        ElearningDbContext context,
        string email,
        UserRole role = UserRole.Student,
        string fullName = "Test User")
    {
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = fullName,
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!"),
            Role = role,
            IsSubscribed = false
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private sealed record SeededCourseBundle(
        Course Course,
        Section Section,
        Lesson Lesson,
        Quiz Quiz,
        QuizOption CorrectOption,
        string VideoId,
        string ResourceFileName);

    private static async Task<SeededCourseBundle> SeedPublishedCourseAsync(
        ElearningDbContext context,
        Guid instructorId,
        Guid categoryId,
        string title,
        bool isPublished = true,
        string approvalStatus = "Approved",
        decimal price = 149m)
    {
        var videoId = $"bunny-{Guid.NewGuid():N}";
        var resourceFile = $"protected-notes-{Guid.NewGuid():N}.pdf";

        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = title,
            Description = $"{title} description",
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
            Title = "Core Lecture",
            VideoUrl = videoId,
            ResourcesJson = $"[{{\"title\":\"Notes\",\"url\":\"/api/media/protected/{resourceFile}\"}}]",
            IsFreePreview = false,
            OrderIndex = 1
        };

        var correctOption = new QuizOption
        {
            Id = Guid.NewGuid(),
            OptionText = "Correct",
            IsCorrect = true
        };
        var wrongOption = new QuizOption
        {
            Id = Guid.NewGuid(),
            OptionText = "Wrong",
            IsCorrect = false
        };

        var question = new QuizQuestion
        {
            Id = Guid.NewGuid(),
            QuestionText = "Verification question?",
            Options = new List<QuizOption> { correctOption, wrongOption }
        };

        var quiz = new Quiz
        {
            Id = Guid.NewGuid(),
            LessonId = lesson.Id,
            Lesson = lesson,
            Title = $"{title} Quiz",
            PassingScorePercentage = 70,
            Questions = new List<QuizQuestion> { question }
        };

        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        context.Quizzes.Add(quiz);
        await context.SaveChangesAsync();

        return new SeededCourseBundle(course, section, lesson, quiz, correctOption, videoId, resourceFile);
    }

    private static async Task<Category> SeedCategoryAsync(ElearningDbContext context)
    {
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Software Engineering",
            Slug = $"swe-{Guid.NewGuid():N}"
        };
        context.Categories.Add(category);
        await context.SaveChangesAsync();
        return category;
    }

    private static CreateOrganizationDto BuildCreateOrgDto(
        string name,
        int seatLimit = 5,
        string accessType = "AllCourses",
        string? initialAdminEmail = null,
        bool initialAdminConsumesSeat = false,
        string? allowedDomain = null,
        List<Guid>? courseIds = null,
        bool isActive = true)
    {
        return new CreateOrganizationDto
        {
            Name = name,
            SeatLimit = seatLimit,
            AccessType = accessType,
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-1),
            SubscriptionEndAt = DateTime.UtcNow.AddDays(30),
            IsActive = isActive,
            AllowedDomain = allowedDomain,
            CourseIds = courseIds ?? new List<Guid>(),
            InitialAdminEmail = initialAdminEmail,
            InitialAdminConsumesSeat = initialAdminConsumesSeat
        };
    }

    // ==================== 1. SuperAdmin Org Creation & Non-Seat OrgAdmin ====================

    [Fact]
    public async Task CreateOrganizationAsync_WithInitialOrgAdminWithoutSeat_DoesNotConsumeSeatAndWritesCreatedAuditLog()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin, "Super Admin");
        var hrUser = await SeedUserAsync(context, "hr@acme.ge", UserRole.Student, "HR Lead");
        var instructor = await SeedUserAsync(context, "instructor@totc.ge", UserRole.Instructor, "Instructor");
        var category = await SeedCategoryAsync(context);
        var course = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "Cloud Architecture");

        var orgService = CreateOrganizationService(context, out var emailMock);
        var accessService = new CourseAccessService(context);

        var created = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto(
                name: "Acme Corp",
                seatLimit: 1,
                initialAdminEmail: "HR@ACME.GE",
                initialAdminConsumesSeat: false),
            superAdmin.Id);

        created.Name.Should().Be("Acme Corp");
        created.SeatLimit.Should().Be(1);
        created.UsedSeats.Should().Be(0);
        created.ActiveSeats.Should().Be(0);
        created.PendingInvites.Should().Be(0);
        created.Admins.Should().ContainSingle(a =>
            a.Email == "hr@acme.ge"
            && a.UserId == hrUser.Id
            && a.Status == "Active"
            && !a.ConsumesSeat);

        // Non-seat OrgAdmin can access the HR dashboard even when SeatLimit is later filled
        var dashboard = await orgService.GetCompanyDashboardAsync(hrUser.Id, created.Id);
        dashboard.OrganizationId.Should().Be(created.Id);
        dashboard.UsedSeats.Should().Be(0);
        dashboard.AvailableSeats.Should().Be(1);

        // Non-seat OrgAdmin does NOT gain paid course learning access unless ConsumesSeat = true
        (await accessService.HasCourseAccessAsync(hrUser.Id, course.Course.Id)).Should().BeFalse();

        // Registered user activated directly without sending invite email
        emailMock.Verify(e => e.SendOrganizationInviteEmailAsync(
            It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()), Times.Never);

        var auditActions = await context.OrganizationAuditLogs
            .Where(a => a.OrganizationId == created.Id)
            .Select(a => a.Action)
            .ToListAsync();
        auditActions.Should().Contain(OrganizationAuditAction.CreatedOrg);
        auditActions.Should().Contain(OrganizationAuditAction.ActivatedMember);
    }

    // ==================== 2. Existing User Immediate Activation ====================

    [Fact]
    public async Task AddMemberAsync_ExistingRegisteredUser_ActivatesImmediatelyAndConsumesOneSeatWithoutMutatingUserOrEnrollment()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@corp.ge", UserRole.Student);
        var existingEmployee = await SeedUserAsync(context, "employee@corp.ge", UserRole.Student, "Nino Beridze");
        var instructor = await SeedUserAsync(context, "inst@totc.ge", UserRole.Instructor);
        var category = await SeedCategoryAsync(context);
        var course = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "TypeScript Pro");

        var orgService = CreateOrganizationService(context, out var emailMock);
        var accessService = new CourseAccessService(context);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("Corp GE", seatLimit: 3, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        var added = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "  Employee@Corp.GE "
        });

        added.Email.Should().Be("employee@corp.ge");
        added.UserId.Should().Be(existingEmployee.Id);
        added.Status.Should().Be("Active");
        added.ConsumesSeat.Should().BeTrue();
        added.OrgRole.Should().Be("Employee");

        emailMock.Verify(e => e.SendOrganizationInviteEmailAsync(
            It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()), Times.Never);

        var dashboard = await orgService.GetCompanyDashboardAsync(hrUser.Id, org.Id);
        dashboard.UsedSeats.Should().Be(1);
        dashboard.ActiveSeats.Should().Be(1);
        dashboard.PendingInvites.Should().Be(0);
        dashboard.AvailableSeats.Should().Be(2);

        (await accessService.HasCourseAccessAsync(existingEmployee.Id, course.Course.Id)).Should().BeTrue();

        var dbEmployee = await context.Users.AsNoTracking().FirstAsync(u => u.Id == existingEmployee.Id);
        dbEmployee.IsSubscribed.Should().BeFalse();
        (await context.Enrollments.CountAsync()).Should().Be(0);
    }

    // ==================== 3. Unknown Email 7-Day PendingInvite + Email Dispatch ====================

    [Fact]
    public async Task AddMemberAsync_UnknownEmail_CreatesSevenDayPendingInviteDispatchesEmailAndReservesSeat()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@startup.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out var emailMock);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("Startup GE", seatLimit: 4, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        var before = DateTime.UtcNow;
        var memberDto = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "NewHire@Startup.ge"
        });
        var after = DateTime.UtcNow;

        memberDto.Email.Should().Be("newhire@startup.ge");
        memberDto.UserId.Should().BeNull();
        memberDto.Status.Should().Be("PendingInvite");
        memberDto.ConsumesSeat.Should().BeTrue();
        memberDto.IsInviteExpired.Should().BeFalse();
        memberDto.InviteExpiresAt.Should().NotBeNull();
        memberDto.InviteExpiresAt!.Value.Should().BeOnOrAfter(before.AddDays(7).AddSeconds(-5));
        memberDto.InviteExpiresAt!.Value.Should().BeOnOrBefore(after.AddDays(7).AddSeconds(5));

        var dbMember = await context.OrganizationMembers.FirstAsync(m => m.Id == memberDto.Id);
        dbMember.InviteToken.Should().NotBeNullOrWhiteSpace();

        emailMock.Verify(e => e.SendOrganizationInviteEmailAsync(
            "newhire@startup.ge",
            "Startup GE",
            dbMember.InviteToken!,
            "Employee"), Times.Once);

        var dashboard = await orgService.GetCompanyDashboardAsync(hrUser.Id, org.Id);
        dashboard.UsedSeats.Should().Be(1);
        dashboard.ActiveSeats.Should().Be(0);
        dashboard.PendingInvites.Should().Be(1);
        dashboard.AvailableSeats.Should().Be(3);

        var validation = await orgService.ValidateInviteTokenAsync(dbMember.InviteToken!);
        validation.IsValid.Should().BeTrue();
        validation.Status.Should().Be("Valid");
        validation.Email.Should().Be("newhire@startup.ge");
        validation.OrganizationName.Should().Be("Startup GE");
        validation.OrgRole.Should().Be("Employee");
        validation.UserExists.Should().BeFalse();
    }

    // ==================== 4. Seat Limit Enforcement ====================

    [Fact]
    public async Task AddMemberAsync_WhenActivePlusPendingEqualsSeatLimit_RejectsAdditionalMember()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@limit.ge", UserRole.Student);
        await SeedUserAsync(context, "active1@limit.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out _);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("SeatCap Co", seatLimit: 2, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        // Seat 1: active existing user
        await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "active1@limit.ge"
        });
        // Seat 2: non-expired pending invite
        await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "pending2@limit.ge"
        });

        var act = async () => await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "overflow3@limit.ge"
        });

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*occupied*");

        var dashboard = await orgService.GetCompanyDashboardAsync(hrUser.Id, org.Id);
        dashboard.UsedSeats.Should().Be(2);
        dashboard.ActiveSeats.Should().Be(1);
        dashboard.PendingInvites.Should().Be(1);
        dashboard.AvailableSeats.Should().Be(0);
    }

    // ==================== 5. Expired PendingInvite Does Not Consume Seat ====================

    [Fact]
    public async Task ExpiredPendingInvite_DoesNotConsumeSeatAndAllowsReinvitingCleanly()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@expire.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out var emailMock);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("ExpireCheck Co", seatLimit: 1, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        var firstInvite = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "late@expire.ge"
        });

        // Expire the pending invite
        var pendingEntity = await context.OrganizationMembers.FirstAsync(m => m.Id == firstInvite.Id);
        var staleToken = pendingEntity.InviteToken!;
        pendingEntity.InviteExpiresAt = DateTime.UtcNow.AddMinutes(-10);
        await context.SaveChangesAsync();

        // Seat count excludes expired pending invite
        var dashboardBefore = await orgService.GetCompanyDashboardAsync(hrUser.Id, org.Id);
        dashboardBefore.UsedSeats.Should().Be(0);
        dashboardBefore.PendingInvites.Should().Be(0);
        dashboardBefore.AvailableSeats.Should().Be(1);
        dashboardBefore.Members.Should().ContainSingle(m => m.Id == firstInvite.Id && m.IsInviteExpired);

        var validateExpired = await orgService.ValidateInviteTokenAsync(staleToken);
        validateExpired.IsValid.Should().BeFalse();
        validateExpired.Status.Should().Be("Expired");

        // Re-inviting the same email revokes stale pending invite and issues a fresh 7-day invite cleanly
        var reinvited = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "late@expire.ge"
        });

        reinvited.Id.Should().NotBe(firstInvite.Id);
        reinvited.Status.Should().Be("PendingInvite");
        reinvited.IsInviteExpired.Should().BeFalse();
        reinvited.InviteExpiresAt.Should().BeAfter(DateTime.UtcNow.AddDays(6));

        var staleEntityAfter = await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == firstInvite.Id);
        staleEntityAfter.Status.Should().Be(OrganizationMemberStatus.Revoked);
        staleEntityAfter.InviteToken.Should().BeNull();

        var dashboardAfter = await orgService.GetCompanyDashboardAsync(hrUser.Id, org.Id);
        dashboardAfter.UsedSeats.Should().Be(1);
        dashboardAfter.PendingInvites.Should().Be(1);
        dashboardAfter.AvailableSeats.Should().Be(0);

        emailMock.Verify(e => e.SendOrganizationInviteEmailAsync(
            "late@expire.ge",
            "ExpireCheck Co",
            It.IsAny<string>(),
            "Employee"), Times.Exactly(2));
    }

    // ==================== 6. Revoking Member Revokes Access Across All Services ====================

    [Fact]
    public async Task RevokeMemberAsync_FreesSeatSetsRevokedAtAndImmediatelyRevokesAllServiceAccessWithoutMutatingUserOrEnrollment()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@revoke.ge", UserRole.Student);
        var employee = await SeedUserAsync(context, "emp@revoke.ge", UserRole.Student, "Revokable Employee");
        var instructor = await SeedUserAsync(context, "inst@totc.ge", UserRole.Instructor);
        var category = await SeedCategoryAsync(context);
        var bundle = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "Enterprise Security");

        var orgService = CreateOrganizationService(context, out _);
        var (enrollmentService, videoService, quizService, certificateService, courseService, mediaService, courseAccessService) =
            CreateAccessServices(context);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("RevokeTest Co", seatLimit: 2, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        var memberDto = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = employee.Email
        });

        // While active: verify access across all services and zero Enrollment / IsSubscribed mutations
        (await courseAccessService.HasCourseAccessAsync(employee.Id, bundle.Course.Id)).Should().BeTrue();

        // Unstarted catalog courses should NOT auto-appear in My Courses until employee starts/enrolls
        (await enrollmentService.GetUserCoursesAsync(employee.Id)).Should().BeEmpty();

        var learnContentWhileActive = await enrollmentService.GetCourseLearningContentAsync(bundle.Course.Id, employee.Id, employee.Email);
        learnContentWhileActive.Sections.SelectMany(s => s.Lessons)
            .Should().ContainSingle(l => l.VideoUrl == bundle.VideoId && l.Resources.Count == 1);

        (await enrollmentService.EnrollUserAsync(employee.Id, bundle.Course.Id)).Should().BeTrue();
        (await context.Enrollments.CountAsync()).Should().Be(0);

        var myCoursesWhileActive = await enrollmentService.GetUserCoursesAsync(employee.Id);
        myCoursesWhileActive.Should().ContainSingle(c => c.CourseId == bundle.Course.Id && c.IsProAccess);

        var playbackWhileActive = await videoService.GetAuthorizedPlaybackAsync(employee.Id, bundle.VideoId);
        playbackWhileActive.VideoId.Should().Be(bundle.VideoId);

        var quizWhileActive = await quizService.GetQuizByLessonIdAsync(bundle.Lesson.Id, employee.Id);
        quizWhileActive.Should().NotBeNull();

        var quizSubmitWhileActive = await quizService.SubmitQuizAsync(bundle.Quiz.Id, employee.Id, new QuizSubmitRequestDto
        {
            Answers = new Dictionary<Guid, Guid> { { bundle.Quiz.Questions.First().Id, bundle.CorrectOption.Id } }
        });
        quizSubmitWhileActive.Passed.Should().BeTrue();

        // Complete lesson (without creating an Enrollment row) and issue certificate while active
        (await enrollmentService.CompleteLessonAsync(bundle.Lesson.Id, employee.Id, new CompleteLessonDto { MarkAsComplete = true }))
            .Should().BeTrue();
        (await context.Enrollments.CountAsync()).Should().Be(0);

        var certWhileActive = await certificateService.IssueCertificateAsync(employee.Id, bundle.Course.Id);
        certWhileActive.CourseId.Should().Be(bundle.Course.Id);

        var detailWhileActive = await courseService.GetCourseByIdAsync(bundle.Course.Id, employee.Id, employee.Email);
        detailWhileActive!.IsEnrolled.Should().BeTrue();

        (await mediaService.CanAccessProtectedMediaAsync(bundle.ResourceFileName, employee.Id, false)).Should().BeTrue();

        // Remove issued certificate so we can also re-test CertificateService denial after revocation
        var existingCerts = await context.Certificates.Where(c => c.UserId == employee.Id).ToListAsync();
        context.Certificates.RemoveRange(existingCerts);
        await context.SaveChangesAsync();

        // Act: Revoke seat
        await orgService.RevokeMemberAsync(hrUser.Id, memberDto.Id, org.Id);

        // Assert member entity & seat freeing & user immutability
        var revokedEntity = await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == memberDto.Id);
        revokedEntity.Status.Should().Be(OrganizationMemberStatus.Revoked);
        revokedEntity.RevokedAt.Should().NotBeNull();
        revokedEntity.InviteToken.Should().BeNull();

        var dashboardAfter = await orgService.GetCompanyDashboardAsync(hrUser.Id, org.Id);
        dashboardAfter.UsedSeats.Should().Be(0);
        dashboardAfter.ActiveSeats.Should().Be(0);
        dashboardAfter.AvailableSeats.Should().Be(2);

        var dbEmployeeAfter = await context.Users.AsNoTracking().FirstAsync(u => u.Id == employee.Id);
        dbEmployeeAfter.IsSubscribed.Should().BeFalse();
        (await context.Enrollments.CountAsync()).Should().Be(0);

        // Assert immediate access revocation across ALL services
        (await courseAccessService.HasCourseAccessAsync(employee.Id, bundle.Course.Id)).Should().BeFalse();
        (await enrollmentService.GetUserCoursesAsync(employee.Id)).Should().BeEmpty();

        var learnAfter = await enrollmentService.GetCourseLearningContentAsync(bundle.Course.Id, employee.Id, employee.Email);
        learnAfter.Sections.SelectMany(s => s.Lessons)
            .Should().ContainSingle(l => l.VideoUrl == null && l.Resources.Count == 0);

        var completeAct = async () => await enrollmentService.CompleteLessonAsync(
            bundle.Lesson.Id, employee.Id, new CompleteLessonDto { MarkAsComplete = true });
        await completeAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var videoAct = async () => await videoService.GetAuthorizedPlaybackAsync(employee.Id, bundle.VideoId);
        await videoAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var getQuizAct = async () => await quizService.GetQuizByLessonIdAsync(bundle.Lesson.Id, employee.Id);
        await getQuizAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var submitQuizAct = async () => await quizService.SubmitQuizAsync(bundle.Quiz.Id, employee.Id, new QuizSubmitRequestDto
        {
            Answers = new Dictionary<Guid, Guid> { { bundle.Quiz.Questions.First().Id, bundle.CorrectOption.Id } }
        });
        await submitQuizAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var certAct = async () => await certificateService.IssueCertificateAsync(employee.Id, bundle.Course.Id);
        await certAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var detailAfter = await courseService.GetCourseByIdAsync(bundle.Course.Id, employee.Id, employee.Email);
        detailAfter!.IsEnrolled.Should().BeFalse();

        (await mediaService.CanAccessProtectedMediaAsync(bundle.ResourceFileName, employee.Id, false)).Should().BeFalse();
    }

    // ==================== 7. Re-inviting Previously Revoked Employee ====================

    [Fact]
    public async Task AddMemberAsync_PreviouslyRevokedEmployeeEmail_SucceedsAndReactivatesSeat()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@reinvite.ge", UserRole.Student);
        var employee = await SeedUserAsync(context, "returnee@reinvite.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out _);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("Reinvite Co", seatLimit: 2, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        var first = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = employee.Email
        });
        await orgService.RevokeMemberAsync(hrUser.Id, first.Id, org.Id);

        var reinvited = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = employee.Email
        });

        reinvited.Id.Should().NotBe(first.Id);
        reinvited.Status.Should().Be("Active");
        reinvited.UserId.Should().Be(employee.Id);

        var dashboard = await orgService.GetCompanyDashboardAsync(hrUser.Id, org.Id);
        dashboard.UsedSeats.Should().Be(1);
        dashboard.ActiveSeats.Should().Be(1);
    }

    // ==================== 8. Org Expiration & Deactivation Dynamic Revocation ====================

    [Fact]
    public async Task OrganizationExpirationOrDeactivation_ImmediatelyRevokesCourseAccessDynamically()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@window.ge", UserRole.Student);
        var employee = await SeedUserAsync(context, "emp@window.ge", UserRole.Student);
        var instructor = await SeedUserAsync(context, "inst@totc.ge", UserRole.Instructor);
        var category = await SeedCategoryAsync(context);
        var bundle = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "Kubernetes Deep Dive");

        var orgService = CreateOrganizationService(context, out _);
        var (enrollmentService, videoService, quizService, certificateService, _, _, courseAccessService) =
            CreateAccessServices(context);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("Window Co", seatLimit: 3, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = employee.Email
        });

        (await courseAccessService.HasCourseAccessAsync(employee.Id, bundle.Course.Id)).Should().BeTrue();

        // A. Deactivate organization via SuperAdmin update
        await orgService.UpdateOrganizationAsync(org.Id, new UpdateOrganizationDto
        {
            Name = "Window Co",
            SeatLimit = 3,
            AccessType = "AllCourses",
            SubscriptionStartAt = org.SubscriptionStartAt,
            SubscriptionEndAt = org.SubscriptionEndAt,
            IsActive = false
        }, superAdmin.Id);

        (await courseAccessService.HasCourseAccessAsync(employee.Id, bundle.Course.Id)).Should().BeFalse();
        (await enrollmentService.GetUserCoursesAsync(employee.Id)).Should().BeEmpty();
        await FluentActions.Invoking(() => videoService.GetAuthorizedPlaybackAsync(employee.Id, bundle.VideoId))
            .Should().ThrowAsync<UnauthorizedAccessException>();
        await FluentActions.Invoking(() => quizService.GetQuizByLessonIdAsync(bundle.Lesson.Id, employee.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();
        await FluentActions.Invoking(() => certificateService.IssueCertificateAsync(employee.Id, bundle.Course.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();

        // Also cannot invite new members while organization is inactive
        await FluentActions.Invoking(() => orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "blocked@window.ge"
        })).Should().ThrowAsync<InvalidOperationException>();

        // B. Reactivate org, then expire SubscriptionEndAt <= UtcNow
        await orgService.UpdateOrganizationAsync(org.Id, new UpdateOrganizationDto
        {
            Name = "Window Co",
            SeatLimit = 3,
            AccessType = "AllCourses",
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-10),
            SubscriptionEndAt = DateTime.UtcNow.AddSeconds(-1),
            IsActive = true
        }, superAdmin.Id);

        (await courseAccessService.HasCourseAccessAsync(employee.Id, bundle.Course.Id)).Should().BeFalse();
        (await enrollmentService.GetUserCoursesAsync(employee.Id)).Should().BeEmpty();
        await FluentActions.Invoking(() => videoService.GetAuthorizedPlaybackAsync(employee.Id, bundle.VideoId))
            .Should().ThrowAsync<UnauthorizedAccessException>();
        await FluentActions.Invoking(() => certificateService.IssueCertificateAsync(employee.Id, bundle.Course.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();
    }

    // ==================== 9. SelectedCourses vs AllCourses Scoping ====================

    [Fact]
    public async Task SelectedCoursesVsAllCourses_GrantsAccessStrictlyPerOrganizationAccessType()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrSelected = await SeedUserAsync(context, "hr@selected.ge", UserRole.Student);
        var empSelected = await SeedUserAsync(context, "emp@selected.ge", UserRole.Student);
        var hrAll = await SeedUserAsync(context, "hr@all.ge", UserRole.Student);
        var empAll = await SeedUserAsync(context, "emp@all.ge", UserRole.Student);
        var instructor = await SeedUserAsync(context, "inst@totc.ge", UserRole.Instructor);
        var category = await SeedCategoryAsync(context);

        var courseA = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "Course A (Assigned)");
        var courseB = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "Course B (Unassigned)");
        var courseDraft = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "Course C (Draft)", isPublished: false, approvalStatus: "PendingApproval");

        var orgService = CreateOrganizationService(context, out _);
        var (enrollmentService, videoService, quizService, _, _, _, courseAccessService) = CreateAccessServices(context);

        var selectedOrg = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto(
                "Selected Co",
                seatLimit: 5,
                accessType: "SelectedCourses",
                initialAdminEmail: hrSelected.Email,
                courseIds: new List<Guid> { courseA.Course.Id }),
            superAdmin.Id);

        var allOrg = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto(
                "All Co",
                seatLimit: 5,
                accessType: "AllCourses",
                initialAdminEmail: hrAll.Email),
            superAdmin.Id);

        await orgService.AddMemberAsync(hrSelected.Id, new AddOrganizationMemberDto { OrganizationId = selectedOrg.Id, Email = empSelected.Email });
        await orgService.AddMemberAsync(hrAll.Id, new AddOrganizationMemberDto { OrganizationId = allOrg.Id, Email = empAll.Email });

        // SelectedCourses employee: ONLY Course A (once started; never auto-added before starting)
        (await courseAccessService.HasCourseAccessAsync(empSelected.Id, courseA.Course.Id)).Should().BeTrue();
        (await courseAccessService.HasCourseAccessAsync(empSelected.Id, courseB.Course.Id)).Should().BeFalse();
        (await courseAccessService.HasCourseAccessAsync(empSelected.Id, courseDraft.Course.Id)).Should().BeFalse();

        (await enrollmentService.GetUserCoursesAsync(empSelected.Id)).Should().BeEmpty();
        (await enrollmentService.EnrollUserAsync(empSelected.Id, courseA.Course.Id)).Should().BeTrue();
        await FluentActions.Invoking(() => enrollmentService.EnrollUserAsync(empSelected.Id, courseB.Course.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();

        var selectedCoursesList = await enrollmentService.GetUserCoursesAsync(empSelected.Id);
        selectedCoursesList.Select(c => c.CourseId).Should().BeEquivalentTo(new[] { courseA.Course.Id });

        await FluentActions.Invoking(() => videoService.GetAuthorizedPlaybackAsync(empSelected.Id, courseB.VideoId))
            .Should().ThrowAsync<UnauthorizedAccessException>();
        await FluentActions.Invoking(() => quizService.GetQuizByLessonIdAsync(courseB.Lesson.Id, empSelected.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();

        // AllCourses employee: can start published & approved courses (A & B), never draft C, and unstarted courses don't auto-appear
        (await courseAccessService.HasCourseAccessAsync(empAll.Id, courseA.Course.Id)).Should().BeTrue();
        (await courseAccessService.HasCourseAccessAsync(empAll.Id, courseB.Course.Id)).Should().BeTrue();

        (await enrollmentService.GetUserCoursesAsync(empAll.Id)).Should().BeEmpty();
        (await enrollmentService.EnrollUserAsync(empAll.Id, courseA.Course.Id)).Should().BeTrue();
        (await enrollmentService.EnrollUserAsync(empAll.Id, courseB.Course.Id)).Should().BeTrue();

        var allCoursesList = await enrollmentService.GetUserCoursesAsync(empAll.Id);
        allCoursesList.Select(c => c.CourseId).Should().BeEquivalentTo(new[] { courseA.Course.Id, courseB.Course.Id });
    }

    // ==================== 10. AllowedDomain Enforcement ====================

    [Fact]
    public async Task AllowedDomain_RejectsNonMatchingEmailsAndNormalizesValidCorporateAddresses()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@tbc.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out _);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto(
                "TBC Bank",
                seatLimit: 10,
                initialAdminEmail: hrUser.Email,
                allowedDomain: "@tbc.ge"),
            superAdmin.Id);

        org.AllowedDomain.Should().Be("tbc.ge");

        await FluentActions.Invoking(() => orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "outsider@gmail.com"
        })).Should().ThrowAsync<InvalidOperationException>();

        // Substring suffix attack must also fail
        await FluentActions.Invoking(() => orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "attacker@eviltbc.ge"
        })).Should().ThrowAsync<InvalidOperationException>();

        var validMember = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "Employee.One@TBC.GE"
        });

        validMember.Email.Should().Be("employee.one@tbc.ge");
        validMember.Status.Should().Be("PendingInvite");
    }

    // ==================== 11. Strict Tenant Isolation (IDOR Prevention) ====================

    [Fact]
    public async Task TenantIsolation_OrgAAdminBlockedFromReadingOrMutatingOrgBResources()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var adminA = await SeedUserAsync(context, "hr@orga.ge", UserRole.Student);
        var adminB = await SeedUserAsync(context, "hr@orgb.ge", UserRole.Student);
        var regularStudent = await SeedUserAsync(context, "regular@student.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out _);

        var orgA = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("Org A", seatLimit: 5, initialAdminEmail: adminA.Email),
            superAdmin.Id);
        var orgB = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("Org B", seatLimit: 5, initialAdminEmail: adminB.Email),
            superAdmin.Id);

        var orgBMember = await orgService.AddMemberAsync(adminB.Id, new AddOrganizationMemberDto
        {
            OrganizationId = orgB.Id,
            Email = "pending@orgb.ge"
        });

        // Cross-tenant read/audit attempts -> UnauthorizedAccessException
        await FluentActions.Invoking(() => orgService.GetCompanyDashboardAsync(adminA.Id, orgB.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();
        await FluentActions.Invoking(() => orgService.GetAuditLogsAsync(adminA.Id, orgB.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();

        // Cross-tenant write attempts with explicit Org B ID -> UnauthorizedAccessException
        await FluentActions.Invoking(() => orgService.AddMemberAsync(adminA.Id, new AddOrganizationMemberDto
        {
            OrganizationId = orgB.Id,
            Email = "intruder@orgb.ge"
        })).Should().ThrowAsync<UnauthorizedAccessException>();
        await FluentActions.Invoking(() => orgService.RevokeMemberAsync(adminA.Id, orgBMember.Id, orgB.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();
        await FluentActions.Invoking(() => orgService.ResendInviteAsync(adminA.Id, orgBMember.Id, orgB.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();

        // Cross-tenant memberId probe without requestedOrganizationId -> KeyNotFoundException (scoped to Org A)
        await FluentActions.Invoking(() => orgService.RevokeMemberAsync(adminA.Id, orgBMember.Id, null))
            .Should().ThrowAsync<KeyNotFoundException>();
        await FluentActions.Invoking(() => orgService.ResendInviteAsync(adminA.Id, orgBMember.Id, null))
            .Should().ThrowAsync<KeyNotFoundException>();

        // Non-OrgAdmin user -> UnauthorizedAccessException
        await FluentActions.Invoking(() => orgService.GetCompanyDashboardAsync(regularStudent.Id, orgA.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();
    }

    // ==================== 12. AuthService Register & GoogleAuth Invite Linking + Anti-Hijacking ====================

    [Fact]
    public async Task AuthService_RegisterAndGoogleAuth_LinkMatchingInviteAndBlockCrossEmailHijacking()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@authlink.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out _);
        var authService = CreateAuthService(context);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("AuthLink Corp", seatLimit: 5, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        // Invite 3 employees: register-flow, google-flow, and victim-for-hijack-test
        var regInvite = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto { OrganizationId = org.Id, Email = "reg.emp@authlink.ge" });
        var googleInvite = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto { OrganizationId = org.Id, Email = "google.emp@authlink.ge" });
        var victimInvite = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto { OrganizationId = org.Id, Email = "victim@authlink.ge" });

        var regToken = (await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == regInvite.Id)).InviteToken!;
        var googleToken = (await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == googleInvite.Id)).InviteToken!;
        var victimToken = (await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == victimInvite.Id)).InviteToken!;

        // 1. Cross-email hijacking attempt via RegisterAsync must NOT link victim's invite
        var attackerAuth = await authService.RegisterAsync(new RegisterDto
        {
            FullName = "Attacker",
            Email = "attacker@evil.com",
            Password = "Password123!",
            Role = UserRole.Student,
            InviteToken = victimToken
        });

        attackerAuth.RequiresEmailVerification.Should().BeTrue();
        attackerAuth.User.HasActiveOrganizationAccess.Should().BeFalse();
        attackerAuth.User.ActiveOrganizationName.Should().BeNull();
        attackerAuth.User.IsSubscribed.Should().BeFalse();

        var victimAfterAttack = await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == victimInvite.Id);
        victimAfterAttack.Status.Should().Be(OrganizationMemberStatus.PendingInvite);
        victimAfterAttack.UserId.Should().BeNull();
        victimAfterAttack.InviteToken.Should().Be(victimToken);

        // 2. Legitimate RegisterAsync + email verification activates membership cleanly
        var regAuth = await authService.RegisterAsync(new RegisterDto
        {
            FullName = "Reg Employee",
            Email = "reg.emp@authlink.ge",
            Password = "Password123!",
            Role = UserRole.Student,
            InviteToken = regToken
        });
        regAuth.RequiresEmailVerification.Should().BeTrue();

        // Simulate user clicking verification link from email
        var regUserDb = await context.Users.FirstAsync(u => u.Email == "reg.emp@authlink.ge");
        var verifyTokenBytes = new byte[32];
        System.Security.Cryptography.RandomNumberGenerator.Fill(verifyTokenBytes);
        var rawVerifyToken = Convert.ToHexString(verifyTokenBytes).ToLowerInvariant();
        regUserDb.EmailVerificationTokenHash = Convert.ToHexString(
            System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(rawVerifyToken))).ToLowerInvariant();
        regUserDb.EmailVerificationTokenExpiresAt = DateTime.UtcNow.AddHours(24);
        await context.SaveChangesAsync();

        var verifiedAuth = await authService.VerifyEmailAsync(new VerifyEmailDto { Token = rawVerifyToken });
        verifiedAuth.Token.Should().NotBeNullOrWhiteSpace();
        verifiedAuth.User.HasActiveOrganizationAccess.Should().BeTrue();
        verifiedAuth.User.ActiveOrganizationName.Should().Be("AuthLink Corp");
        verifiedAuth.User.IsSubscribed.Should().BeFalse();

        var regDb = await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == regInvite.Id);
        regDb.Status.Should().Be(OrganizationMemberStatus.Active);
        regDb.UserId.Should().Be(verifiedAuth.User.Id);
        regDb.InviteToken.Should().BeNull();
        regDb.InviteExpiresAt.Should().BeNull();

        // 3. Legitimate GoogleAuthAsync with matching invite email activates membership cleanly
        var googleAuth = await authService.GoogleAuthAsync(new GoogleAuthDto
        {
            IdToken = "dev-google-token:google.emp@authlink.ge:Google Employee",
            Role = UserRole.Student,
            InviteToken = googleToken
        });

        googleAuth.User.HasActiveOrganizationAccess.Should().BeTrue();
        googleAuth.User.ActiveOrganizationName.Should().Be("AuthLink Corp");
        googleAuth.User.IsSubscribed.Should().BeFalse();

        var googleDb = await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == googleInvite.Id);
        googleDb.Status.Should().Be(OrganizationMemberStatus.Active);
        googleDb.UserId.Should().Be(googleAuth.User.Id);
        googleDb.InviteToken.Should().BeNull();
        googleDb.InviteExpiresAt.Should().BeNull();

        // Verify ActivatedMember audit logs written for both linked employees
        var activatedTargets = await context.OrganizationAuditLogs
            .AsNoTracking()
            .Where(a => a.OrganizationId == org.Id && a.Action == OrganizationAuditAction.ActivatedMember)
            .Select(a => a.TargetEmail)
            .ToListAsync();
        activatedTargets.Should().Contain("reg.emp@authlink.ge");
        activatedTargets.Should().Contain("google.emp@authlink.ge");
        activatedTargets.Should().NotContain("attacker@evil.com");
    }

    // ==================== 13. ResendInviteAsync Token Rotation & 7-Day Extension ====================

    [Fact]
    public async Task ResendInviteAsync_RegeneratesTokenExtendsExpiryToSevenDaysAndInvalidatesOldToken()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrUser = await SeedUserAsync(context, "hr@resend.ge", UserRole.Student);
        var orgService = CreateOrganizationService(context, out var emailMock);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("Resend Corp", seatLimit: 2, initialAdminEmail: hrUser.Email),
            superAdmin.Id);

        var initial = await orgService.AddMemberAsync(hrUser.Id, new AddOrganizationMemberDto
        {
            OrganizationId = org.Id,
            Email = "invitee@resend.ge"
        });

        var entity = await context.OrganizationMembers.FirstAsync(m => m.Id == initial.Id);
        var oldToken = entity.InviteToken!;
        entity.InviteExpiresAt = DateTime.UtcNow.AddDays(-2); // Expired
        await context.SaveChangesAsync();

        var beforeResend = DateTime.UtcNow;
        var resent = await orgService.ResendInviteAsync(hrUser.Id, initial.Id, org.Id);
        var afterResend = DateTime.UtcNow;

        resent.IsInviteExpired.Should().BeFalse();
        resent.InviteExpiresAt.Should().NotBeNull();
        resent.InviteExpiresAt!.Value.Should().BeOnOrAfter(beforeResend.AddDays(7).AddSeconds(-5));
        resent.InviteExpiresAt!.Value.Should().BeOnOrBefore(afterResend.AddDays(7).AddSeconds(5));

        var updatedEntity = await context.OrganizationMembers.AsNoTracking().FirstAsync(m => m.Id == initial.Id);
        updatedEntity.InviteToken.Should().NotBeNullOrWhiteSpace();
        updatedEntity.InviteToken.Should().NotBe(oldToken);

        (await orgService.ValidateInviteTokenAsync(oldToken)).IsValid.Should().BeFalse();
        (await orgService.ValidateInviteTokenAsync(updatedEntity.InviteToken!)).IsValid.Should().BeTrue();

        emailMock.Verify(e => e.SendOrganizationInviteEmailAsync(
            "invitee@resend.ge",
            "Resend Corp",
            updatedEntity.InviteToken!,
            "Employee"), Times.Once);
    }

    // ==================== 14. OrgAdmin ConsumesSeat=true & Removal ====================

    [Fact]
    public async Task ManageOrganizationAdminAsync_WithConsumesSeatTrue_GrantsAccessAndRevokingRemovesDashboardAndCourseAccess()
    {
        await using var context = CreateDbContext();
        var superAdmin = await SeedUserAsync(context, "superadmin@totc.ge", UserRole.Admin);
        var hrLearner = await SeedUserAsync(context, "hrlearner@corp.ge", UserRole.Student);
        var instructor = await SeedUserAsync(context, "inst@totc.ge", UserRole.Instructor);
        var category = await SeedCategoryAsync(context);
        var bundle = await SeedPublishedCourseAsync(context, instructor.Id, category.Id, "HR Leadership");

        var orgService = CreateOrganizationService(context, out _);
        var courseAccessService = new CourseAccessService(context);

        var org = await orgService.CreateOrganizationAsync(
            BuildCreateOrgDto("AdminSeat Corp", seatLimit: 1),
            superAdmin.Id);

        var afterAdd = await orgService.ManageOrganizationAdminAsync(org.Id, new ManageOrganizationAdminDto
        {
            Action = "Add",
            Email = hrLearner.Email,
            ConsumesSeat = true
        }, superAdmin.Id);

        afterAdd.UsedSeats.Should().Be(1);
        (await courseAccessService.HasCourseAccessAsync(hrLearner.Id, bundle.Course.Id)).Should().BeTrue();
        (await orgService.GetCompanyDashboardAsync(hrLearner.Id, org.Id)).OrganizationId.Should().Be(org.Id);

        var afterRemove = await orgService.ManageOrganizationAdminAsync(org.Id, new ManageOrganizationAdminDto
        {
            Action = "Remove",
            Email = hrLearner.Email
        }, superAdmin.Id);

        afterRemove.UsedSeats.Should().Be(0);
        (await courseAccessService.HasCourseAccessAsync(hrLearner.Id, bundle.Course.Id)).Should().BeFalse();
        await FluentActions.Invoking(() => orgService.GetCompanyDashboardAsync(hrLearner.Id, org.Id))
            .Should().ThrowAsync<UnauthorizedAccessException>();
    }
}
