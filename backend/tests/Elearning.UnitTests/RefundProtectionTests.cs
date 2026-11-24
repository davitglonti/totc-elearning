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

namespace Elearning.UnitTests;

public class RefundProtectionTests
{
    private static ElearningDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"RefundProtectionDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static async Task<(User Student, User Instructor, User Admin, Course Course, List<Lesson> Lessons, Quiz LessonQuiz, Quiz SectionQuiz)> SeedCourseEcosystemAsync(
        ElearningDbContext db,
        decimal coursePrice = 150m,
        int lessonCount = 5,
        int durationMinutesPerLesson = 10)
    {
        var instructor = new User
        {
            FullName = "Instructor One",
            Email = $"inst_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        };
        var student = new User
        {
            FullName = "Student Alpha",
            Email = $"student_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        var admin = new User
        {
            FullName = "Platform Admin",
            Email = $"admin_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Admin
        };
        var category = new Category
        {
            Name = "Software Architecture",
            Slug = $"arch-{Guid.NewGuid():N}"
        };

        db.Users.AddRange(instructor, student, admin);
        db.Categories.Add(category);

        var course = new Course
        {
            Title = "Enterprise .NET & React",
            Description = "Comprehensive full-stack course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            Price = coursePrice,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        db.Courses.Add(course);

        var section = new Section
        {
            CourseId = course.Id,
            Title = "Core Architecture",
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
                VideoUrl = i == 0 ? "/api/media/secure/lecture-1.mp4" : null,
                DurationMinutes = durationMinutesPerLesson,
                OrderIndex = i + 1,
                ResourcesJson = i == 0
                    ? "[{\"Name\":\"Workbook.pdf\",\"FileUrl\":\"/api/media/secure/workbook.pdf\"},{\"Name\":\"StarterCode.zip\",\"FileUrl\":\"/api/media/secure/starter-code.zip\"}]"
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
            Title = "Module Final Exam",
            PassingScorePercentage = 70
        };
        db.Quizzes.AddRange(lessonQuiz, sectionQuiz);

        await db.SaveChangesAsync();
        return (student, instructor, admin, course, lessons, lessonQuiz, sectionQuiz);
    }

    private static async Task<(Order Order, Enrollment Enrollment)> CreatePaidCourseOrderWithEnrollmentAsync(
        ElearningDbContext db,
        Guid userId,
        Guid courseId,
        decimal amount,
        int daysAgo = 2)
    {
        var timestamp = DateTime.UtcNow.AddDays(-daysAgo);
        var order = new Order
        {
            UserId = userId,
            CourseId = courseId,
            OrderType = "CoursePurchase",
            Amount = amount,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = $"txn_{Guid.NewGuid():N}",
            CreatedAt = timestamp,
            FulfilledAt = timestamp,
            RefundPolicyAccepted = true,
            RefundPolicyAcceptedAt = timestamp,
            RefundPolicyVersion = "v1-14d-20pct",
            RefundPolicyIpAddress = "127.0.0.1"
        };
        var enrollment = new Enrollment
        {
            UserId = userId,
            CourseId = courseId,
            EnrolledAt = timestamp
        };

        db.Orders.Add(order);
        db.Enrollments.Add(enrollment);
        await db.SaveChangesAsync();
        return (order, enrollment);
    }

    [Fact]
    public async Task Checkout_RejectsWhenPolicyNotAccepted_AndPersistsConsentAuditWhenAccepted()
    {
        using var db = CreateDb();
        var (student, _, _, course, _, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 180m);

        var courseAccessService = new CourseAccessService(db);
        var enrollmentService = new EnrollmentService(db, courseAccessService: courseAccessService);
        var promoService = new PromoCodeService(db);
        var paymentService = new PaymentService(db, enrollmentService, promoService);

        // 1. Rejects when AcceptRefundPolicy == false
        var rejectedAct = async () => await paymentService.CreateCheckoutSessionAsync(
            student.Id,
            new CheckoutRequestDto
            {
                CourseId = course.Id,
                AcceptRefundPolicy = false
            },
            "203.0.113.42");

        await rejectedAct.Should().ThrowAsync<InvalidOperationException>();
        (await db.Orders.CountAsync()).Should().Be(0);

        // 2. Persists policy consent fields when AcceptRefundPolicy == true
        var checkout = await paymentService.CreateCheckoutSessionAsync(
            student.Id,
            new CheckoutRequestDto
            {
                CourseId = course.Id,
                AcceptRefundPolicy = true
            },
            "203.0.113.42");

        var createdOrder = await db.Orders.FindAsync(checkout.OrderId);
        createdOrder.Should().NotBeNull();
        createdOrder!.OrderType.Should().Be("CoursePurchase");
        createdOrder.PaymentStatus.Should().Be(PaymentStatus.Pending);
        createdOrder.RefundPolicyAccepted.Should().BeTrue();
        createdOrder.RefundPolicyAcceptedAt.Should().NotBeNull();
        createdOrder.RefundPolicyVersion.Should().Be("v1-14d-20pct");
        createdOrder.RefundPolicyIpAddress.Should().Be("203.0.113.42");
        createdOrder.FulfilledAt.Should().BeNull();

        // 3. Payment webhook fulfills course purchase and grants access
        var webhookSucceeded = await paymentService.HandlePaymentWebhookAsync(new PaymentWebhookDto
        {
            TransactionId = checkout.TransactionId,
            EventType = "payment.succeeded",
            Status = "Paid"
        });
        webhookSucceeded.Should().BeTrue();

        var paidOrder = await db.Orders.FindAsync(checkout.OrderId);
        paidOrder!.PaymentStatus.Should().Be(PaymentStatus.Paid);
        paidOrder.FulfilledAt.Should().NotBeNull();
        (await courseAccessService.HasCourseAccessAsync(student.Id, course.Id)).Should().BeTrue();

        // 4. Regression guard: Subscription webhook preserves FulfilledAt null for SubscribeAsync replay protection
        var subscriptionService = new SubscriptionService(db);
        var subRequiredEx = await Assert.ThrowsAsync<SubscriptionPaymentRequiredException>(() =>
            subscriptionService.SubscribeAsync(student.Id, new SubscribeRequestDto
            {
                Plan = "Pro",
                BillingCycle = "monthly"
            }));

        var subWebhookSucceeded = await paymentService.HandlePaymentWebhookAsync(new PaymentWebhookDto
        {
            TransactionId = subRequiredEx.TransactionId,
            EventType = "payment.succeeded",
            Status = "Paid"
        });
        subWebhookSucceeded.Should().BeTrue();

        var subOrder = await db.Orders.FindAsync(subRequiredEx.OrderId);
        subOrder!.PaymentStatus.Should().Be(PaymentStatus.Paid);
        subOrder.FulfilledAt.Should().BeNull();

        var subActivation = await subscriptionService.SubscribeAsync(student.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "monthly",
            PaymentSessionId = subRequiredEx.TransactionId
        });
        subActivation.Success.Should().BeTrue();
        (await db.Orders.FindAsync(subRequiredEx.OrderId))!.FulfilledAt.Should().NotBeNull();
    }

    [Fact]
    public async Task EligibleCourseOrder_RequestRefundSucceeds_AndStaysInInstructorBufferedRevenue()
    {
        using var db = CreateDb();
        var (student, instructor, _, course, lessons, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 200m, lessonCount: 10);
        var (order, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 200m, daysAgo: 2);

        // 1/10 lessons = 10% < 20%
        db.LessonProgresses.Add(new LessonProgress
        {
            UserId = student.Id,
            LessonId = lessons[0].Id,
            IsCompleted = true,
            CompletedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        var refundService = new RefundService(db);
        var instructorService = new InstructorCourseService(db, refundService);
        var adminService = new AdminService(db, refundService);

        var requested = await refundService.RequestRefundAsync(student.Id, order.Id, "Not the level I expected");
        requested.RefundStatus.Should().Be("Pending");
        requested.Eligibility.IsEligible.Should().BeTrue();
        requested.Eligibility.IsBufferCleared.Should().BeFalse();

        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.BufferedRevenue.Should().Be(200m);
        summary.ClearedRevenue.Should().Be(0m);
        summary.EarlyReleasedOrdersCount.Should().Be(0);
        summary.RefundedOrdersCount.Should().Be(0);

        var adminOrders = await adminService.GetOrdersAsync();
        var adminOrder = adminOrders.Should().ContainSingle(o => o.Id == order.Id).Subject;
        adminOrder.RefundStatus.Should().Be("Pending");
        adminOrder.IsRefundEligible.Should().BeTrue();
        adminOrder.IsBufferCleared.Should().BeFalse();
        adminOrder.BufferDaysRemaining.Should().BeGreaterThan(0);
    }

    [Fact]
    public async Task ConsumptionExceeded_ViaCompletedLessons_BlocksRefundAndClearsInstructorBufferEarly()
    {
        using var db = CreateDb();
        var (student, instructor, _, course, lessons, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 140m, lessonCount: 5);
        var (order, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 140m, daysAgo: 3);

        // 1/5 completed lessons = 20.0% >= 20%
        db.LessonProgresses.Add(new LessonProgress
        {
            UserId = student.Id,
            LessonId = lessons[0].Id,
            IsCompleted = true,
            CompletedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        var refundService = new RefundService(db);
        var instructorService = new InstructorCourseService(db, refundService);
        var adminService = new AdminService(db, refundService);

        var eligibility = await refundService.EvaluateOrderEligibilityAsync(order);
        eligibility.IsEligible.Should().BeFalse();
        eligibility.BlockReasonCode.Should().Be("ConsumptionExceeded");
        eligibility.ConsumptionPercent.Should().Be(20.0);
        eligibility.IsBufferCleared.Should().BeTrue();
        eligibility.DaysRemaining.Should().Be(11);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            refundService.RequestRefundAsync(student.Id, order.Id, "Trying to refund after 20% lessons"));

        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.ClearedRevenue.Should().Be(140m);
        summary.BufferedRevenue.Should().Be(0m);
        summary.EarlyReleasedOrdersCount.Should().Be(1);

        var adminOrder = (await adminService.GetOrdersAsync()).Single(o => o.Id == order.Id);
        adminOrder.IsRefundEligible.Should().BeFalse();
        adminOrder.RefundBlockReasonCode.Should().Be("ConsumptionExceeded");
        adminOrder.IsBufferCleared.Should().BeTrue();
    }

    [Fact]
    public async Task ConsumptionExceeded_ViaWatchTimeSeconds_WithZeroCompletedLessons_BlocksRefundAndClearsBufferEarly()
    {
        using var db = CreateDb();
        var (student, instructor, _, course, lessons, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 160m, lessonCount: 5, durationMinutesPerLesson: 10);
        var (order, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 160m, daysAgo: 2);

        // 0 completed lessons, total course duration = 5 * 10 * 60 = 3000s; 750s watched = 25.0%
        db.WatchTimeRecords.Add(new WatchTimeRecord
        {
            UserId = student.Id,
            CourseId = course.Id,
            LessonId = lessons[0].Id,
            InstructorId = instructor.Id,
            WatchedSeconds = 750
        });
        await db.SaveChangesAsync();

        var refundService = new RefundService(db);
        var instructorService = new InstructorCourseService(db, refundService);

        var eligibility = await refundService.EvaluateOrderEligibilityAsync(order);
        eligibility.CompletedLessonsCount.Should().Be(0);
        eligibility.WatchedSeconds.Should().Be(750);
        eligibility.ConsumptionPercent.Should().Be(25.0);
        eligibility.IsEligible.Should().BeFalse();
        eligibility.BlockReasonCode.Should().Be("ConsumptionExceeded");
        eligibility.IsBufferCleared.Should().BeTrue();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            refundService.RequestRefundAsync(student.Id, order.Id, "Watched 25% without marking lessons complete"));

        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.ClearedRevenue.Should().Be(160m);
        summary.BufferedRevenue.Should().Be(0m);
        summary.EarlyReleasedOrdersCount.Should().Be(1);
    }

    [Fact]
    public async Task CertificateIssued_BlocksRefundAndClearsBufferEarly()
    {
        using var db = CreateDb();
        var (student, instructor, _, course, _, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 220m);
        var (order, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 220m, daysAgo: 1);

        db.Certificates.Add(new Certificate
        {
            UserId = student.Id,
            CourseId = course.Id,
            CertificateNumber = "TOTC-CERT-001",
            VerificationHash = "hash-cert-001"
        });
        await db.SaveChangesAsync();

        var refundService = new RefundService(db);
        var instructorService = new InstructorCourseService(db, refundService);

        var eligibility = await refundService.EvaluateOrderEligibilityAsync(order);
        eligibility.IsEligible.Should().BeFalse();
        eligibility.HasCertificate.Should().BeTrue();
        eligibility.BlockReasonCode.Should().Be("CertificateIssued");
        eligibility.IsBufferCleared.Should().BeTrue();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            refundService.RequestRefundAsync(student.Id, order.Id, "Already earned certificate"));

        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.ClearedRevenue.Should().Be(220m);
        summary.BufferedRevenue.Should().Be(0m);
        summary.EarlyReleasedOrdersCount.Should().Be(1);
    }

    [Fact]
    public async Task PassedQuiz_BlocksRefundAndClearsBufferEarly()
    {
        using var db = CreateDb();
        var (student, instructor, _, course, _, lessonQuiz, _) = await SeedCourseEcosystemAsync(db, coursePrice: 130m);
        var (order, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 130m, daysAgo: 2);

        db.QuizAttempts.Add(new QuizAttempt
        {
            UserId = student.Id,
            QuizId = lessonQuiz.Id,
            Passed = true,
            ScorePercentage = 85
        });
        await db.SaveChangesAsync();

        var refundService = new RefundService(db);
        var instructorService = new InstructorCourseService(db, refundService);

        var eligibility = await refundService.EvaluateOrderEligibilityAsync(order);
        eligibility.IsEligible.Should().BeFalse();
        eligibility.HasPassedQuiz.Should().BeTrue();
        eligibility.BlockReasonCode.Should().Be("AssessmentPassed");
        eligibility.IsBufferCleared.Should().BeTrue();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            refundService.RequestRefundAsync(student.Id, order.Id, "Passed quiz"));

        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.ClearedRevenue.Should().Be(130m);
        summary.BufferedRevenue.Should().Be(0m);
        summary.EarlyReleasedOrdersCount.Should().Be(1);
    }

    [Fact]
    public async Task DownloadedPdfOrZipResource_BlocksRefundAndClearsBufferEarly_WhileMp4StreamDoesNotLock()
    {
        using var db = CreateDb();
        var (student, instructor, _, course, _, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 175m);
        var (pdfOrder, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 175m, daysAgo: 2);

        var refundService = new RefundService(db);
        var instructorService = new InstructorCourseService(db, refundService);

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Media:UploadPath"] = Path.Combine(Path.GetTempPath(), "refund_test_pub_" + Guid.NewGuid().ToString("N")),
                ["Media:ProtectedUploadPath"] = Path.Combine(Path.GetTempPath(), "refund_test_prot_" + Guid.NewGuid().ToString("N"))
            })
            .Build();
        var mediaService = new LocalMediaService(db, config, new CourseAccessService(db));

        // Enrolled student can access both .mp4 stream and .pdf resource
        (await mediaService.CanAccessProtectedMediaAsync("lecture-1.mp4", student.Id, isAdmin: false)).Should().BeTrue();
        (await mediaService.CanAccessProtectedMediaAsync("workbook.pdf", student.Id, isAdmin: false)).Should().BeTrue();

        // Streaming .mp4 or .webm or images must NOT lock refund
        await refundService.MarkCourseResourceDownloadedAsync(student.Id, "lecture-1.mp4");
        await refundService.MarkCourseResourceDownloadedAsync(student.Id, "lecture-1.webm");
        await refundService.MarkCourseResourceDownloadedAsync(student.Id, "thumbnail.png");

        var afterVideoEl = await refundService.EvaluateOrderEligibilityAsync(pdfOrder);
        afterVideoEl.HasDownloadedResources.Should().BeFalse();
        afterVideoEl.IsEligible.Should().BeTrue();
        afterVideoEl.IsBufferCleared.Should().BeFalse();

        var summaryBeforeDownload = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summaryBeforeDownload.BufferedRevenue.Should().Be(175m);
        summaryBeforeDownload.ClearedRevenue.Should().Be(0m);

        // Downloading PDF from Lesson.ResourcesJson locks refund & clears instructor buffer early
        await refundService.MarkCourseResourceDownloadedAsync(student.Id, "workbook.pdf");

        var afterPdfEl = await refundService.EvaluateOrderEligibilityAsync(pdfOrder);
        afterPdfEl.HasDownloadedResources.Should().BeTrue();
        afterPdfEl.IsEligible.Should().BeFalse();
        afterPdfEl.BlockReasonCode.Should().Be("ResourceDownloaded");
        afterPdfEl.IsBufferCleared.Should().BeTrue();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            refundService.RequestRefundAsync(student.Id, pdfOrder.Id, "Downloaded PDF workbook"));

        var summaryAfterPdf = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summaryAfterPdf.ClearedRevenue.Should().Be(175m);
        summaryAfterPdf.BufferedRevenue.Should().Be(0m);
        summaryAfterPdf.EarlyReleasedOrdersCount.Should().Be(1);

        // Also confirm .zip in Lesson.ResourcesJson triggers ResourceDownloaded lock for another student order
        var secondStudent = new User
        {
            FullName = "Student Beta",
            Email = $"beta_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        db.Users.Add(secondStudent);
        await db.SaveChangesAsync();
        var (zipOrder, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, secondStudent.Id, course.Id, 175m, daysAgo: 1);

        await refundService.MarkCourseResourceDownloadedAsync(secondStudent.Id, "starter-code.zip");

        var afterZipEl = await refundService.EvaluateOrderEligibilityAsync(zipOrder);
        afterZipEl.HasDownloadedResources.Should().BeTrue();
        afterZipEl.IsEligible.Should().BeFalse();
        afterZipEl.BlockReasonCode.Should().Be("ResourceDownloaded");
        afterZipEl.IsBufferCleared.Should().BeTrue();
    }

    [Fact]
    public async Task ExpiredRefundWindow_BlocksRefundAndClearsBufferWithoutEarlyReleaseCount()
    {
        using var db = CreateDb();
        var (student, instructor, _, course, _, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 190m);
        var (order, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 190m, daysAgo: 15);

        var mockSettings = new Mock<ISettingsService>();
        mockSettings.Setup(s => s.GetSettingsAsync()).ReturnsAsync(new SiteSettingsDto { RefundBufferDays = 14 });

        var refundService = new RefundService(db, mockSettings.Object);
        var instructorService = new InstructorCourseService(db, refundService);

        var eligibility = await refundService.EvaluateOrderEligibilityAsync(order);
        eligibility.IsEligible.Should().BeFalse();
        eligibility.BlockReasonCode.Should().Be("WindowExpired");
        eligibility.DaysRemaining.Should().Be(0);
        eligibility.IsBufferCleared.Should().BeTrue();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            refundService.RequestRefundAsync(student.Id, order.Id, "Day 15 request"));

        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.ClearedRevenue.Should().Be(190m);
        summary.BufferedRevenue.Should().Be(0m);
        summary.EarlyReleasedOrdersCount.Should().Be(0);
    }

    [Fact]
    public async Task RequestRefund_EnforcesStrictOwnership_ThrowsUnauthorizedForDifferentStudent()
    {
        using var db = CreateDb();
        var (studentA, _, _, course, _, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 120m);
        var studentB = new User
        {
            FullName = "Student B",
            Email = $"studentb_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        db.Users.Add(studentB);
        await db.SaveChangesAsync();

        var (orderA, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, studentA.Id, course.Id, 120m, daysAgo: 1);

        var refundService = new RefundService(db);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            refundService.RequestRefundAsync(studentB.Id, orderA.Id, "IDOR attempt"));

        var persisted = await db.Orders.FindAsync(orderA.Id);
        persisted!.RefundStatus.Should().Be(RefundRequestStatus.None);
        persisted.RefundReason.Should().BeNull();
    }

    [Fact]
    public async Task AdminApprovingRefund_RevokesEnrollmentExcludesRevenueAndUpdatesInstructorRefundCount()
    {
        using var db = CreateDb();
        var (student, instructor, admin, course, _, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 250m);
        var (refundedOrder, enrollment) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 250m, daysAgo: 2);

        // Add another unrelated paid order so AdminStatsDto.TotalRevenue exclusion is explicitly verified
        var otherStudent = new User
        {
            FullName = "Student Keep",
            Email = $"keep_{Guid.NewGuid():N}@totc.ge",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        db.Users.Add(otherStudent);
        await db.SaveChangesAsync();
        await CreatePaidCourseOrderWithEnrollmentAsync(db, otherStudent.Id, course.Id, 80m, daysAgo: 20);

        var refundService = new RefundService(db);
        var adminService = new AdminService(db, refundService);
        var instructorService = new InstructorCourseService(db, refundService);
        var courseAccessService = new CourseAccessService(db);
        var paymentService = new PaymentService(db, new EnrollmentService(db, courseAccessService: courseAccessService), new PromoCodeService(db));

        (await courseAccessService.HasCourseAccessAsync(student.Id, course.Id)).Should().BeTrue();
        (await adminService.GetStatsAsync()).TotalRevenue.Should().Be(330m);

        await refundService.RequestRefundAsync(student.Id, refundedOrder.Id, "Accidental purchase");

        var processResult = await refundService.ProcessRefundAsync(admin.Id, refundedOrder.Id, new ProcessRefundDto
        {
            Approve = true,
            AdminNote = "Approved within 14-day window"
        });

        processResult.PaymentStatus.Should().Be("Refunded");
        processResult.RefundStatus.Should().Be("Approved");

        var updatedOrder = await db.Orders.FindAsync(refundedOrder.Id);
        updatedOrder!.PaymentStatus.Should().Be(PaymentStatus.Refunded);
        updatedOrder.RefundStatus.Should().Be(RefundRequestStatus.Approved);
        updatedOrder.RefundAdminNote.Should().Be("Approved within 14-day window");
        updatedOrder.RefundProcessedByUserId.Should().Be(admin.Id);

        // Enrollment soft-deleted and CourseAccessService immediately revokes access
        var softDeletedEnrollment = await db.Enrollments
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(e => e.Id == enrollment.Id);
        softDeletedEnrollment.Should().NotBeNull();
        softDeletedEnrollment!.IsDeleted.Should().BeTrue();
        softDeletedEnrollment.DeletedAt.Should().NotBeNull();

        (await courseAccessService.HasCourseAccessAsync(student.Id, course.Id)).Should().BeFalse();

        // Excluded from AdminStatsDto.TotalRevenue
        var stats = await adminService.GetStatsAsync();
        stats.TotalRevenue.Should().Be(80m);

        // Admin orders list reflects Refunded / Approved state
        var adminOrder = (await adminService.GetOrdersAsync()).Single(o => o.Id == refundedOrder.Id);
        adminOrder.PaymentStatus.Should().Be("Refunded");
        adminOrder.RefundStatus.Should().Be("Approved");
        adminOrder.IsRefundEligible.Should().BeFalse();
        adminOrder.IsBufferCleared.Should().BeFalse();
        adminOrder.RefundBlockReasonCode.Should().Be("AlreadyRefunded");

        // Instructor summary increments RefundedOrdersCount and excludes refunded order from ClearedRevenue/BufferedRevenue
        // (Only the 20-day-old 80m Paid order remains in ClearedRevenue)
        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.RefundedOrdersCount.Should().Be(1);
        summary.ClearedRevenue.Should().Be(80m);
        summary.BufferedRevenue.Should().Be(0m);

        // Webhook replay on refunded order must be blocked
        var replayResult = await paymentService.HandlePaymentWebhookAsync(new PaymentWebhookDto
        {
            TransactionId = updatedOrder.TransactionId!,
            EventType = "payment.succeeded",
            Status = "Paid"
        });
        replayResult.Should().BeFalse();
        (await courseAccessService.HasCourseAccessAsync(student.Id, course.Id)).Should().BeFalse();
    }

    [Fact]
    public async Task AdminRejectingRefund_PreservesCourseAccessAndPersistsAdminNote()
    {
        using var db = CreateDb();
        var (student, instructor, admin, course, _, _, _) = await SeedCourseEcosystemAsync(db, coursePrice: 110m);
        var (order, _) = await CreatePaidCourseOrderWithEnrollmentAsync(db, student.Id, course.Id, 110m, daysAgo: 2);

        var refundService = new RefundService(db);
        var adminService = new AdminService(db, refundService);
        var courseAccessService = new CourseAccessService(db);
        var instructorService = new InstructorCourseService(db, refundService);

        await refundService.RequestRefundAsync(student.Id, order.Id, "Changed my mind");

        var rejectResult = await refundService.ProcessRefundAsync(admin.Id, order.Id, new ProcessRefundDto
        {
            Approve = false,
            AdminNote = "Please check module 2 resources before requesting refund"
        });

        rejectResult.PaymentStatus.Should().Be("Paid");
        rejectResult.RefundStatus.Should().Be("Rejected");

        var updatedOrder = await db.Orders.FindAsync(order.Id);
        updatedOrder!.PaymentStatus.Should().Be(PaymentStatus.Paid);
        updatedOrder.RefundStatus.Should().Be(RefundRequestStatus.Rejected);
        updatedOrder.RefundAdminNote.Should().Be("Please check module 2 resources before requesting refund");
        updatedOrder.RefundProcessedByUserId.Should().Be(admin.Id);
        updatedOrder.RefundProcessedAt.Should().NotBeNull();

        (await courseAccessService.HasCourseAccessAsync(student.Id, course.Id)).Should().BeTrue();
        (await adminService.GetStatsAsync()).TotalRevenue.Should().Be(110m);

        var adminOrder = (await adminService.GetOrdersAsync()).Single(o => o.Id == order.Id);
        adminOrder.RefundStatus.Should().Be("Rejected");
        adminOrder.RefundAdminNote.Should().Be("Please check module 2 resources before requesting refund");

        var summary = await instructorService.GetMyInstructorCoursesAsync(instructor.Id, instructor.Email);
        summary.RefundedOrdersCount.Should().Be(0);
        summary.BufferedRevenue.Should().Be(110m);
    }
}
