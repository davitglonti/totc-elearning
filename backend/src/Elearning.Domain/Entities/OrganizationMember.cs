using Elearning.Domain.Common;
using Elearning.Domain.Enums;

namespace Elearning.Domain.Entities;

/// <summary>
/// Represents an organization seat assignment or HR administrator membership.
/// </summary>
public class OrganizationMember : BaseEntity
{
    public Guid OrganizationId { get; set; }
    public Organization? Organization { get; set; }

    public Guid? UserId { get; set; }
    public User? User { get; set; }

    public string Email { get; set; } = string.Empty;
    public OrganizationRole OrgRole { get; set; } = OrganizationRole.Employee;
    public bool ConsumesSeat { get; set; }
    public OrganizationMemberStatus Status { get; set; } = OrganizationMemberStatus.PendingInvite;

    public string? InviteToken { get; set; }
    public DateTime? InviteExpiresAt { get; set; }

    public Guid AssignedByUserId { get; set; }
    public User? AssignedByUser { get; set; }

    public DateTime AssignedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAt { get; set; }
}
