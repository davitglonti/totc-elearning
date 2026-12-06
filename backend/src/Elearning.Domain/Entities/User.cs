using Elearning.Domain.Common;
using Elearning.Domain.Enums;

namespace Elearning.Domain.Entities;

/// <summary>
/// Represents a user account (Student, Instructor, or Admin).
/// </summary>
public class User : BaseEntity
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public UserRole Role { get; set; } = UserRole.Student;
    public string? AvatarUrl { get; set; }
    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? Education { get; set; }
    public string? Experience { get; set; }
    public string? Website { get; set; }

    // Subscription & Pro Membership
    public bool IsSubscribed { get; set; } = false;
    public string? SubscriptionPlan { get; set; } // "Pro", "ProAI", "Enterprise"
    public DateTime? SubscriptionExpiresAt { get; set; }

    // AI Assistant Subscription
    public bool HasAiSubscription { get; set; } = false;
    public string? AiSubscriptionPlan { get; set; } // "AiAddon", "ProAI", "ReferralAI"
    public DateTime? AiSubscriptionExpiresAt { get; set; }

    // Referral Program
    public string? ReferralCode { get; set; }
    public Guid? ReferredByUserId { get; set; }
    public string? ReferredByCode { get; set; }
    public bool ReferralRewardClaimed { get; set; } = false;
    public DateTime? ReferralRewardGrantedAt { get; set; }

    // Password Reset, Email Verification & Session Token Revocation
    public bool IsEmailVerified { get; set; } = true;
    public string? EmailVerificationTokenHash { get; set; }
    public DateTime? EmailVerificationTokenExpiresAt { get; set; }
    public string? PasswordResetTokenHash { get; set; }
    public DateTime? PasswordResetTokenExpiresAt { get; set; }
    public int TokenVersion { get; set; } = 1;

    // Account Sharing & Security Enforcement
    public bool IsSuspended { get; set; } = false;
    public string? SuspensionReason { get; set; }
    public DateTime? SuspendedAt { get; set; }

    // Learning Goals & Personal Preferences
    public int WeeklyGoalMinutes { get; set; } = 300; // Default 5.0 hours / week
    public int TimezoneOffsetMinutes { get; set; } = 240; // Default UTC+4 (Asia/Tbilisi)
    public double DefaultPlaybackSpeed { get; set; } = 1.0;
    public bool AutoPlayNextLesson { get; set; } = false;
    public bool EmailNotificationsEnabled { get; set; } = true;
    public bool WeeklyGoalReminderEnabled { get; set; } = true;
    public bool CourseUpdatesEnabled { get; set; } = true;

    // Navigation properties
    public ICollection<Course> AuthoredCourses { get; set; } = new List<Course>();
    public ICollection<Enrollment> Enrollments { get; set; } = new List<Enrollment>();
    public ICollection<LessonProgress> LessonProgresses { get; set; } = new List<LessonProgress>();
    public ICollection<Review> Reviews { get; set; } = new List<Review>();
    public ICollection<Order> Orders { get; set; } = new List<Order>();
    public ICollection<Certificate> Certificates { get; set; } = new List<Certificate>();
    public ICollection<QuizAttempt> QuizAttempts { get; set; } = new List<QuizAttempt>();
}
