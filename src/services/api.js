/**
 * TOTC Learning Management System - Unified API Client Service
 * Modular domain-driven architecture re-exporting client modules.
 */

import {
  request,
  API_BASE,
  API_ORIGIN,
  resolveBackendUrl,
  resolveAuthorizedMediaUrl,
  getCertificateDownloadUrl,
  getSwaggerUrl,
} from './api/httpClient';
import { authApi, usersApi } from './api/authApi';
import { coursesApi, categoriesApi, reviewsApi } from './api/coursesApi';
import { enrollmentsApi, learningApi, quizzesApi } from './api/learningApi';
import { instructorApi } from './api/instructorApi';
import { adminApi } from './api/adminApi';
import { certificatesApi } from './api/certificatesApi';
import { settingsApi, paymentsApi, promoCodesApi, subscriptionsApi } from './api/settingsApi';
import { corporateInquiriesApi } from './api/corporateInquiriesApi';
import { adminOrganizationsApi, companyApi } from './api/organizationsApi';
import { aiApi } from './api/aiApi';
import { notificationsApi } from './api/notificationsApi';
import { blogApi } from './api/blogApi';

export {
  request,
  API_BASE,
  API_ORIGIN,
  resolveBackendUrl,
  resolveAuthorizedMediaUrl,
  getCertificateDownloadUrl,
  getSwaggerUrl,
  authApi,
  usersApi,
  coursesApi,
  categoriesApi,
  reviewsApi,
  enrollmentsApi,
  learningApi,
  quizzesApi,
  instructorApi,
  adminApi,
  certificatesApi,
  settingsApi,
  paymentsApi,
  promoCodesApi,
  subscriptionsApi,
  corporateInquiriesApi,
  adminOrganizationsApi,
  companyApi,
  aiApi,
  notificationsApi,
  blogApi,
};

export const api = {
  auth: authApi,
  users: usersApi,
  courses: coursesApi,
  categories: categoriesApi,
  settings: settingsApi,
  instructor: instructorApi,
  enrollments: enrollmentsApi,
  certificates: certificatesApi,
  learning: learningApi,
  reviews: reviewsApi,
  payments: paymentsApi,
  promoCodes: promoCodesApi,
  subscriptions: subscriptionsApi,
  quizzes: quizzesApi,
  admin: adminApi,
  corporateInquiries: corporateInquiriesApi,
  adminOrganizations: adminOrganizationsApi,
  company: companyApi,
  ai: aiApi,
  notifications: notificationsApi,
  blog: blogApi,
};

export default api;
