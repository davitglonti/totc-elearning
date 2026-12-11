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

public class AdminInstructorTests
{
    private ElearningDbContext CreateInMemoryDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: $"AdminInstructorDb_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    [Fact]
    public async Task CreateInstructorAsync_ValidDto_CreatesInstructorWithRoleInstructor()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var adminService = new AdminService(context);

        var dto = new CreateInstructorDto
        {
            FullName = "Dr. Alan Turing",
            Email = "alan.turing@totc.com",
            Password = "SecurePassword123!",
            Headline = "Distinguished Computer Scientist & Cryptanalyst",
            Bio = "Pioneer in artificial intelligence and modern computing.",
            AvatarUrl = "https://images.unsplash.com/photo-custom"
        };

        // Act
        var result = await adminService.CreateInstructorAsync(dto);

        // Assert
        result.Should().NotBeNull();
        result.FullName.Should().Be("Dr. Alan Turing");
        result.Email.Should().Be("alan.turing@totc.com");
        result.Role.Should().Be("Instructor");
        result.AvatarUrl.Should().Be("https://images.unsplash.com/photo-custom");

        var userInDb = await context.Users.FirstOrDefaultAsync(u => u.Email == "alan.turing@totc.com");
        userInDb.Should().NotBeNull();
        userInDb!.Role.Should().Be(UserRole.Instructor);
        userInDb.Headline.Should().Be("Distinguished Computer Scientist & Cryptanalyst");
        userInDb.Bio.Should().Be("Pioneer in artificial intelligence and modern computing.");
        BCrypt.Net.BCrypt.Verify("SecurePassword123!", userInDb.PasswordHash).Should().BeTrue();
    }

    [Fact]
    public async Task CreateInstructorAsync_DefaultAvatarAndDefaults_AppliedWhenOmitted()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var adminService = new AdminService(context);

        var dto = new CreateInstructorDto
        {
            FullName = "Grace Hopper",
            Email = "grace.hopper@totc.com",
            Password = "CompilerMaster123!"
        };

        // Act
        var result = await adminService.CreateInstructorAsync(dto);

        // Assert
        result.Should().NotBeNull();
        result.Role.Should().Be("Instructor");
        result.AvatarUrl.Should().NotBeNullOrWhiteSpace();

        var userInDb = await context.Users.FirstOrDefaultAsync(u => u.Email == "grace.hopper@totc.com");
        userInDb.Should().NotBeNull();
        userInDb!.Headline.Should().Be("EdTech Instructor");
        userInDb.Bio.Should().Be("Expert instructor at UnarAi.");
    }

    [Fact]
    public async Task CreateInstructorAsync_DuplicateEmail_ThrowsInvalidOperationException()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        context.Users.Add(new User
        {
            FullName = "Existing Instructor",
            Email = "duplicate@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Instructor
        });
        await context.SaveChangesAsync();

        var adminService = new AdminService(context);
        var dto = new CreateInstructorDto
        {
            FullName = "New Instructor",
            Email = "duplicate@totc.com",
            Password = "Password123!"
        };

        // Act
        var act = async () => await adminService.CreateInstructorAsync(dto);

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*already exists*");
    }

    [Theory]
    [InlineData("", "test@totc.com", "Password123!", "Full name is required.")]
    [InlineData("   ", "test@totc.com", "Password123!", "Full name is required.")]
    [InlineData("John Doe", "", "Password123!", "Email is required.")]
    [InlineData("John Doe", "   ", "Password123!", "Email is required.")]
    [InlineData("John Doe", "test@totc.com", "", "Password must be at least 6 characters long.")]
    [InlineData("John Doe", "test@totc.com", "12345", "Password must be at least 6 characters long.")]
    public async Task CreateInstructorAsync_InvalidInputs_ThrowsArgumentException(string name, string email, string password, string expectedMsg)
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var adminService = new AdminService(context);
        var dto = new CreateInstructorDto
        {
            FullName = name,
            Email = email,
            Password = password
        };

        // Act
        var act = async () => await adminService.CreateInstructorAsync(dto);

        // Assert
        await act.Should().ThrowAsync<ArgumentException>()
            .WithMessage($"*{expectedMsg}*");
    }

    [Fact]
    public async Task UpdateUserRoleAsync_WhenTargetingSelf_ThrowsInvalidOperationExceptionAndPreservesRole()
    {
        using var context = CreateInMemoryDbContext();
        var admin = new User
        {
            FullName = "Root Admin",
            Email = "root.admin@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Admin,
            TokenVersion = 1
        };
        context.Users.Add(admin);
        await context.SaveChangesAsync();

        var adminService = new AdminService(context);

        var act = async () => await adminService.UpdateUserRoleAsync(admin.Id, "Student", admin.Id);
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*cannot change your own*");

        var unchanged = await context.Users.FindAsync(admin.Id);
        unchanged!.Role.Should().Be(UserRole.Admin);
        unchanged.TokenVersion.Should().Be(1);
    }

    [Fact]
    public async Task AdminService_CertificatesReviewsAndBroadcast_WorkEndToEnd()
    {
        using var context = CreateInMemoryDbContext();
        var student = new User { FullName = "Test Student", Email = "s@unarai.ge", PasswordHash = "h", Role = UserRole.Student };
        var instructor = new User { FullName = "Test Instructor", Email = "i@unarai.ge", PasswordHash = "h", Role = UserRole.Instructor };
        var course = new Course { Title = "AI Mastery", InstructorId = instructor.Id, Instructor = instructor, Price = 100 };
        var cert = new Certificate
        {
            UserId = student.Id,
            User = student,
            CourseId = course.Id,
            Course = course,
            CertificateNumber = "UNARAI-2026-ADM1",
            VerificationHash = "hash123",
            IssuedAt = DateTime.UtcNow
        };
        var review = new Review
        {
            UserId = student.Id,
            User = student,
            CourseId = course.Id,
            Course = course,
            Rating = 1,
            Comment = "Spam comment here"
        };

        context.Users.AddRange(student, instructor);
        context.Courses.Add(course);
        context.Certificates.Add(cert);
        context.Reviews.Add(review);
        await context.SaveChangesAsync();

        var emailMock = new Mock<IEmailService>();
        var adminService = new AdminService(context, emailService: emailMock.Object);

        // 1. Certificates lookup & revoke
        var certs = await adminService.GetCertificatesAsync("ADM1");
        certs.Should().HaveCount(1);
        await adminService.RevokeCertificateAsync(cert.Id);
        (await adminService.GetCertificatesAsync()).Should().BeEmpty();

        // 2. Reviews lookup & delete
        var reviews = await adminService.GetReviewsAsync("Spam");
        reviews.Should().HaveCount(1);
        await adminService.DeleteReviewAsync(review.Id);
        (await adminService.GetReviewsAsync()).Should().BeEmpty();

        // 3. 1-Click Broadcast to Students (Both In-App & Email)
        var broadcastResult = await adminService.SendBroadcastAsync(new AdminBroadcastRequestDto
        {
            Audience = "Students",
            Channel = "Both",
            Title = "მნიშვნელოვანი განახლება",
            Message = "დაემატა ახალი კურსები.",
            TargetPage = "courses"
        });

        broadcastResult.TargetUsers.Should().Be(1);
        broadcastResult.NotificationsSent.Should().Be(1);
        broadcastResult.EmailsSent.Should().Be(1);
        emailMock.Verify(e => e.SendBroadcastEmailAsync("s@unarai.ge", "Test Student", "მნიშვნელოვანი განახლება", "დაემატა ახალი კურსები."), Times.Once);

        var notifications = await context.Notifications.Where(n => n.UserId == student.Id).ToListAsync();
        notifications.Should().HaveCount(1);
        notifications[0].Type.Should().Be(NotificationType.Announcement);
    }
}
