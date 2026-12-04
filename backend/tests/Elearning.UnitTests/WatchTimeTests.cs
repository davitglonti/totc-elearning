using Elearning.Application.DTOs;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Elearning.UnitTests;

public class WatchTimeTests
{
    private ElearningDbContext CreateInMemoryDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: $"WatchTimeDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    [Theory]
    [InlineData(31)]
    [InlineData(60)]
    [InlineData(120)]
    [InlineData(9999)]
    public async Task RecordWatchTimeAsync_OversizedSeconds_ThrowsArgumentOutOfRangeException(int invalidSeconds)
    {
        // Arrange: Anti-cheat rejection of oversized seconds (>30s)
        using var context = CreateInMemoryDbContext();
        var service = new WatchTimeService(context);

        var userId = Guid.NewGuid();
        var courseId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();

        // Act & Assert
        var act = async () => await service.RecordWatchTimeAsync(userId, courseId, lessonId, invalidSeconds);
        await act.Should().ThrowAsync<ArgumentOutOfRangeException>()
            .WithMessage("*cannot exceed 30 seconds*");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(-30)]
    public async Task RecordWatchTimeAsync_NonPositiveSeconds_ThrowsArgumentOutOfRangeException(int nonPositiveSeconds)
    {
        // Arrange: Anti-cheat rejection of non-positive seconds (<= 0)
        using var context = CreateInMemoryDbContext();
        var service = new WatchTimeService(context);

        var userId = Guid.NewGuid();
        var courseId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();

        // Act & Assert
        var act = async () => await service.RecordWatchTimeAsync(userId, courseId, lessonId, nonPositiveSeconds);
        await act.Should().ThrowAsync<ArgumentOutOfRangeException>()
            .WithMessage("*greater than 0*");
    }

    [Fact]
    public async Task RecordWatchTimeAsync_ValidSeconds_PersistsRecordAndUpdatesProgressAndEnrollment()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var service = new WatchTimeService(context);

        var instructor = new User { Id = Guid.NewGuid(), FullName = "Dr. Code", Email = "code@totc.com", Role = UserRole.Instructor };
        var student = new User { Id = Guid.NewGuid(), FullName = "Alice Student", Email = "alice@totc.com", Role = UserRole.Student };
        var course = new Course { Id = Guid.NewGuid(), Title = "Mastering C#", InstructorId = instructor.Id };
        var section = new Section { Id = Guid.NewGuid(), Title = "Basics", CourseId = course.Id };
        var lesson = new Lesson { Id = Guid.NewGuid(), Title = "Intro", SectionId = section.Id };
        var existingEnrollment = new Enrollment
        {
            Id = Guid.NewGuid(),
            UserId = student.Id,
            CourseId = course.Id,
            TotalWatchedSeconds = 10
        };

        context.Users.AddRange(instructor, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        context.Enrollments.Add(existingEnrollment);
        await context.SaveChangesAsync();

        // Act: Send valid 15-second heartbeat
        var response = await service.RecordWatchTimeAsync(student.Id, course.Id, lesson.Id, 15);

        // Assert
        response.Should().NotBeNull();
        response.Success.Should().BeTrue();
        response.RecordedSeconds.Should().Be(15);
        response.TotalWatchedSeconds.Should().Be(15);
        response.LastWatchedPositionSeconds.Should().Be(15);

        // Verify WatchTimeRecord
        var record = await context.WatchTimeRecords.FirstOrDefaultAsync(w => w.UserId == student.Id && w.LessonId == lesson.Id);
        record.Should().NotBeNull();
        record!.WatchedSeconds.Should().Be(15);
        record.InstructorId.Should().Be(instructor.Id);
        record.CourseId.Should().Be(course.Id);

        // Verify LessonProgress
        var progress = await context.LessonProgresses.FirstOrDefaultAsync(lp => lp.UserId == student.Id && lp.LessonId == lesson.Id);
        progress.Should().NotBeNull();
        progress!.LastWatchedPositionSeconds.Should().Be(15);

        // Verify existing Enrollment increments cleanly without duplicating rows
        var enrollments = await context.Enrollments
            .Where(e => e.UserId == student.Id && e.CourseId == course.Id)
            .ToListAsync();
        enrollments.Should().HaveCount(1);
        enrollments[0].TotalWatchedSeconds.Should().Be(25);
    }

