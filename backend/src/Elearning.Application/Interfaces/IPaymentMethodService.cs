using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Service for managing user saved payment methods securely (masked PAN metadata only).
/// </summary>
public interface IPaymentMethodService
{
    Task<List<PaymentMethodDto>> GetUserPaymentMethodsAsync(Guid userId);
    Task<PaymentMethodDto> AddPaymentMethodAsync(Guid userId, AddPaymentMethodDto dto);
    Task<List<PaymentMethodDto>> SetDefaultPaymentMethodAsync(Guid userId, Guid paymentMethodId);
    Task<bool> DeletePaymentMethodAsync(Guid userId, Guid paymentMethodId);
}
