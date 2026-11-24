namespace Elearning.Application.DTOs;

/// <summary>
/// Real-time refund eligibility and usage-gated escrow buffer status for an order.
/// </summary>
public class RefundEligibilityDto
{
    public bool IsEligible { get; set; }
    public bool IsBufferCleared { get; set; }
    public double ConsumptionPercent { get; set; }
    public int WatchedSeconds { get; set; }
    public int CompletedLessonsCount { get; set; }
    public int TotalLessonsCount { get; set; }
    public bool HasCertificate { get; set; }
    public bool HasPassedQuiz { get; set; }
    public bool HasDownloadedResources { get; set; }
    public int RefundBufferDays { get; set; } = 14;
    public double MaxAllowedConsumptionPercent { get; set; } = 20;
    public int DaysRemaining { get; set; }
    public string BlockReasonCode { get; set; } = "None";
    public string? BlockReason { get; set; }
}

/// <summary>
/// Student-facing order details including refund consent audit, request state, and eligibility telemetry.
/// </summary>
public class StudentOrderRefundDto
{
    public Guid OrderId { get; set; }
    public Guid? CourseId { get; set; }
    public string ItemTitle { get; set; } = string.Empty;
    public string OrderType { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "USD";
    public string PaymentStatus { get; set; } = string.Empty;
    public string? TransactionId { get; set; }
    public DateTime CreatedAt { get; set; }
    public bool RefundPolicyAccepted { get; set; }
    public DateTime? RefundPolicyAcceptedAt { get; set; }
    public string RefundStatus { get; set; } = "None";
    public string? RefundReason { get; set; }
    public DateTime? RefundRequestedAt { get; set; }
    public string? RefundAdminNote { get; set; }
    public RefundEligibilityDto Eligibility { get; set; } = new();
}

/// <summary>
/// Request payload for a student submitting a refund request.
/// </summary>
public class RequestRefundDto
{
    public string Reason { get; set; } = string.Empty;
}

/// <summary>
/// Request payload for an administrator approving or rejecting a refund request.
/// </summary>
public class ProcessRefundDto
{
    public bool Approve { get; set; }
    public string? AdminNote { get; set; }
}

/// <summary>
/// Response payload returned after an administrator processes a refund request.
/// </summary>
public class ProcessRefundResponseDto
{
    public string Message { get; set; } = string.Empty;
    public Guid OrderId { get; set; }
    public string PaymentStatus { get; set; } = string.Empty;
    public string RefundStatus { get; set; } = string.Empty;
}
