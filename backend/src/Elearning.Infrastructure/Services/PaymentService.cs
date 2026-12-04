using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements checkout order creation and payment webhook handling.
/// </summary>
public class PaymentService : IPaymentService
{
    private readonly ElearningDbContext _context;
    private readonly IEnrollmentService _enrollmentService;
    private readonly IPromoCodeService _promoCodeService;
    private readonly INotificationService _notificationService;

    public PaymentService(
        ElearningDbContext context,
        IEnrollmentService enrollmentService,
        IPromoCodeService promoCodeService,
        INotificationService? notificationService = null)
    {
        _context = context;
        _enrollmentService = enrollmentService;
        _promoCodeService = promoCodeService;
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    public async Task<CheckoutResponseDto> CreateCheckoutSessionAsync(Guid userId, CheckoutRequestDto dto, string? clientIpAddress = null)
    {
        if (dto == null)
            throw new ArgumentNullException(nameof(dto));

        if (!dto.AcceptRefundPolicy)
            throw new InvalidOperationException("გადახდის დასასრულებლად აუცილებელია დაბრუნების პოლიტიკაზე (14 დღე / <20% მოხმარება) თანხმობა.");

        var course = await _context.Courses.FindAsync(dto.CourseId);
        if (course == null)
            throw new KeyNotFoundException("Course not found.");

        var alreadyEnrolled = await _context.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == dto.CourseId);
        if (alreadyEnrolled)
            throw new InvalidOperationException("You are already enrolled in this course.");

        var amount = course.Price;

        // Apply promo code discount via IPromoCodeService
        if (!string.IsNullOrWhiteSpace(dto.CouponCode))
        {
            var promoResult = await _promoCodeService.ValidatePromoCodeAsync(new ValidatePromoCodeRequestDto
            {
                Code = dto.CouponCode,
                Amount = amount,
                CourseId = dto.CourseId
            });

            if (promoResult.Valid)
            {
                amount = promoResult.FinalAmount;

                // Track usage count in DB if registered entity exists
                var promoEntity = await _context.PromoCodes.FirstOrDefaultAsync(p => p.Code.ToLower() == promoResult.Code.ToLower());
                if (promoEntity != null)
                {
                    if (_context.Database.IsRelational())
                    {
                        var updatedRows = await _context.PromoCodes
                            .Where(p => p.Id == promoEntity.Id && p.CurrentUsageCount < p.MaxUsageCount)
                            .ExecuteUpdateAsync(s => s
                                .SetProperty(p => p.CurrentUsageCount, p => p.CurrentUsageCount + 1)
                                .SetProperty(p => p.UpdatedAt, (DateTime?)DateTime.UtcNow));

                        if (updatedRows == 0)
                        {
                            throw new InvalidOperationException("This promo code has reached its maximum usage limit.");
                        }
                    }
                    else
                    {
                        promoEntity.CurrentUsageCount++;
                    }
                }
            }
        }

        var transactionId = $"txn_{Guid.NewGuid():N}";
        var now = DateTime.UtcNow;
        var normalizedIp = string.IsNullOrWhiteSpace(clientIpAddress) ? null : clientIpAddress.Trim();
        if (normalizedIp != null && normalizedIp.Length > 64)
        {
            normalizedIp = normalizedIp[..64];
        }

        var order = new Order
        {
            UserId = userId,
            CourseId = dto.CourseId,
            OrderType = "CoursePurchase",
            Amount = amount,
            Currency = "USD",
            PaymentStatus = PaymentStatus.Pending,
            TransactionId = transactionId,
            CreatedAt = now,
            RefundPolicyAccepted = true,
            RefundPolicyAcceptedAt = now,
            RefundPolicyVersion = "v1-14d-20pct",
            RefundPolicyIpAddress = normalizedIp
        };

        _context.Orders.Add(order);
        await _context.SaveChangesAsync();

        return new CheckoutResponseDto
        {
            OrderId = order.Id,
            Amount = order.Amount,
            Currency = order.Currency,
            Status = order.PaymentStatus.ToString(),
            TransactionId = transactionId,
            CheckoutUrl = $"/checkout/session/{transactionId}"
        };
    }

    public async Task<bool> HandlePaymentWebhookAsync(PaymentWebhookDto dto)
    {
        var order = await _context.Orders.FirstOrDefaultAsync(o => o.TransactionId == dto.TransactionId);
        if (order == null)
            return false;

        if (order.PaymentStatus == PaymentStatus.Refunded)
            return false;

        var isSubscriptionOrder = string.Equals(order.OrderType, "Subscription", StringComparison.OrdinalIgnoreCase);

        if (order.PaymentStatus == PaymentStatus.Paid)
        {
            // Subscription orders reserve FulfilledAt for SubscribeAsync replay protection.
            if (!order.FulfilledAt.HasValue && !isSubscriptionOrder)
            {
                order.FulfilledAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();
            }
            return true; // Already processed idempotent webhook
        }

        if (dto.Status.Equals("Paid", StringComparison.OrdinalIgnoreCase) ||
            dto.EventType.Equals("payment.succeeded", StringComparison.OrdinalIgnoreCase))
        {
            order.PaymentStatus = PaymentStatus.Paid;

            if (!isSubscriptionOrder)
            {
                order.FulfilledAt ??= DateTime.UtcNow;
            }

            // Automatically grant enrollment to user if order is for a specific course
            string? purchasedCourseTitle = null;
            if (order.CourseId.HasValue)
            {
                await _enrollmentService.EnrollUserAsync(order.UserId, order.CourseId.Value);
                purchasedCourseTitle = await _context.Courses
                    .AsNoTracking()
                    .Where(c => c.Id == order.CourseId.Value)
                    .Select(c => c.Title)
                    .FirstOrDefaultAsync();
            }
            await _context.SaveChangesAsync();

            var paymentMessage = order.CourseId.HasValue
                ? $"თქვენ წარმატებით შეიძინეთ კურსი «{purchasedCourseTitle ?? "კურსი"}» ({order.Amount:0.##} {order.Currency})."
                : $"გამოწერის ({order.SubscriptionPlan ?? "Pro"}) გადახდა ({order.Amount:0.##} {order.Currency}) დადასტურდა.";

            await _notificationService.NotifyUserAsync(
                order.UserId,
                NotificationType.Payment,
                "გადახდა წარმატებით შესრულდა",
                paymentMessage,
                courseId: order.CourseId,
                targetPage: order.CourseId.HasValue ? "course-detail" : "membership");

            return true;
        }

        order.PaymentStatus = PaymentStatus.Failed;
        await _context.SaveChangesAsync();

        await _notificationService.NotifyUserAsync(
            order.UserId,
            NotificationType.Payment,
            "გადახდა ვერ შესრულდა",
            $"თქვენი გადახდა ({order.Amount:0.##} {order.Currency}) ვერ დასრულდა. გთხოვთ სცადოთ თავიდან.",
            courseId: order.CourseId,
            targetPage: order.CourseId.HasValue ? "course-detail" : "membership");

        return false;
    }
}
