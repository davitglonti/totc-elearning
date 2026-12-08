using System.ComponentModel.DataAnnotations;

namespace Elearning.Application.DTOs;

public class OrganizationSummaryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public int SeatLimit { get; set; }
    public int UsedSeats { get; set; }
    public int ActiveSeats { get; set; }
    public int PendingInvites { get; set; }
    public string AccessType { get; set; } = "AllCourses";
    public DateTime SubscriptionStartAt { get; set; }
    public DateTime SubscriptionEndAt { get; set; }
    public bool IsActive { get; set; }
    public bool IncludesAiAccess { get; set; }
    public string? AllowedDomain { get; set; }
    public string BillingModel { get; set; } = "PrepaidSeats";
    public decimal PricePerSeatMonthly { get; set; }
    public string BillingCycle { get; set; } = "monthly";
    public int RevokedMembersCount { get; set; }
    public int BillableSeatsCount { get; set; }
    public decimal EstimatedNextInvoiceAmount { get; set; }
    public string Currency { get; set; } = "GEL";
    public List<Guid> CourseIds { get; set; } = new();
    public List<Guid> CategoryIds { get; set; } = new();
    public int TotalWatchedSeconds { get; set; }
    public List<OrganizationCourseWatchStatDto> TopWatchedCourses { get; set; } = new();
    public List<OrganizationAdminItemDto> Admins { get; set; } = new();
    public DateTime CreatedAt { get; set; }
}

public class OrganizationCourseWatchStatDto
{
    public Guid CourseId { get; set; }
    public string CourseTitle { get; set; } = string.Empty;
    public int WatchedSeconds { get; set; }
}

public class OrganizationAdminItemDto
{
    public Guid MemberId { get; set; }
    public Guid? UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string? FullName { get; set; }
    public string Status { get; set; } = string.Empty;
    public bool ConsumesSeat { get; set; }
}

public class CreateOrganizationDto
{
    [Required(ErrorMessage = "Organization name is required.")]
    [MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    [Range(1, 100000, ErrorMessage = "SeatLimit must be greater than 0.")]
    public int SeatLimit { get; set; }

    [Required]
    public string AccessType { get; set; } = "AllCourses";

    public DateTime SubscriptionStartAt { get; set; }
    public DateTime SubscriptionEndAt { get; set; }
    public bool IsActive { get; set; } = true;
    public bool IncludesAiAccess { get; set; } = false;

    [MaxLength(120)]
    public string? AllowedDomain { get; set; }

    public List<Guid> CourseIds { get; set; } = new();
    public List<Guid> CategoryIds { get; set; } = new();

    [MaxLength(256)]
    public string? InitialAdminEmail { get; set; }

    public bool InitialAdminConsumesSeat { get; set; } = false;

    public string BillingModel { get; set; } = "PrepaidSeats";

    [Range(0, 1000000)]
    public decimal PricePerSeatMonthly { get; set; } = 0m;

    [MaxLength(16)]
    public string BillingCycle { get; set; } = "monthly";
}

public class UpdateOrganizationDto
{
    [MaxLength(200)]
    public string? Name { get; set; }

    [Range(1, 100000, ErrorMessage = "SeatLimit must be greater than 0.")]
    public int SeatLimit { get; set; }

    [Required]
    public string AccessType { get; set; } = "AllCourses";

    public DateTime? SubscriptionStartAt { get; set; }
    public DateTime SubscriptionEndAt { get; set; }
    public bool IsActive { get; set; }
    public bool IncludesAiAccess { get; set; } = false;

    [MaxLength(120)]
    public string? AllowedDomain { get; set; }

    public List<Guid> CourseIds { get; set; } = new();
    public List<Guid> CategoryIds { get; set; } = new();

    public string BillingModel { get; set; } = "PrepaidSeats";

    [Range(0, 1000000)]
    public decimal PricePerSeatMonthly { get; set; } = 0m;

    [MaxLength(16)]
    public string BillingCycle { get; set; } = "monthly";
}

public class ManageOrganizationAdminDto
{
    [Required(ErrorMessage = "Action is required ('Add' or 'Remove').")]
    public string Action { get; set; } = string.Empty;

    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "A valid email address is required.")]
    [MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    public bool ConsumesSeat { get; set; } = false;
}

