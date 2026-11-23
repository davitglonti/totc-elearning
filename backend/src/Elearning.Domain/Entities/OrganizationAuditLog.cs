using Elearning.Domain.Enums;

namespace Elearning.Domain.Entities;

/// <summary>
/// Immutable audit log entry capturing B2B organization seat and member lifecycle events.
/// </summary>
public class OrganizationAuditLog
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid OrganizationId { get; set; }
    public Organization? Organization { get; set; }

    public Guid ActorUserId { get; set; }
    public User? ActorUser { get; set; }

    public string TargetEmail { get; set; } = string.Empty;
    public OrganizationAuditAction Action { get; set; }
    public string Details { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
