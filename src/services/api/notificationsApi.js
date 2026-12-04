import { request } from './httpClient';

export const notificationsApi = {
  list: async (limit = 30) => {
    return request(`/notifications?limit=${encodeURIComponent(limit)}`);
  },

  getUnreadCount: async () => {
    return request('/notifications/unread-count');
  },

  markAsRead: async (id) => {
    return request(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    });
  },

  markAllAsRead: async () => {
    return request('/notifications/read-all', {
      method: 'POST',
    });
  },
};
