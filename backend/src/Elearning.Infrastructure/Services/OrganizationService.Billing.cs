using System.Net.Mail;
using System.Security.Cryptography;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Elearning.Domain.Entities;
using Elearning.Domain.Enums;
using Elearning.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;

namespace Elearning.Infrastructure.Services;

public partial class OrganizationService
{
    public async Task<List<OrganizationInvoiceDto>> GetOrganizationInvoicesAsync(Guid organizationId)
    {
        var orgExists = await _context.Organizations.AsNoTracking().AnyAsync(o => o.Id == organizationId);
        if (!orgExists)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        var invoices = await _context.OrganizationInvoices
            .AsNoTracking()
            .Where(i => i.OrganizationId == organizationId && !i.IsDeleted)
            .OrderByDescending(i => i.CreatedAt)
            .Take(200)
            .ToListAsync();

        return invoices.Select(MapToInvoiceDto).ToList();
    }

    public async Task<List<OrganizationInvoiceDto>> GetCompanyInvoicesAsync(Guid actorUserId, Guid? requestedOrganizationId = null)
    {
        var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);

        var invoices = await _context.OrganizationInvoices
            .AsNoTracking()
            .Where(i => i.OrganizationId == verifiedOrg.Id && !i.IsDeleted)
            .OrderByDescending(i => i.CreatedAt)
            .Take(200)
            .ToListAsync();

