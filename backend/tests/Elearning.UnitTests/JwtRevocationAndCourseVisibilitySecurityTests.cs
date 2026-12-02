using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Elearning.Infrastructure.Security;
using Elearning.Infrastructure.Services;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Moq;
using Xunit;

namespace Elearning.UnitTests;

public class JwtRevocationAndCourseVisibilitySecurityTests
{
    private const string TestJwtSecret = "totc_test_jwt_secret_minimum_64_characters_long_1234567890abcdef";

    private static ElearningDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase($"SecAudit_{Guid.NewGuid():N}")
            .Options;
        return new ElearningDbContext(options);
    }

    private static IConfiguration CreateJwtConfig() =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Secret"] = TestJwtSecret,
                ["Jwt:Issuer"] = "TOTC-LMS",
                ["Jwt:Audience"] = "TOTC-Students",
                ["Jwt:ExpiresInDays"] = "7"
            })
            .Build();

    private static ClaimsPrincipal ReadPrincipalFromJwt(string jwt)
    {
        var handler = new JwtSecurityTokenHandler();
        var parsed = handler.ReadJwtToken(jwt);
        return new ClaimsPrincipal(new ClaimsIdentity(parsed.Claims, "Bearer"));
    }

    private static string? FindRepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null)
        {
            if (File.Exists(Path.Combine(dir.FullName, "nginx.conf")))
            {
                return dir.FullName;
            }
            dir = dir.Parent;
        }
        return null;
    }

    // ==================== JWT TokenVersion Revocation Tests ====================

    [Fact]
    public async Task ResetPasswordAsync_IncrementsTokenVersionAndInvalidatesPriorJwt()
    {
        await using var db = CreateDbContext();
        var config = CreateJwtConfig();
        var tokenService = new TokenService(config);
        var authService = new AuthService(db, tokenService, config);

        var rawResetToken = "reset_token_secret_value_123";
        var resetHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawResetToken))).ToLowerInvariant();

        var user = new User
        {
            FullName = "Student User",
            Email = "reset_revocation@totc.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("OldPass123!"),
            Role = UserRole.Student,
            TokenVersion = 1,
            PasswordResetTokenHash = resetHash,
            PasswordResetTokenExpiresAt = DateTime.UtcNow.AddMinutes(15)
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var oldJwt = tokenService.GenerateToken(user);
        var oldPrincipal = ReadPrincipalFromJwt(oldJwt);
        (await JwtTokenValidationHelper.ValidateTokenAsync(oldPrincipal, db)).IsValid.Should().BeTrue();

        await authService.ResetPasswordAsync(new ResetPasswordDto
        {
            Token = rawResetToken,
            NewPassword = "NewStrongPassword!99"
        });

        var refreshedUser = await db.Users.FindAsync(user.Id);
        refreshedUser!.TokenVersion.Should().Be(2);

        // Old token must fail validation immediately
        var oldCheck = await JwtTokenValidationHelper.ValidateTokenAsync(oldPrincipal, db);
        oldCheck.IsValid.Should().BeFalse();

        // Newly generated token with TokenVersion = 2 succeeds
        var newJwt = tokenService.GenerateToken(refreshedUser);
        var newCheck = await JwtTokenValidationHelper.ValidateTokenAsync(ReadPrincipalFromJwt(newJwt), db);
        newCheck.IsValid.Should().BeTrue();
    }

    [Fact]
    public async Task UpdateProfileAsync_PasswordChange_IncrementsTokenVersionReturnsNewTokenAndRevokesOldJwt()
    {
        await using var db = CreateDbContext();
        var config = CreateJwtConfig();
        var tokenService = new TokenService(config);
        var authService = new AuthService(db, tokenService, config);

        var user = new User
        {
            FullName = "Profile User",
            Email = "profile_revocation@totc.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("OldPass123!"),
            Role = UserRole.Student,
            TokenVersion = 1
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var oldJwt = tokenService.GenerateToken(user);
        var oldPrincipal = ReadPrincipalFromJwt(oldJwt);

        var updated = await authService.UpdateProfileAsync(user.Id, new UpdateProfileDto
        {
            FullName = "Profile User Updated",
            CurrentPassword = "OldPass123!",
            NewPassword = "NewStrongPassword!2026"
        });

        updated.NewToken.Should().NotBeNullOrWhiteSpace();
        (await db.Users.FindAsync(user.Id))!.TokenVersion.Should().Be(2);

        // Old JWT invalidated; new JWT returned by UpdateProfileAsync is valid
        (await JwtTokenValidationHelper.ValidateTokenAsync(oldPrincipal, db)).IsValid.Should().BeFalse();
        (await JwtTokenValidationHelper.ValidateTokenAsync(ReadPrincipalFromJwt(updated.NewToken!), db)).IsValid.Should().BeTrue();
    }

    [Fact]
    public async Task UpdateUserRoleAsync_IncrementsTokenVersionAndRevokesStaleRoleJwt()
    {
        await using var db = CreateDbContext();
        var config = CreateJwtConfig();
        var tokenService = new TokenService(config);
        var adminService = new AdminService(db);

        var user = new User
        {
            FullName = "Promoted Instructor",
            Email = "role_revocation@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Instructor,
            TokenVersion = 1
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var oldJwt = tokenService.GenerateToken(user);
        var oldPrincipal = ReadPrincipalFromJwt(oldJwt);

        await adminService.UpdateUserRoleAsync(user.Id, "Student");

        (await db.Users.FindAsync(user.Id))!.TokenVersion.Should().Be(2);
        var oldCheck = await JwtTokenValidationHelper.ValidateTokenAsync(oldPrincipal, db);
        oldCheck.IsValid.Should().BeFalse();
    }

    [Fact]
    public async Task ValidateTokenAsync_MissingTokenVersionClaim_IsRejected()
    {
        await using var db = CreateDbContext();
        var user = new User
        {
            FullName = "Legacy Claim User",
            Email = "legacy@totc.com",
            PasswordHash = "hash",
            Role = UserRole.Student,
            TokenVersion = 1
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var principalWithoutVersion = new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Role, "Student")
        }, "Bearer"));

        var result = await JwtTokenValidationHelper.ValidateTokenAsync(principalWithoutVersion, db);
        result.IsValid.Should().BeFalse();
        result.FailureReason.Should().Contain("token version");
    }

    // ==================== Unpublished & Unapproved Course Isolation Tests ====================

    [Theory]
    [InlineData(false, "Approved")]
    [InlineData(true, "PendingApproval")]
    [InlineData(false, "PendingApproval")]
    [InlineData(false, "Rejected")]
    [InlineData(true, "Rejected")]
    public async Task VideoService_UnpublishedOrUnapprovedCourse_BlocksFreePreviewAndEnrolledStudent_AllowsAuthorAndAdmin(
        bool isPublished,
        string approvalStatus)
    {
        await using var db = CreateDbContext();
        var instructor = new User { Id = Guid.NewGuid(), FullName = "Author", Email = "vid_author@totc.com", Role = UserRole.Instructor };
        var admin = new User { Id = Guid.NewGuid(), FullName = "Admin", Email = "vid_admin@totc.com", Role = UserRole.Admin };
        var student = new User { Id = Guid.NewGuid(), FullName = "Student", Email = "vid_student@totc.com", Role = UserRole.Student };
        var subscriber = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Pro",
            Email = "vid_pro@totc.com",
            Role = UserRole.Student,
            IsSubscribed = true,
            SubscriptionExpiresAt = DateTime.UtcNow.AddDays(30)
        };

        var course = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Unapproved Course",
            InstructorId = instructor.Id,
            IsPublished = isPublished,
            ApprovalStatus = approvalStatus
        };
        var section = new Section { Id = Guid.NewGuid(), Course = course, Title = "S1", OrderIndex = 1 };
        var previewLesson = new Lesson
        {
            Id = Guid.NewGuid(),
            Section = section,
            Title = "Draft Preview",
            VideoUrl = "draft-video-guid",
            IsFreePreview = true
        };

        db.Users.AddRange(instructor, admin, student, subscriber);
        db.Courses.Add(course);
        db.Sections.Add(section);
        db.Lessons.Add(previewLesson);
        db.Enrollments.Add(new Enrollment { UserId = student.Id, CourseId = course.Id, EnrolledAt = DateTime.UtcNow });
        await db.SaveChangesAsync();

        var bunnyMock = new Mock<IBunnyStreamService>();
        bunnyMock.Setup(b => b.GenerateSignedPlayback(It.IsAny<string>(), It.IsAny<int>()))
            .Returns((string vid, int ttl) => new SignedVideoPlaybackDto { VideoId = vid, Token = "ok", TtlSeconds = ttl });

        var videoService = new VideoService(db, bunnyMock.Object);

        // Non-author students & Pro subscribers must be blocked even on IsFreePreview lessons
        await FluentActions.Invoking(() => videoService.GetAuthorizedPlaybackAsync(student.Id, "draft-video-guid"))
            .Should().ThrowAsync<KeyNotFoundException>();
        await FluentActions.Invoking(() => videoService.GetAuthorizedPlaybackAsync(subscriber.Id, "draft-video-guid"))
            .Should().ThrowAsync<KeyNotFoundException>();

        // Author instructor & Admin retain legitimate preview/moderation playback access
        (await videoService.GetAuthorizedPlaybackAsync(instructor.Id, "draft-video-guid")).VideoId.Should().Be("draft-video-guid");
        (await videoService.GetAuthorizedPlaybackAsync(admin.Id, "draft-video-guid")).VideoId.Should().Be("draft-video-guid");
    }

    [Fact]
    public async Task GetInstructorPublicProfileAsync_ExcludesUnpublishedPendingAndRejectedCourses()
    {
        await using var db = CreateDbContext();
        var config = CreateJwtConfig();
        var tokenService = new TokenService(config);
        var authService = new AuthService(db, tokenService, config);

        var category = new Category { Id = Guid.NewGuid(), Name = "Cloud", Slug = "cloud" };
        var instructor = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Visible Instructor",
            Email = "vis_inst@totc.com",
            Role = UserRole.Instructor
        };

        var approvedCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Public Approved Course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = true,
            ApprovalStatus = "Approved",
            Price = 50m
        };
        var draftCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Secret Draft Course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = false,
            ApprovalStatus = "Approved",
            Price = 100m
        };
        var pendingCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Secret Pending Course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = false,
            ApprovalStatus = "PendingApproval",
            Price = 100m
        };
        var rejectedCourse = new Course
        {
            Id = Guid.NewGuid(),
            Title = "Secret Rejected Course",
            CategoryId = category.Id,
            InstructorId = instructor.Id,
            IsPublished = true,
            ApprovalStatus = "Rejected",
            Price = 100m
        };

        db.Categories.Add(category);
        db.Users.Add(instructor);
        db.Courses.AddRange(approvedCourse, draftCourse, pendingCourse, rejectedCourse);
        await db.SaveChangesAsync();

        var profile = await authService.GetInstructorPublicProfileAsync(instructor.Id.ToString());

        profile.CoursesCount.Should().Be(1);
        profile.AuthoredCourses.Should().ContainSingle(c => c.Id == approvedCourse.Id);
        profile.AuthoredCourses.Should().NotContain(c =>
            c.Id == draftCourse.Id || c.Id == pendingCourse.Id || c.Id == rejectedCourse.Id);
    }

    // ==================== Nginx & Frontend Static Hardening Checks ====================

    [Fact]
    public void NginxAndFrontendConfigs_AreProperlyHardened()
    {
        var root = FindRepoRoot();
        root.Should().NotBeNull();

        var nginx = File.ReadAllText(Path.Combine(root!, "nginx.conf"));
        nginx.Should().Contain("location ^~ /uploads/");
        nginx.IndexOf("location ^~ /uploads/", StringComparison.Ordinal)
            .Should().BeLessThan(nginx.IndexOf("location ~* \\.(js|css", StringComparison.Ordinal));
        nginx.Should().Contain("include /etc/nginx/snippets/security-headers.conf;");
        nginx.Should().Contain("location = /api/instructor/media/upload-bunny");

        // General /api/ block must not allow 2048M uploads
        var apiBlockStart = nginx.IndexOf("location ^~ /api/ {", StringComparison.Ordinal);
        if (apiBlockStart < 0) apiBlockStart = nginx.IndexOf("location /api/ {", StringComparison.Ordinal);
        apiBlockStart.Should().BeGreaterThanOrEqualTo(0);
        var uploadsBlockStart = nginx.IndexOf("location ^~ /uploads/", StringComparison.Ordinal);
        var apiBlock = nginx.Substring(apiBlockStart, uploadsBlockStart - apiBlockStart);
        apiBlock.Should().NotContain("2048M");

        // Frontend source files must contain zero hardcoded localhost:5000 URLs
        var srcDir = Path.Combine(root, "src");
        var srcFiles = Directory.GetFiles(srcDir, "*.*", SearchOption.AllDirectories)
            .Where(f => f.EndsWith(".js", StringComparison.OrdinalIgnoreCase) || f.EndsWith(".jsx", StringComparison.OrdinalIgnoreCase));

        foreach (var file in srcFiles)
        {
            var content = File.ReadAllText(file);
            content.Should().NotContain("localhost:5000", $"hardcoded backend URL should not exist in {Path.GetFileName(file)}");
        }
    }
}
