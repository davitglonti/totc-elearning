namespace Elearning.Application.DTOs;

public class CheckoutRequestDto
{
    public Guid CourseId { get; set; }
    public string? CouponCode { get; set; }
    public string PaymentProvider { get; set; } = "stripe"; // "stripe", "bog", "tbc"
    public bool AcceptRefundPolicy { get; set; }
}

public class CheckoutResponseDto
{
    public Guid OrderId { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "USD";
    public string Status { get; set; } = string.Empty;
    public string CheckoutUrl { get; set; } = string.Empty;
    public string TransactionId { get; set; } = string.Empty;
}

public class PaymentWebhookDto
{
    public string TransactionId { get; set; } = string.Empty;
    public string EventType { get; set; } = "payment.succeeded";
    public string Status { get; set; } = "Paid";
}

public class SubscribeRequestDto
{
    public string Plan { get; set; } = "Pro"; // "Pro" or "Enterprise"
    public string BillingCycle { get; set; } = "monthly"; // "monthly" or "annual"
    public string? PaymentMethod { get; set; } = "card";
    public string? PaymentSessionId { get; set; } // Verified paid checkout transaction ID
    public string? CardNumber { get; set; }
    public string? CardholderName { get; set; }
    public string? CardExpiry { get; set; }
    public string? CardCvc { get; set; }
    public string? PostalCode { get; set; }
    public string? ReferralCode { get; set; }
}

public class SubscribeResponseDto
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public string Plan { get; set; } = string.Empty;
    public DateTime? ExpiresAt { get; set; }
    public UserProfileDto User { get; set; } = null!;
    public int UnlockedCoursesCount { get; set; }
    public bool ReferralBonusGranted { get; set; }
    public string? ReferralBonusMessage { get; set; }
}

public class SubscriptionStatusDto
{
    public bool IsSubscribed { get; set; }
    public string Plan { get; set; } = "None";
    public DateTime? ExpiresAt { get; set; }
    public bool HasAiSubscription { get; set; }
    public string AiPlan { get; set; } = "None";
    public DateTime? AiExpiresAt { get; set; }
}