        return invoices.Select(MapToInvoiceDto).ToList();
    }

    public async Task<OrganizationInvoiceDto> GenerateInvoiceAsync(
        Guid actorUserId,
        Guid? requestedOrganizationId = null,
        string? notes = null,
        bool isSuperAdmin = false)
    {
        Guid targetOrgId;
        if (isSuperAdmin)
        {
            if (!requestedOrganizationId.HasValue || requestedOrganizationId.Value == Guid.Empty)
            {
                throw new ArgumentException("OrganizationId is required.");
            }
            targetOrgId = requestedOrganizationId.Value;
        }
        else
        {
            var (verifiedOrg, _) = await ResolveAndVerifyOrgAdminAsync(actorUserId, requestedOrganizationId);
            targetOrgId = verifiedOrg.Id;
        }

        var now = DateTime.UtcNow;
        await using var transaction = await BeginOrganizationLockTransactionAsync(targetOrgId);

        var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == targetOrgId);
        if (org == null || org.IsDeleted)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        if (org.PricePerSeatMonthly <= 0m)
        {
            throw new InvalidOperationException("PricePerSeatMonthly must be configured (> 0 GEL) before generating an invoice.");
        }

        var members = await _context.OrganizationMembers
            .AsNoTracking()
            .Where(m => m.OrganizationId == org.Id && !m.IsDeleted)
            .ToListAsync();

        var (activeSeats, pendingInvites, revokedCount, billableSeats, totalAmount) = ComputeBillingMetrics(org, members, now);

        if (billableSeats <= 0)
        {
            throw new InvalidOperationException("There are no active billable seats for this organization.");
        }

        var normalizedCycle = NormalizeBillingCycle(org.BillingCycle);
        var isAnnual = string.Equals(normalizedCycle, "annual", StringComparison.OrdinalIgnoreCase);
        var unitCyclePrice = Math.Round(org.PricePerSeatMonthly * (isAnnual ? 12m : 1m), 2, MidpointRounding.AwayFromZero);

        // Supersede any stale unpaid Pending invoices so active-seat adjustments immediately reflect on billing
        var stalePendingInvoices = await _context.OrganizationInvoices
            .Where(i => i.OrganizationId == org.Id && i.Status == OrganizationInvoiceStatus.Pending && !i.IsDeleted)
            .ToListAsync();

        foreach (var stale in stalePendingInvoices)
        {
            stale.Status = OrganizationInvoiceStatus.Voided;
            stale.UpdatedAt = now;
            if (string.IsNullOrWhiteSpace(stale.Notes))
            {
                stale.Notes = "Superseded by updated active-seat invoice.";
            }
        }

        var periodStart = org.SubscriptionEndAt > now ? EnsureUtc(org.SubscriptionEndAt) : now;
        var periodEnd = periodStart.AddMonths(isAnnual ? 12 : 1);
        var invoiceNumber = $"B2B-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";

        var invoice = new OrganizationInvoice
        {
            OrganizationId = org.Id,
            InvoiceNumber = invoiceNumber,
            BillingPeriodStart = periodStart,
            BillingPeriodEnd = periodEnd,
            BillingCycle = normalizedCycle,
            BillingModel = org.BillingModel,
            BillableSeatsCount = billableSeats,
            ActiveSeatsSnapshot = activeSeats,
            PendingSeatsSnapshot = pendingInvites,
            RevokedSeatsSnapshot = revokedCount,
            UnitPricePerSeat = unitCyclePrice,
            TotalAmount = totalAmount,
            Currency = "GEL",
            Status = OrganizationInvoiceStatus.Pending,
            GeneratedByUserId = actorUserId,
            Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(),
            CreatedAt = now
        };

        _context.OrganizationInvoices.Add(invoice);

        var actorEmail = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync() ?? "billing";

        AddAuditLog(
            org.Id,
            actorUserId,
            actorEmail,
            OrganizationAuditAction.GeneratedInvoice,
            $"Generated invoice {invoiceNumber} ({org.BillingModel}): {billableSeats} billable seats × {unitCyclePrice:F2} GEL = {totalAmount:F2} GEL (Active: {activeSeats}, Revoked excluded: {revokedCount}).",
            now);

        await _context.SaveChangesAsync();

        if (transaction != null)
        {
            await transaction.CommitAsync();
        }

        return MapToInvoiceDto(invoice);
    }

    public async Task<OrganizationInvoiceDto> PayInvoiceAsync(
        Guid actorUserId,
        Guid invoiceId,
        PayOrganizationInvoiceDto? dto = null,
        bool isSuperAdmin = false)
    {
        var invoiceLookup = await _context.OrganizationInvoices
            .AsNoTracking()
            .FirstOrDefaultAsync(i => i.Id == invoiceId && !i.IsDeleted);

        if (invoiceLookup == null)
        {
            throw new KeyNotFoundException("Organization invoice not found.");
        }

        if (!isSuperAdmin)
        {
            await ResolveAndVerifyOrgAdminAsync(actorUserId, invoiceLookup.OrganizationId);
            if (dto?.OrganizationId.HasValue == true && dto.OrganizationId.Value != invoiceLookup.OrganizationId)
            {
                throw new UnauthorizedAccessException("Cannot pay an invoice belonging to another organization.");
            }
        }

        var now = DateTime.UtcNow;
        await using var transaction = await BeginOrganizationLockTransactionAsync(invoiceLookup.OrganizationId);

        var invoice = await _context.OrganizationInvoices
            .FirstOrDefaultAsync(i => i.Id == invoiceId && !i.IsDeleted);

        if (invoice == null)
        {
            throw new KeyNotFoundException("Organization invoice not found.");
        }

        if (invoice.Status == OrganizationInvoiceStatus.Paid)
        {
            throw new InvalidOperationException("This invoice has already been paid.");
        }

        if (invoice.Status != OrganizationInvoiceStatus.Pending)
        {
            throw new InvalidOperationException($"Only pending invoices can be paid (current status: {invoice.Status}).");
        }

        var org = await _context.Organizations.FirstOrDefaultAsync(o => o.Id == invoice.OrganizationId);
        if (org == null || org.IsDeleted)
        {
            throw new KeyNotFoundException("Organization not found.");
        }

        var isAnnual = string.Equals(invoice.BillingCycle, "annual", StringComparison.OrdinalIgnoreCase);
        var currentEnd = EnsureUtc(org.SubscriptionEndAt);
        var periodAnchor = currentEnd > now ? currentEnd : now;

        invoice.Status = OrganizationInvoiceStatus.Paid;
        invoice.PaidAt = now;
        invoice.PaidByUserId = actorUserId;
        invoice.PaymentReference = string.IsNullOrWhiteSpace(dto?.PaymentReference)
            ? $"B2B-TXN-{Guid.NewGuid().ToString("N")[..10].ToUpperInvariant()}"
            : dto.PaymentReference.Trim();
        invoice.UpdatedAt = now;

        org.IsActive = true;
        org.SubscriptionEndAt = periodAnchor.AddMonths(isAnnual ? 12 : 1);
        org.UpdatedAt = now;

        var actorEmail = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync() ?? "billing";

        AddAuditLog(
            org.Id,
            actorUserId,
            actorEmail,
            OrganizationAuditAction.PaidInvoice,
            $"Settled invoice {invoice.InvoiceNumber}: {invoice.TotalAmount:F2} {invoice.Currency} for {invoice.BillableSeatsCount} seats. License extended to {org.SubscriptionEndAt:yyyy-MM-dd}.",
            now);

        await _context.SaveChangesAsync();

        if (transaction != null)
        {
            await transaction.CommitAsync();
        }

        return MapToInvoiceDto(invoice);
    }

    private static OrganizationInvoiceDto MapToInvoiceDto(OrganizationInvoice invoice)
    {
        return new OrganizationInvoiceDto
        {
            Id = invoice.Id,
            OrganizationId = invoice.OrganizationId,
            InvoiceNumber = invoice.InvoiceNumber,
            BillingPeriodStart = invoice.BillingPeriodStart,
            BillingPeriodEnd = invoice.BillingPeriodEnd,
            BillingCycle = invoice.BillingCycle,
            BillingModel = invoice.BillingModel.ToString(),
            BillableSeatsCount = invoice.BillableSeatsCount,
            ActiveSeatsSnapshot = invoice.ActiveSeatsSnapshot,
            PendingSeatsSnapshot = invoice.PendingSeatsSnapshot,
            RevokedSeatsSnapshot = invoice.RevokedSeatsSnapshot,
            UnitPricePerSeat = invoice.UnitPricePerSeat,
            TotalAmount = invoice.TotalAmount,
            Currency = invoice.Currency,
            Status = invoice.Status.ToString(),
            PaidAt = invoice.PaidAt,
            PaymentReference = invoice.PaymentReference,
            Notes = invoice.Notes,
            CreatedAt = invoice.CreatedAt
        };
    }

    private static (
        int ActiveSeats,
        int PendingInvites,
        int RevokedSeatsCount,
        int BillableSeatsCount,
        decimal EstimatedAmount) ComputeBillingMetrics(
        Organization org,
        IEnumerable<OrganizationMember> members,
        DateTime now)
    {
        var memberList = members as IList<OrganizationMember> ?? members.ToList();
        var (activeSeats, pendingInvites, _) = ComputeSeatCounts(memberList, now);
        var revokedSeatsCount = memberList.Count(m =>
            !m.IsDeleted && m.ConsumesSeat && m.Status == OrganizationMemberStatus.Revoked);

        var billableSeats = org.BillingModel == OrganizationBillingModel.ActiveSeatMetered
            ? activeSeats
            : org.SeatLimit;

        var isAnnual = string.Equals(NormalizeBillingCycle(org.BillingCycle), "annual", StringComparison.OrdinalIgnoreCase);
        var cycleMultiplier = isAnnual ? 12m : 1m;
        var estimatedAmount = Math.Round(
            billableSeats * Math.Max(0m, org.PricePerSeatMonthly) * cycleMultiplier,
            2,
            MidpointRounding.AwayFromZero);

        return (activeSeats, pendingInvites, revokedSeatsCount, billableSeats, estimatedAmount);
    }

    private static OrganizationBillingModel ParseBillingModel(string? rawBillingModel)
    {
        if (string.IsNullOrWhiteSpace(rawBillingModel))
        {
            return OrganizationBillingModel.PrepaidSeats;
        }

        if (!Enum.TryParse<OrganizationBillingModel>(rawBillingModel.Trim(), ignoreCase: true, out var parsed)
            || !Enum.IsDefined(parsed))
        {
            throw new ArgumentException("BillingModel must be 'PrepaidSeats' or 'ActiveSeatMetered'.");
        }

        return parsed;
    }

    private static string NormalizeBillingCycle(string? rawCycle)
    {
        return string.Equals(rawCycle?.Trim(), "annual", StringComparison.OrdinalIgnoreCase)
            ? "annual"
            : "monthly";
    }

}
