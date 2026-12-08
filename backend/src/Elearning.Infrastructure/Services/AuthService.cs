using System.Security.Cryptography;
using System.Text;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Google.Apis.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements user registration, login, Google authentication, profile services, and password recovery.
/// </summary>
public class AuthService : IAuthService
{
    private readonly ElearningDbContext _context;
    private readonly ITokenService _tokenService;
    private readonly IConfiguration _configuration;
    private readonly IEmailService _emailService;
    private readonly ILogger<AuthService> _logger;
    private readonly IHostEnvironment? _hostEnvironment;
    private readonly IDeviceSecurityService _deviceSecurityService;

    public AuthService(
        ElearningDbContext context,
        ITokenService tokenService,
        IConfiguration configuration,
        IEmailService emailService,
        ILogger<AuthService> logger,
        IHostEnvironment? hostEnvironment = null,
        IDeviceSecurityService? deviceSecurityService = null)
    {
        _context = context;
        _tokenService = tokenService;
        _configuration = configuration;
        _emailService = emailService;
        _logger = logger;
        _hostEnvironment = hostEnvironment;
        _deviceSecurityService = deviceSecurityService ?? new DeviceSecurityService(context);
    }

    /// <summary>
    /// Constructor overload ensuring backwards compatibility with existing unit test suites.
    /// </summary>
    public AuthService(ElearningDbContext context, ITokenService tokenService, IConfiguration configuration)
        : this(context, tokenService, configuration, new NullEmailService(), NullLogger<AuthService>.Instance)
    {
    }

    private bool IsEmailVerificationRequired() =>
        !bool.TryParse(_configuration["Auth:RequireEmailVerification"], out var required) || required;

    private class NullEmailService : IEmailService
    {
        public Task SendPasswordResetEmailAsync(string toEmail, string resetToken, string recipientName) => Task.CompletedTask;
        public Task SendOrganizationInviteEmailAsync(string toEmail, string organizationName, string inviteToken, string roleLabel) => Task.CompletedTask;
        public Task SendEmailVerificationAsync(string toEmail, string verificationToken, string recipientName) => Task.CompletedTask;
    }

