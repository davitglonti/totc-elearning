import { request } from './httpClient';

export const blogApi = {
  async getLikesSummary() {
    return request('/blog/likes');
  },

  async getPostLikes(slug) {
    return request(`/blog/${encodeURIComponent(slug)}/likes`);
  },

  async toggleLike(slug) {
    return request(`/blog/${encodeURIComponent(slug)}/like`, {
      method: 'POST',
    });
  },
};
