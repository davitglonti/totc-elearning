using System.Text.Json;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Implements subscription management, checkout session initiation, and plan activation.
/// </summary>
public class SubscriptionService : ISubscriptionService
{
    private readonly ElearningDbContext _context;
    private readonly ISettingsService? _settingsService;
    private readonly INotificationService _notificationService;

    public SubscriptionService(
        ElearningDbContext context,
        ISettingsService? settingsService = null,
        INotificationService? notificationService = null)
    {
        _context = context;
        _settingsService = settingsService;
        _notificationService = notificationService ?? new NotificationService(_context);
    }

    private async Task<(decimal Amount, string Currency)> ResolvePlanPriceAsync(string plan, bool isAnnual)
    {
        if (string.Equals(plan, "Free", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(plan, "Enterprise", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException($"Plan '{plan}' cannot be activated through paid subscription checkout.");
        }

        if (_settingsService != null)
        {
            try
            {
                var settings = await _settingsService.GetSettingsAsync();
                if (!string.IsNullOrWhiteSpace(settings.MembershipContentJson))
                {
                    using var doc = JsonDocument.Parse(settings.MembershipContentJson);
                    var hasPlans = doc.RootElement.TryGetProperty("plans", out var plansEl) && plansEl.ValueKind == JsonValueKind.Array;

                    if (string.Equals(plan, "AiAddon", StringComparison.OrdinalIgnoreCase))
                    {
                        if (doc.RootElement.TryGetProperty("aiSection", out var aiOnlyEl) && aiOnlyEl.ValueKind == JsonValueKind.Object)
                        {
                            var addonKey = isAnnual ? "annualMonthlyAddonPrice" : "monthlyAddonPrice";
                            if (aiOnlyEl.TryGetProperty(addonKey, out var addonEl) && addonEl.TryGetDecimal(out var addonVal) && addonVal > 0)
                            {
                                return (isAnnual ? addonVal * 12m : addonVal, "GEL");
                            }
                        }
                        return (isAnnual ? 17.00m * 12m : 20.00m, "GEL");
                    }

                    if (string.Equals(plan, "ProAI", StringComparison.OrdinalIgnoreCase))
                    {
                        var proBase = hasPlans ? TryMatchPlanPrice(plansEl, "Pro", isAnnual) : null;
                        var baseAmount = proBase?.Amount ?? (isAnnual ? 588.00m : 65.00m);

                        if (doc.RootElement.TryGetProperty("aiSection", out var aiSecEl) && aiSecEl.ValueKind == JsonValueKind.Object)
                        {
                            var addonKey = isAnnual ? "annualMonthlyAddonPrice" : "monthlyAddonPrice";
                            if (aiSecEl.TryGetProperty(addonKey, out var addonEl) && addonEl.TryGetDecimal(out var addonVal) && addonVal >= 0)
                            {
                                var totalAddon = isAnnual ? addonVal * 12m : addonVal;
                                return (baseAmount + totalAddon, "GEL");
                            }
                            if (aiSecEl.TryGetProperty("plans", out var aiPlansEl) && aiPlansEl.ValueKind == JsonValueKind.Array)
                            {
                                var foundAi = TryMatchPlanPrice(aiPlansEl, plan, isAnnual);
                                if (foundAi.HasValue) return foundAi.Value;
                            }
                        }

                        var defaultAddon = isAnnual ? 17.00m * 12m : 20.00m;
                        return (baseAmount + defaultAddon, "GEL");
                    }

                    if (hasPlans)
                    {
                        var found = TryMatchPlanPrice(plansEl, plan, isAnnual);
                        if (found.HasValue) return found.Value;
                    }
                }
            }
            catch
            {
                // Fall back to default GEL pricing if CMS JSON is unavailable or malformed
            }
        }

        if (string.Equals(plan, "AiAddon", StringComparison.OrdinalIgnoreCase))
        {
            return (isAnnual ? 276.00m : 29.00m, "GEL");
        }
        if (string.Equals(plan, "ProAI", StringComparison.OrdinalIgnoreCase))
        {
            return (isAnnual ? 792.00m : 85.00m, "GEL");
        }

        return (isAnnual ? 588.00m : 65.00m, "GEL");
    }

    private static (decimal Amount, string Currency)? TryMatchPlanPrice(JsonElement plansArray, string plan, bool isAnnual)
    {
        foreach (var item in plansArray.EnumerateArray())
        {
            var planId = item.TryGetProperty("planId", out var pid) ? pid.GetString() : null;
            if (string.Equals(planId, plan, StringComparison.OrdinalIgnoreCase))
            {
                if (isAnnual)
                {
                    if (item.TryGetProperty("annualMonthlyPrice", out var annMon) && annMon.TryGetDecimal(out var annMonVal) && annMonVal > 0)
                        return (Math.Round(annMonVal * 12m, 2, MidpointRounding.AwayFromZero), "GEL");
                    if (item.TryGetProperty("annualFullPrice", out var ann) && ann.TryGetDecimal(out var annVal) && annVal > 0)
                        return (annVal, "GEL");
                }
                if (!isAnnual && item.TryGetProperty("monthlyPrice", out var mon) && mon.TryGetDecimal(out var monVal) && monVal > 0)
                    return (monVal, "GEL");
            }
        }

        return null;
    }

    public async Task<SubscribeResponseDto> SubscribeAsync(Guid userId, SubscribeRequestDto dto)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null) throw new KeyNotFoundException("User not found.");

        var plan = string.IsNullOrWhiteSpace(dto.Plan) ? "Pro" : dto.Plan.Trim();
        var isAnnual = string.Equals(dto.BillingCycle?.Trim(), "annual", StringComparison.OrdinalIgnoreCase);
        var normalizedCycle = isAnnual ? "annual" : "monthly";
        var (expectedAmount, currency) = await ResolvePlanPriceAsync(plan, isAnnual);

        // Block direct unpaid self-activation: mandate verified payment session
        if (string.IsNullOrWhiteSpace(dto.PaymentSessionId))
        {
            string? pendingReferralCode = null;
            if (!string.IsNullOrWhiteSpace(dto.ReferralCode))
            {
                pendingReferralCode = dto.ReferralCode.Trim().ToUpperInvariant();
                var referrerCheck = await FindReferrerByCodeAsync(pendingReferralCode);
                if (referrerCheck == null)
                {
                    throw new InvalidOperationException("მითითებული რეფერალური კოდი არასწორია ან ვერ მოიძებნა.");
                }
                if (referrerCheck.Id == user.Id)
                {
                    throw new InvalidOperationException("საკუთარი რეფერალური კოდის გამოყენება შეუძლებელია.");
                }
                if (user.ReferralRewardClaimed)
                {
                    throw new InvalidOperationException("თქვენ უკვე ისარგებლეთ რეფერალური ბონუსით.");
                }
            }

            var pendingTransactionId = $"sub_{Guid.NewGuid():N}";
            var pendingOrder = new Order
            {
                UserId = user.Id,
                CourseId = null,
                OrderType = "Subscription",
                SubscriptionPlan = plan,
                BillingCycle = normalizedCycle,
                ReferralCode = pendingReferralCode,
                Amount = expectedAmount,
                Currency = currency,
                PaymentStatus = PaymentStatus.Pending,
                TransactionId = pendingTransactionId,
                CreatedAt = DateTime.UtcNow
            };
            _context.Orders.Add(pendingOrder);
            await _context.SaveChangesAsync();

            throw new SubscriptionPaymentRequiredException(
                "Direct subscription self-activation without payment is prohibited. Please complete payment via checkout session.",
                pendingOrder.Id,
                pendingTransactionId,
                pendingOrder.Amount,
                $"/checkout/session/{pendingTransactionId}");
        }

        // Validate the payment session order (prevent replay and plan/cycle escalation)
        var paidOrder = await _context.Orders.FirstOrDefaultAsync(o =>
            o.TransactionId == dto.PaymentSessionId &&
            o.UserId == user.Id &&
            o.OrderType == "Subscription");

        if (paidOrder == null || paidOrder.PaymentStatus != PaymentStatus.Paid)
        {
            throw new UnauthorizedAccessException("Invalid or unpaid subscription payment session. Subscription activation requires a verified paid order.");
        }

        if (paidOrder.FulfilledAt.HasValue)
        {
            throw new InvalidOperationException("This subscription payment session has already been redeemed.");
        }

        if (!string.IsNullOrWhiteSpace(paidOrder.SubscriptionPlan) &&
            !string.Equals(paidOrder.SubscriptionPlan, plan, StringComparison.OrdinalIgnoreCase))
        {
            throw new UnauthorizedAccessException("Paid session plan does not match requested subscription plan.");
        }

        if (!string.IsNullOrWhiteSpace(paidOrder.BillingCycle) &&
            !string.Equals(paidOrder.BillingCycle, normalizedCycle, StringComparison.OrdinalIgnoreCase))
        {
            throw new UnauthorizedAccessException("Paid session billing cycle does not match requested billing cycle.");
        }

        if (paidOrder.Amount < expectedAmount)
        {
            throw new UnauthorizedAccessException("Paid amount is insufficient for the requested subscription plan and billing cycle.");
        }

        var now = DateTime.UtcNow;
        var expiresAt = now.AddMonths(isAnnual ? 12 : 1);
        var isAiAddonOnly = string.Equals(plan, "AiAddon", StringComparison.OrdinalIgnoreCase);
        var isProPackage = string.Equals(plan, "Pro", StringComparison.OrdinalIgnoreCase) || string.Equals(plan, "ProAI", StringComparison.OrdinalIgnoreCase);
        var includesAi = isAiAddonOnly || string.Equals(plan, "ProAI", StringComparison.OrdinalIgnoreCase);

        // 1. Mark order fulfilled atomically and update user subscription state
        // AiAddon activates AI assistant access without bypassing full-catalog course paywalls.
        paidOrder.FulfilledAt = now;
        if (!isAiAddonOnly)
        {
            user.IsSubscribed = true;
            user.SubscriptionPlan = plan;
            user.SubscriptionExpiresAt = expiresAt;
        }
        if (includesAi)
        {
            var aiBase = (user.HasAiSubscription && user.AiSubscriptionExpiresAt.HasValue && user.AiSubscriptionExpiresAt.Value > now)
                ? user.AiSubscriptionExpiresAt.Value
                : now;
            user.HasAiSubscription = true;
            user.AiSubscriptionPlan = plan;
            user.AiSubscriptionExpiresAt = aiBase.AddMonths(isAnnual ? 12 : 1);
        }

        if (string.IsNullOrWhiteSpace(user.ReferralCode))
        {
            user.ReferralCode = await GenerateUniqueReferralCodeAsync(user.Id);
        }

        // 1b. Referral reward: if user purchases a Pro package (Pro or ProAI) and was referred (via signup or checkout code),
        // grant BOTH the buyer and the referrer 1 month of AI subscription (one-time per referred user).
        User? referrerUser = null;
        var referralBonusGranted = false;
        string? referralBonusMessage = null;

        if (isProPackage && !user.ReferralRewardClaimed)
        {
            if (user.ReferredByUserId.HasValue)
            {
                referrerUser = await _context.Users.FindAsync(user.ReferredByUserId.Value);
            }
            else
            {
                var candidateCode = !string.IsNullOrWhiteSpace(dto.ReferralCode) ? dto.ReferralCode : paidOrder.ReferralCode;
                if (!string.IsNullOrWhiteSpace(candidateCode))
                {
                    var hasPriorProOrder = await _context.Orders.AnyAsync(o =>
                        o.UserId == user.Id &&
                        o.Id != paidOrder.Id &&
                        o.OrderType == "Subscription" &&
                        o.FulfilledAt != null &&
                        (o.SubscriptionPlan == "Pro" || o.SubscriptionPlan == "ProAI"));

                    if (!hasPriorProOrder)
                    {
                        var foundReferrer = await FindReferrerByCodeAsync(candidateCode.Trim().ToUpperInvariant());
                        if (foundReferrer != null && foundReferrer.Id != user.Id)
                        {
                            referrerUser = foundReferrer;
                            user.ReferredByUserId = foundReferrer.Id;
                            user.ReferredByCode = foundReferrer.ReferralCode ?? candidateCode.Trim().ToUpperInvariant();
                        }
                    }
                }
            }

            if (referrerUser != null && referrerUser.Id != user.Id)
            {
                GrantReferralAiMonth(user, now);
                GrantReferralAiMonth(referrerUser, now);
                if (string.IsNullOrWhiteSpace(referrerUser.ReferralCode))
                {
                    referrerUser.ReferralCode = await GenerateUniqueReferralCodeAsync(referrerUser.Id);
                }

                user.ReferralRewardClaimed = true;
                user.ReferralRewardGrantedAt = now;
                referralBonusGranted = true;
                referralBonusMessage = "🎁 რეფერალური ბონუსი გააქტიურდა! თქვენც და მომწვევსაც მიიღეთ 1-თვიანი უფასო AI გამოწერა.";
            }
        }

        // 2. Count published courses for feedback
        var publishedCoursesCount = await _context.Courses
            .CountAsync(c => c.IsPublished);

        await _context.SaveChangesAsync();

        await _notificationService.NotifyUserAsync(
            user.Id,
            NotificationType.Payment,
            "გამოწერა გააქტიურდა",
            $"თქვენი «{plan}» გამოწერა ({(isAnnual ? "წლიური" : "ყოველთვიური")}) წარმატებით გააქტიურდა.",
            targetPage: "membership");

        if (referralBonusGranted && referrerUser != null)
        {
            await _notificationService.NotifyUserAsync(
                user.Id,
                NotificationType.Payment,
                "🎁 რეფერალური 1-თვიანი AI ბონუსი",
                "რეფერალური პროგრამით გადმოგეცათ 1-თვიანი უფასო AI გამოწერა!",
                targetPage: "dashboard");

            await _notificationService.NotifyUserAsync(
                referrerUser.Id,
                NotificationType.Payment,
                "🎁 რეფერალური ბონუსი: +1 თვე AI გამოწერა",
                $"თქვენს მიერ მოწვეულმა მომხმარებელმა ({user.FullName}) შეიძინა Pro პაკეტი — ორივეს გაგიაქტიურდათ 1-თვიანი უფასო AI გამოწერა!",
                targetPage: "dashboard");
        }

        var hasActiveCourseSub = user.IsSubscribed && (user.SubscriptionExpiresAt == null || user.SubscriptionExpiresAt > now);
        var hasActiveAiSub = user.HasAiSubscription && (user.AiSubscriptionExpiresAt == null || user.AiSubscriptionExpiresAt > now);
        var activeMemberships = await _context.OrganizationMembers
            .AsNoTracking()
            .Include(m => m.Organization)
            .Where(m =>
                m.UserId == userId
                && m.Status == OrganizationMemberStatus.Active
                && !m.IsDeleted
                && m.Organization != null
                && !m.Organization.IsDeleted)
            .OrderBy(m => m.Organization!.Name)
            .ToListAsync();

        var managedOrganizations = activeMemberships
            .Where(m => m.OrgRole == OrganizationRole.OrgAdmin)
            .Select(m => m.Organization!)
            .GroupBy(o => o.Id)
            .Select(g => g.First())
            .Select(o => new ManagedOrganizationSummaryDto
            {
                OrganizationId = o.Id,
                OrganizationName = o.Name,
                IsActive = o.IsActive,
                IncludesAiAccess = o.IncludesAiAccess,
                SeatLimit = o.SeatLimit,
                SubscriptionEndAt = o.SubscriptionEndAt
            })
            .ToList();

        var activeCourseOrg = activeMemberships
            .Where(m =>
                m.ConsumesSeat
                && m.Organization!.IsActive
                && DateTime.SpecifyKind(m.Organization.SubscriptionStartAt, DateTimeKind.Utc) <= now
                && DateTime.SpecifyKind(m.Organization.SubscriptionEndAt, DateTimeKind.Utc) > now)
            .Select(m => m.Organization!)
            .FirstOrDefault();

        var activeAiOrg = activeMemberships
            .Where(m =>
                (m.ConsumesSeat || m.OrgRole == OrganizationRole.OrgAdmin)
                && m.Organization!.IsActive
                && m.Organization.IncludesAiAccess
                && DateTime.SpecifyKind(m.Organization.SubscriptionStartAt, DateTimeKind.Utc) <= now
                && DateTime.SpecifyKind(m.Organization.SubscriptionEndAt, DateTimeKind.Utc) > now)
            .OrderByDescending(m => m.Organization!.SubscriptionEndAt)
            .Select(m => m.Organization!)
            .FirstOrDefault();

        var effectiveAiActive = hasActiveAiSub || activeAiOrg != null;

        var successfulReferralsCount = await _context.Users
            .AsNoTracking()
            .CountAsync(u => u.ReferredByUserId == user.Id && u.ReferralRewardClaimed);

        var userProfile = new UserProfileDto
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role.ToString(),
            AvatarUrl = user.AvatarUrl,
            Bio = user.Bio,
            IsSubscribed = hasActiveCourseSub,
            SubscriptionPlan = user.SubscriptionPlan,
            SubscriptionExpiresAt = user.SubscriptionExpiresAt,
            HasAiSubscription = effectiveAiActive,
            AiSubscriptionPlan = hasActiveAiSub
                ? user.AiSubscriptionPlan
                : (activeAiOrg != null ? "B2B Enterprise AI Pro" : user.AiSubscriptionPlan),
            AiSubscriptionExpiresAt = hasActiveAiSub
                ? user.AiSubscriptionExpiresAt
                : (activeAiOrg?.SubscriptionEndAt ?? user.AiSubscriptionExpiresAt),
            ReferralCode = user.ReferralCode,
            HasPendingReferralBonus = user.ReferredByUserId.HasValue && !user.ReferralRewardClaimed,
            ReferralRewardClaimed = user.ReferralRewardClaimed,
            SuccessfulReferralsCount = successfulReferralsCount,
            IsOrgAdmin = managedOrganizations.Count > 0,
            HasActiveOrganizationAccess = activeCourseOrg != null,
            ActiveOrganizationName = activeCourseOrg?.Name,
            ManagedOrganizations = managedOrganizations,
            CreatedAt = user.CreatedAt
        };

