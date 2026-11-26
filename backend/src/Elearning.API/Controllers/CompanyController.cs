using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// Company HR (OrgAdmin) dashboard endpoints for managing employees and invitations,
/// plus anonymous invitation token validation for onboarding.
/// </summary>
[Authorize]
[Route("api/company")]
public class CompanyController : BaseApiController
{
    private readonly IOrganizationService _organizationService;

    public CompanyController(IOrganizationService organizationService)
    {
        _organizationService = organizationService;
    }

    /// <summary>
    /// Retrieve the verified organization dashboard, seat usage metrics, managed organizations, and members.
    /// </summary>
    [HttpGet("dashboard")]
    [ProducesResponseType(typeof(CompanyDashboardDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetDashboard([FromQuery] Guid? organizationId = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var dashboard = await _organizationService.GetCompanyDashboardAsync(CurrentUserId.Value, organizationId);
            return Ok(dashboard);
        });
    }

    /// <summary>
    /// Invite or immediately activate a corporate employee seat by email.
    /// </summary>
    [HttpPost("members")]
    [ProducesResponseType(typeof(OrganizationMemberDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> AddMember([FromBody] AddOrganizationMemberDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var member = await _organizationService.AddMemberAsync(CurrentUserId.Value, dto);
            return StatusCode(StatusCodes.Status201Created, member);
        });
    }

    /// <summary>
    /// Revoke an employee's corporate license seat or pending invitation within the verified organization.
    /// </summary>
    [HttpDelete("members/{memberId:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RevokeMember(Guid memberId, [FromQuery] Guid? organizationId = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            await _organizationService.RevokeMemberAsync(CurrentUserId.Value, memberId, organizationId);
            return Ok(new
            {
                message = "Member access revoked successfully.",
                memberId,
                status = "Revoked"
            });
        });
    }

    /// <summary>
    /// Regenerate the invitation token and resend the invitation email for a pending member.
    /// </summary>
    [HttpPost("members/{memberId:guid}/resend-invite")]
    [ProducesResponseType(typeof(OrganizationMemberDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ResendInvite(Guid memberId, [FromQuery] Guid? organizationId = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var member = await _organizationService.ResendInviteAsync(CurrentUserId.Value, memberId, organizationId);
            return Ok(member);
        });
    }

    /// <summary>
    /// Retrieve immutable organization seat and membership audit logs.
    /// </summary>
    [HttpGet("audit-logs")]
    [ProducesResponseType(typeof(List<OrganizationAuditLogDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAuditLogs([FromQuery] Guid? organizationId = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var logs = await _organizationService.GetAuditLogsAsync(CurrentUserId.Value, organizationId);
            return Ok(logs);
        });
    }

    /// <summary>
    /// Retrieve billing invoices for the verified organization.
    /// </summary>
    [HttpGet("invoices")]
    [ProducesResponseType(typeof(List<OrganizationInvoiceDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetInvoices([FromQuery] Guid? organizationId = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var invoices = await _organizationService.GetCompanyInvoicesAsync(CurrentUserId.Value, organizationId);
            return Ok(invoices);
        });
    }

    /// <summary>
    /// Generate a billing cycle invoice calculated strictly from currently active billable seats.
    /// </summary>
    [HttpPost("invoices/generate")]
    [ProducesResponseType(typeof(OrganizationInvoiceDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GenerateInvoice([FromBody] GenerateOrganizationInvoiceDto? dto = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var invoice = await _organizationService.GenerateInvoiceAsync(
                CurrentUserId.Value,
                dto?.OrganizationId,
                dto?.Notes,
                isSuperAdmin: false);
            return StatusCode(StatusCodes.Status201Created, invoice);
        });
    }

    /// <summary>
    /// Settle a pending invoice for the verified organization and extend the subscription cycle.
    /// </summary>
    [HttpPost("invoices/{invoiceId:guid}/pay")]
    [ProducesResponseType(typeof(OrganizationInvoiceDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> PayInvoice(Guid invoiceId, [FromBody] PayOrganizationInvoiceDto? dto = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var paid = await _organizationService.PayInvoiceAsync(
                CurrentUserId.Value,
                invoiceId,
                dto,
                isSuperAdmin: false);
            return Ok(paid);
        });
    }

    /// <summary>
    /// Publicly validate an organization invitation token before registration or login.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("invites/validate")]
    [ProducesResponseType(typeof(InviteValidationDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> ValidateInvite([FromQuery] string? token = null)
    {
        var result = await _organizationService.ValidateInviteTokenAsync(token ?? string.Empty);
        return Ok(result);
    }

    private async Task<IActionResult> ExecuteSafeAsync(Func<Task<IActionResult>> action)
    {
        try
        {
            return await action();
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
