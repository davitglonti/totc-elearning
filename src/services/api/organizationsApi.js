import { request } from './httpClient';

/**
 * SuperAdmin B2B Organizations management API client.
 */
export const adminOrganizationsApi = {
  async getAll() {
    return request('/admin/organizations');
  },

  async create(payload) {
    return request('/admin/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async update(id, payload) {
    return request(`/admin/organizations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async setAiAccess(id, includesAiAccess) {
    return request(`/admin/organizations/${id}/ai-access`, {
      method: 'PATCH',
      body: JSON.stringify({ includesAiAccess: Boolean(includesAiAccess) }),
    });
  },

  async manageAdmin(id, payload) {
    return request(`/admin/organizations/${id}/admins`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getInvoices(id) {
    return request(`/admin/organizations/${id}/invoices`);
  },

  async generateInvoice(id, payload = {}) {
    return request(`/admin/organizations/${id}/invoices`, {
      method: 'POST',
      body: JSON.stringify({ organizationId: id, ...payload }),
    });
  },

  async markInvoicePaid(invoiceId, payload = {}) {
    return request(`/admin/organizations/invoices/${invoiceId}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

/**
 * HR Company Representative (OrgAdmin) & Invite validation API client.
 */
export const companyApi = {
  async getDashboard(organizationId) {
    return request(
      organizationId
        ? `/company/dashboard?organizationId=${encodeURIComponent(organizationId)}`
        : '/company/dashboard'
    );
  },

  async addMember(email, organizationId) {
    return request('/company/members', {
      method: 'POST',
      body: JSON.stringify({
        email,
        ...(organizationId ? { organizationId } : {}),
      }),
    });
  },

  async revokeMember(memberId, organizationId) {
    return request(
      organizationId
        ? `/company/members/${memberId}?organizationId=${encodeURIComponent(organizationId)}`
        : `/company/members/${memberId}`,
      {
        method: 'DELETE',
      }
    );
  },

  async resendInvite(memberId, organizationId) {
    return request(
      organizationId
        ? `/company/members/${memberId}/resend-invite?organizationId=${encodeURIComponent(organizationId)}`
        : `/company/members/${memberId}/resend-invite`,
      {
        method: 'POST',
      }
    );
  },

  async getAuditLogs(organizationId) {
    return request(
      organizationId
        ? `/company/audit-logs?organizationId=${encodeURIComponent(organizationId)}`
        : '/company/audit-logs'
    );
  },

  async validateInvite(token) {
    return request(`/company/invites/validate?token=${encodeURIComponent(token)}`);
  },

  async getInvoices(organizationId) {
    return request(
      organizationId
        ? `/company/invoices?organizationId=${encodeURIComponent(organizationId)}`
        : '/company/invoices'
    );
  },

  async generateInvoice(payload = {}) {
    return request('/company/invoices/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async payInvoice(invoiceId, payload = {}) {
    return request(`/company/invoices/${invoiceId}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
