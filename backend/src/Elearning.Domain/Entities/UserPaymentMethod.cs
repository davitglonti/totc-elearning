using Elearning.Domain.Common;

namespace Elearning.Domain.Entities;

/// <summary>
/// Stores tokenized/masked payment card metadata for a user (never stores full PAN or CVC).
/// </summary>
public class UserPaymentMethod : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public string Brand { get; set; } = "Card"; // Visa, Mastercard, Amex, Discover, Card
    public string Last4 { get; set; } = string.Empty;
    public int ExpiryMonth { get; set; }
    public int ExpiryYear { get; set; }
    public string CardholderName { get; set; } = string.Empty;
    public string? BankLabel { get; set; }
    public bool IsDefault { get; set; } = false;
}