    [Fact]
    public async Task WatchTimeAggregation_MultipleLessonsAndCourses_AggregatesAccurately()
    {
        // Arrange: Watch time aggregation accuracy across multiple lessons
        using var context = CreateInMemoryDbContext();
        var service = new WatchTimeService(context);

        var instructor = new User { Id = Guid.NewGuid(), FullName = "Prof. Turing", Email = "turing@totc.com", Role = UserRole.Instructor };
        var student = new User { Id = Guid.NewGuid(), FullName = "Bob Student", Email = "bob@totc.com", Role = UserRole.Student };

        var course1 = new Course { Id = Guid.NewGuid(), Title = "Algorithms & Data Structures", InstructorId = instructor.Id };
        var section1 = new Section { Id = Guid.NewGuid(), Title = "Sorting", CourseId = course1.Id };
        var lesson1 = new Lesson { Id = Guid.NewGuid(), Title = "QuickSort", SectionId = section1.Id };
        var lesson2 = new Lesson { Id = Guid.NewGuid(), Title = "MergeSort", SectionId = section1.Id };

        var course2 = new Course { Id = Guid.NewGuid(), Title = "Cloud Architecture", InstructorId = instructor.Id };
        var section2 = new Section { Id = Guid.NewGuid(), Title = "Microservices", CourseId = course2.Id };
        var lesson3 = new Lesson { Id = Guid.NewGuid(), Title = "Docker & K8s", SectionId = section2.Id };

        context.Users.AddRange(instructor, student);
        context.Courses.AddRange(course1, course2);
        context.Sections.AddRange(section1, section2);
        context.Lessons.AddRange(lesson1, lesson2, lesson3);
        context.Enrollments.AddRange(
            new Enrollment { UserId = student.Id, CourseId = course1.Id },
            new Enrollment { UserId = student.Id, CourseId = course2.Id });
        await context.SaveChangesAsync();

        // Act: Student watches lesson 1 twice (15s + 15s = 30s)
        await service.RecordWatchTimeAsync(student.Id, course1.Id, lesson1.Id, 15);
        await service.RecordWatchTimeAsync(student.Id, course1.Id, lesson1.Id, 15);

        // Student watches lesson 2 (20s)
        await service.RecordWatchTimeAsync(student.Id, course1.Id, lesson2.Id, 20);

        // Student watches lesson 3 in course 2 (25s)
        await service.RecordWatchTimeAsync(student.Id, course2.Id, lesson3.Id, 25);

        // Retrieve stats
        var stats = await service.GetStudentWatchStatsAsync(student.Id);

        // Assert
        stats.Should().NotBeNull();
        // Total = 30 (lesson 1) + 20 (lesson 2) + 25 (lesson 3) = 75 seconds
        stats.TotalWatchSeconds.Should().Be(75);
        stats.TotalWatchHours.Should().Be(Math.Round(75.0 / 3600.0, 1));
        stats.MostWatchedCourseTitle.Should().Be("Algorithms & Data Structures");
        stats.MostWatchedCourseSeconds.Should().Be(50); // 30 + 20

        stats.CourseStats.Should().HaveCount(2);
        var course1Stat = stats.CourseStats.First(c => c.CourseId == course1.Id);
        course1Stat.WatchedSeconds.Should().Be(50);
        course1Stat.CourseTitle.Should().Be("Algorithms & Data Structures");

        var course2Stat = stats.CourseStats.First(c => c.CourseId == course2.Id);
        course2Stat.WatchedSeconds.Should().Be(25);
        course2Stat.CourseTitle.Should().Be("Cloud Architecture");
    }

