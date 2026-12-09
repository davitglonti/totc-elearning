using System.Security.Cryptography;
using System.Text;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Google.Apis.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Elearning.Infrastructure.Services;

public partial class AuthService
{
    public async Task<ReferralValidationDto> ValidateReferralCodeAsync(string code)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            return new ReferralValidationDto { Valid = false, Code = string.Empty };
        }

        var normalized = code.Trim().ToUpperInvariant();
        var referrer = await FindReferrerByCodeAsync(normalized);
        if (referrer == null)
        {
            return new ReferralValidationDto { Valid = false, Code = normalized };
        }

        var firstName = (referrer.FullName ?? string.Empty).Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
        return new ReferralValidationDto
        {
            Valid = true,
            Code = referrer.ReferralCode ?? normalized,
            ReferrerName = firstName
        };
    }

    private async Task<User?> FindReferrerByCodeAsync(string normalizedCode)
    {
        var referrer = await _context.Users
            .FirstOrDefaultAsync(u => u.ReferralCode != null && u.ReferralCode.ToUpper() == normalizedCode);

        if (referrer != null) return referrer;

        // Backward-compatibility fallback for users whose ReferralCode has not yet been backfilled from GUID prefix
        if (normalizedCode.Length == 8)
        {
            var candidates = await _context.Users
                .Where(u => u.ReferralCode == null || u.ReferralCode == string.Empty)
                .ToListAsync();

            var matched = candidates
                .Where(u => u.Id.ToString("N").StartsWith(normalizedCode, StringComparison.OrdinalIgnoreCase))
                .ToList();

            if (matched.Count == 1)
            {
                await EnsureUserReferralCodeAsync(matched[0]);
                return matched[0];
            }
        }

        return null;
    }

    private async Task<string> GenerateUniqueReferralCodeAsync(Guid userId)
    {
        var candidate = userId.ToString("N")[..8].ToUpperInvariant();
        while (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.ReferralCode == candidate && u.Id != userId))
        {
            candidate = Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
        }
        return candidate;
    }

    private async Task EnsureUserReferralCodeAsync(User user, bool saveImmediately = true)
    {
        if (!string.IsNullOrWhiteSpace(user.ReferralCode))
            return;

        user.ReferralCode = await GenerateUniqueReferralCodeAsync(user.Id);
        if (saveImmediately)
        {
            await _context.SaveChangesAsync();
        }
    }

    private static DateTime EnsureUtc(DateTime value)
    {
        return value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
    }

    public async Task<SessionRevokeResponseDto> LogoutAllDevicesAsync(Guid userId, string? keepDeviceId = null, string? ipAddress = null, string? userAgent = null)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
            throw new KeyNotFoundException("User not found.");

        user.TokenVersion++;
        user.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        await _deviceSecurityService.RevokeAllOtherDevicesAsync(userId, keepDeviceId, ipAddress, userAgent);

        var freshToken = _tokenService?.GenerateToken(user);
        return new SessionRevokeResponseDto
        {
            Success = true,
            Message = "ყველა სხვა აქტიური სესია და მოწყობილობა წარმატებით გამოეთიშა.",
            NewToken = freshToken
        };
    }

    public async Task<object> ExportUserDataAsync(Guid userId)
    {
        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            throw new KeyNotFoundException("User not found.");

        var enrollments = await _context.Enrollments
            .AsNoTracking()
            .Include(e => e.Course)
            .Where(e => e.UserId == userId)
            .Select(e => new
            {
                e.CourseId,
                CourseTitle = e.Course != null ? e.Course.Title : string.Empty,
                e.EnrolledAt,
                e.IsCompleted,
                e.CompletedAt,
                e.TotalWatchedSeconds
            })
            .ToListAsync();

        var certificates = await _context.Certificates
            .AsNoTracking()
            .Include(c => c.Course)
            .Where(c => c.UserId == userId)
            .Select(c => new
            {
                c.CertificateNumber,
                CourseTitle = c.Course != null ? c.Course.Title : string.Empty,
                c.IssuedAt
            })
            .ToListAsync();

        var orders = await _context.Orders
            .AsNoTracking()
            .Include(o => o.Course)
            .Where(o => o.UserId == userId)
            .OrderByDescending(o => o.CreatedAt)
            .Select(o => new
            {
                o.Id,
                o.OrderType,
                Item = o.Course != null ? o.Course.Title : (o.SubscriptionPlan ?? "Subscription"),
                o.Amount,
                o.Currency,
                PaymentStatus = o.PaymentStatus.ToString(),
                RefundStatus = o.RefundStatus.ToString(),
                o.TransactionId,
                o.CreatedAt
            })
            .ToListAsync();

        var paymentMethods = await _context.UserPaymentMethods
            .AsNoTracking()
            .Where(pm => pm.UserId == userId)
            .Select(pm => new
            {
                pm.Brand,
                pm.Last4,
                pm.ExpiryMonth,
                pm.ExpiryYear,
                pm.CardholderName,
                pm.BankLabel,
                pm.IsDefault
            })
            .ToListAsync();

        return new
        {
            ExportedAt = DateTime.UtcNow,
            Profile = await MapToProfileAsync(user),
            Enrollments = enrollments,
            Certificates = certificates,
            Orders = orders,
            SavedPaymentMethods = paymentMethods
        };
    }

    public async Task DeleteAccountAsync(Guid userId, DeleteAccountDto dto)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null)
            throw new KeyNotFoundException("User not found.");

        if (!string.Equals(dto?.ConfirmEmail?.Trim(), user.Email, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("დასადასტურებლად შეყვანილი ელ-ფოსტა არ ემთხვევა თქვენს ანგარიშს.");
        }

        if (!string.IsNullOrWhiteSpace(dto?.CurrentPassword) &&
            !BCrypt.Net.BCrypt.Verify(dto.CurrentPassword, user.PasswordHash))
        {
            throw new InvalidOperationException("მიმდინარე პაროლი არასწორია.");
        }

        if (user.Role == UserRole.Admin)
        {
            var otherAdmins = await _context.Users.CountAsync(u => u.Role == UserRole.Admin && u.Id != user.Id);
            if (otherAdmins == 0)
            {
                throw new InvalidOperationException("ბოლო ადმინისტრატორის ანგარიშის წაშლა შეუძლებელია.");
            }
        }

        // Remove saved payment methods
        var methods = await _context.UserPaymentMethods
            .Where(pm => pm.UserId == user.Id)
            .ToListAsync();
        if (methods.Count > 0)
        {
            _context.UserPaymentMethods.RemoveRange(methods);
        }

        // Detach organization seat memberships cleanly
        var orgMemberships = await _context.OrganizationMembers
            .Where(m => m.UserId == user.Id)
            .ToListAsync();
        foreach (var member in orgMemberships)
        {
            member.Status = OrganizationMemberStatus.Revoked;
            member.ConsumesSeat = false;
            member.UserId = null;
        }

        // Revoke active subscriptions and anonymize PII while retaining financial audit integrity
        user.IsSubscribed = false;
        user.SubscriptionPlan = "None";
        user.SubscriptionExpiresAt = null;
        user.HasAiSubscription = false;
        user.AiSubscriptionPlan = "None";
        user.AiSubscriptionExpiresAt = null;
        user.TokenVersion++;
        user.FullName = "Deleted User";
        user.Email = $"deleted-{user.Id:N}@deleted.totc.local";
        user.AvatarUrl = null;
        user.Headline = null;
        user.Bio = null;
        user.Education = null;
        user.Experience = null;
        user.Website = null;
        user.ReferralCode = null;
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString("N"));
        user.PasswordResetTokenHash = null;
        user.EmailVerificationTokenHash = null;

        _context.Users.Remove(user);
        await _context.SaveChangesAsync();
    }
}
