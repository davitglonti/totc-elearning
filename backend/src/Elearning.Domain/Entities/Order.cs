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
    public DateTime? FulfilledAt { get; set; }

    public decimal Amount { get; set; }
    public string Currency { get; set; } = "USD";
    public PaymentStatus PaymentStatus { get; set; } = PaymentStatus.Pending;
    public string? TransactionId { get; set; }
}
