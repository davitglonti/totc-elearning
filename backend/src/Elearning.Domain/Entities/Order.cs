using Elearning.Domain.Common;
using Elearning.Domain.Enums;

namespace Elearning.Domain.Entities;

/// <summary>
/// Financial order and payment record for course enrollment.
/// </summary>
public class Order : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public Guid? CourseId { get; set; }
    public Course? Course { get; set; }

    public string? OrderType { get; set; } = "CoursePurchase"; // "CoursePurchase" or "Subscription"
    public string? SubscriptionPlan { get; set; }
    public string? BillingCycle { get; set; }
    public string? ReferralCode { get; set; }
    public DateTime? FulfilledAt { get; set; }

    public decimal Amount { get; set; }
    public string Currency { get; set; } = "USD";
    public PaymentStatus PaymentStatus { get; set; } = PaymentStatus.Pending;
    public string? TransactionId { get; set; }

    // 14-Day Refund Protection & Policy Consent Audit
    public bool RefundPolicyAccepted { get; set; } = false;
    public DateTime? RefundPolicyAcceptedAt { get; set; }
    public string? RefundPolicyVersion { get; set; }
    public string? RefundPolicyIpAddress { get; set; }

    // Usage & Resource Download Tracking
    public bool HasDownloadedResources { get; set; } = false;
    public DateTime? FirstResourceDownloadedAt { get; set; }

    // Refund Request & Moderation State
    public RefundRequestStatus RefundStatus { get; set; } = RefundRequestStatus.None;
    public string? RefundReason { get; set; }
    public DateTime? RefundRequestedAt { get; set; }
    public DateTime? RefundProcessedAt { get; set; }
    public Guid? RefundProcessedByUserId { get; set; }
    public string? RefundAdminNote { get; set; }

    // Usage Snapshot at Refund Check
    public double? ProgressPercentAtRefundCheck { get; set; }
    public int? WatchedSecondsAtRefundCheck { get; set; }
}
