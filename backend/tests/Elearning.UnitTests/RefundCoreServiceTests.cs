using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Moq;

namespace Elearning.UnitTests;

public class RefundCoreServiceTests
{
    private static ElearningDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"RefundCoreDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static async Task<(User Student, User Instructor, Course Course, List<Lesson> Lessons, Quiz LessonQuiz, Quiz SectionQuiz)> SeedCourseGraphAsync(
        ElearningDbContext db,
        int lessonCount = 5,
        int durationMinutesPerLesson = 20)
    {
        var instructor = new User
        {
            FullName = "Course Instructor",
            Email = $"inst_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };
        var student = new User
        {
            FullName = "Test Student",
            Email = $"student_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        var category = new Category
        {
            Name = "Engineering",
            Slug = $"eng-{Guid.NewGuid():N}"
        };

        db.Users.AddRange(instructor, student);
        db.Categories.Add(category);

        var course = new Course
        {
            Title = "Full-Stack Architecture",
            Description = "Course description",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            Price = 120m,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        db.Courses.Add(course);

        var section = new Section
        {
            CourseId = course.Id,
            Title = "Module 1",
            OrderIndex = 1
        };
        db.Sections.Add(section);

        var lessons = new List<Lesson>();
        for (int i = 0; i < lessonCount; i++)
        {
            var lesson = new Lesson
            {
                SectionId = section.Id,
                Title = $"Lesson {i + 1}",
                DurationMinutes = durationMinutesPerLesson,
                OrderIndex = i + 1,
                ResourcesJson = i == 0
                    ? "[{\"Name\":\"Workbook.pdf\",\"FileUrl\":\"/api/media/secure/workbook-101.pdf\"},{\"Name\":\"Starter.zip\",\"FileUrl\":\"/api/media/secure/starter-101.zip\"}]"
                    : null
            };
            lessons.Add(lesson);
            db.Lessons.Add(lesson);
        }

        var lessonQuiz = new Quiz
        {
            LessonId = lessons[0].Id,
            Title = "Lesson 1 Quiz",
            PassingScorePercentage = 70
        };
        var sectionQuiz = new Quiz
        {
            SectionId = section.Id,
            Title = "Module 1 Final Exam",
            PassingScorePercentage = 70
        };
        db.Quizzes.AddRange(lessonQuiz, sectionQuiz);

        await db.SaveChangesAsync();
        return (student, instructor, course, lessons, lessonQuiz, sectionQuiz);
    }

    [Fact]
    public async Task EvaluateOrderEligibilityAsync_WhenWithinWindowAndLowUsage_ReturnsEligible()
    {
        using var db = CreateDb();
        var (student, _, course, lessons, _, _) = await SeedCourseGraphAsync(db, lessonCount: 10, durationMinutesPerLesson: 30);

        var order = new Order
        {
            UserId = student.Id,
            CourseId = course.Id,
            OrderType = "CoursePurchase",
            Amount = 120m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = $"txn_{Guid.NewGuid():N}",
            CreatedAt = DateTime.UtcNow.AddDays(-2)
        };
        db.Orders.Add(order);

        // 1/10 lessons = 10%, 600s / 18000s = 3.3% -> consumption 10% < 20%
        db.LessonProgresses.Add(new LessonProgress
        {
            UserId = student.Id,
            LessonId = lessons[0].Id,
            IsCompleted = true,
            CompletedAt = DateTime.UtcNow
        });
        db.WatchTimeRecords.Add(new WatchTimeRecord
        {
            UserId = student.Id,
            CourseId = course.Id,
            LessonId = lessons[0].Id,
            InstructorId = course.InstructorId,
            WatchedSeconds = 600
        });
        await db.SaveChangesAsync();

        var service = new RefundService(db);
        var result = await service.EvaluateOrderEligibilityAsync(order);

        result.IsEligible.Should().BeTrue();
        result.IsBufferCleared.Should().BeFalse();
        result.BlockReasonCode.Should().Be("None");
        result.BlockReason.Should().BeNull();
        result.ConsumptionPercent.Should().Be(10.0);
        result.WatchedSeconds.Should().Be(600);
        result.CompletedLessonsCount.Should().Be(1);
        result.TotalLessonsCount.Should().Be(10);
        result.RefundBufferDays.Should().Be(14);
        result.MaxAllowedConsumptionPercent.Should().Be(20.0);
        result.DaysRemaining.Should().Be(12);
    }

    [Fact]
    public async Task EvaluateOrderEligibilityAsync_WhenPendingOrRefunded_ReturnsExpectedBlock()
    {
        using var db = CreateDb();
        var (student, _, course, _, _, _) = await SeedCourseGraphAsync(db);

        var pendingOrder = new Order
        {
            UserId = student.Id,
            CourseId = course.Id,
            Amount = 120m,
            PaymentStatus = PaymentStatus.Pending,
            TransactionId = $"txn_{Guid.NewGuid():N}"
        };
        var refundedOrder = new Order
        {
            UserId = student.Id,
            CourseId = course.Id,
            Amount = 120m,
            PaymentStatus = PaymentStatus.Refunded,
            RefundStatus = RefundRequestStatus.Approved,
            ProgressPercentAtRefundCheck = 5.5,
            WatchedSecondsAtRefundCheck = 120,
            TransactionId = $"txn_{Guid.NewGuid():N}"
        };
        db.Orders.AddRange(pendingOrder, refundedOrder);
        await db.SaveChangesAsync();

        var service = new RefundService(db);
        var batch = await service.EvaluateOrdersEligibilityBatchAsync(new[] { pendingOrder, refundedOrder });

        batch[pendingOrder.Id].IsEligible.Should().BeFalse();
        batch[pendingOrder.Id].IsBufferCleared.Should().BeFalse();
        batch[pendingOrder.Id].BlockReasonCode.Should().Be("NotPaid");

        batch[refundedOrder.Id].IsEligible.Should().BeFalse();
        batch[refundedOrder.Id].IsBufferCleared.Should().BeFalse();
        batch[refundedOrder.Id].BlockReasonCode.Should().Be("AlreadyRefunded");
        batch[refundedOrder.Id].ConsumptionPercent.Should().Be(5.5);
        batch[refundedOrder.Id].WatchedSeconds.Should().Be(120);
    }

    [Fact]
    public async Task EvaluateOrderEligibilityAsync_WhenWindowExpired_ClearsBufferAndBlocks()
    {
        using var db = CreateDb();
        var (student, _, course, _, _, _) = await SeedCourseGraphAsync(db);

        var order = new Order
        {
            UserId = student.Id,
            CourseId = course.Id,
            Amount = 120m,
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = $"txn_{Guid.NewGuid():N}",
            CreatedAt = DateTime.UtcNow.AddDays(-15)
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var mockSettings = new Mock<ISettingsService>();
        mockSettings.Setup(s => s.GetSettingsAsync()).ReturnsAsync(new SiteSettingsDto { RefundBufferDays = 14 });

        var service = new RefundService(db, mockSettings.Object);
        var result = await service.EvaluateOrderEligibilityAsync(order);

        result.IsEligible.Should().BeFalse();
        result.IsBufferCleared.Should().BeTrue();
        result.DaysRemaining.Should().Be(0);
        result.BlockReasonCode.Should().Be("WindowExpired");
        result.BlockReason.Should().Contain("14-დღიანი");
    }

    [Fact]
    public async Task EvaluateOrderEligibilityAsync_RespectsPriorityBlocks_CertQuizResourceConsumption()
    {
        using var db = CreateDb();
        var (student, _, course, lessons, lessonQuiz, sectionQuiz) = await SeedCourseGraphAsync(db, lessonCount: 5, durationMinutesPerLesson: 10);

        var order = new Order
        {
            UserId = student.Id,
            CourseId = course.Id,
            Amount = 120m,
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = $"txn_{Guid.NewGuid():N}",
            CreatedAt = DateTime.UtcNow.AddDays(-1)
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var service = new RefundService(db);

        // 1) Watch time >= 20% (total duration = 5 * 10 * 60 = 3000s, 600s = 20.0%) -> ConsumptionExceeded
        db.WatchTimeRecords.Add(new WatchTimeRecord
        {
            UserId = student.Id,
            CourseId = course.Id,
            LessonId = lessons[0].Id,
            InstructorId = course.InstructorId,
            WatchedSeconds = 600
        });
        await db.SaveChangesAsync();
        var r1 = await service.EvaluateOrderEligibilityAsync(order);
        r1.IsEligible.Should().BeFalse();
        r1.IsBufferCleared.Should().BeTrue();
        r1.BlockReasonCode.Should().Be("ConsumptionExceeded");
        r1.ConsumptionPercent.Should().Be(20.0);

        // 2) Resource downloaded takes priority over ConsumptionExceeded
        order.HasDownloadedResources = true;
        await db.SaveChangesAsync();
        var r2 = await service.EvaluateOrderEligibilityAsync(order);
        r2.BlockReasonCode.Should().Be("ResourceDownloaded");

        // 3) Passed section quiz takes priority over ResourceDownloaded (failed attempt ignored)
        db.QuizAttempts.Add(new QuizAttempt
        {
            UserId = student.Id,
            QuizId = lessonQuiz.Id,
            Passed = false,
            ScorePercentage = 40
        });
        await db.SaveChangesAsync();
        var r3a = await service.EvaluateOrderEligibilityAsync(order);
        r3a.BlockReasonCode.Should().Be("ResourceDownloaded");

        db.QuizAttempts.Add(new QuizAttempt
        {
            UserId = student.Id,
            QuizId = sectionQuiz.Id,
            Passed = true,
            ScorePercentage = 90
        });
        await db.SaveChangesAsync();
        var r3b = await service.EvaluateOrderEligibilityAsync(order);
        r3b.HasPassedQuiz.Should().BeTrue();
        r3b.BlockReasonCode.Should().Be("AssessmentPassed");

        // 4) Certificate takes priority over AssessmentPassed
        db.Certificates.Add(new Certificate
        {
            UserId = student.Id,
            CourseId = course.Id,
            CertificateNumber = "CERT-1",
            VerificationHash = "HASH-1"
        });
        await db.SaveChangesAsync();
        var r4 = await service.EvaluateOrderEligibilityAsync(order);
        r4.HasCertificate.Should().BeTrue();
        r4.BlockReasonCode.Should().Be("CertificateIssued");

        // 5) WindowExpired takes priority over CertificateIssued
        order.CreatedAt = DateTime.UtcNow.AddDays(-20);
        await db.SaveChangesAsync();
        var r5 = await service.EvaluateOrderEligibilityAsync(order);
        r5.BlockReasonCode.Should().Be("WindowExpired");
    }

    [Fact]
    public async Task MarkCourseResourceDownloadedAsync_TracksPdfAndZipOnly_AndIgnoresVideoAndImages()
    {
        using var db = CreateDb();
        var (student, _, course, _, _, _) = await SeedCourseGraphAsync(db);

        var order = new Order
        {
            UserId = student.Id,
            CourseId = course.Id,
            Amount = 120m,
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = $"txn_{Guid.NewGuid():N}",
            CreatedAt = DateTime.UtcNow
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var service = new RefundService(db);

        // Video & image extensions should never trigger
        await service.MarkCourseResourceDownloadedAsync(student.Id, "workbook-101.mp4");
        await service.MarkCourseResourceDownloadedAsync(student.Id, "workbook-101.png");
        await service.MarkCourseResourceDownloadedAsync(student.Id, "workbook-101.svg");
        (await db.Orders.FindAsync(order.Id))!.HasDownloadedResources.Should().BeFalse();

        // Non-matching filename should not trigger
        await service.MarkCourseResourceDownloadedAsync(student.Id, "other-workbook-101.pdf");
        (await db.Orders.FindAsync(order.Id))!.HasDownloadedResources.Should().BeFalse();

        // Exact matching PDF triggers
        await service.MarkCourseResourceDownloadedAsync(student.Id, "/api/media/secure/workbook-101.pdf");
        var updatedOrder = await db.Orders.FindAsync(order.Id);
        updatedOrder!.HasDownloadedResources.Should().BeTrue();
        updatedOrder.FirstResourceDownloadedAt.Should().NotBeNull();
    }

    [Fact]
    public async Task RequestRefundAsync_And_ProcessRefundAsync_CourseAndSubscriptionFlow()
    {
        using var db = CreateDb();
        var (student, _, course, lessons, _, _) = await SeedCourseGraphAsync(db, lessonCount: 10);

        var enrollment = new Enrollment
        {
            UserId = student.Id,
            CourseId = course.Id,
            EnrolledAt = DateTime.UtcNow
        };
        var courseOrder = new Order
        {
            UserId = student.Id,
            CourseId = course.Id,
            OrderType = "CoursePurchase",
            Amount = 120m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = $"txn_{Guid.NewGuid():N}",
            CreatedAt = DateTime.UtcNow.AddDays(-1)
        };
        var subOrder = new Order
        {
            UserId = student.Id,
            CourseId = null,
            OrderType = "Subscription",
            SubscriptionPlan = "Pro",
            BillingCycle = "monthly",
            Amount = 65m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            FulfilledAt = DateTime.UtcNow.AddDays(-1),
            TransactionId = $"sub_{Guid.NewGuid():N}",
            CreatedAt = DateTime.UtcNow.AddDays(-1)
        };
        student.IsSubscribed = true;
        student.SubscriptionPlan = "Pro";
        student.SubscriptionExpiresAt = DateTime.UtcNow.AddDays(29);

        db.Enrollments.Add(enrollment);
        db.Orders.AddRange(courseOrder, subOrder);
        await db.SaveChangesAsync();

        var service = new RefundService(db);
        var adminId = Guid.NewGuid();

        // Wrong user cannot request
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.RequestRefundAsync(Guid.NewGuid(), courseOrder.Id, "Not mine"));

        // Empty reason rejected
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.RequestRefundAsync(student.Id, courseOrder.Id, "   "));

        // Valid request succeeds
        var requested = await service.RequestRefundAsync(student.Id, courseOrder.Id, "Wrong course for me");
        requested.RefundStatus.Should().Be("Pending");
        requested.RefundReason.Should().Be("Wrong course for me");
        requested.ItemTitle.Should().Be(course.Title);

        // Duplicate pending request rejected
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.RequestRefundAsync(student.Id, courseOrder.Id, "Again"));

        // Admin rejects first with note
        var rejectRes = await service.ProcessRefundAsync(adminId, courseOrder.Id, new ProcessRefundDto
        {
            Approve = false,
            AdminNote = "Please try lesson 2 first"
        });
        rejectRes.PaymentStatus.Should().Be("Paid");
        rejectRes.RefundStatus.Should().Be("Rejected");
        (await db.Enrollments.AnyAsync(e => e.UserId == student.Id && e.CourseId == course.Id)).Should().BeTrue();

        // Student resubmits and admin approves -> order becomes Refunded and enrollment soft-deleted
        await service.RequestRefundAsync(student.Id, courseOrder.Id, "Still want refund");
        var approveCourseRes = await service.ProcessRefundAsync(adminId, courseOrder.Id, new ProcessRefundDto
        {
            Approve = true,
            AdminNote = "Approved within 14 days"
        });
        approveCourseRes.PaymentStatus.Should().Be("Refunded");
        approveCourseRes.RefundStatus.Should().Be("Approved");

        // Global soft-delete query filter hides enrollment immediately
        (await db.Enrollments.AnyAsync(e => e.UserId == student.Id && e.CourseId == course.Id)).Should().BeFalse();

        // Approve subscription refund -> revokes student's IsSubscribed
        var approveSubRes = await service.ProcessRefundAsync(adminId, subOrder.Id, new ProcessRefundDto
        {
            Approve = true,
            AdminNote = "Sub refunded"
        });
        approveSubRes.PaymentStatus.Should().Be("Refunded");
        var refreshedStudent = await db.Users.FindAsync(student.Id);
        refreshedStudent!.IsSubscribed.Should().BeFalse();
        refreshedStudent.SubscriptionExpiresAt.Should().BeOnOrBefore(DateTime.UtcNow);

        // GetStudentOrdersAsync returns both refunded orders ordered by CreatedAt desc
        var myOrders = await service.GetStudentOrdersAsync(student.Id);
        myOrders.Should().HaveCount(2);
        myOrders.All(o => o.PaymentStatus == "Refunded").Should().BeTrue();
        myOrders.All(o => o.Eligibility.BlockReasonCode == "AlreadyRefunded").Should().BeTrue();
    }
}
