namespace Elearning.Domain.Enums;

/// <summary>
/// Status of a student's refund request on a paid order.
/// </summary>
public enum RefundRequestStatus
{
    None,
    Pending,
    Approved,
    Rejected
}
