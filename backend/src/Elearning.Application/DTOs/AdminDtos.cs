using System.ComponentModel.DataAnnotations;
using Elearning.Domain.Enums;

namespace Elearning.Application.DTOs;

public class CreateInstructorDto
{
    [Required(ErrorMessage = "Full name is required.")]
    public string FullName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "Invalid email address format.")]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "Password is required.")]
    [MinLength(6, ErrorMessage = "Password must be at least 6 characters long.")]
    public string Password { get; set; } = string.Empty;

    public string? Headline { get; set; }
    public string? Bio { get; set; }
    public string? AvatarUrl { get; set; }
}

public class AdminStatsDto
{
    public int TotalUsers { get; set; }
    public int TotalInstructors { get; set; }
    public int TotalStudents { get; set; }
    public int ProSubscribers { get; set; }
    public int TotalOrganizations { get; set; }
    public int OrganizationStudentsCount { get; set; }
    public int TotalCourses { get; set; }
    public int PublishedCourses { get; set; }
    public int PendingApprovals { get; set; }
    public int TotalEnrollments { get; set; }
    public decimal TotalRevenue { get; set; }
    public int TotalOrders { get; set; }
    public string DbEngine { get; set; } = "SQLite (Clean Architecture)";
    public string ServerStatus { get; set; } = "Healthy (200 OK)";
    public DateTime ServerTime { get; set; } = DateTime.UtcNow;
}

public class AdminUserListItemDto
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public bool IsSubscribed { get; set; }
    public string? SubscriptionPlan { get; set; }
    public DateTime? SubscriptionExpiresAt { get; set; }
    public string? AvatarUrl { get; set; }
    public DateTime CreatedAt { get; set; }
    public int AuthoredCoursesCount { get; set; }
    public int EnrollmentsCount { get; set; }
    public double TotalWatchHours { get; set; }
    public string? MostWatchedCourseTitle { get; set; }
    public bool HasActiveOrganizationAccess { get; set; }
    public string? OrganizationName { get; set; }
    public bool IsOrgAdmin { get; set; }
    public string? OrgAdminOrganizationName { get; set; }
}

public class UpdateUserRoleDto
{
    public string Role { get; set; } = string.Empty;
}

public class AdminCourseListItemDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string CategoryName { get; set; } = string.Empty;
    public string InstructorName { get; set; } = string.Empty;
    public string InstructorEmail { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public string Level { get; set; } = string.Empty;
    public bool IsPublished { get; set; }
    public string ApprovalStatus { get; set; } = "Approved"; // "Approved", "PendingApproval", "Rejected"
    public string? RejectionReason { get; set; }
    public bool DeletionRequested { get; set; }
    public string? DeletionReason { get; set; }
    public DateTime? DeletionRequestedAt { get; set; }
    public int SectionsCount { get; set; }
    public int LessonsCount { get; set; }
    public int StudentsCount { get; set; }
    public bool IsPopular { get; set; }
    public string? Slug { get; set; }
    public string? SeoTitle { get; set; }
    public string? SeoDescription { get; set; }
    public string? SeoKeywords { get; set; }
    public bool SeoNoIndex { get; set; }
    public string? ThumbnailUrl { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class UpdateCourseSeoDto
{
    public string? Slug { get; set; }
    public string? SeoTitle { get; set; }
    public string? SeoDescription { get; set; }
    public string? SeoKeywords { get; set; }
    public bool SeoNoIndex { get; set; }
}

public class AdminCourseSeoResponseDto
{
    public Guid CourseId { get; set; }
    public string? Slug { get; set; }
    public string? SeoTitle { get; set; }
    public string? SeoDescription { get; set; }
    public string? SeoKeywords { get; set; }
    public bool SeoNoIndex { get; set; }
}

public class AdminCourseReviewDto : AdminCourseListItemDto
{
    public List<SectionDto> Sections { get; set; } = new();
}

public class RejectCourseDto
{
    public string Reason { get; set; } = string.Empty;
}

public class AdminOrderListItemDto
{
    public Guid Id { get; set; }
    public Guid? CourseId { get; set; }
    public string UserFullName { get; set; } = string.Empty;
    public string UserEmail { get; set; } = string.Empty;
    public string ItemTitle { get; set; } = string.Empty;
    public string OrderType { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "USD";
    public string PaymentStatus { get; set; } = string.Empty;
    public string? TransactionId { get; set; }
    public DateTime CreatedAt { get; set; }
    public int WatchedSeconds { get; set; }
    public double ConsumptionPercent { get; set; }
    public bool HasCertificate { get; set; }
    public bool HasPassedQuiz { get; set; }
    public bool HasDownloadedResources { get; set; }
    public bool RefundPolicyAccepted { get; set; }
    public DateTime? RefundPolicyAcceptedAt { get; set; }
    public string RefundStatus { get; set; } = "None";
    public string? RefundReason { get; set; }
    public DateTime? RefundRequestedAt { get; set; }
    public string? RefundAdminNote { get; set; }
    public bool IsRefundEligible { get; set; }
    public string RefundBlockReasonCode { get; set; } = "None";
    public string? RefundBlockReason { get; set; }
    public bool IsBufferCleared { get; set; }
    public int BufferDaysRemaining { get; set; }
}

public class AdminCertificateItemDto
{
    public Guid Id { get; set; }
    public string CertificateNumber { get; set; } = string.Empty;
    public string VerificationHash { get; set; } = string.Empty;
    public Guid UserId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string StudentEmail { get; set; } = string.Empty;
    public Guid CourseId { get; set; }
    public string CourseTitle { get; set; } = string.Empty;
    public string InstructorName { get; set; } = string.Empty;
    public DateTime IssuedAt { get; set; }
}

public class AdminReviewItemDto
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public string CourseTitle { get; set; } = string.Empty;
    public Guid UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string UserEmail { get; set; } = string.Empty;
    public int Rating { get; set; }
    public string Comment { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class AdminBroadcastRequestDto
{
    public string Audience { get; set; } = "All"; // All | Students | Instructors | Pro | B2B
    public string Channel { get; set; } = "Both"; // InApp | Email | Both
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? TargetPage { get; set; }
}

public class AdminBroadcastResultDto
{
    public int TargetUsers { get; set; }
    public int NotificationsSent { get; set; }
    public int EmailsSent { get; set; }
    public int EmailFailures { get; set; }
    public string Audience { get; set; } = string.Empty;
    public string Channel { get; set; } = string.Empty;
}