public class SetOrganizationAiAccessDto
{
    public bool IncludesAiAccess { get; set; }
}

public class ManagedOrganizationSummaryDto
{
    public Guid OrganizationId { get; set; }
    public string OrganizationName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public bool IncludesAiAccess { get; set; }
    public int SeatLimit { get; set; }
    public DateTime SubscriptionEndAt { get; set; }
}

public class CompanyDashboardDto
{
    public Guid OrganizationId { get; set; }
    public string OrganizationName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public bool IncludesAiAccess { get; set; }
    public string AccessType { get; set; } = "AllCourses";
    public string? AllowedDomain { get; set; }
    public DateTime SubscriptionStartAt { get; set; }
    public DateTime SubscriptionEndAt { get; set; }
    public int SeatLimit { get; set; }
    public int UsedSeats { get; set; }
    public int ActiveSeats { get; set; }
    public int PendingInvites { get; set; }
    public int AvailableSeats { get; set; }
    public int RevokedMembersCount { get; set; }
    public string BillingModel { get; set; } = "PrepaidSeats";
    public decimal PricePerSeatMonthly { get; set; }
    public string BillingCycle { get; set; } = "monthly";
    public int BillableSeatsCount { get; set; }
    public decimal EstimatedNextInvoiceAmount { get; set; }
    public string Currency { get; set; } = "GEL";
    public List<ManagedOrganizationSummaryDto> ManagedOrganizations { get; set; } = new();
    public List<OrganizationMemberDto> Members { get; set; } = new();
    public List<OrganizationInvoiceDto> Invoices { get; set; } = new();
}

public class OrganizationMemberDto
{
    public Guid Id { get; set; }
    public Guid? UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string? FullName { get; set; }
    public string OrgRole { get; set; } = "Employee";
    public bool ConsumesSeat { get; set; }
    public string Status { get; set; } = "PendingInvite";
    public DateTime? InviteExpiresAt { get; set; }
    public bool IsInviteExpired { get; set; }
    public DateTime AssignedAt { get; set; }
    public DateTime? RevokedAt { get; set; }
}

public class AddOrganizationMemberDto
{
    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "A valid email address is required.")]
    [MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    public Guid? OrganizationId { get; set; }
}

public class OrganizationAuditLogDto
{
    public Guid Id { get; set; }
    public Guid OrganizationId { get; set; }
    public Guid ActorUserId { get; set; }
    public string? ActorEmail { get; set; }
    public string? ActorName { get; set; }
    public string TargetEmail { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class InviteValidationDto
{
    public bool IsValid { get; set; }
    public string Status { get; set; } = "Invalid";
    public string? OrganizationName { get; set; }
    public string? Email { get; set; }
    public string? OrgRole { get; set; }
    public DateTime? ExpiresAt { get; set; }
    public bool UserExists { get; set; }
    public string Message { get; set; } = string.Empty;
}

public class OrganizationInvoiceDto
{
    public Guid Id { get; set; }
    public Guid OrganizationId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime BillingPeriodStart { get; set; }
    public DateTime BillingPeriodEnd { get; set; }
    public string BillingCycle { get; set; } = "monthly";
    public string BillingModel { get; set; } = "ActiveSeatMetered";
    public int BillableSeatsCount { get; set; }
    public int ActiveSeatsSnapshot { get; set; }
    public int PendingSeatsSnapshot { get; set; }
    public int RevokedSeatsSnapshot { get; set; }
    public decimal UnitPricePerSeat { get; set; }
    public decimal TotalAmount { get; set; }
    public string Currency { get; set; } = "GEL";
    public string Status { get; set; } = "Pending";
    public DateTime? PaidAt { get; set; }
    public string? PaymentReference { get; set; }
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class GenerateOrganizationInvoiceDto
{
    public Guid? OrganizationId { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }
}

public class PayOrganizationInvoiceDto
{
    public Guid? OrganizationId { get; set; }

    [MaxLength(128)]
    public string? PaymentReference { get; set; }
}
