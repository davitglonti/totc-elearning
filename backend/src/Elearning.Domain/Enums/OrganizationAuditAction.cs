namespace Elearning.Domain.Enums;

/// <summary>
/// Audit event types recorded for B2B organization management actions.
/// </summary>
public enum OrganizationAuditAction
{
    CreatedOrg,
    UpdatedSeatLimit,
    InvitedMember,
    ActivatedMember,
    RevokedMember,
    GeneratedInvoice,
    PaidInvoice
}
