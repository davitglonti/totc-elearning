using System.ComponentModel.DataAnnotations;
using System.Reflection;
using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;

namespace Elearning.UnitTests;

/// <summary>
/// Security regression and access-control tests for <see cref="WatchTimeService"/> and <see cref="RecordWatchTimeDto"/>:
/// ensures watch-time telemetry NEVER auto-creates enrollments, enforces course visibility & access control,
/// validates lesson-to-course ownership and identifier bounds, prevents user spoofing & cross-user mutation,
/// and rejects manipulated duration/position telemetry while preserving legitimate access paths.
/// </summary>
public class WatchTimeSecurityTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"WatchTimeSecurityDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static async Task<User> SeedUserAsync(
        ElearningDbContext context,
        UserRole role = UserRole.Student,
        string prefix = "user",
        bool isSubscribed = false,
        DateTime? subscriptionExpiresAt = null,
        bool isDeleted = false)
    {
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = $"{prefix} User",
            Email = $"{prefix}_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = role,
            IsSubscribed = isSubscribed,
            SubscriptionPlan = isSubscribed ? "Pro" : null,
            SubscriptionExpiresAt = subscriptionExpiresAt,
            IsDeleted = isDeleted
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private sealed record SeededCourse(Course Course, Section Section, Lesson PaidLesson, Lesson PreviewLesson, Category Category);

    private static async Task<SeededCourse> SeedCourseAsync(
        ElearningDbContext context,
        Guid instructorId,
        bool isPublished = true,
        string approvalStatus = "Approved",
        bool isDeleted = false,
        int durationMinutes = 10,
        decimal price = 149m)
    {
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Security Testing",
            Slug = $"sec-{Guid.NewGuid():N}"
        };

        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = $"Course ({approvalStatus}, pub={isPublished})",
            Description = "Protected course curriculum",
            CategoryId = category.Id,
            InstructorId = instructorId,
            Price = price,
            IsPublished = isPublished,
            ApprovalStatus = approvalStatus,
            IsDeleted = isDeleted
        };

        var section = new Section
        {
            Id = Guid.NewGuid(),
            CourseId = course.Id,
            Title = "Module 1",
            OrderIndex = 1
        };

        var paidLesson = new Lesson
        {
            Id = Guid.NewGuid(),
            SectionId = section.Id,
            Title = "Paid Core Lesson",
            VideoUrl = "https://cdn.totc.ge/paid-lesson.mp4",
            ContentText = "Confidential paid lesson content",
            DurationMinutes = durationMinutes,
            IsFreePreview = false,
            OrderIndex = 1
        };

        var previewLesson = new Lesson
        {
            Id = Guid.NewGuid(),
            SectionId = section.Id,
            Title = "Free Preview Lesson",
            VideoUrl = "https://cdn.totc.ge/preview-lesson.mp4",
            ContentText = "Public preview content",
            DurationMinutes = durationMinutes,
            IsFreePreview = true,
            OrderIndex = 2
        };

        context.Categories.Add(category);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.AddRange(paidLesson, previewLesson);
        await context.SaveChangesAsync();

        return new SeededCourse(course, section, paidLesson, previewLesson, category);
    }

    private static async Task<Organization> SeedOrganizationMemberAsync(
        ElearningDbContext context,
        User memberUser,
        Guid adminUserId,
        OrganizationAccessType accessType = OrganizationAccessType.AllCourses,
        Guid? selectedCourseId = null,
        bool isOrgActive = true,
        bool consumesSeat = true,
        OrganizationMemberStatus status = OrganizationMemberStatus.Active,
        DateTime? subscriptionEndAt = null)
    {
        var org = new Organization
        {
            Id = Guid.NewGuid(),
            Name = $"Org_{Guid.NewGuid():N}",
            SeatLimit = 10,
            AccessType = accessType,
            SubscriptionStartAt = DateTime.UtcNow.AddDays(-5),
            SubscriptionEndAt = subscriptionEndAt ?? DateTime.UtcNow.AddDays(30),
            IsActive = isOrgActive
        };
        context.Organizations.Add(org);

        if (accessType == OrganizationAccessType.SelectedCourses && selectedCourseId.HasValue)
        {
            context.OrganizationCourses.Add(new OrganizationCourse
            {
                OrganizationId = org.Id,
                CourseId = selectedCourseId.Value
            });
        }

        context.OrganizationMembers.Add(new OrganizationMember
        {
            Id = Guid.NewGuid(),
            OrganizationId = org.Id,
            UserId = memberUser.Id,
            Email = memberUser.Email,
            OrgRole = OrganizationRole.Employee,
            ConsumesSeat = consumesSeat,
            Status = status,
            AssignedByUserId = adminUserId
        });

        await context.SaveChangesAsync();
        return org;
    }

    // ==================== 1. Never Auto-Creates Enrollment ====================

    [Fact]
    public async Task RecordWatchTimeAsync_UnauthorizedStudent_ThrowsUnauthorizedAndNeverCreatesEnrollment()
    {
        using var context = CreateDbContext();
        var courseAccessService = new CourseAccessService(context);
        var watchTimeService = new WatchTimeService(context, courseAccessService: courseAccessService);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "unauth");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        var act = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, seeded.PaidLesson.Id, 15, 15);

        await act.Should().ThrowAsync<UnauthorizedAccessException>();

        (await context.Enrollments.IgnoreQueryFilters().ToListAsync()).Should().BeEmpty();
        (await context.WatchTimeRecords.ToListAsync()).Should().BeEmpty();
        (await context.LessonProgresses.ToListAsync()).Should().BeEmpty();
        (await courseAccessService.HasCourseAccessAsync(student.Id, seeded.Course.Id)).Should().BeFalse();
    }

    [Fact]
    public async Task RecordWatchTimeAsync_ProSubscriber_B2BMember_AndFreePreview_NeverInsertEnrollmentRow()
    {
        using var context = CreateDbContext();
        var courseAccessService = new CourseAccessService(context);
        var watchTimeService = new WatchTimeService(context, courseAccessService: courseAccessService);

        var admin = await SeedUserAsync(context, UserRole.Admin, "admin");
        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var proStudent = await SeedUserAsync(
            context,
            UserRole.Student,
            "pro",
            isSubscribed: true,
            subscriptionExpiresAt: DateTime.UtcNow.AddMonths(1));
        var b2bStudent = await SeedUserAsync(context, UserRole.Student, "b2b");
        var previewViewer = await SeedUserAsync(context, UserRole.Student, "preview");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        await SeedOrganizationMemberAsync(context, b2bStudent, admin.Id, OrganizationAccessType.AllCourses);

        // Pro subscriber watches paid lesson multiple times
        await watchTimeService.RecordWatchTimeAsync(proStudent.Id, seeded.Course.Id, seeded.PaidLesson.Id, 20, 20);
        await watchTimeService.RecordWatchTimeAsync(proStudent.Id, seeded.Course.Id, seeded.PaidLesson.Id, 15, 35);

        // B2B org member watches paid lesson
        await watchTimeService.RecordWatchTimeAsync(b2bStudent.Id, seeded.Course.Id, seeded.PaidLesson.Id, 25, 25);

        // Non-enrolled student watches free preview lesson (position saved, excluded from WatchTimeRecords)
        var previewResp = await watchTimeService.RecordWatchTimeAsync(previewViewer.Id, seeded.Course.Id, seeded.PreviewLesson.Id, 10, 10);
        previewResp.RecordedSeconds.Should().Be(0);

        // Instructor and Admin watch paid lesson (allowed to update playback position, excluded from WatchTimeRecords)
        var instResp = await watchTimeService.RecordWatchTimeAsync(instructor.Id, seeded.Course.Id, seeded.PaidLesson.Id, 10, 10);
        var adminResp = await watchTimeService.RecordWatchTimeAsync(admin.Id, seeded.Course.Id, seeded.PaidLesson.Id, 10, 10);
        instResp.RecordedSeconds.Should().Be(0);
        adminResp.RecordedSeconds.Should().Be(0);

        // Assert zero Enrollment rows created across all non-enrolled access paths and only Pro + B2B WatchTimeRecords persisted
        (await context.Enrollments.IgnoreQueryFilters().ToListAsync()).Should().BeEmpty();
        (await context.WatchTimeRecords.CountAsync()).Should().Be(2);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_CourseAuthorAndAdmin_UpdatesPositionOnlyAndExcludedFromPayoutPools()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "author_watch");
        var admin = await SeedUserAsync(context, UserRole.Admin, "admin_watch");
        var student = await SeedUserAsync(context, UserRole.Student, "student_watch");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        context.Enrollments.Add(new Enrollment { UserId = student.Id, CourseId = seeded.Course.Id });
        await context.SaveChangesAsync();

        // Student watches 20s (counted)
        var studentResp = await watchTimeService.RecordWatchTimeAsync(student.Id, seeded.Course.Id, seeded.PaidLesson.Id, 20, 20);
        studentResp.RecordedSeconds.Should().Be(20);

        // Course author & Admin watch 30s each (position saved, watch-time/payout excluded)
        var authorResp = await watchTimeService.RecordWatchTimeAsync(instructor.Id, seeded.Course.Id, seeded.PaidLesson.Id, 30, 45);
        var adminResp = await watchTimeService.RecordWatchTimeAsync(admin.Id, seeded.Course.Id, seeded.PaidLesson.Id, 30, 60);

        authorResp.Success.Should().BeTrue();
        authorResp.RecordedSeconds.Should().Be(0);
        authorResp.TotalWatchedSeconds.Should().Be(0);
        authorResp.LastWatchedPositionSeconds.Should().Be(45);

        adminResp.Success.Should().BeTrue();
        adminResp.RecordedSeconds.Should().Be(0);
        adminResp.TotalWatchedSeconds.Should().Be(0);
        adminResp.LastWatchedPositionSeconds.Should().Be(60);

        // Resume positions are persisted
        var authorProgress = await context.LessonProgresses.FirstOrDefaultAsync(lp => lp.UserId == instructor.Id && lp.LessonId == seeded.PaidLesson.Id);
        var adminProgress = await context.LessonProgresses.FirstOrDefaultAsync(lp => lp.UserId == admin.Id && lp.LessonId == seeded.PaidLesson.Id);
        authorProgress!.LastWatchedPositionSeconds.Should().Be(45);
        adminProgress!.LastWatchedPositionSeconds.Should().Be(60);

        // Even if legacy WatchTimeRecords rows exist for instructor/admin, analytics & payouts exclude them
        context.WatchTimeRecords.AddRange(
            new WatchTimeRecord { UserId = instructor.Id, CourseId = seeded.Course.Id, LessonId = seeded.PaidLesson.Id, InstructorId = instructor.Id, WatchedSeconds = 500 },
            new WatchTimeRecord { UserId = admin.Id, CourseId = seeded.Course.Id, LessonId = seeded.PaidLesson.Id, InstructorId = instructor.Id, WatchedSeconds = 500 });
        await context.SaveChangesAsync();

        var analytics = await watchTimeService.GetAdminWatchTimeAnalyticsAsync(customPoolAmount: 1000m);
        analytics.TotalPlatformWatchSeconds.Should().Be(20);

        var earnings = await watchTimeService.GetInstructorWatchTimeEarningsAsync(instructor.Id, customPoolAmount: 1000m);
        earnings.TotalInstructorWatchSeconds.Should().Be(20);
        earnings.PercentageOfPlatformPool.Should().Be(100.0);
    }

    // ==================== 2. Unauthorized Access Blocked ====================

    [Fact]
    public async Task RecordWatchTimeAsync_UserWithoutAccessOnPaidLesson_ThrowsUnauthorizedAndPersistsNothing()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var otherInstructor = await SeedUserAsync(context, UserRole.Instructor, "otherinst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        // Neither regular student nor a different instructor owns or has access to this course
        var studentAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, seeded.PaidLesson.Id, 20, 20);
        await studentAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var otherInstAct = async () => await watchTimeService.RecordWatchTimeAsync(
            otherInstructor.Id, seeded.Course.Id, seeded.PaidLesson.Id, 20, 20);
        await otherInstAct.Should().ThrowAsync<UnauthorizedAccessException>();

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        (await context.Enrollments.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_ExpiredPro_RevokedB2B_OrSoftDeletedEnrollment_ThrowsUnauthorized()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var admin = await SeedUserAsync(context, UserRole.Admin, "admin");
        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var seeded = await SeedCourseAsync(context, instructor.Id);
        var otherCourse = await SeedCourseAsync(context, instructor.Id);

        var expiredPro = await SeedUserAsync(
            context,
            UserRole.Student,
            "expiredpro",
            isSubscribed: true,
            subscriptionExpiresAt: DateTime.UtcNow.AddMinutes(-5));

        var revokedB2b = await SeedUserAsync(context, UserRole.Student, "revokedb2b");
        await SeedOrganizationMemberAsync(
            context,
            revokedB2b,
            admin.Id,
            OrganizationAccessType.AllCourses,
            status: OrganizationMemberStatus.Revoked);

        var wrongCourseB2b = await SeedUserAsync(context, UserRole.Student, "wrongcourseb2b");
        await SeedOrganizationMemberAsync(
            context,
            wrongCourseB2b,
            admin.Id,
            OrganizationAccessType.SelectedCourses,
            selectedCourseId: otherCourse.Course.Id);

        var refundedStudent = await SeedUserAsync(context, UserRole.Student, "refunded");
        context.Enrollments.Add(new Enrollment
        {
            UserId = refundedStudent.Id,
            CourseId = seeded.Course.Id,
            IsDeleted = true,
            DeletedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();

        foreach (var blockedUser in new[] { expiredPro, revokedB2b, wrongCourseB2b, refundedStudent })
        {
            var act = async () => await watchTimeService.RecordWatchTimeAsync(
                blockedUser.Id, seeded.Course.Id, seeded.PaidLesson.Id, 15, 15);
            await act.Should().ThrowAsync<UnauthorizedAccessException>();
        }

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        (await context.Enrollments.CountAsync()).Should().Be(0);
    }

    [Theory]
    [InlineData(false, "Approved")]
    [InlineData(true, "PendingApproval")]
    [InlineData(false, "PendingApproval")]
    [InlineData(true, "Rejected")]
    [InlineData(false, "Rejected")]
    public async Task RecordWatchTimeAsync_UnpublishedOrUnapprovedCourse_BlocksStudentsEvenOnFreePreview(
        bool isPublished,
        string approvalStatus)
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        var proStudent = await SeedUserAsync(
            context,
            UserRole.Student,
            "pro",
            isSubscribed: true,
            subscriptionExpiresAt: DateTime.UtcNow.AddDays(30));

        var seeded = await SeedCourseAsync(
            context,
            instructor.Id,
            isPublished: isPublished,
            approvalStatus: approvalStatus);

        var studentPreviewAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, seeded.PreviewLesson.Id, 15, 15);
        await studentPreviewAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var proPreviewAct = async () => await watchTimeService.RecordWatchTimeAsync(
            proStudent.Id, seeded.Course.Id, seeded.PreviewLesson.Id, 15, 15);
        await proPreviewAct.Should().ThrowAsync<UnauthorizedAccessException>();

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        (await context.Enrollments.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_UnpublishedCourse_AllowsAuthorInstructorAndAdminWithoutEnrollment()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var admin = await SeedUserAsync(context, UserRole.Admin, "admin");
        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var seeded = await SeedCourseAsync(
            context,
            instructor.Id,
            isPublished: false,
            approvalStatus: "PendingApproval");

        var instResp = await watchTimeService.RecordWatchTimeAsync(
            instructor.Id, seeded.Course.Id, seeded.PaidLesson.Id, 12, 12);
        var adminResp = await watchTimeService.RecordWatchTimeAsync(
            admin.Id, seeded.Course.Id, seeded.PaidLesson.Id, 18, 18);

        instResp.Success.Should().BeTrue();
        adminResp.Success.Should().BeTrue();
        (await context.Enrollments.IgnoreQueryFilters().CountAsync()).Should().Be(0);
    }

    // ==================== 3. Invalid Lesson/Course Combinations Blocked ====================

    [Fact]
    public async Task RecordWatchTimeAsync_LessonFromCourseAWithCourseB_ThrowsArgumentExceptionAndRecordsNothing()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        var courseA = await SeedCourseAsync(context, instructor.Id);
        var courseB = await SeedCourseAsync(context, instructor.Id);

        // Student IS legitimately enrolled in Course B (and not Course A)
        context.Enrollments.Add(new Enrollment
        {
            UserId = student.Id,
            CourseId = courseB.Course.Id,
            TotalWatchedSeconds = 40
        });
        await context.SaveChangesAsync();

        // Attempt to pass Course B's ID with Course A's paid lesson
        var paidMismatchAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, courseB.Course.Id, courseA.PaidLesson.Id, 20, 20);
        await paidMismatchAct.Should().ThrowAsync<ArgumentException>()
            .WithMessage("*does not belong*");

        // Attempt to pass Course B's ID with Course A's free-preview lesson
        var previewMismatchAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, courseB.Course.Id, courseA.PreviewLesson.Id, 20, 20);
        await previewMismatchAct.Should().ThrowAsync<ArgumentException>()
            .WithMessage("*does not belong*");

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        var enrollmentB = await context.Enrollments.SingleAsync(e => e.UserId == student.Id && e.CourseId == courseB.Course.Id);
        enrollmentB.TotalWatchedSeconds.Should().Be(40);
        (await context.Enrollments.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_EmptyCourseIdOrLessonId_ThrowsArgumentException()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        var emptyCourseAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, Guid.Empty, seeded.PreviewLesson.Id, 15, 15);
        await emptyCourseAct.Should().ThrowAsync<ArgumentException>();

        var emptyLessonAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, Guid.Empty, 15, 15);
        await emptyLessonAct.Should().ThrowAsync<ArgumentException>();

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        (await context.Enrollments.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_NonExistentOrDeletedCourseOrLesson_ThrowsKeyNotFoundException()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        var seeded = await SeedCourseAsync(context, instructor.Id);
        var deletedCourse = await SeedCourseAsync(context, instructor.Id, isDeleted: true);

        var missingCourseAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, Guid.NewGuid(), seeded.PaidLesson.Id, 15, 15);
        await missingCourseAct.Should().ThrowAsync<KeyNotFoundException>();

        var missingLessonAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, Guid.NewGuid(), 15, 15);
        await missingLessonAct.Should().ThrowAsync<KeyNotFoundException>();

        var softDeletedCourseAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, deletedCourse.Course.Id, deletedCourse.PreviewLesson.Id, 15, 15);
        await softDeletedCourseAct.Should().ThrowAsync<KeyNotFoundException>();

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        (await context.Enrollments.CountAsync()).Should().Be(0);
    }

    // ==================== 4. Legitimate Access Preserved ====================

    [Fact]
    public async Task RecordWatchTimeAsync_EnrolledStudent_UpdatesWatchRecordProgressAndExistingEnrollment()
    {
        using var context = CreateDbContext();
        var courseAccessService = new CourseAccessService(context);
        var watchTimeService = new WatchTimeService(context, courseAccessService: courseAccessService);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "enrolled");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        var enrollment = new Enrollment
        {
            UserId = student.Id,
            CourseId = seeded.Course.Id,
            TotalWatchedSeconds = 30
        };
        context.Enrollments.Add(enrollment);
        await context.SaveChangesAsync();

        var response = await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, seeded.PaidLesson.Id, 20, 150);

        response.Success.Should().BeTrue();
        response.RecordedSeconds.Should().Be(20);
        response.TotalWatchedSeconds.Should().Be(20);
        response.LastWatchedPositionSeconds.Should().Be(150);

        var watchRecord = await context.WatchTimeRecords.SingleAsync();
        watchRecord.UserId.Should().Be(student.Id);
        watchRecord.CourseId.Should().Be(seeded.Course.Id);
        watchRecord.LessonId.Should().Be(seeded.PaidLesson.Id);
        watchRecord.InstructorId.Should().Be(instructor.Id);
        watchRecord.WatchedSeconds.Should().Be(20);

        var progress = await context.LessonProgresses.SingleAsync();
        progress.LastWatchedPositionSeconds.Should().Be(150);

        var enrollments = await context.Enrollments.ToListAsync();
        enrollments.Should().HaveCount(1);
        enrollments[0].TotalWatchedSeconds.Should().Be(50);
        (await courseAccessService.HasCourseAccessAsync(student.Id, seeded.Course.Id)).Should().BeTrue();
    }

    [Fact]
    public async Task RecordWatchTimeAsync_ActiveProSubscriber_RecordsWithoutCreatingDuplicateOrNewEnrollment()
    {
        using var context = CreateDbContext();
        var courseAccessService = new CourseAccessService(context);
        var watchTimeService = new WatchTimeService(context, courseAccessService: courseAccessService);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var proNoEnrollment = await SeedUserAsync(
            context,
            UserRole.Student,
            "pro1",
            isSubscribed: true,
            subscriptionExpiresAt: DateTime.UtcNow.AddDays(30));
        var proWithEnrollment = await SeedUserAsync(
            context,
            UserRole.Student,
            "pro2",
            isSubscribed: true,
            subscriptionExpiresAt: DateTime.UtcNow.AddDays(30));
        var seeded = await SeedCourseAsync(context, instructor.Id);

        context.Enrollments.Add(new Enrollment
        {
            UserId = proWithEnrollment.Id,
            CourseId = seeded.Course.Id,
            TotalWatchedSeconds = 5
        });
        await context.SaveChangesAsync();

        // Pro subscriber without enrollment
        var r1 = await watchTimeService.RecordWatchTimeAsync(
            proNoEnrollment.Id, seeded.Course.Id, seeded.PaidLesson.Id, 25, 25);
        r1.Success.Should().BeTrue();
        (await courseAccessService.HasCourseAccessAsync(proNoEnrollment.Id, seeded.Course.Id)).Should().BeTrue();
        (await context.Enrollments.CountAsync(e => e.UserId == proNoEnrollment.Id)).Should().Be(0);

        // Pro subscriber who also had a prior enrollment increments existing row without duplicating
        var r2 = await watchTimeService.RecordWatchTimeAsync(
            proWithEnrollment.Id, seeded.Course.Id, seeded.PaidLesson.Id, 15, 45);
        r2.Success.Should().BeTrue();
        var existingRows = await context.Enrollments.Where(e => e.UserId == proWithEnrollment.Id).ToListAsync();
        existingRows.Should().HaveCount(1);
        existingRows[0].TotalWatchedSeconds.Should().Be(20);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_ActiveB2BSelectedCourseMember_RecordsWithoutCreatingEnrollment()
    {
        using var context = CreateDbContext();
        var courseAccessService = new CourseAccessService(context);
        var watchTimeService = new WatchTimeService(context, courseAccessService: courseAccessService);

        var admin = await SeedUserAsync(context, UserRole.Admin, "admin");
        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var b2bStudent = await SeedUserAsync(context, UserRole.Student, "corp");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        await SeedOrganizationMemberAsync(
            context,
            b2bStudent,
            admin.Id,
            OrganizationAccessType.SelectedCourses,
            selectedCourseId: seeded.Course.Id);

        var response = await watchTimeService.RecordWatchTimeAsync(
            b2bStudent.Id, seeded.Course.Id, seeded.PaidLesson.Id, 30, 120);

        response.Success.Should().BeTrue();
        response.RecordedSeconds.Should().Be(30);
        response.LastWatchedPositionSeconds.Should().Be(120);

        (await courseAccessService.HasCourseAccessAsync(b2bStudent.Id, seeded.Course.Id)).Should().BeTrue();
        (await context.Enrollments.IgnoreQueryFilters().CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_FreePreviewLesson_PreservesTelemetryWithoutGrantingCourseAccess()
    {
        using var context = CreateDbContext();
        var courseAccessService = new CourseAccessService(context);
        var watchTimeService = new WatchTimeService(context, courseAccessService: courseAccessService);
        var enrollmentService = new EnrollmentService(context, courseAccessService: courseAccessService);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var viewer = await SeedUserAsync(context, UserRole.Student, "viewer");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        // Free preview playback saves resume position without counting billable watch time or creating enrollment
        var previewResponse = await watchTimeService.RecordWatchTimeAsync(
            viewer.Id, seeded.Course.Id, seeded.PreviewLesson.Id, 20, 75);

        previewResponse.Success.Should().BeTrue();
        previewResponse.RecordedSeconds.Should().Be(0);
        previewResponse.TotalWatchedSeconds.Should().Be(0);
        previewResponse.LastWatchedPositionSeconds.Should().Be(75);
        (await context.WatchTimeRecords.CountAsync(w => w.UserId == viewer.Id)).Should().Be(0);

        // No enrollment created and full course access stays false
        (await context.Enrollments.IgnoreQueryFilters().CountAsync()).Should().Be(0);
        (await courseAccessService.HasCourseAccessAsync(viewer.Id, seeded.Course.Id)).Should().BeFalse();

        // Subsequent attempt to watch the paid lesson in the same course must still fail
        var paidAct = async () => await watchTimeService.RecordWatchTimeAsync(
            viewer.Id, seeded.Course.Id, seeded.PaidLesson.Id, 15, 15);
        await paidAct.Should().ThrowAsync<UnauthorizedAccessException>();

        // Syllabus endpoint keeps paid lesson locked while retaining preview resume position
        var learnContent = await enrollmentService.GetCourseLearningContentAsync(seeded.Course.Id, viewer.Id, viewer.Email);
        var lessons = learnContent.Sections.SelectMany(s => s.Lessons).ToList();
        var paidDto = lessons.Single(l => l.Id == seeded.PaidLesson.Id);
        var previewDto = lessons.Single(l => l.Id == seeded.PreviewLesson.Id);

        paidDto.VideoUrl.Should().BeNull();
        previewDto.VideoUrl.Should().NotBeNullOrEmpty();
        previewDto.LastWatchedPositionSeconds.Should().Be(75);
    }

    // ==================== 5. User Isolation & Account Spoofing Prevention ====================

    [Fact]
    public async Task RecordWatchTimeAsync_EmptyUnknownOrDeletedUserId_ThrowsUnauthorizedAccessException()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var deletedStudent = await SeedUserAsync(context, UserRole.Student, "deleted", isDeleted: true);
        var seeded = await SeedCourseAsync(context, instructor.Id);

        // Even if an enrollment exists for the soft-deleted user, global query filter rejects the user
        context.Enrollments.Add(new Enrollment { UserId = deletedStudent.Id, CourseId = seeded.Course.Id });
        await context.SaveChangesAsync();

        var emptyUserAct = async () => await watchTimeService.RecordWatchTimeAsync(
            Guid.Empty, seeded.Course.Id, seeded.PreviewLesson.Id, 15, 15);
        await emptyUserAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var unknownUserAct = async () => await watchTimeService.RecordWatchTimeAsync(
            Guid.NewGuid(), seeded.Course.Id, seeded.PreviewLesson.Id, 15, 15);
        await unknownUserAct.Should().ThrowAsync<UnauthorizedAccessException>();

        var deletedUserAct = async () => await watchTimeService.RecordWatchTimeAsync(
            deletedStudent.Id, seeded.Course.Id, seeded.PreviewLesson.Id, 15, 15);
        await deletedUserAct.Should().ThrowAsync<UnauthorizedAccessException>();

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
    }

    [Fact]
    public void RecordWatchTimeDto_DoesNotExposeUserIdProperty_AndEnforcesDataAnnotations()
    {
        var dtoProperties = typeof(RecordWatchTimeDto)
            .GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .Select(p => p.Name)
            .ToList();

        dtoProperties.Should().NotContain(name => name.Contains("User", StringComparison.OrdinalIgnoreCase));
        dtoProperties.Should().BeEquivalentTo(new[]
        {
            nameof(RecordWatchTimeDto.CourseId),
            nameof(RecordWatchTimeDto.LessonId),
            nameof(RecordWatchTimeDto.WatchedSeconds),
            nameof(RecordWatchTimeDto.CurrentPositionSeconds)
        });

        var validDto = new RecordWatchTimeDto
        {
            CourseId = Guid.NewGuid(),
            LessonId = Guid.NewGuid(),
            WatchedSeconds = 15,
            CurrentPositionSeconds = 120
        };
        var validResults = new List<ValidationResult>();
        Validator.TryValidateObject(validDto, new ValidationContext(validDto), validResults, validateAllProperties: true)
            .Should().BeTrue();

        var oversizedSecondsDto = new RecordWatchTimeDto
        {
            CourseId = Guid.NewGuid(),
            LessonId = Guid.NewGuid(),
            WatchedSeconds = 31,
            CurrentPositionSeconds = 120
        };
        var invalidSecondsResults = new List<ValidationResult>();
        Validator.TryValidateObject(oversizedSecondsDto, new ValidationContext(oversizedSecondsDto), invalidSecondsResults, validateAllProperties: true)
            .Should().BeFalse();

        var invalidPositionDto = new RecordWatchTimeDto
        {
            CourseId = Guid.NewGuid(),
            LessonId = Guid.NewGuid(),
            WatchedSeconds = 15,
            CurrentPositionSeconds = -5
        };
        var invalidPositionResults = new List<ValidationResult>();
        Validator.TryValidateObject(invalidPositionDto, new ValidationContext(invalidPositionDto), invalidPositionResults, validateAllProperties: true)
            .Should().BeFalse();
    }

    [Fact]
    public async Task RecordWatchTimeAsync_StudentBActivity_NeverModifiesStudentARecordsProgressOrEnrollment()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var studentA = await SeedUserAsync(context, UserRole.Student, "studenta");
        var studentB = await SeedUserAsync(context, UserRole.Student, "studentb");
        var studentC = await SeedUserAsync(context, UserRole.Student, "studentc");
        var seeded = await SeedCourseAsync(context, instructor.Id);

        context.Enrollments.AddRange(
            new Enrollment { UserId = studentA.Id, CourseId = seeded.Course.Id, TotalWatchedSeconds = 45 },
            new Enrollment { UserId = studentB.Id, CourseId = seeded.Course.Id, TotalWatchedSeconds = 10 });
        context.WatchTimeRecords.Add(new WatchTimeRecord
        {
            UserId = studentA.Id,
            CourseId = seeded.Course.Id,
            LessonId = seeded.PaidLesson.Id,
            InstructorId = instructor.Id,
            WatchedSeconds = 45,
            CreatedAt = DateTime.UtcNow
        });
        context.LessonProgresses.Add(new LessonProgress
        {
            UserId = studentA.Id,
            LessonId = seeded.PaidLesson.Id,
            LastWatchedPositionSeconds = 90
        });
        await context.SaveChangesAsync();

        // Student B records legitimate watch time
        await watchTimeService.RecordWatchTimeAsync(studentB.Id, seeded.Course.Id, seeded.PaidLesson.Id, 20, 200);

        // Unauthorized Student C attempts to record watch time
        var unauthAct = async () => await watchTimeService.RecordWatchTimeAsync(
            studentC.Id, seeded.Course.Id, seeded.PaidLesson.Id, 15, 300);
        await unauthAct.Should().ThrowAsync<UnauthorizedAccessException>();

        // Student A's data remains strictly untouched
        var studentARecord = await context.WatchTimeRecords.SingleAsync(w => w.UserId == studentA.Id);
        studentARecord.WatchedSeconds.Should().Be(45);

        var studentAProgress = await context.LessonProgresses.SingleAsync(lp => lp.UserId == studentA.Id);
        studentAProgress.LastWatchedPositionSeconds.Should().Be(90);

        var studentAEnrollment = await context.Enrollments.SingleAsync(e => e.UserId == studentA.Id);
        studentAEnrollment.TotalWatchedSeconds.Should().Be(45);

        // Student B's data updated accurately
        var studentBEnrollment = await context.Enrollments.SingleAsync(e => e.UserId == studentB.Id);
        studentBEnrollment.TotalWatchedSeconds.Should().Be(30);
    }

    // ==================== 6. Duration & Position Manipulation Validation ====================

    [Theory]
    [InlineData(-30)]
    [InlineData(-1)]
    [InlineData(0)]
    [InlineData(31)]
    [InlineData(60)]
    [InlineData(9999)]
    public async Task RecordWatchTimeAsync_InvalidWatchedSeconds_ThrowsArgumentOutOfRangeAndPersistsNothing(int watchedSeconds)
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        var seeded = await SeedCourseAsync(context, instructor.Id);
        context.Enrollments.Add(new Enrollment { UserId = student.Id, CourseId = seeded.Course.Id });
        await context.SaveChangesAsync();

        var act = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, seeded.PaidLesson.Id, watchedSeconds, 10);

        await act.Should().ThrowAsync<ArgumentOutOfRangeException>();
        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        (await context.Enrollments.SingleAsync()).TotalWatchedSeconds.Should().Be(0);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(-500)]
    [InlineData(86401)]
    [InlineData(1000000)]
    public async Task RecordWatchTimeAsync_OutOfRangeCurrentPositionSeconds_ThrowsArgumentOutOfRangeAndPersistsNothing(int invalidPosition)
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        var seeded = await SeedCourseAsync(context, instructor.Id, durationMinutes: 0);
        context.Enrollments.Add(new Enrollment { UserId = student.Id, CourseId = seeded.Course.Id });
        await context.SaveChangesAsync();

        var act = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, seeded.Course.Id, seeded.PaidLesson.Id, 15, invalidPosition);

        await act.Should().ThrowAsync<ArgumentOutOfRangeException>();
        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);
        (await context.Enrollments.SingleAsync()).TotalWatchedSeconds.Should().Be(0);
    }

    [Fact]
    public async Task RecordWatchTimeAsync_PositionExceedingLessonDurationPlusGrace_ThrowsArgumentOutOfRange()
    {
        using var context = CreateDbContext();
        var watchTimeService = new WatchTimeService(context);

        var instructor = await SeedUserAsync(context, UserRole.Instructor, "inst");
        var student = await SeedUserAsync(context, UserRole.Student, "student");
        // 5-minute lesson => max allowed position is (5 * 60) + 60 = 360 seconds
        var boundedCourse = await SeedCourseAsync(context, instructor.Id, durationMinutes: 5);
        // 0-duration lesson => falls back to global 86400s cap
        var unboundedCourse = await SeedCourseAsync(context, instructor.Id, durationMinutes: 0);

        context.Enrollments.AddRange(
            new Enrollment { UserId = student.Id, CourseId = boundedCourse.Course.Id },
            new Enrollment { UserId = student.Id, CourseId = unboundedCourse.Course.Id });
        await context.SaveChangesAsync();

        var overLimitAct = async () => await watchTimeService.RecordWatchTimeAsync(
            student.Id, boundedCourse.Course.Id, boundedCourse.PaidLesson.Id, 15, 361);
        await overLimitAct.Should().ThrowAsync<ArgumentOutOfRangeException>();

        (await context.WatchTimeRecords.CountAsync()).Should().Be(0);
        (await context.LessonProgresses.CountAsync()).Should().Be(0);

        // Exact boundary (DurationMinutes * 60 + 60 = 360) succeeds
        var boundaryResp = await watchTimeService.RecordWatchTimeAsync(
            student.Id, boundedCourse.Course.Id, boundedCourse.PaidLesson.Id, 15, 360);
        boundaryResp.LastWatchedPositionSeconds.Should().Be(360);

        // DurationMinutes == 0 allows valid positions <= 86400
        var unboundedResp = await watchTimeService.RecordWatchTimeAsync(
            student.Id, unboundedCourse.Course.Id, unboundedCourse.PaidLesson.Id, 15, 600);
        unboundedResp.LastWatchedPositionSeconds.Should().Be(600);
    }
}
