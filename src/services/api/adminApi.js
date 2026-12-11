import { request } from './httpClient';

export const adminApi = {
  async getStats() {
    return request('/admin/stats');
  },

  async getUsers() {
    return request('/admin/users');
  },

  async updateUserRole(userId, role) {
    return request(`/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
  },

  async createInstructor(data) {
    return request('/admin/instructors', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async deleteUser(userId) {
    return request(`/admin/users/${userId}`, {
      method: 'DELETE',
    });
  },

  async getCourses() {
    return request('/admin/courses');
  },

  async toggleCoursePublish(courseId) {
    return request(`/admin/courses/${courseId}/toggle-publish`, {
      method: 'PUT',
    });
  },

  async toggleCoursePopular(courseId) {
    return request(`/admin/courses/${courseId}/toggle-popular`, {
      method: 'PUT',
    });
  },

  async updateCourseSeo(courseId, seoData) {
    return request(`/admin/courses/${courseId}/seo`, {
      method: 'PUT',
      body: JSON.stringify(seoData),
    });
  },

  async deleteCourse(courseId) {
    return request(`/admin/courses/${courseId}`, {
      method: 'DELETE',
    });
  },

  async rejectCourseDeletion(courseId) {
    return request(`/admin/courses/${courseId}/reject-deletion`, {
      method: 'POST',
    });
  },

  async getCourseReview(courseId) {
    return request(`/admin/courses/${courseId}/review`);
  },

  async approveCourse(courseId) {
    return request(`/admin/courses/${courseId}/approve`, {
      method: 'PUT',
    });
  },

  async rejectCourse(courseId, reason) {
    return request(`/admin/courses/${courseId}/reject`, {
      method: 'PUT',
      body: JSON.stringify({ reason }),
    });
  },

  async getOrders() {
    return request('/admin/orders');
  },

  async processOrderRefund(orderId, approve, adminNote = '') {
    return request(`/admin/orders/${orderId}/refund`, {
      method: 'POST',
      body: JSON.stringify({ approve, adminNote }),
    });
  },

  async getBunnyConfig() {
    return request('/admin/bunny-stream');
  },

  async updateBunnyConfig(config) {
    return request('/admin/bunny-stream', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },

  async testBunnyConnection() {
    return request('/admin/bunny-stream/test', {
      method: 'POST',
    });
  },

  async getCorporateInquiries(status = 'ALL') {
    const q = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/corporate-inquiries${q}`);
  },

  async updateCorporateInquiryStatus(id, data) {
    return request(`/corporate-inquiries/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteCorporateInquiry(id) {
    return request(`/corporate-inquiries/${id}`, {
      method: 'DELETE',
    });
  },

  async getWatchTimeOverview() {
    return request('/admin/watch-time/overview');
  },

  async getSecurityOverview() {
    return request('/admin/security/overview');
  },

  async getUserSecurityDetail(userId) {
    return request(`/admin/security/users/${encodeURIComponent(userId)}`);
  },

  async revokeUserSessions(userId) {
    return request(`/admin/security/users/${encodeURIComponent(userId)}/revoke-sessions`, {
      method: 'POST',
    });
  },

  async setUserSuspension(userId, suspend, reason = '') {
    return request(`/admin/security/users/${encodeURIComponent(userId)}/suspend`, {
      method: 'PUT',
      body: JSON.stringify({ suspend, reason }),
    });
  },

  // Promo Codes Management
  async getPromoCodes() {
    return request('/promocodes');
  },

  async createPromoCode(dto) {
    return request('/promocodes', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async togglePromoCode(id) {
    return request(`/promocodes/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
    });
  },

  async deletePromoCode(id) {
    return request(`/promocodes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Certificates Registry & Reviews Moderation
  async getCertificates(search = '') {
    const q = search && search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return request(`/admin/certificates${q}`);
  },

  async revokeCertificate(id) {
    return request(`/admin/certificates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getReviews(search = '') {
    const q = search && search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return request(`/admin/reviews${q}`);
  },

  async deleteReview(id) {
    return request(`/admin/reviews/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // 1-Click Broadcast (In-App + Email)
  async sendBroadcast(dto) {
    return request('/admin/broadcast', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  // Admin Public Asset Upload (Logo / Favicon / Watermark / Blog cover)
  async uploadAsset(file) {
    const formData = new FormData();
    formData.append('file', file);
    return request('/admin/media/upload', {
      method: 'POST',
      body: formData,
    });
  },
};
