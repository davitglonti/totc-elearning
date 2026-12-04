using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Elearning.UnitTests;

public class ReferralAndCatalogFilterTests
{
    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"ReferralCatalog_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static IConfiguration CreateDevConfig()
    {
        return new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ASPNETCORE_ENVIRONMENT"] = "Development",
                ["Jwt:Secret"] = "super_secure_jwt_secret_key_minimum_32_characters_long",
                ["Jwt:Issuer"] = "TOTC-LMS",
                ["Jwt:Audience"] = "TOTC-Students",
                ["Jwt:ExpiresInDays"] = "7",
                ["Auth:RequireEmailVerification"] = "false"
            })
            .Build();
    }

    [Fact]
    public async Task RegisterAndSubscribePro_WithReferralCode_GrantsOneMonthAiToBothReferrerAndBuyer()
    {
        await using var context = CreateDbContext();
        var config = CreateDevConfig();
        var authService = new AuthService(context, new TokenService(config), config);
        var subService = new SubscriptionService(context);

        // 1. Referrer registers and gets a unique ReferralCode
        var referrerAuth = await authService.RegisterAsync(new RegisterDto
        {
            FullName = "Davit Referrer",
            Email = "referrer@totc.ge",
            Password = "Password123!"
        });

        referrerAuth.User.ReferralCode.Should().NotBeNullOrWhiteSpace();
        referrerAuth.User.HasAiSubscription.Should().BeFalse();

        // 2. Validate referral code endpoint helper
        var validation = await authService.ValidateReferralCodeAsync(referrerAuth.User.ReferralCode!);
        validation.Valid.Should().BeTrue();
        validation.Code.Should().Be(referrerAuth.User.ReferralCode);
        validation.ReferrerName.Should().Be("Davit");

        // 3. Friend registers with referrer's code (lowercase whitespace test)
        var buyerAuth = await authService.RegisterAsync(new RegisterDto
        {
            FullName = "Nino Invited",
            Email = "nino@totc.ge",
            Password = "Password123!",
            ReferralCode = $"  {referrerAuth.User.ReferralCode!.ToLowerInvariant()}  "
        });

        buyerAuth.User.HasPendingReferralBonus.Should().BeTrue();
        buyerAuth.User.HasAiSubscription.Should().BeFalse();

        // 4. Friend completes paid Pro subscription
        var paidOrder = new Order
        {
            UserId = buyerAuth.User.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "Pro",
            BillingCycle = "monthly",
            Amount = 65.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_ref_test_1"
        };
        context.Orders.Add(paidOrder);
        await context.SaveChangesAsync();

        var subResult = await subService.SubscribeAsync(buyerAuth.User.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_ref_test_1"
        });

        subResult.Success.Should().BeTrue();
        subResult.ReferralBonusGranted.Should().BeTrue();
        subResult.ReferralBonusMessage.Should().Contain("1-თვიანი");
        subResult.User.IsSubscribed.Should().BeTrue();
        subResult.User.HasAiSubscription.Should().BeTrue();
        subResult.User.AiSubscriptionExpiresAt.Should().BeAfter(DateTime.UtcNow.AddDays(25));
        subResult.User.HasPendingReferralBonus.Should().BeFalse();
        subResult.User.ReferralRewardClaimed.Should().BeTrue();

        // 5. Referrer also receives 1-month AI subscription & notification
        var referrerProfile = await authService.GetProfileAsync(referrerAuth.User.Id);
        referrerProfile.HasAiSubscription.Should().BeTrue();
        referrerProfile.AiSubscriptionPlan.Should().Be("ReferralAI");
        referrerProfile.AiSubscriptionExpiresAt.Should().BeAfter(DateTime.UtcNow.AddDays(25));
        referrerProfile.SuccessfulReferralsCount.Should().Be(1);

        var notifications = await context.Notifications.Where(n => n.UserId == referrerAuth.User.Id).ToListAsync();
        notifications.Should().ContainSingle(n => n.Title.Contains("AI"));

        // 6. Purchasing Pro a second time must NOT re-grant the referral bonus
        var secondOrder = new Order
        {
            UserId = buyerAuth.User.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "Pro",
            BillingCycle = "monthly",
            Amount = 65.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_ref_test_2"
        };
        context.Orders.Add(secondOrder);
        await context.SaveChangesAsync();

        var oldReferrerExpiry = referrerProfile.AiSubscriptionExpiresAt;
        var secondSubResult = await subService.SubscribeAsync(buyerAuth.User.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_ref_test_2"
        });

        secondSubResult.ReferralBonusGranted.Should().BeFalse();
        var referrerAfterSecond = await context.Users.AsNoTracking().FirstAsync(u => u.Id == referrerAuth.User.Id);
        referrerAfterSecond.AiSubscriptionExpiresAt.Should().Be(oldReferrerExpiry);
    }

    [Fact]
    public async Task SubscribePro_WithCheckoutReferralCodeAndExistingAi_ExtendsBothUsersAiByOneMonth_AndAiAddonDoesNotTrigger()
    {
        await using var context = CreateDbContext();
        var config = CreateDevConfig();
        var authService = new AuthService(context, new TokenService(config), config);
        var subService = new SubscriptionService(context);

        var existingAiExpiry = DateTime.UtcNow.AddDays(15);
        var referrer = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Existing AI Referrer",
            Email = "ai-ref@totc.ge",
            PasswordHash = "x",
            Role = UserRole.Student,
            ReferralCode = "REF12345",
            HasAiSubscription = true,
            AiSubscriptionPlan = "AiAddon",
            AiSubscriptionExpiresAt = existingAiExpiry
        };
        var buyer = await authService.RegisterAsync(new RegisterDto
        {
            FullName = "Direct Buyer",
            Email = "buyer@totc.ge",
            Password = "Password123!"
        });
        context.Users.Add(referrer);
        await context.SaveChangesAsync();

        // Self-referral check during pending checkout must fail
        var selfAct = async () => await subService.SubscribeAsync(buyer.User.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "monthly",
            ReferralCode = buyer.User.ReferralCode
        });
        await selfAct.Should().ThrowAsync<InvalidOperationException>();

        // AiAddon purchase does NOT grant Pro referral bonus
        context.Orders.Add(new Order
        {
            UserId = buyer.User.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "AiAddon",
            BillingCycle = "monthly",
            Amount = 29.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_addon_only"
        });
        await context.SaveChangesAsync();

        var addonRes = await subService.SubscribeAsync(buyer.User.Id, new SubscribeRequestDto
        {
            Plan = "AiAddon",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_addon_only",
            ReferralCode = "REF12345"
        });
        addonRes.ReferralBonusGranted.Should().BeFalse();

        // Now buy Pro with checkout referral code
        context.Orders.Add(new Order
        {
            UserId = buyer.User.Id,
            OrderType = "Subscription",
            SubscriptionPlan = "Pro",
            BillingCycle = "monthly",
            Amount = 65.00m,
            Currency = "GEL",
            PaymentStatus = PaymentStatus.Paid,
            TransactionId = "sub_pro_checkout_ref"
        });
        await context.SaveChangesAsync();

        var proRes = await subService.SubscribeAsync(buyer.User.Id, new SubscribeRequestDto
        {
            Plan = "Pro",
            BillingCycle = "monthly",
            PaymentSessionId = "sub_pro_checkout_ref",
            ReferralCode = "ref12345"
        });

        proRes.ReferralBonusGranted.Should().BeTrue();
        var updatedReferrer = await context.Users.AsNoTracking().FirstAsync(u => u.Id == referrer.Id);
        updatedReferrer.AiSubscriptionExpiresAt.Should().BeCloseTo(existingAiExpiry.AddMonths(1), TimeSpan.FromSeconds(5));

        var updatedBuyer = await context.Users.AsNoTracking().FirstAsync(u => u.Id == buyer.User.Id);
        updatedBuyer.HasAiSubscription.Should().BeTrue();
        updatedBuyer.AiSubscriptionExpiresAt.Should().BeAfter(DateTime.UtcNow.AddDays(50)); // 1 month AiAddon + 1 month referral
    }

    [Fact]
    public async Task GetUserCoursesAsync_DoesNotIncludeNewlyPublishedCoursesUntilStartedOrProgressed()
    {
        await using var context = CreateDbContext();
        var instructor = new User { FullName = "Instructor", Email = "inst@totc.ge", PasswordHash = "x", Role = UserRole.Instructor };
        var proStudent = new User
        {
            FullName = "Pro Student",
            Email = "pro@totc.ge",
            PasswordHash = "x",
            Role = UserRole.Student,
            IsSubscribed = true,
            SubscriptionPlan = "Pro",
            SubscriptionExpiresAt = DateTime.UtcNow.AddMonths(1)
        };
        var category = new Category { Name = "Development", Slug = "development" };
        context.Users.AddRange(instructor, proStudent);
        context.Categories.Add(category);

        var course1 = new Course
        {
            Title = "Existing Course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            Price = 199m,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        var course2 = new Course
        {
            Title = "Brand New Course Added Later",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            Price = 249m,
            IsPublished = true,
            ApprovalStatus = "Approved"
        };
        context.Courses.AddRange(course1, course2);
        await context.SaveChangesAsync();

        var enrollmentService = new EnrollmentService(context);

        // User starts only course1
        await enrollmentService.EnrollUserAsync(proStudent.Id, course1.Id);
        var myCourses = await enrollmentService.GetUserCoursesAsync(proStudent.Id);

        myCourses.Should().ContainSingle(c => c.CourseId == course1.Id);
        myCourses.Should().NotContain(c => c.CourseId == course2.Id);
    }

    [Fact]
    public async Task CourseService_GetCoursesAsync_SupportsRatingDurationPopularAndPriceFilters()
    {
        await using var context = CreateDbContext();
        var instructor = new User { FullName = "Instructor", Email = "inst@totc.ge", PasswordHash = "x", Role = UserRole.Instructor };
        var student = new User { FullName = "Student", Email = "stud@totc.ge", PasswordHash = "x", Role = UserRole.Student };
        var dev = new Category { Name = "Development", Slug = "development" };
        context.Users.AddRange(instructor, student);
        context.Categories.Add(dev);

        var shortPopularFree = new Course
        {
            Title = "Short Popular Intro",
            CategoryId = dev.Id,
            InstructorId = instructor.Id,
            Price = 0m,
            Level = CourseLevel.Beginner,
            IsPublished = true,
            ApprovalStatus = "Approved",
            IsPopular = true
        };
        shortPopularFree.Sections.Add(new Section
        {
            Title = "S1",
            OrderIndex = 1,
            Lessons = new List<Lesson> { new() { Title = "L1", DurationMinutes = 90, OrderIndex = 1 } }
        });

        var longMidLowRated = new Course
        {
            Title = "Long Advanced Bootcamp",
            CategoryId = dev.Id,
            InstructorId = instructor.Id,
            Price = 450m,
            Level = CourseLevel.Advanced,
            IsPublished = true,
            ApprovalStatus = "Approved",
            IsPopular = false
        };
        longMidLowRated.Sections.Add(new Section
        {
            Title = "S1",
            OrderIndex = 1,
            Lessons = new List<Lesson> { new() { Title = "L1", DurationMinutes = 1500, OrderIndex = 1 } }
        });
        longMidLowRated.Reviews.Add(new Review { UserId = student.Id, Rating = 3, Comment = "Ok" });

        context.Courses.AddRange(shortPopularFree, longMidLowRated);
        await context.SaveChangesAsync();

        var courseService = new CourseService(context);

        var popularOnly = await courseService.GetCoursesAsync(new CourseFilterParams { PopularOnly = true });
        popularOnly.Items.Should().ContainSingle(c => c.Id == shortPopularFree.Id);

        var shortDuration = await courseService.GetCoursesAsync(new CourseFilterParams { Duration = "short" });
        shortDuration.Items.Should().ContainSingle(c => c.Id == shortPopularFree.Id);

        var longDuration = await courseService.GetCoursesAsync(new CourseFilterParams { Duration = "long" });
        longDuration.Items.Should().ContainSingle(c => c.Id == longMidLowRated.Id);

        var highRating = await courseService.GetCoursesAsync(new CourseFilterParams { MinRating = 4.5 });
        highRating.Items.Should().ContainSingle(c => c.Id == shortPopularFree.Id);

        var freeOnly = await courseService.GetCoursesAsync(new CourseFilterParams { MaxPrice = 0m });
        freeOnly.Items.Should().ContainSingle(c => c.Id == shortPopularFree.Id);
    }
}
