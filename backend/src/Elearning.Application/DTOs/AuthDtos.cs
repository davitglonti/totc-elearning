using System.ComponentModel.DataAnnotations;
using Elearning.Domain.Enums;

namespace Elearning.Application.DTOs;

public class RegisterDto
{
    [Required]
    public string FullName { get; set; } = string.Empty;

    [Required, EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required, MinLength(6)]
    public string Password { get; set; } = string.Empty;

    [Range(0, 1, ErrorMessage = "Role can only be Student (0) or Instructor (1). Direct Administrator registration is strictly prohibited.")]
    public UserRole Role { get; set; } = UserRole.Student;

    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? Education { get; set; }
    public string? Experience { get; set; }
    public string? Website { get; set; }
    public string? AvatarUrl { get; set; }
    public string? InviteToken { get; set; }
    public string? ReferralCode { get; set; }
}

public class LoginDto
{
    [Required, EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;

    public string? InviteToken { get; set; }
}

public class GoogleAuthDto
{
    [Required(ErrorMessage = "Google ID token is required.")]
    public string IdToken { get; set; } = string.Empty;

    [Range(0, 1, ErrorMessage = "Role can only be Student (0) or Instructor (1). Direct Administrator registration is strictly prohibited.")]
    public UserRole Role { get; set; } = UserRole.Student;

    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? Education { get; set; }
    public string? Experience { get; set; }
    public string? InviteToken { get; set; }
    public string? ReferralCode { get; set; }
}

public class AuthResponseDto
{
    public string Token { get; set; } = string.Empty;
    public UserProfileDto User { get; set; } = null!;
    public bool RequiresEmailVerification { get; set; } = false;
    public string? Message { get; set; }
}

public class VerifyEmailDto
{
    [Required(ErrorMessage = "Verification token is required.")]
    public string Token { get; set; } = string.Empty;
}

public class ResendVerificationEmailDto
{
    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "Invalid email address format.")]
    public string Email { get; set; } = string.Empty;
}

public class UserProfileDto
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? Education { get; set; }
    public string? Experience { get; set; }
    public string? Website { get; set; }
    public bool IsSubscribed { get; set; }
    public string? SubscriptionPlan { get; set; }
    public DateTime? SubscriptionExpiresAt { get; set; }
    public bool HasAiSubscription { get; set; }
    public string? AiSubscriptionPlan { get; set; }
    public DateTime? AiSubscriptionExpiresAt { get; set; }
    public string? ReferralCode { get; set; }
    public bool HasPendingReferralBonus { get; set; }
    public bool ReferralRewardClaimed { get; set; }
    public int SuccessfulReferralsCount { get; set; }
    public DateTime CreatedAt { get; set; }
    public bool IsOrgAdmin { get; set; }
    public bool HasActiveOrganizationAccess { get; set; }
    public string? ActiveOrganizationName { get; set; }
    public List<ManagedOrganizationSummaryDto> ManagedOrganizations { get; set; } = new();
    public int WeeklyGoalMinutes { get; set; } = 300;
    public int TimezoneOffsetMinutes { get; set; } = 240;
    public double DefaultPlaybackSpeed { get; set; } = 1.0;
    public bool AutoPlayNextLesson { get; set; } = false;
    public bool EmailNotificationsEnabled { get; set; } = true;
    public bool WeeklyGoalReminderEnabled { get; set; } = true;
    public bool CourseUpdatesEnabled { get; set; } = true;
    public string? NewToken { get; set; }
}

public class UpdateProfileDto
{
    public string? FullName { get; set; }
    public string? AvatarUrl { get; set; }
    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? Education { get; set; }
    public string? Experience { get; set; }
    public string? Website { get; set; }
    public int? WeeklyGoalMinutes { get; set; }
    public int? TimezoneOffsetMinutes { get; set; }
    public double? DefaultPlaybackSpeed { get; set; }
    public bool? AutoPlayNextLesson { get; set; }
    public bool? EmailNotificationsEnabled { get; set; }
    public bool? WeeklyGoalReminderEnabled { get; set; }
    public bool? CourseUpdatesEnabled { get; set; }
    public string? CurrentPassword { get; set; }
    public string? NewPassword { get; set; }
}

public class InstructorPublicProfileDto
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string Role { get; set; } = "Instructor";
    public string? AvatarUrl { get; set; }
    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? Education { get; set; }
    public string? Experience { get; set; }
    public string? Website { get; set; }
    public DateTime CreatedAt { get; set; }
    public int CoursesCount { get; set; }
    public int StudentsCount { get; set; }
    public double AverageRating { get; set; }
    public int ReviewsCount { get; set; }
    public List<CourseDto> AuthoredCourses { get; set; } = new();
}

public class ForgotPasswordDto
{
    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "Invalid email address format.")]
    public string Email { get; set; } = string.Empty;
}

public class ResetPasswordDto
{
    [Required(ErrorMessage = "Reset token is required.")]
    public string Token { get; set; } = string.Empty;

    [Required(ErrorMessage = "New password is required.")]
    [MinLength(6, ErrorMessage = "Password must be at least 6 characters long.")]
    public string NewPassword { get; set; } = string.Empty;
}

public class ReferralValidationDto
{
    public bool Valid { get; set; }
    public string Code { get; set; } = string.Empty;
    public string? ReferrerName { get; set; }
}

public class DeleteAccountDto
{
    [Required(ErrorMessage = "Confirmation email is required.")]
    [EmailAddress(ErrorMessage = "Invalid email format.")]
    public string ConfirmEmail { get; set; } = string.Empty;

    public string? CurrentPassword { get; set; }
    public string? Reason { get; set; }
}

public class SessionRevokeResponseDto
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public string? NewToken { get; set; }
}
