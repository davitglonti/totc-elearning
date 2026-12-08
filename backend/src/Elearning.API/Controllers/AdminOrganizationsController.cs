using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Elearning.API.Controllers;

/// <summary>
/// SuperAdmin endpoints for provisioning and managing B2B corporate organizations, seat limits, and OrgAdmins.
/// </summary>
[Authorize(Roles = "Admin")]
[Route("api/admin/organizations")]
public class AdminOrganizationsController : BaseApiController
{
    private readonly IOrganizationService _organizationService;

    public AdminOrganizationsController(IOrganizationService organizationService)
    {
        _organizationService = organizationService;
    }

    /// <summary>
    /// List all B2B organizations with seat telemetry and assigned HR administrators.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(List<OrganizationSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll()
    {
        var organizations = await _organizationService.GetAllOrganizationsAsync();
        return Ok(organizations);
    }

    /// <summary>
    /// Create a new B2B corporate organization and optionally invite/activate an initial OrgAdmin.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(OrganizationSummaryDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Create([FromBody] CreateOrganizationDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var created = await _organizationService.CreateOrganizationAsync(dto, CurrentUserId.Value);
            return StatusCode(StatusCodes.Status201Created, created);
        });
    }

    /// <summary>
    /// Update an organization's seat limit, access type, selected courses, active status, domain, or subscription window.
    /// </summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(OrganizationSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateOrganizationDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var updated = await _organizationService.UpdateOrganizationAsync(id, dto, CurrentUserId.Value);
            return Ok(updated);
        });
    }

    /// <summary>
    /// Enable or disable AI Pro access for an organization's active licensed members.
    /// </summary>
    [HttpPatch("{id:guid}/ai-access")]
    [ProducesResponseType(typeof(OrganizationSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetAiAccess(Guid id, [FromBody] SetOrganizationAiAccessDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var updated = await _organizationService.SetOrganizationAiAccessAsync(id, dto.IncludesAiAccess, CurrentUserId.Value);
            return Ok(updated);
        });
    }

    /// <summary>
    /// Add or remove an OrgAdmin (HR representative) for a B2B organization.
    /// </summary>
    [HttpPost("{id:guid}/admins")]
    [ProducesResponseType(typeof(OrganizationSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ManageAdmin(Guid id, [FromBody] ManageOrganizationAdminDto dto)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var updated = await _organizationService.ManageOrganizationAdminAsync(id, dto, CurrentUserId.Value);
            return Ok(updated);
        });
    }

    /// <summary>
    /// List billing invoices generated for a B2B organization.
    /// </summary>
    [HttpGet("{id:guid}/invoices")]
    [ProducesResponseType(typeof(List<OrganizationInvoiceDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetInvoices(Guid id)
    {
        return await ExecuteSafeAsync(async () =>
        {
            var invoices = await _organizationService.GetOrganizationInvoicesAsync(id);
            return Ok(invoices);
        });
    }

    /// <summary>
    /// Generate a new billing invoice for the organization using active-seat metering (or prepaid seats).
    /// </summary>
    [HttpPost("{id:guid}/invoices")]
    [ProducesResponseType(typeof(OrganizationInvoiceDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GenerateInvoice(Guid id, [FromBody] GenerateOrganizationInvoiceDto? dto = null)
    {
        if (!CurrentUserId.HasValue) return Unauthorized();

        return await ExecuteSafeAsync(async () =>
        {
            var invoice = await _organizationService.GenerateInvoiceAsync(
                CurrentUserId.Value,
                id,
                dto?.Notes,
                isSuperAdmin: true);
            return StatusCode(StatusCodes.Status201Created, invoice);
        });
    }

    /// <summary>
    /// Mark a pending B2B organization invoice as paid and extend the organization subscription period.
    /// </summary>
    [HttpPost("invoices/{invoiceId:guid}/pay")]
    [ProducesResponseType(typeof(OrganizationInvoiceDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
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
                isSuperAdmin: true);
            return Ok(paid);
        });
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