        return new SubscribeResponseDto
        {
            Success = true,
            Message = isAiAddonOnly
                ? "🤖 გილოცავთ! AI ასისტენტის გამოწერა გააქტიურდა."
                : $"🎉 Congratulations! Your {plan} subscription is active. All {publishedCoursesCount} courses are now fully unlocked!",
            Plan = plan,
            ExpiresAt = expiresAt,
            User = userProfile,
            UnlockedCoursesCount = isAiAddonOnly ? 0 : publishedCoursesCount,
            ReferralBonusGranted = referralBonusGranted,
            ReferralBonusMessage = referralBonusMessage
        };
    }

    private static void GrantReferralAiMonth(User targetUser, DateTime now)
    {
        var wasAlreadyActive = targetUser.HasAiSubscription
            && (targetUser.AiSubscriptionExpiresAt == null || targetUser.AiSubscriptionExpiresAt > now);

        if (wasAlreadyActive && targetUser.AiSubscriptionExpiresAt == null)
        {
            return;
        }

        var baseDate = (wasAlreadyActive && targetUser.AiSubscriptionExpiresAt.HasValue)
            ? targetUser.AiSubscriptionExpiresAt.Value
            : now;

        targetUser.HasAiSubscription = true;
        if (string.IsNullOrWhiteSpace(targetUser.AiSubscriptionPlan) ||
            string.Equals(targetUser.AiSubscriptionPlan, "None", StringComparison.OrdinalIgnoreCase))
        {
            targetUser.AiSubscriptionPlan = "ReferralAI";
        }
        targetUser.AiSubscriptionExpiresAt = baseDate.AddMonths(1);
    }

    private async Task<User?> FindReferrerByCodeAsync(string normalizedCode)
    {
        var referrer = await _context.Users
            .FirstOrDefaultAsync(u => u.ReferralCode != null && u.ReferralCode.ToUpper() == normalizedCode);

        if (referrer != null) return referrer;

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
                if (string.IsNullOrWhiteSpace(matched[0].ReferralCode))
                {
                    matched[0].ReferralCode = await GenerateUniqueReferralCodeAsync(matched[0].Id);
                }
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

    public async Task<bool> CancelSubscriptionAsync(Guid userId)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user == null) throw new KeyNotFoundException("User not found.");

        user.IsSubscribed = false;
        user.SubscriptionPlan = "None";
        user.SubscriptionExpiresAt = null;
        user.HasAiSubscription = false;
        user.AiSubscriptionPlan = "None";
        user.AiSubscriptionExpiresAt = null;

        await _context.SaveChangesAsync();

        await _notificationService.NotifyUserAsync(
            user.Id,
            NotificationType.Payment,
            "გამოწერა გაუქმდა",
            "თქვენი გამოწერა გაუქმდა.",
            targetPage: "membership");
        return true;
    }

    public async Task<SubscriptionStatusDto> GetSubscriptionStatusAsync(Guid userId)
    {
        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user == null) throw new KeyNotFoundException("User not found.");

        var now = DateTime.UtcNow;
        var isActive = user.IsSubscribed && (user.SubscriptionExpiresAt == null || user.SubscriptionExpiresAt > now);
        var personalAiActive = user.HasAiSubscription && (user.AiSubscriptionExpiresAt == null || user.AiSubscriptionExpiresAt > now);
        var orgAiExpiry = personalAiActive
            ? null
            : await CourseAccessService.GetActiveOrganizationAiExpiryAsync(_context, userId);
        var isAiActive = personalAiActive || orgAiExpiry.HasValue;

        return new SubscriptionStatusDto
        {
            IsSubscribed = isActive,
            Plan = user.SubscriptionPlan ?? "None",
            ExpiresAt = user.SubscriptionExpiresAt,
            HasAiSubscription = isAiActive,
            AiPlan = personalAiActive
                ? (user.AiSubscriptionPlan ?? "None")
                : (orgAiExpiry.HasValue ? "B2B Enterprise AI Pro" : (user.AiSubscriptionPlan ?? "None")),
            AiExpiresAt = personalAiActive ? user.AiSubscriptionExpiresAt : (orgAiExpiry ?? user.AiSubscriptionExpiresAt)
        };
    }
}
