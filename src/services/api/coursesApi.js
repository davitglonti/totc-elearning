import { request, API_BASE } from './httpClient';

export const coursesApi = {
  async getAll(params = {}) {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.category && params.category !== 'All') query.append('category', params.category);
    if (params.level) query.append('level', params.level);
    if (params.minPrice !== '' && params.minPrice !== null && params.minPrice !== undefined) {
      query.append('minPrice', params.minPrice);
    }
    if (params.maxPrice !== '' && params.maxPrice !== null && params.maxPrice !== undefined) {
      query.append('maxPrice', params.maxPrice);
    }
    if (params.minRating && Number(params.minRating) > 0) {
      query.append('minRating', params.minRating);
    }
    if (params.duration) query.append('duration', params.duration);
    if (params.popularOnly) query.append('popularOnly', 'true');
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.page) query.append('page', params.page);
    if (params.pageSize) query.append('pageSize', params.pageSize);

    const qs = query.toString();
    return request(`/courses${qs ? `?${qs}` : ''}`);
  },

  async getById(id) {
    return request(`/courses/${id}`);
  },

  async getCategories() {
    return request('/categories');
  },
};

export const categoriesApi = {
  async getAll() {
    return request('/categories');
  },

  async create(data) {
    return request('/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async update(id, data) {
    return request(`/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async delete(id) {
    return request(`/categories/${id}`, {
      method: 'DELETE',
    });
  },

  async uploadIcon(file) {
    const token = localStorage.getItem('totc_token');
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE}/categories/upload-icon`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || data.error || `ფაილის ატვირთვა ვერ მოხერხდა (${response.status})`);
    }
    return data;
  },
};

export const reviewsApi = {
  async getCourseReviews(courseId) {
    return request(`/courses/${courseId}/reviews`);
  },

  async addReview(courseId, rating, comment) {
    return request(`/courses/${courseId}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    });
  },
};