    [Fact]
    public async Task PayoutCalculation_ProportionalShares_CalculatedAccurately()
    {
        // Arrange: Payout proportional calculation between instructors
        using var context = CreateInMemoryDbContext();
        var service = new WatchTimeService(context);

        var inst1 = new User { Id = Guid.NewGuid(), FullName = "Dr. Alice", Email = "alice.prof@totc.com", Role = UserRole.Instructor };
        var inst2 = new User { Id = Guid.NewGuid(), FullName = "Dr. Bob", Email = "bob.prof@totc.com", Role = UserRole.Instructor };
        var student1 = new User { Id = Guid.NewGuid(), FullName = "Charlie", Email = "charlie@totc.com", Role = UserRole.Student };

        var course1 = new Course { Id = Guid.NewGuid(), Title = "Quantum Computing", InstructorId = inst1.Id };
        var section1 = new Section { Id = Guid.NewGuid(), Title = "Qubits", CourseId = course1.Id };
        var lesson1 = new Lesson { Id = Guid.NewGuid(), Title = "Intro to Qubits", SectionId = section1.Id };

        var course2 = new Course { Id = Guid.NewGuid(), Title = "Cybersecurity Defense", InstructorId = inst2.Id };
        var section2 = new Section { Id = Guid.NewGuid(), Title = "Cryptography", CourseId = course2.Id };
        var lesson2 = new Lesson { Id = Guid.NewGuid(), Title = "RSA Encryption", SectionId = section2.Id };

        context.Users.AddRange(inst1, inst2, student1);
        context.Courses.AddRange(course1, course2);
        context.Sections.AddRange(section1, section2);
        context.Lessons.AddRange(lesson1, lesson2);
        context.Enrollments.AddRange(
            new Enrollment { UserId = student1.Id, CourseId = course1.Id },
            new Enrollment { UserId = student1.Id, CourseId = course2.Id });
        await context.SaveChangesAsync();

        // 3 heartbeats for course 1 = 3 * 25 = 75 seconds (75%)
        await service.RecordWatchTimeAsync(student1.Id, course1.Id, lesson1.Id, 25);
        await service.RecordWatchTimeAsync(student1.Id, course1.Id, lesson1.Id, 25);
        await service.RecordWatchTimeAsync(student1.Id, course1.Id, lesson1.Id, 25);

        // 1 heartbeat for course 2 = 25 seconds (25%)
        await service.RecordWatchTimeAsync(student1.Id, course2.Id, lesson2.Id, 25);

        // Act: Compute Admin analytics with $10,000 custom pool
        var customPool = 10000m;
        var adminAnalytics = await service.GetAdminWatchTimeAnalyticsAsync(customPoolAmount: customPool);

        // Assert
        adminAnalytics.Should().NotBeNull();
        adminAnalytics.TotalPlatformWatchSeconds.Should().Be(100);
        adminAnalytics.SubscriptionPoolTotal.Should().Be(10000m);
        adminAnalytics.InstructorPayoutShares.Should().HaveCount(2);

        var inst1Share = adminAnalytics.InstructorPayoutShares.First(p => p.InstructorId == inst1.Id);
        inst1Share.InstructorName.Should().Be("Dr. Alice");
        inst1Share.WatchedSeconds.Should().Be(75);
        inst1Share.PercentageShare.Should().Be(75.0);
        inst1Share.EstimatedPayoutFromPool.Should().Be(7500.00m); // 75% of 10,000

        var inst2Share = adminAnalytics.InstructorPayoutShares.First(p => p.InstructorId == inst2.Id);
        inst2Share.InstructorName.Should().Be("Dr. Bob");
        inst2Share.WatchedSeconds.Should().Be(25);
        inst2Share.PercentageShare.Should().Be(25.0);
        inst2Share.EstimatedPayoutFromPool.Should().Be(2500.00m); // 25% of 10,000

        // Also test Instructor earnings endpoint calculation
        var inst1Earnings = await service.GetInstructorWatchTimeEarningsAsync(inst1.Id, customPoolAmount: customPool);
        inst1Earnings.Should().NotBeNull();
        inst1Earnings.InstructorId.Should().Be(inst1.Id);
        inst1Earnings.TotalInstructorWatchSeconds.Should().Be(75);
        inst1Earnings.PercentageOfPlatformPool.Should().Be(75.0);
        inst1Earnings.EstimatedSubscriptionEarnings.Should().Be(7500.00m);
        inst1Earnings.CourseBreakdown.Should().HaveCount(1);
        inst1Earnings.CourseBreakdown[0].CourseTitle.Should().Be("Quantum Computing");
        inst1Earnings.CourseBreakdown[0].EstimatedEarnings.Should().Be(7500.00m);

        var inst2Earnings = await service.GetInstructorWatchTimeEarningsAsync(inst2.Id, customPoolAmount: customPool);
        inst2Earnings.Should().NotBeNull();
        inst2Earnings.PercentageOfPlatformPool.Should().Be(25.0);
        inst2Earnings.EstimatedSubscriptionEarnings.Should().Be(2500.00m);
    }

