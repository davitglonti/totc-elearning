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
    public string? AiSubscriptionPlan { get; set; } // "AiAddon", "ProAI"
    public DateTime? AiSubscriptionExpiresAt { get; set; }

    // Password Reset, Email Verification & Session Token Revocation
    public bool IsEmailVerified { get; set; } = true;
    public string? EmailVerificationTokenHash { get; set; }
    public DateTime? EmailVerificationTokenExpiresAt { get; set; }
    public string? PasswordResetTokenHash { get; set; }
    public DateTime? PasswordResetTokenExpiresAt { get; set; }
    public int TokenVersion { get; set; } = 1;

    // Navigation properties
    public ICollection<Course> AuthoredCourses { get; set; } = new List<Course>();
    public ICollection<Enrollment> Enrollments { get; set; } = new List<Enrollment>();
    public ICollection<LessonProgress> LessonProgresses { get; set; } = new List<LessonProgress>();
    public ICollection<Review> Reviews { get; set; } = new List<Review>();
    public ICollection<Order> Orders { get; set; } = new List<Order>();
    public ICollection<Certificate> Certificates { get; set; } = new List<Certificate>();
    public ICollection<QuizAttempt> QuizAttempts { get; set; } = new List<QuizAttempt>();
}
