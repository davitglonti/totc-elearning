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
using Xunit;

namespace Elearning.UnitTests;

public class AuthServiceTests
{
    private readonly ElearningDbContext _context;
    private readonly Mock<ITokenService> _tokenServiceMock;
    private readonly IConfiguration _config;
    private readonly AuthService _authService;

    public AuthServiceTests()
    {
        var options = new DbContextOptionsBuilder<ElearningDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;

        _context = new ElearningDbContext(options);
        _tokenServiceMock = new Mock<ITokenService>();
        _tokenServiceMock.Setup(t => t.GenerateToken(It.IsAny<User>())).Returns("mock_jwt_token_xyz");

        _config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>())
            .Build();

        _authService = new AuthService(_context, _tokenServiceMock.Object, _config);
    }

    [Fact]
    public async Task RegisterAsync_ValidStudentDto_CreatesUnverifiedUserAndRequiresVerification()
    {
        // Arrange
        var dto = new RegisterDto
        {
            FullName = "Alice Johnson",
            Email = "alice@example.com",
            Password = "SecurePassword123!",
            Role = UserRole.Student
        };

        // Act
        var result = await _authService.RegisterAsync(dto);

        // Assert
        result.Should().NotBeNull();
        result.RequiresEmailVerification.Should().BeTrue();
        result.Token.Should().BeEmpty();
        result.User.Email.Should().Be("alice@example.com");
        result.User.FullName.Should().Be("Alice Johnson");

        var dbUser = await _context.Users.FirstOrDefaultAsync(u => u.Email == "alice@example.com");
        dbUser.Should().NotBeNull();
        dbUser!.IsEmailVerified.Should().BeFalse();
        dbUser.EmailVerificationTokenHash.Should().NotBeNullOrWhiteSpace();
        BCrypt.Net.BCrypt.Verify("SecurePassword123!", dbUser.PasswordHash).Should().BeTrue();

        // Unverified login must be blocked until verification link is clicked
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            _authService.LoginAsync(new LoginDto { Email = "alice@example.com", Password = "SecurePassword123!" }));
    }

    [Fact]
    public async Task VerifyEmailAsync_ValidToken_ActivatesUser_AndIssuesJwt()
    {
        var emailMock = new Mock<IEmailService>();
        string? capturedToken = null;
        emailMock
            .Setup(e => e.SendEmailVerificationAsync("bob@example.com", It.IsAny<string>(), "Bob Smith"))
            .Callback<string, string, string>((_, tok, _) => capturedToken = tok)
            .Returns(Task.CompletedTask);

        var authWithMail = new AuthService(
            _context,
            _tokenServiceMock.Object,
            _config,
            emailMock.Object,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<AuthService>.Instance);

        await authWithMail.RegisterAsync(new RegisterDto
        {
            FullName = "Bob Smith",
            Email = "bob@example.com",
            Password = "SecurePassword123!",
            Role = UserRole.Student
        });

        capturedToken.Should().NotBeNullOrWhiteSpace();

        var verified = await authWithMail.VerifyEmailAsync(new VerifyEmailDto { Token = capturedToken! });
        verified.RequiresEmailVerification.Should().BeFalse();
        verified.Token.Should().Be("mock_jwt_token_xyz");

        var dbUser = await _context.Users.FirstAsync(u => u.Email == "bob@example.com");
        dbUser.IsEmailVerified.Should().BeTrue();
        dbUser.EmailVerificationTokenHash.Should().BeNull();

        // One-time token cannot be reused
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            authWithMail.VerifyEmailAsync(new VerifyEmailDto { Token = capturedToken! }));

        // Login now succeeds
        var login = await authWithMail.LoginAsync(new LoginDto { Email = "bob@example.com", Password = "SecurePassword123!" });
        login.Token.Should().Be("mock_jwt_token_xyz");
    }

    [Fact]
    public async Task RegisterAsync_DirectAdminRegistration_ThrowsInvalidOperationException()
    {
        // Arrange
        var dto = new RegisterDto
        {
            FullName = "Attacker Admin",
            Email = "hacker@example.com",
            Password = "Password123!",
            Role = UserRole.Admin // Forbidden for self-registration
        };

        // Act
        var act = async () => await _authService.RegisterAsync(dto);

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*Administrator is strictly prohibited*");
    }

    [Fact]
    public async Task RegisterAsync_DirectInstructorRegistration_ThrowsInvalidOperationException()
    {
        // Arrange
        var dto = new RegisterDto
        {
            FullName = "Attempted Instructor",
            Email = "newinst@example.com",
            Password = "Password123!",
            Role = UserRole.Instructor // Forbidden for public self-registration
        };

        // Act
        var act = async () => await _authService.RegisterAsync(dto);

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*Instructor is strictly prohibited*");
    }

    [Fact]
    public async Task RegisterAsync_PublicRegistration_AlwaysEnforcesStudentRole()
    {
        // Arrange
        var dto = new RegisterDto
        {
            FullName = "Standard Student",
            Email = "student101@example.com",
            Password = "SecurePassword123!",
            Role = UserRole.Student,
            Headline = "Attempted Headline",
            Bio = "Attempted Bio"
        };

        // Act
        var result = await _authService.RegisterAsync(dto);

        // Assert
        result.Should().NotBeNull();
        result.User.Role.Should().Be("Student");

        var userInDb = await _context.Users.FirstOrDefaultAsync(u => u.Email == "student101@example.com");
        userInDb.Should().NotBeNull();
        userInDb!.Role.Should().Be(UserRole.Student);
        userInDb.Headline.Should().BeNull();
        userInDb.Bio.Should().BeNull();
    }

    [Fact]
    public async Task RegisterAsync_DuplicateEmail_ThrowsInvalidOperationException()
    {
        // Arrange
        _context.Users.Add(new User
        {
            Email = "duplicate@example.com",
            FullName = "Existing User",
            PasswordHash = "hashed",
            Role = UserRole.Student
        });
        await _context.SaveChangesAsync();

        var dto = new RegisterDto
        {
            FullName = "New User",
            Email = "duplicate@example.com",
            Password = "Password123!",
            Role = UserRole.Student
        };

        // Act
        var act = async () => await _authService.RegisterAsync(dto);

        // Assert
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*already exists*");
    }

    [Fact]
    public async Task LoginAsync_ValidCredentials_ReturnsTokenAndUserProfile()
    {
        // Arrange
        var password = "CorrectPassword123!";
        var user = new User
        {
            Email = "loginuser@example.com",
            FullName = "Login Tester",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
            Role = UserRole.Student
        };
        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        var dto = new LoginDto
        {
            Email = "loginuser@example.com",
            Password = password
        };

        // Act
        var result = await _authService.LoginAsync(dto);

        // Assert
        result.Should().NotBeNull();
        result.Token.Should().Be("mock_jwt_token_xyz");
        result.User.Email.Should().Be("loginuser@example.com");
    }

    [Fact]
    public async Task LoginAsync_InvalidPassword_ThrowsUnauthorizedAccessException()
    {
        // Arrange
        var user = new User
        {
            Email = "student2@example.com",
            FullName = "Student Two",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("RealPassword123!"),
            Role = UserRole.Student
        };
        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        var dto = new LoginDto
        {
            Email = "student2@example.com",
            Password = "WrongPassword!"
        };

        // Act
        var act = async () => await _authService.LoginAsync(dto);

        // Assert
        await act.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*Invalid email*password*");
    }

    [Fact]
    public async Task RegisterAsync_WhenEmailVerificationDisabled_IssuesTokenAndAllowsImmediateLogin()
    {
        var noVerifyConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Secret"] = "super_secret_test_key_with_at_least_32_characters!!",
                ["Auth:RequireEmailVerification"] = "false"
            })
            .Build();

        var authNoVerify = new AuthService(_context, _tokenServiceMock.Object, noVerifyConfig);

        var reg = await authNoVerify.RegisterAsync(new RegisterDto
        {
            FullName = "Instant Student",
            Email = "instant@example.com",
            Password = "SecurePassword123!",
            Role = UserRole.Student
        });

        reg.RequiresEmailVerification.Should().BeFalse();
        reg.Token.Should().Be("mock_jwt_token_xyz");

        var dbUser = await _context.Users.FirstAsync(u => u.Email == "instant@example.com");
        dbUser.IsEmailVerified.Should().BeTrue();
        dbUser.EmailVerificationTokenHash.Should().BeNull();

        var login = await authNoVerify.LoginAsync(new LoginDto
        {
            Email = "instant@example.com",
            Password = "SecurePassword123!"
        });
        login.Token.Should().Be("mock_jwt_token_xyz");
    }

    [Fact]
    public async Task RegisterAsync_WhenVerificationEmailFails_RollsBackUserAndThrows()
    {
        var failingEmail = new Mock<IEmailService>();
        failingEmail
            .Setup(e => e.SendEmailVerificationAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()))
            .ThrowsAsync(new InvalidOperationException("Upstream email error"));

        var authWithFailingMail = new AuthService(
            _context,
            _tokenServiceMock.Object,
            _config,
            failingEmail.Object,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<AuthService>.Instance);

        var dto = new RegisterDto
        {
            FullName = "Retry User",
            Email = "retry@example.com",
            Password = "SecurePassword123!",
            Role = UserRole.Student
        };

        await Assert.ThrowsAsync<InvalidOperationException>(() => authWithFailingMail.RegisterAsync(dto));

        var dbUser = await _context.Users.FirstOrDefaultAsync(u => u.Email == "retry@example.com");
        dbUser.Should().BeNull();
    }
}