    [Fact]
    public async Task AdminGetUsersAsync_PopulatesStudentWatchHoursAndMostWatchedCourse()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var watchService = new WatchTimeService(context);
        var adminService = new AdminService(context);

        var instructor = new User { Id = Guid.NewGuid(), FullName = "Prof. Newton", Email = "newton@totc.com", Role = UserRole.Instructor };
        var student = new User { Id = Guid.NewGuid(), FullName = "Dave Student", Email = "dave@totc.com", Role = UserRole.Student };
        var course = new Course { Id = Guid.NewGuid(), Title = "Classical Mechanics", InstructorId = instructor.Id };
        var section = new Section { Id = Guid.NewGuid(), Title = "Laws of Motion", CourseId = course.Id };
        var lesson = new Lesson { Id = Guid.NewGuid(), Title = "First Law", SectionId = section.Id };

        context.Users.AddRange(instructor, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        context.Enrollments.Add(new Enrollment { UserId = student.Id, CourseId = course.Id });
        await context.SaveChangesAsync();

        // 3600 seconds = 1.0 hour (send 120 x 30s)
        for (int i = 0; i < 120; i++)
        {
            await watchService.RecordWatchTimeAsync(student.Id, course.Id, lesson.Id, 30);
        }

        // Act
        var users = await adminService.GetUsersAsync();

        // Assert
        users.Should().NotBeNull();
        var studentDto = users.FirstOrDefault(u => u.Id == student.Id);
        studentDto.Should().NotBeNull();
        studentDto!.TotalWatchHours.Should().Be(1.0);
        studentDto.MostWatchedCourseTitle.Should().Be("Classical Mechanics");
    }

    [Fact]
    public async Task AdminOrAuthorWatchTime_UpdatesPersonalStudyStatsAndMyCourses_WithoutPollutingPayoutPool()
    {
        using var context = CreateInMemoryDbContext();
        var watchService = new WatchTimeService(context);
        var enrollmentService = new EnrollmentService(context);

        var instructor = new User { Id = Guid.NewGuid(), FullName = "Inst", Email = "inst-track@totc.com", Role = UserRole.Instructor };
        var admin = new User { Id = Guid.NewGuid(), FullName = "Admin Learner", Email = "admin-track@totc.com", Role = UserRole.Admin };
        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = "ვინ არის ვებ დეველოპერი",
            InstructorId = instructor.Id,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        var section = new Section { Id = Guid.NewGuid(), Title = "Mod 1", CourseId = course.Id };
        var lesson = new Lesson { Id = Guid.NewGuid(), Title = "Lesson 1", SectionId = section.Id };

        context.Users.AddRange(instructor, admin);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);
        await context.SaveChangesAsync();

        var r1 = await watchService.RecordWatchTimeAsync(admin.Id, course.Id, lesson.Id, 15, 15);
        var r2 = await watchService.RecordWatchTimeAsync(admin.Id, course.Id, lesson.Id, 15, 30);

        r1.RecordedSeconds.Should().Be(0);
        r2.RecordedSeconds.Should().Be(0);

        var stats = await watchService.GetStudentWatchStatsAsync(admin.Id);
        stats.TotalWatchSeconds.Should().Be(30);
        stats.MostWatchedCourseTitle.Should().Be("ვინ არის ვებ დეველოპერი");

        var myCourses = await enrollmentService.GetUserCoursesAsync(admin.Id);
        myCourses.Should().ContainSingle(c => c.CourseId == course.Id && c.Title == "ვინ არის ვებ დეველოპერი");

