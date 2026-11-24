namespace Elearning.Domain.Enums;

/// <summary>
/// Status of an enrollment order payment.
/// </summary>
public enum PaymentStatus
{
    Pending,
    Paid,
    Failed,
    Refunded
}