    public async Task<AuthResponseDto> RegisterAsync(RegisterDto dto, string? deviceId = null, string? userAgent = null, string? ipAddress = null)
    {
        // Enforce role restriction: Only Student (0) is permitted for public self-registration.
        // Direct registration as Instructor or Administrator is strictly prohibited.
        if (dto.Role == UserRole.Admin || (int)dto.Role > 1 || (int)dto.Role < 0)
        {
            throw new InvalidOperationException("Direct registration as Administrator is strictly prohibited. Administrator accounts can only be provisioned via database seed or by an existing Administrator from the Admin panel.");
        }

        if (dto.Role == UserRole.Instructor)
        {
            throw new InvalidOperationException("Direct registration as Instructor is strictly prohibited. Instructor accounts can only be provisioned by an Administrator from the Admin panel.");
        }

        var existing = await _context.Users.AnyAsync(u => u.Email.ToLower() == dto.Email.ToLower());
        if (existing)
        {
            throw new InvalidOperationException("A user with this email address already exists.");
        }

        User? referrer = null;
        string? normalizedRefCode = null;
        if (!string.IsNullOrWhiteSpace(dto.ReferralCode))
        {
            normalizedRefCode = dto.ReferralCode.Trim().ToUpperInvariant();
            referrer = await FindReferrerByCodeAsync(normalizedRefCode);
            if (referrer == null)
            {
                throw new InvalidOperationException("მითითებული რეფერალური კოდი არასწორია ან ვერ მოიძებნა.");
            }
            if (string.Equals(referrer.Email, dto.Email.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("საკუთარი რეფერალური კოდის გამოყენება შეუძლებელია.");
            }
        }

        var defaultAvatar = "/assets/testimonial_avatar.png";
        var requireVerification = IsEmailVerificationRequired();

        string? rawVerificationToken = null;
        string? verificationHash = null;
        if (requireVerification)
        {
            var tokenBytes = new byte[32];
            RandomNumberGenerator.Fill(tokenBytes);
            rawVerificationToken = Convert.ToHexString(tokenBytes).ToLowerInvariant();
            verificationHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawVerificationToken))).ToLowerInvariant();
        }

        var userId = Guid.NewGuid();
        var referralCode = await GenerateUniqueReferralCodeAsync(userId);

        var user = new User
        {
            Id = userId,
            FullName = dto.FullName.Trim(),
            Email = dto.Email.Trim().ToLower(),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            Role = UserRole.Student,
            AvatarUrl = !string.IsNullOrWhiteSpace(dto.AvatarUrl) ? dto.AvatarUrl.Trim() : defaultAvatar,
            Headline = null,
            Bio = null,
            Education = null,
            Experience = null,
            Website = dto.Website?.Trim(),
            ReferralCode = referralCode,
            ReferredByUserId = referrer?.Id,
            ReferredByCode = referrer?.ReferralCode ?? normalizedRefCode,
            IsEmailVerified = !requireVerification,
            EmailVerificationTokenHash = verificationHash,
            EmailVerificationTokenExpiresAt = requireVerification ? DateTime.UtcNow.AddHours(24) : null
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        await _deviceSecurityService.EnsureDeviceAllowedAndBindAsync(user, deviceId, userAgent, ipAddress, "REGISTER");

        if (!requireVerification)
        {
            await LinkPendingOrganizationInvitesAsync(user, dto.InviteToken);
            var immediateToken = _tokenService.GenerateToken(user);
            return new AuthResponseDto
            {
                Token = immediateToken,
                RequiresEmailVerification = false,
                Message = "რეგისტრაცია წარმატებით დასრულდა.",
                User = await MapToProfileAsync(user)
            };
        }

        try
        {
            await _emailService.SendEmailVerificationAsync(user.Email, rawVerificationToken!, user.FullName);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "[AuthService] Failed to dispatch verification email to {Email}", user.Email);
        }

        return new AuthResponseDto
        {
            Token = string.Empty,
            RequiresEmailVerification = true,
            Message = "რეგისტრაცია თითქმის დასრულებულია! გთხოვთ შეამოწმოთ თქვენი ელ-ფოსტა და გაააქტიუროთ ანგარიში.",
            User = await MapToProfileAsync(user)
        };
    }

    public async Task<AuthResponseDto> LoginAsync(LoginDto dto, string? deviceId = null, string? userAgent = null, string? ipAddress = null)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == dto.Email.ToLower());
        if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
        {
            throw new UnauthorizedAccessException("Invalid email address or password.");
        }

        var requireVerification = IsEmailVerificationRequired();
        if (requireVerification && !user.IsEmailVerified)
        {
            throw new UnauthorizedAccessException("გთხოვთ ჯერ დაადასტუროთ თქვენი ელ-ფოსტა. შეამოწმეთ შემოსული წერილები ან მოითხოვეთ ახალი ბმული.");
        }

        await _deviceSecurityService.EnsureDeviceAllowedAndBindAsync(user, deviceId, userAgent, ipAddress, "LOGIN");

        await EnsureUserReferralCodeAsync(user);
        await LinkPendingOrganizationInvitesAsync(user, dto.InviteToken);

        var token = _tokenService.GenerateToken(user);
        return new AuthResponseDto
        {
            Token = token,
            User = await MapToProfileAsync(user)
        };
    }

    public async Task<AuthResponseDto> GoogleAuthAsync(GoogleAuthDto dto, string? deviceId = null, string? userAgent = null, string? ipAddress = null)
    {
        // 1. Enforce that Administrator and Instructor accounts cannot be self-provisioned via Google
        if (dto.Role == UserRole.Admin || (int)dto.Role > 1 || (int)dto.Role < 0)
        {
            throw new InvalidOperationException("Direct registration as Administrator is strictly prohibited.");
        }

        if (dto.Role == UserRole.Instructor)
        {
            throw new InvalidOperationException("Direct registration as Instructor is strictly prohibited. Instructor accounts can only be provisioned by an Administrator.");
        }

        if (string.IsNullOrWhiteSpace(dto.IdToken))
        {
            throw new ArgumentException("Google ID token is required.");
        }

        string verifiedEmail;
        string verifiedFullName;
        string? verifiedAvatar;

        var tokenStr = dto.IdToken.Trim();
        var isDevToken = tokenStr.StartsWith("dev-google-token:", StringComparison.OrdinalIgnoreCase);
        var isDevEnvironment = _hostEnvironment != null
            ? _hostEnvironment.IsDevelopment()
            : string.Equals(
                _configuration["ASPNETCORE_ENVIRONMENT"]
                ?? _configuration["Environment"]
                ?? Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT"),
                "Development",
                StringComparison.OrdinalIgnoreCase);

        if (isDevToken)
        {
            if (!isDevEnvironment)
            {
                throw new UnauthorizedAccessException("Development Google tokens are only permitted in Development environment.");
            }

            // Expected format: dev-google-token:<email>:<name>:<avatarUrl>
            var parts = tokenStr.Split(':', 4);
            if (parts.Length < 2 || string.IsNullOrWhiteSpace(parts[1]) || !parts[1].Contains('@'))
            {
                throw new ArgumentException("Invalid development Google token format. Expected email address.");
            }

            verifiedEmail = parts[1].Trim().ToLowerInvariant();
            verifiedFullName = parts.Length > 2 && !string.IsNullOrWhiteSpace(parts[2]) ? parts[2].Trim() : "Google User";
            verifiedAvatar = parts.Length > 3 && !string.IsNullOrWhiteSpace(parts[3]) 
                ? parts[3].Trim() 
                : "https://lh3.googleusercontent.com/a/default-user=s96-c";
        }
        else
        {
            // 2. Cryptographically validate Google ID Token signature with Google's official public keys
            var expectedClientId = _configuration["Google:ClientId"]?.Trim();
            if (string.IsNullOrWhiteSpace(expectedClientId))
            {
                throw new InvalidOperationException("Google OAuth is not properly configured: 'Google:ClientId' is missing.");
            }

            var settings = new GoogleJsonWebSignature.ValidationSettings
            {
                Audience = new[] { expectedClientId }
            };

            GoogleJsonWebSignature.Payload payload;
            try
            {
                payload = await GoogleJsonWebSignature.ValidateAsync(tokenStr, settings);
            }
            catch (Exception ex)
            {
                throw new UnauthorizedAccessException($"Invalid Google authentication token: {ex.Message}");
            }

            if (payload == null || string.IsNullOrWhiteSpace(payload.Email))
            {
                throw new UnauthorizedAccessException("Google authentication failed: Email address could not be verified from token payload.");
            }

            // Enforce that the user's email is verified by Google to prevent unverified account takeover
            if (!payload.EmailVerified)
            {
                throw new UnauthorizedAccessException("Google authentication failed: The email address is not verified by Google.");
            }

            verifiedEmail = payload.Email.Trim().ToLowerInvariant();
            verifiedFullName = !string.IsNullOrWhiteSpace(payload.Name) 
                ? payload.Name.Trim() 
                : $"{payload.GivenName} {payload.FamilyName}".Trim();
            if (string.IsNullOrWhiteSpace(verifiedFullName)) verifiedFullName = "Google User";

            verifiedAvatar = payload.Picture;
        }

        // 3. Find existing user or register new user
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == verifiedEmail);

        if (user == null)
        {
            // Public registration via Google ALWAYS creates Student accounts
            var defaultAvatar = "/assets/testimonial_avatar.png";

            User? referrer = null;
            string? normalizedRefCode = null;
            if (!string.IsNullOrWhiteSpace(dto.ReferralCode))
            {
                normalizedRefCode = dto.ReferralCode.Trim().ToUpperInvariant();
                referrer = await FindReferrerByCodeAsync(normalizedRefCode);
                if (referrer == null)
                {
                    throw new InvalidOperationException("მითითებული რეფერალური კოდი არასწორია ან ვერ მოიძებნა.");
                }
            }

            var newUserId = Guid.NewGuid();
            var referralCode = await GenerateUniqueReferralCodeAsync(newUserId);

            user = new User
            {
                Id = newUserId,
                FullName = verifiedFullName,
                Email = verifiedEmail,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString("N")),
                Role = UserRole.Student,
                AvatarUrl = !string.IsNullOrWhiteSpace(verifiedAvatar) ? verifiedAvatar : defaultAvatar,
                Headline = null,
                Bio = null,
                Education = null,
                Experience = null,
                ReferralCode = referralCode,
                ReferredByUserId = referrer?.Id,
                ReferredByCode = referrer?.ReferralCode ?? normalizedRefCode,
                IsEmailVerified = true
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();
        }
        else
        {
            // Existing user (Student, Instructor, or Admin) signs in securely; Google confirms email ownership
            var needsUpdate = false;
            if (!user.IsEmailVerified)
            {
                user.IsEmailVerified = true;
                user.EmailVerificationTokenHash = null;
                user.EmailVerificationTokenExpiresAt = null;
                needsUpdate = true;
            }
            if (!string.IsNullOrWhiteSpace(verifiedAvatar) && (string.IsNullOrWhiteSpace(user.AvatarUrl) || user.AvatarUrl == "/assets/testimonial_avatar.png"))
            {
                user.AvatarUrl = verifiedAvatar;
                needsUpdate = true;
            }
            if (needsUpdate)
            {
                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();
            }
        }

        await _deviceSecurityService.EnsureDeviceAllowedAndBindAsync(user, deviceId, userAgent, ipAddress, "GOOGLE_LOGIN");

        await EnsureUserReferralCodeAsync(user);
        await LinkPendingOrganizationInvitesAsync(user, dto.InviteToken);

        var token = _tokenService.GenerateToken(user);
        return new AuthResponseDto
        {
            Token = token,
            User = await MapToProfileAsync(user)
        };
    }

    public async Task<UserProfileDto> GetProfileAsync(Guid userId)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User profile not found.");
        }

        await EnsureUserReferralCodeAsync(user);
        return await MapToProfileAsync(user);
    }

    public async Task<UserProfileDto> UpdateProfileAsync(Guid userId, UpdateProfileDto dto)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User not found.");
        }

        if (!string.IsNullOrWhiteSpace(dto.FullName))
            user.FullName = dto.FullName.Trim();

        if (dto.AvatarUrl != null)
            user.AvatarUrl = string.IsNullOrWhiteSpace(dto.AvatarUrl) ? null : dto.AvatarUrl.Trim();

        if (dto.Headline != null)
            user.Headline = dto.Headline.Trim();

        if (dto.Bio != null)
            user.Bio = dto.Bio.Trim();

        if (dto.Education != null)
            user.Education = dto.Education.Trim();

        if (dto.Experience != null)
            user.Experience = dto.Experience.Trim();

        if (dto.Website != null)
            user.Website = dto.Website.Trim();

        if (dto.WeeklyGoalMinutes.HasValue)
        {
            if (dto.WeeklyGoalMinutes.Value < 30 || dto.WeeklyGoalMinutes.Value > 4200)
            {
                throw new ArgumentOutOfRangeException(nameof(dto.WeeklyGoalMinutes), "კვირის მიზანი უნდა იყოს 0.5-დან 70 საათამდე (30–4200 წუთი).");
            }
            user.WeeklyGoalMinutes = dto.WeeklyGoalMinutes.Value;
        }

        if (dto.TimezoneOffsetMinutes.HasValue)
        {
            if (dto.TimezoneOffsetMinutes.Value < -720 || dto.TimezoneOffsetMinutes.Value > 840)
            {
                throw new ArgumentOutOfRangeException(nameof(dto.TimezoneOffsetMinutes), "დროის სარტყელის მნიშვნელობა არასწორია.");
            }
            user.TimezoneOffsetMinutes = dto.TimezoneOffsetMinutes.Value;
        }

        if (dto.DefaultPlaybackSpeed.HasValue)
        {
            if (dto.DefaultPlaybackSpeed.Value < 0.5 || dto.DefaultPlaybackSpeed.Value > 2.0)
            {
                throw new ArgumentOutOfRangeException(nameof(dto.DefaultPlaybackSpeed), "ვიდეოს სიჩქარე უნდა იყოს 0.5x-დან 2.0x-მდე.");
            }
            user.DefaultPlaybackSpeed = Math.Round(dto.DefaultPlaybackSpeed.Value, 2);
        }

        if (dto.AutoPlayNextLesson.HasValue)
            user.AutoPlayNextLesson = dto.AutoPlayNextLesson.Value;

        if (dto.EmailNotificationsEnabled.HasValue)
            user.EmailNotificationsEnabled = dto.EmailNotificationsEnabled.Value;

        if (dto.WeeklyGoalReminderEnabled.HasValue)
            user.WeeklyGoalReminderEnabled = dto.WeeklyGoalReminderEnabled.Value;

        if (dto.CourseUpdatesEnabled.HasValue)
            user.CourseUpdatesEnabled = dto.CourseUpdatesEnabled.Value;

        var passwordChanged = false;
        if (!string.IsNullOrWhiteSpace(dto.NewPassword))
        {
            if (dto.NewPassword.Length < 6)
            {
                throw new InvalidOperationException("ახალი პაროლი უნდა შედგებოდეს მინიმუმ 6 სიმბოლოსგან.");
            }
            if (string.IsNullOrWhiteSpace(dto.CurrentPassword) || !BCrypt.Net.BCrypt.Verify(dto.CurrentPassword, user.PasswordHash))
            {
                throw new InvalidOperationException("მიმდინარე პაროლი არასწორია.");
            }
            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
            user.TokenVersion++;
            user.UpdatedAt = DateTime.UtcNow;
            passwordChanged = true;
        }

        await _context.SaveChangesAsync();
        var profile = await MapToProfileAsync(user);
        if (passwordChanged)
        {
            profile.NewToken = _tokenService?.GenerateToken(user);
        }
        return profile;
    }

    public async Task<InstructorPublicProfileDto> GetInstructorPublicProfileAsync(string idOrName)
    {
        var cleanTerm = (idOrName ?? string.Empty).Trim().ToLower();
        User? user = null;

        if (Guid.TryParse(idOrName, out var guidId))
        {
            user = await _context.Users
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Category)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Reviews)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Enrollments)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Sections)
                        .ThenInclude(s => s.Lessons)
                .FirstOrDefaultAsync(u => u.Id == guidId && u.Role == UserRole.Instructor);
        }

        if (user == null)
        {
            user = await _context.Users
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Category)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Reviews)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Enrollments)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Sections)
                        .ThenInclude(s => s.Lessons)
                .FirstOrDefaultAsync(u => u.Role == UserRole.Instructor && 
                    (u.FullName.ToLower() == cleanTerm || u.Email.ToLower() == cleanTerm));
        }

        // Fuzzy fallback: e.g. "sophia" or "lina" or "marcus" in full name
        if (user == null && cleanTerm.Length >= 3)
        {
            user = await _context.Users
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Category)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Reviews)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Enrollments)
                .Include(u => u.AuthoredCourses)
                    .ThenInclude(c => c.Sections)
                        .ThenInclude(s => s.Lessons)
                .FirstOrDefaultAsync(u => u.Role == UserRole.Instructor && u.FullName.ToLower().Contains(cleanTerm));
        }

        // Strictly enforce that only Instructors are returned; non-instructors (Students, Admins) throw 404
        if (user == null || user.Role != UserRole.Instructor)
        {
            throw new KeyNotFoundException($"Instructor '{idOrName}' was not found.");
        }

        var authored = user.AuthoredCourses
            .Where(c => !c.IsDeleted
                && c.IsPublished
                && string.Equals(c.ApprovalStatus, "Approved", StringComparison.OrdinalIgnoreCase))
            .ToList();
        var allReviews = authored.SelectMany(c => c.Reviews).ToList();
        var totalStudents = authored.Sum(c => c.Enrollments.Count);
        var avgRating = allReviews.Any() ? Math.Round(allReviews.Average(r => r.Rating), 1) : 4.9;

        var courseDtos = authored.Select(c => new CourseDto
        {
            Id = c.Id,
            Title = c.Title,
            Description = c.Description,
            ThumbnailUrl = c.ThumbnailUrl,
            Price = c.Price,
            Level = c.Level.ToString(),
            CategoryName = c.Category?.Name ?? "General",
            CategoryId = c.CategoryId,
            InstructorName = user.FullName,
            InstructorAvatar = user.AvatarUrl,
            InstructorId = user.Id,
            InstructorEmail = string.Empty, // Do not expose private account email to public course viewers
            AverageRating = c.Reviews.Any() ? Math.Round(c.Reviews.Average(r => r.Rating), 1) : 5.0,
            ReviewsCount = c.Reviews.Count,
            TotalDurationMinutes = c.Sections.SelectMany(s => s.Lessons).Sum(l => l.DurationMinutes),
            StudentsCount = c.Enrollments.Count,
            CreatedAt = c.CreatedAt
        }).ToList();

        return new InstructorPublicProfileDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = null, // Strictly nullify private login email for public unauthenticated callers
            Role = user.Role.ToString(),
            AvatarUrl = user.AvatarUrl ?? "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80",
            Headline = !string.IsNullOrWhiteSpace(user.Headline) 
                ? user.Headline 
                : "Principal EdTech Instructor & Curriculum Specialist",
            Bio = !string.IsNullOrWhiteSpace(user.Bio) 
                ? user.Bio 
                : "Passionate educator with years of industry and academic experience empowering students with hands-on, modern practical knowledge.",
            Education = !string.IsNullOrWhiteSpace(user.Education)
                ? user.Education
                : "M.S. in Computer Science & Applied Information Systems",
            Experience = !string.IsNullOrWhiteSpace(user.Experience)
                ? user.Experience
                : "10+ years leading cross-functional engineering teams, mentoring students, and designing interactive curricula.",
            Website = user.Website,
            CreatedAt = user.CreatedAt,
            CoursesCount = authored.Count,
            StudentsCount = totalStudents,
            AverageRating = avgRating,
            ReviewsCount = allReviews.Count,
            AuthoredCourses = courseDtos
        };
    }

    public async Task ForgotPasswordAsync(ForgotPasswordDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Email))
        {
            return;
        }

        var normalizedEmail = dto.Email.Trim().ToLowerInvariant();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);

        if (user == null)
        {
            // Anti-enumeration: Silent return ensures attackers cannot harvest valid email addresses
            _logger.LogInformation("[AuthService] Password reset requested for non-existent email: {Email}", normalizedEmail);
            return;
        }

        // Generate cryptographically secure 32-byte random token
        var tokenBytes = new byte[32];
        RandomNumberGenerator.Fill(tokenBytes);
        var rawToken = Convert.ToHexString(tokenBytes).ToLowerInvariant();

        // Store SHA-256 hash in database with strict 30-minute UTC expiry
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        user.PasswordResetTokenHash = Convert.ToHexString(hashBytes).ToLowerInvariant();
        user.PasswordResetTokenExpiresAt = DateTime.UtcNow.AddMinutes(30);
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        // Dispatch transactional reset email
        try
        {
            await _emailService.SendPasswordResetEmailAsync(user.Email, rawToken, user.FullName);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "[AuthService] Error occurred while sending password reset email to {Email}", user.Email);
        }
    }

    public async Task ResetPasswordAsync(ResetPasswordDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Token))
        {
            throw new InvalidOperationException("აღდგენის ტოკენი არასწორია ან ვადაგასულია.");
        }

        if (string.IsNullOrWhiteSpace(dto.NewPassword) || dto.NewPassword.Length < 6)
        {
            throw new InvalidOperationException("ახალი პაროლი უნდა შედგებოდეს მინიმუმ 6 სიმბოლოსგან.");
        }

        // Compute SHA-256 hash of incoming raw token
        var tokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(dto.Token.Trim()))).ToLowerInvariant();

        var user = await _context.Users.FirstOrDefaultAsync(u => u.PasswordResetTokenHash == tokenHash);
        if (user == null || !user.PasswordResetTokenExpiresAt.HasValue || user.PasswordResetTokenExpiresAt.Value <= DateTime.UtcNow)
        {
            throw new InvalidOperationException("აღდგენის ტოკენი არასწორია ან ვადაგასულია.");
        }

        // Apply new hashed password using BCrypt, invalidate one-time reset token, and revoke all existing JWT sessions
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
        user.PasswordResetTokenHash = null;
        user.PasswordResetTokenExpiresAt = null;
        user.TokenVersion++;
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        _logger.LogInformation("[AuthService] Password reset successfully completed for user {UserId} ({Email})", user.Id, user.Email);
    }

    public async Task<AuthResponseDto> VerifyEmailAsync(VerifyEmailDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Token))
        {
            throw new InvalidOperationException("დადასტურების ტოკენი არასწორია ან ვადაგასულია.");
        }

        var tokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(dto.Token.Trim()))).ToLowerInvariant();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.EmailVerificationTokenHash == tokenHash);

        if (user == null || !user.EmailVerificationTokenExpiresAt.HasValue || user.EmailVerificationTokenExpiresAt.Value <= DateTime.UtcNow)
        {
            throw new InvalidOperationException("დადასტურების ბმული არასწორია ან ვადაგასულია. გთხოვთ მოითხოვოთ ახალი ბმული.");
        }

        user.IsEmailVerified = true;
        user.EmailVerificationTokenHash = null;
        user.EmailVerificationTokenExpiresAt = null;
        user.UpdatedAt = DateTime.UtcNow;

        await EnsureUserReferralCodeAsync(user, saveImmediately: false);
        await _context.SaveChangesAsync();
        await LinkPendingOrganizationInvitesAsync(user, null);

        _logger.LogInformation("[AuthService] Email verified and account activated for user {UserId} ({Email})", user.Id, user.Email);

        var jwtToken = _tokenService.GenerateToken(user);
        return new AuthResponseDto
        {
            Token = jwtToken,
            RequiresEmailVerification = false,
            Message = "თქვენი ანგარიში წარმატებით გააქტიურდა!",
            User = await MapToProfileAsync(user)
        };
    }

    public async Task ResendVerificationEmailAsync(ResendVerificationEmailDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Email))
        {
            return;
        }

        var normalizedEmail = dto.Email.Trim().ToLowerInvariant();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);
        if (user == null || user.IsEmailVerified)
        {
            return;
        }

        var tokenBytes = new byte[32];
        RandomNumberGenerator.Fill(tokenBytes);
        var rawToken = Convert.ToHexString(tokenBytes).ToLowerInvariant();

        user.EmailVerificationTokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken))).ToLowerInvariant();
        user.EmailVerificationTokenExpiresAt = DateTime.UtcNow.AddHours(24);
        user.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        try
        {
            await _emailService.SendEmailVerificationAsync(user.Email, rawToken, user.FullName);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "[AuthService] Failed to resend verification email to {Email}", user.Email);
        }
    }

    /// <summary>
    /// Links any non-expired pending organization invitations matching the authenticated user's normalized email
    /// (and never allows an invite token to hijack another email's seat), activating membership without altering User.Role or User.IsSubscribed.
    /// </summary>
    private async Task LinkPendingOrganizationInvitesAsync(User user, string? inviteToken)
    {
        if (string.IsNullOrWhiteSpace(user.Email))
        {
            return;
        }

        var normalizedEmail = user.Email.Trim().ToLowerInvariant();
        var cleanToken = inviteToken?.Trim();
        var now = DateTime.UtcNow;

        var candidateInvites = await _context.OrganizationMembers
            .Include(m => m.Organization)
            .Where(m =>
                !m.IsDeleted
                && m.Status == OrganizationMemberStatus.PendingInvite
                && (m.Email.ToLower() == normalizedEmail || (!string.IsNullOrEmpty(cleanToken) && m.InviteToken == cleanToken))
                && m.Organization != null
                && !m.Organization.IsDeleted
                && m.Organization.IsActive
                && m.Organization.SubscriptionEndAt > now)
            .ToListAsync();

        var matchingInvites = candidateInvites
            .Where(m =>
                string.Equals(m.Email.Trim(), normalizedEmail, StringComparison.OrdinalIgnoreCase)
                && (m.InviteExpiresAt == null || EnsureUtc(m.InviteExpiresAt.Value) > now))
            .ToList();

        if (matchingInvites.Count == 0)
        {
            return;
        }

        // Enforce 1 user = max 1 active organization even if legacy concurrent invites exist
        var alreadyActiveOrg = await _context.OrganizationMembers
            .AsNoTracking()
            .AnyAsync(m =>
                !m.IsDeleted
                && m.Status == OrganizationMemberStatus.Active
                && (m.UserId == user.Id || m.Email.ToLower() == normalizedEmail));

        if (alreadyActiveOrg)
        {
            return;
        }

        var selectedInvite = (!string.IsNullOrEmpty(cleanToken)
                ? matchingInvites.FirstOrDefault(m => m.InviteToken == cleanToken)
                : null)
            ?? matchingInvites.OrderByDescending(m => m.CreatedAt).First();

        selectedInvite.UserId = user.Id;
        selectedInvite.Status = OrganizationMemberStatus.Active;
        selectedInvite.InviteToken = null;
        selectedInvite.InviteExpiresAt = null;
        selectedInvite.UpdatedAt = now;

        _context.OrganizationAuditLogs.Add(new OrganizationAuditLog
        {
            OrganizationId = selectedInvite.OrganizationId,
            ActorUserId = user.Id,
            TargetEmail = normalizedEmail,
            Action = OrganizationAuditAction.ActivatedMember,
            Details = $"Activated {selectedInvite.OrgRole} membership for '{normalizedEmail}'.",
            CreatedAt = now
        });

        await _context.SaveChangesAsync();
    }

    private async Task<UserProfileDto> MapToProfileAsync(User user)
    {
        var now = DateTime.UtcNow;
        var activeMemberships = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.Organization)
            .Where(m =>
                m.UserId == user.Id
                && m.Status == OrganizationMemberStatus.Active
                && !m.IsDeleted
                && m.Organization != null
                && !m.Organization.IsDeleted)
            .OrderBy(m => m.Organization!.Name)
            .ToListAsync();

        var managedOrganizations = activeMemberships
            .Where(m => m.OrgRole == OrganizationRole.OrgAdmin)
            .Select(m => m.Organization!)
            .GroupBy(o => o.Id)
            .Select(g => g.First())
            .Select(o => new ManagedOrganizationSummaryDto
            {
                OrganizationId = o.Id,
                OrganizationName = o.Name,
                IsActive = o.IsActive,
                IncludesAiAccess = o.IncludesAiAccess,
                SeatLimit = o.SeatLimit,
                SubscriptionEndAt = o.SubscriptionEndAt
            })
            .ToList();

        var activeCourseOrg = activeMemberships
            .Where(m =>
                m.ConsumesSeat
                && m.Organization!.IsActive
                && EnsureUtc(m.Organization.SubscriptionStartAt) <= now
                && EnsureUtc(m.Organization.SubscriptionEndAt) > now)
            .Select(m => m.Organization!)
            .FirstOrDefault();

        var activeAiOrg = activeMemberships
            .Where(m =>
                (m.ConsumesSeat || m.OrgRole == OrganizationRole.OrgAdmin)
                && m.Organization!.IsActive
                && m.Organization.IncludesAiAccess
                && EnsureUtc(m.Organization.SubscriptionStartAt) <= now
                && EnsureUtc(m.Organization.SubscriptionEndAt) > now)
            .OrderByDescending(m => m.Organization!.SubscriptionEndAt)
            .Select(m => m.Organization!)
            .FirstOrDefault();

        var personalAiActive = user.HasAiSubscription && (user.AiSubscriptionExpiresAt == null || user.AiSubscriptionExpiresAt > now);
        var hasEffectiveAiSubscription = personalAiActive || activeAiOrg != null;

        var successfulReferralsCount = await _context.Users
            .AsNoTracking()
            .CountAsync(u => u.ReferredByUserId == user.Id && u.ReferralRewardClaimed);

        return new UserProfileDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role.ToString(),
            AvatarUrl = user.AvatarUrl,
            Headline = user.Headline,
            Bio = user.Bio,
            Education = user.Education,
            Experience = user.Experience,
            Website = user.Website,
            IsSubscribed = user.IsSubscribed && (user.SubscriptionExpiresAt == null || user.SubscriptionExpiresAt > now),
            SubscriptionPlan = user.SubscriptionPlan,
            SubscriptionExpiresAt = user.SubscriptionExpiresAt,
            HasAiSubscription = hasEffectiveAiSubscription,
            AiSubscriptionPlan = personalAiActive
                ? user.AiSubscriptionPlan
                : (activeAiOrg != null ? "B2B Enterprise AI Pro" : user.AiSubscriptionPlan),
            AiSubscriptionExpiresAt = personalAiActive
                ? user.AiSubscriptionExpiresAt
                : (activeAiOrg?.SubscriptionEndAt ?? user.AiSubscriptionExpiresAt),
            ReferralCode = user.ReferralCode,
            HasPendingReferralBonus = user.ReferredByUserId.HasValue && !user.ReferralRewardClaimed,
            ReferralRewardClaimed = user.ReferralRewardClaimed,
            SuccessfulReferralsCount = successfulReferralsCount,
            CreatedAt = user.CreatedAt,
            IsOrgAdmin = managedOrganizations.Count > 0,
            HasActiveOrganizationAccess = activeCourseOrg != null,
            ActiveOrganizationName = activeCourseOrg?.Name,
            ManagedOrganizations = managedOrganizations,
            WeeklyGoalMinutes = user.WeeklyGoalMinutes > 0 ? user.WeeklyGoalMinutes : 300,
            TimezoneOffsetMinutes = user.TimezoneOffsetMinutes,
            DefaultPlaybackSpeed = user.DefaultPlaybackSpeed >= 0.5 && user.DefaultPlaybackSpeed <= 2.0 ? user.DefaultPlaybackSpeed : 1.0,
            AutoPlayNextLesson = user.AutoPlayNextLesson,
            EmailNotificationsEnabled = user.EmailNotificationsEnabled,
            WeeklyGoalReminderEnabled = user.WeeklyGoalReminderEnabled,
            CourseUpdatesEnabled = user.CourseUpdatesEnabled
        };
    }

    public async Task<ReferralValidationDto> ValidateReferralCodeAsync(string code)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            return new ReferralValidationDto { Valid = false, Code = string.Empty };
        }

        var normalized = code.Trim().ToUpperInvariant();
        var referrer = await FindReferrerByCodeAsync(normalized);
        if (referrer == null)
        {
            return new ReferralValidationDto { Valid = false, Code = normalized };
        }

        var firstName = (referrer.FullName ?? string.Empty).Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
        return new ReferralValidationDto
        {
            Valid = true,
            Code = referrer.ReferralCode ?? normalized,
            ReferrerName = firstName
        };
    }

    private async Task<User?> FindReferrerByCodeAsync(string normalizedCode)
    {
        var referrer = await _context.Users
            .FirstOrDefaultAsync(u => u.ReferralCode != null && u.ReferralCode.ToUpper() == normalizedCode);

        if (referrer != null) return referrer;

        // Backward-compatibility fallback for users whose ReferralCode has not yet been backfilled from GUID prefix
        if (normalizedCode.Length == 8)
        {
            var candidates = await _context.Users
                .Where(u => u.ReferralCode == null || u.ReferralCode == string.Empty)
                .ToListAsync();

            var matched = candidates
                .Where(u => u.Id.ToString("N").StartsWith(normalizedCode, StringComparison.OrdinalIgnoreCase))
                .ToList();

            if (matched.Count == 1)
            {
                await EnsureUserReferralCodeAsync(matched[0]);
                return matched[0];
            }
        }

        return null;
    }

    private async Task<string> GenerateUniqueReferralCodeAsync(Guid userId)
    {
        var candidate = userId.ToString("N")[..8].ToUpperInvariant();
        while (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.ReferralCode == candidate && u.Id != userId))
        {
            candidate = Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
        }
        return candidate;
    }

    private async Task EnsureUserReferralCodeAsync(User user, bool saveImmediately = true)
    {
        if (!string.IsNullOrWhiteSpace(user.ReferralCode))
            return;

        user.ReferralCode = await GenerateUniqueReferralCodeAsync(user.Id);
        if (saveImmediately)
        {
            await _context.SaveChangesAsync();
        }
    }

    private static DateTime EnsureUtc(DateTime value)
    {
        return value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
    }

    public async Task<SessionRevokeResponseDto> LogoutAllDevicesAsync(Guid userId, string? keepDeviceId = null, string? ipAddress = null, string? userAgent = null)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
            throw new KeyNotFoundException("User not found.");

        user.TokenVersion++;
        user.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        await _deviceSecurityService.RevokeAllOtherDevicesAsync(userId, keepDeviceId, ipAddress, userAgent);

        var freshToken = _tokenService?.GenerateToken(user);
        return new SessionRevokeResponseDto
        {
            Success = true,
            Message = "ყველა სხვა აქტიური სესია და მოწყობილობა წარმატებით გამოეთიშა.",
            NewToken = freshToken
        };
    }

    public async Task<object> ExportUserDataAsync(Guid userId)
    {
        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            throw new KeyNotFoundException("User not found.");

        var enrollments = await _context.Enrollments
            .AsNoTracking()
            .Include(e => e.Course)
            .Where(e => e.UserId == userId)
            .Select(e => new
            {
                e.CourseId,
                CourseTitle = e.Course != null ? e.Course.Title : string.Empty,
                e.EnrolledAt,
                e.IsCompleted,
                e.CompletedAt,
                e.TotalWatchedSeconds
            })
            .ToListAsync();

        var certificates = await _context.Certificates
            .AsNoTracking()
            .Include(c => c.Course)
            .Where(c => c.UserId == userId)
            .Select(c => new
            {
                c.CertificateNumber,
                CourseTitle = c.Course != null ? c.Course.Title : string.Empty,
                c.IssuedAt
            })
            .ToListAsync();

        var orders = await _context.Orders
            .AsNoTracking()
            .Include(o => o.Course)
            .Where(o => o.UserId == userId)
            .OrderByDescending(o => o.CreatedAt)
            .Select(o => new
            {
                o.Id,
                o.OrderType,
                Item = o.Course != null ? o.Course.Title : (o.SubscriptionPlan ?? "Subscription"),
                o.Amount,
                o.Currency,
                PaymentStatus = o.PaymentStatus.ToString(),
                RefundStatus = o.RefundStatus.ToString(),
                o.TransactionId,
                o.CreatedAt
            })
            .ToListAsync();

        var paymentMethods = await _context.UserPaymentMethods
            .AsNoTracking()
            .Where(pm => pm.UserId == userId)
            .Select(pm => new
            {
                pm.Brand,
                pm.Last4,
                pm.ExpiryMonth,
                pm.ExpiryYear,
                pm.CardholderName,
                pm.BankLabel,
                pm.IsDefault
            })
            .ToListAsync();

        return new
        {
            ExportedAt = DateTime.UtcNow,
            Profile = await MapToProfileAsync(user),
            Enrollments = enrollments,
            Certificates = certificates,
            Orders = orders,
            SavedPaymentMethods = paymentMethods
        };
    }

    public async Task DeleteAccountAsync(Guid userId, DeleteAccountDto dto)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
            throw new KeyNotFoundException("User not found.");

        if (!string.Equals(dto?.ConfirmEmail?.Trim(), user.Email, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("დასადასტურებლად შეყვანილი ელ-ფოსტა არ ემთხვევა თქვენს ანგარიშს.");
        }

        if (!string.IsNullOrWhiteSpace(dto?.CurrentPassword) &&
            !BCrypt.Net.BCrypt.Verify(dto.CurrentPassword, user.PasswordHash))
        {
            throw new InvalidOperationException("მიმდინარე პაროლი არასწორია.");
        }

        if (user.Role == UserRole.Admin)
        {
            var otherAdmins = await _context.Users.CountAsync(u => u.Role == UserRole.Admin && u.Id != user.Id);
            if (otherAdmins == 0)
            {
                throw new InvalidOperationException("ბოლო ადმინისტრატორის ანგარიშის წაშლა შეუძლებელია.");
            }
        }

        // Remove saved payment methods
        var methods = await _context.UserPaymentMethods
            .Where(pm => pm.UserId == user.Id)
            .ToListAsync();
        if (methods.Count > 0)
        {
            _context.UserPaymentMethods.RemoveRange(methods);
        }

        // Detach organization seat memberships cleanly
        var orgMemberships = await _context.OrganizationMembers
            .Where(m => m.UserId == user.Id)
            .ToListAsync();
        foreach (var member in orgMemberships)
        {
            member.Status = OrganizationMemberStatus.Revoked;
            member.ConsumesSeat = false;
            member.UserId = null;
        }

        // Revoke active subscriptions and anonymize PII while retaining financial audit integrity
        user.IsSubscribed = false;
        user.SubscriptionPlan = "None";
        user.SubscriptionExpiresAt = null;
        user.HasAiSubscription = false;
        user.AiSubscriptionPlan = "None";
        user.AiSubscriptionExpiresAt = null;
        user.TokenVersion++;
        user.FullName = "Deleted User";
        user.Email = $"deleted-{user.Id:N}@deleted.totc.local";
        user.AvatarUrl = null;
        user.Headline = null;
        user.Bio = null;
        user.Education = null;
        user.Experience = null;
        user.Website = null;
        user.ReferralCode = null;
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString("N"));
        user.PasswordResetTokenHash = null;
        user.EmailVerificationTokenHash = null;

        _context.Users.Remove(user);
        await _context.SaveChangesAsync();
    }
}
