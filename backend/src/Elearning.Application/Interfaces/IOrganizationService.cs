using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Manages B2B corporate organizations, seat licensing, HR member invitations, audit logs, and invite validation.
/// </summary>
public interface IOrganizationService
{
    // SuperAdmin endpoints
    Task<List<OrganizationSummaryDto>> GetAllOrganizationsAsync();
    Task<OrganizationSummaryDto> CreateOrganizationAsync(CreateOrganizationDto dto, Guid actorUserId);
    Task<OrganizationSummaryDto> UpdateOrganizationAsync(Guid organizationId, UpdateOrganizationDto dto, Guid actorUserId);
    Task<OrganizationSummaryDto> ManageOrganizationAdminAsync(Guid organizationId, ManageOrganizationAdminDto dto, Guid actorUserId);

    // Company HR (OrgAdmin) endpoints
    Task<CompanyDashboardDto> GetCompanyDashboardAsync(Guid actorUserId, Guid? requestedOrganizationId = null);
    Task<OrganizationMemberDto> AddMemberAsync(Guid actorUserId, AddOrganizationMemberDto dto);
    Task RevokeMemberAsync(Guid actorUserId, Guid memberId, Guid? requestedOrganizationId = null);
    Task<OrganizationMemberDto> ResendInviteAsync(Guid actorUserId, Guid memberId, Guid? requestedOrganizationId = null);
    Task<List<OrganizationAuditLogDto>> GetAuditLogsAsync(Guid actorUserId, Guid? requestedOrganizationId = null);

    // Public invite validation
    Task<InviteValidationDto> ValidateInviteTokenAsync(string token);
}
