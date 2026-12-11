import { API_BASE, request } from './httpClient';

export const certificatesApi = {
  async getMyCertificates() {
    return request('/certificates/my');
  },

  async getByCourse(courseId) {
    return request(`/certificates/courses/${courseId}`);
  },

  async claim(courseId) {
    return request(`/certificates/courses/${courseId}/claim`, {
      method: 'POST',
    });
  },

  async setVisibility(certificateId, isPublic) {
    return request(`/certificates/${certificateId}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublic }),
    });
  },

  async downloadHtml(certificateNumber) {
    const token = typeof window !== 'undefined' ? localStorage.getItem('totc_token') : null;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`${API_BASE}/certificates/${encodeURIComponent(certificateNumber)}/download`, {
      headers,
    });
    if (!res.ok) {
      throw new Error('სერტიფიკატის ჩამოტვირთვა ვერ მოხერხდა.');
    }
    return res.text();
  },

  async verify(hash) {
    return request(`/certificates/verify/${hash}`);
  },

  async getPublic(identifier) {
    return request(`/certificates/public/${identifier}`);
  },
};
