using Elearning.Application.DTOs;
using Elearning.Domain.Entities;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Service governing 14-day refund protection, usage-gated escrow buffer release,
/// resource download tracking, student refund requests, and admin refund processing.
/// </summary>
public interface IRefundService
{
    Task<RefundEligibilityDto> EvaluateOrderEligibilityAsync(Order order, int? refundBufferDaysOverride = null);
    Task<Dictionary<Guid, RefundEligibilityDto>> EvaluateOrdersEligibilityBatchAsync(IEnumerable<Order> orders);
    Task<List<StudentOrderRefundDto>> GetStudentOrdersAsync(Guid userId);
    Task<StudentOrderRefundDto> RequestRefundAsync(Guid userId, Guid orderId, string reason);
    Task<ProcessRefundResponseDto> ProcessRefundAsync(Guid adminUserId, Guid orderId, ProcessRefundDto dto);
    Task MarkCourseResourceDownloadedAsync(Guid userId, string fileName);
}
