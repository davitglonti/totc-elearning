using Elearning.Domain.Common;
using Elearning.Domain.Enums;

namespace Elearning.Domain.Entities;

/// <summary>
/// Represents a generated billing invoice for a B2B organization, capturing active vs revoked seat snapshots.
/// </summary>
public class OrganizationInvoice : BaseEntity
{
    public Guid OrganizationId { get; set; }
    public Organization? Organization { get; set; }

    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime BillingPeriodStart { get; set; }
    public DateTime BillingPeriodEnd { get; set; }
    public string BillingCycle { get; set; } = "monthly";
    public OrganizationBillingModel BillingModel { get; set; } = OrganizationBillingModel.ActiveSeatMetered;

    public int BillableSeatsCount { get; set; }
    public int ActiveSeatsSnapshot { get; set; }
    public int PendingSeatsSnapshot { get; set; }
    public int RevokedSeatsSnapshot { get; set; }

    public decimal UnitPricePerSeat { get; set; }
    public decimal TotalAmount { get; set; }
    public string Currency { get; set; } = "GEL";

    public OrganizationInvoiceStatus Status { get; set; } = OrganizationInvoiceStatus.Pending;
    public DateTime? PaidAt { get; set; }
    public string? PaymentReference { get; set; }
    public Guid GeneratedByUserId { get; set; }
    public Guid? PaidByUserId { get; set; }
    public string? Notes { get; set; }
}
