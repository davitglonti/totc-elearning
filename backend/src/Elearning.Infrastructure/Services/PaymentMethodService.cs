using System.Text.RegularExpressions;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Validates and stores masked card metadata (Brand + Last4) without persisting full PAN or CVC.
/// </summary>
public class PaymentMethodService : IPaymentMethodService
{
    private readonly ElearningDbContext _context;

    public PaymentMethodService(ElearningDbContext context)
    {
        _context = context;
    }

    public async Task<List<PaymentMethodDto>> GetUserPaymentMethodsAsync(Guid userId)
    {
        return await _context.UserPaymentMethods
            .AsNoTracking()
            .Where(pm => pm.UserId == userId)
            .OrderByDescending(pm => pm.IsDefault)
            .ThenByDescending(pm => pm.CreatedAt)
            .Select(pm => MapDto(pm))
            .ToListAsync();
    }

    public async Task<PaymentMethodDto> AddPaymentMethodAsync(Guid userId, AddPaymentMethodDto dto)
    {
        if (dto == null) throw new ArgumentNullException(nameof(dto));

        var digits = Regex.Replace(dto.CardNumber ?? string.Empty, @"\D", "");
        if (digits.Length < 13 || digits.Length > 19 || !IsValidLuhn(digits))
        {
            throw new ArgumentException("ბარათის ნომერი არასწორია. გთხოვთ გადაამოწმოთ ციფრები.");
        }

        var now = DateTime.UtcNow;
        if (dto.ExpiryMonth < 1 || dto.ExpiryMonth > 12)
        {
            throw new ArgumentException("მოქმედების თვე უნდა იყოს 01-დან 12-მდე.");
        }

        var normalizedYear = dto.ExpiryYear < 100 ? 2000 + dto.ExpiryYear : dto.ExpiryYear;
        var cardExpiryEnd = new DateTime(normalizedYear, dto.ExpiryMonth, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(1);
        if (cardExpiryEnd <= now)
        {
            throw new ArgumentException("მითითებული ბარათის მოქმედების ვადა ამოწურულია.");
        }

        var holder = (dto.CardholderName ?? string.Empty).Trim();
        if (holder.Length < 2)
        {
            throw new ArgumentException("გთხოვთ მიუთითოთ ბარათის მფლობელის სახელი.");
        }
        if (holder.Length > 120)
        {
            holder = holder[..120];
        }

        var bankLabel = string.IsNullOrWhiteSpace(dto.BankLabel) ? null : dto.BankLabel.Trim();
        if (bankLabel != null && bankLabel.Length > 50)
        {
            bankLabel = bankLabel[..50];
        }

        var last4 = digits[^4..];
        var brand = DetectCardBrand(digits);

        var existingMethods = await _context.UserPaymentMethods
            .Where(pm => pm.UserId == userId)
            .ToListAsync();

        var duplicate = existingMethods.FirstOrDefault(pm =>
            pm.Last4 == last4 && pm.ExpiryMonth == dto.ExpiryMonth && pm.ExpiryYear == normalizedYear);
        if (duplicate != null)
        {
            throw new InvalidOperationException("ეს ბარათი უკვე დამატებულია თქვენს ანგარიშზე.");
        }

        var shouldBeDefault = dto.SetAsDefault || existingMethods.Count == 0;
        if (shouldBeDefault)
        {
            foreach (var item in existingMethods.Where(m => m.IsDefault))
            {
                item.IsDefault = false;
            }
        }

        var entity = new UserPaymentMethod
        {
            UserId = userId,
            Brand = brand,
            Last4 = last4,
            ExpiryMonth = dto.ExpiryMonth,
            ExpiryYear = normalizedYear,
            CardholderName = holder,
            BankLabel = bankLabel,
            IsDefault = shouldBeDefault
        };

        _context.UserPaymentMethods.Add(entity);
        await _context.SaveChangesAsync();

        return MapDto(entity);
    }

    public async Task<List<PaymentMethodDto>> SetDefaultPaymentMethodAsync(Guid userId, Guid paymentMethodId)
    {
        var methods = await _context.UserPaymentMethods
            .Where(pm => pm.UserId == userId)
            .ToListAsync();

        var target = methods.FirstOrDefault(m => m.Id == paymentMethodId);
        if (target == null)
        {
            throw new KeyNotFoundException("გადახდის მეთოდი ვერ მოიძებნა.");
        }

        foreach (var item in methods)
        {
            item.IsDefault = item.Id == paymentMethodId;
        }

        await _context.SaveChangesAsync();

        return methods
            .OrderByDescending(pm => pm.IsDefault)
            .ThenByDescending(pm => pm.CreatedAt)
            .Select(MapDto)
            .ToList();
    }

    public async Task<bool> DeletePaymentMethodAsync(Guid userId, Guid paymentMethodId)
    {
        var methods = await _context.UserPaymentMethods
            .Where(pm => pm.UserId == userId)
            .OrderByDescending(pm => pm.CreatedAt)
            .ToListAsync();

        var target = methods.FirstOrDefault(m => m.Id == paymentMethodId);
        if (target == null)
        {
            throw new KeyNotFoundException("გადახდის მეთოდი ვერ მოიძებნა.");
        }

        var wasDefault = target.IsDefault;
        _context.UserPaymentMethods.Remove(target);

        if (wasDefault)
        {
            var nextDefault = methods.FirstOrDefault(m => m.Id != paymentMethodId);
            if (nextDefault != null)
            {
                nextDefault.IsDefault = true;
            }
        }

        await _context.SaveChangesAsync();
        return true;
    }

    private static PaymentMethodDto MapDto(UserPaymentMethod pm) => new()
    {
        Id = pm.Id,
        Brand = pm.Brand,
        Last4 = pm.Last4,
        ExpiryMonth = pm.ExpiryMonth,
        ExpiryYear = pm.ExpiryYear,
        CardholderName = pm.CardholderName,
        BankLabel = pm.BankLabel,
        IsDefault = pm.IsDefault,
        CreatedAt = pm.CreatedAt
    };

    private static string DetectCardBrand(string digits)
    {
        if (digits.StartsWith("4")) return "Visa";
        if (Regex.IsMatch(digits, @"^(5[1-5]|2(2[2-9][1-9]|2[3-9]\d|[3-6]\d\d|7([01]\d|20)))")) return "Mastercard";
        if (digits.StartsWith("34") || digits.StartsWith("37")) return "Amex";
        if (digits.StartsWith("6011") || digits.StartsWith("65")) return "Discover";
        return "Card";
    }

    private static bool IsValidLuhn(string digits)
    {
        int sum = 0;
        bool alternate = false;
        for (int i = digits.Length - 1; i >= 0; i--)
        {
            int n = digits[i] - '0';
            if (alternate)
            {
                n *= 2;
                if (n > 9) n -= 9;
            }
            sum += n;
            alternate = !alternate;
        }
        return sum % 10 == 0;
    }
}