        // Payout pools remain untouched
        var analytics = await watchService.GetAdminWatchTimeAnalyticsAsync(customPoolAmount: 1000m);
        analytics.TotalPlatformWatchSeconds.Should().Be(0);

        // Weekly breakdown tracks today's 30s accurately for admin without polluting WatchTimeRecords
        stats.WeeklyWatchSeconds.Should().Be(30);
        stats.WeeklyBreakdown.Should().HaveCount(7);
        stats.WeeklyBreakdown.Single(d => d.IsToday).WatchedSeconds.Should().Be(30);
    }

    [Fact]
    public async Task GetStudentWatchStatsAsync_WeeklyBreakdownDistributesByDayAndExcludesPriorWeeks()
    {
        using var context = CreateInMemoryDbContext();
        var watchService = new WatchTimeService(context);

        var instructor = new User { Id = Guid.NewGuid(), FullName = "Inst", Email = "inst-wk@totc.com", Role = UserRole.Instructor };
        var student = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Weekly Learner",
            Email = "weekly@totc.com",
            Role = UserRole.Student,
            WeeklyGoalMinutes = 120, // 2 hours
            TimezoneOffsetMinutes = 240 // UTC+4 Tbilisi
        };
        var course = new Course { Id = Guid.NewGuid(), Title = "Weekly Course", InstructorId = instructor.Id };
        var section = new Section { Id = Guid.NewGuid(), Title = "S1", CourseId = course.Id };
        var lesson = new Lesson { Id = Guid.NewGuid(), Title = "L1", SectionId = section.Id };

        var localNow = DateTime.UtcNow.AddMinutes(240);
        var localToday = localNow.Date;
        var daysSinceMonday = ((int)localToday.DayOfWeek + 6) % 7;
        var weekStartLocal = localToday.AddDays(-daysSinceMonday);
        var mondayKey = weekStartLocal.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        var wednesdayKey = weekStartLocal.AddDays(2).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        var lastWeekUtc = DateTime.SpecifyKind(weekStartLocal.AddDays(-3).AddHours(12).AddMinutes(-240), DateTimeKind.Utc);

        context.Users.AddRange(instructor, student);
        context.Courses.Add(course);
        context.Sections.Add(section);
        context.Lessons.Add(lesson);

        // Prior week record: 3600s (1 hour) — MUST count in TotalWatchSeconds, MUST NOT appear in WeeklyWatchSeconds!
        context.WatchTimeRecords.Add(new WatchTimeRecord
        {
            Id = Guid.NewGuid(),
            UserId = student.Id,
            CourseId = course.Id,
            LessonId = lesson.Id,
            InstructorId = instructor.Id,
            WatchedSeconds = 3600,
            CreatedAt = lastWeekUtc
        });

        // Current week per-day logs: Monday 900s (15 min), Wednesday 1800s (30 min)
        context.UserDailyWatchTimes.AddRange(
            new UserDailyWatchTime { Id = Guid.NewGuid(), UserId = student.Id, DateKey = mondayKey, WatchedSeconds = 900 },
            new UserDailyWatchTime { Id = Guid.NewGuid(), UserId = student.Id, DateKey = wednesdayKey, WatchedSeconds = 1800 }
        );
        await context.SaveChangesAsync();

        var stats = await watchService.GetStudentWatchStatsAsync(student.Id);

        stats.WeeklyGoalMinutes.Should().Be(120);
        stats.WeeklyBreakdown.Should().HaveCount(7);
        stats.WeeklyBreakdown[0].DayLabel.Should().Be("ორშ");
        stats.WeeklyBreakdown[0].WatchedSeconds.Should().Be(900);
        stats.WeeklyBreakdown[1].WatchedSeconds.Should().Be(0);
        stats.WeeklyBreakdown[2].DayLabel.Should().Be("ოთხ");
        stats.WeeklyBreakdown[2].WatchedSeconds.Should().Be(1800);
        stats.WeeklyWatchSeconds.Should().Be(2700); // 45 min, NOT 3600s from last week!
        stats.WeeklyProgressPercent.Should().Be(38); // 2700 / 7200 = 37.5% -> 38%
        stats.WeeklyRemainingSeconds.Should().Be(4500);
    }
}
