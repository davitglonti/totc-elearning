import { request } from './httpClient';

export const settingsApi = {
  async get() {
    return request('/settings');
  },

  async update(data) {
    return request('/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};

export const paymentsApi = {
  async createCheckout(courseId, couponCode = null, acceptRefundPolicy = true) {
    return request('/payments/checkout', {
      method: 'POST',
      body: JSON.stringify({ courseId, couponCode, acceptRefundPolicy }),
    });
  },

  async getMyOrders() {
    return request('/payments/my-orders');
  },

  async requestRefund(orderId, reason) {
    return request(`/payments/orders/${orderId}/refund-request`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async getMethods() {
    return request('/payments/methods');
  },

  async addMethod(payload) {
    return request('/payments/methods', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async setDefaultMethod(methodId) {
    return request(`/payments/methods/${methodId}/default`, {
      method: 'PUT',
    });
  },

  async deleteMethod(methodId) {
    return request(`/payments/methods/${methodId}`, {
      method: 'DELETE',
    });
  },
};

export const promoCodesApi = {
  async validate(code, amount = 0, courseId = null) {
    return request('/promocodes/validate', {
      method: 'POST',
      body: JSON.stringify({ code, amount, courseId }),
    });
  },
};

export const subscriptionsApi = {
  async subscribe(plan = 'Pro', billingCycle = 'monthly', paymentData = {}) {
    const payload = typeof paymentData === 'string'
      ? { plan, billingCycle, paymentMethod: paymentData }
      : { plan, billingCycle, ...paymentData };

    const result = await request('/subscriptions/subscribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (result.user) {
      localStorage.setItem('totc_user', JSON.stringify(result.user));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('totc-auth-changed'));
      }
    }
    return result;
  },

  async cancel() {
    return request('/subscriptions/cancel', {
      method: 'POST',
    });
  },

  async getStatus() {
    return request('/subscriptions/status');
  },
};
