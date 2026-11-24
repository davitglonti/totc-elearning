using Elearning.Domain.Common;
using Elearning.Domain.Enums;

namespace Elearning.Domain.Entities;

/// <summary>
/// Represents a B2B corporate organization with licensed seats and course catalog access.
/// </summary>
public class Organization : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public int SeatLimit { get; set; }
    public OrganizationAccessType AccessType { get; set; } = OrganizationAccessType.AllCourses;
    public DateTime SubscriptionStartAt { get; set; }
    public DateTime SubscriptionEndAt { get; set; }
    public bool IsActive { get; set; } = true;
    public string? AllowedDomain { get; set; }

    // Navigation properties
    public ICollection<OrganizationCourse> OrganizationCourses { get; set; } = new List<OrganizationCourse>();
    public ICollection<OrganizationCategory> OrganizationCategories { get; set; } = new List<OrganizationCategory>();
    public ICollection<OrganizationMember> Members { get; set; } = new List<OrganizationMember>();
    public ICollection<OrganizationAuditLog> AuditLogs { get; set; } = new List<OrganizationAuditLog>();
}
