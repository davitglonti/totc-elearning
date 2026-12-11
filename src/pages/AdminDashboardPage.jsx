import React, { useState, useEffect, lazy, Suspense } from 'react';
import { 
  Shield, Users, Server, Activity, ExternalLink, 
  CheckCircle, BookOpen, DollarSign, CreditCard, 
  RefreshCw, AlertCircle, X, ArrowUpRight, CheckSquare,
  Video, Layers, Settings as SettingsIcon, Layout, Bell, Sparkles, UserPlus,
  Menu, ChevronRight, Database, Building2, Bot, ShieldAlert, Percent, Gift, Handshake, Loader2,
  Tag, Newspaper, Award, Send
} from 'lucide-react';
import { api, getSwaggerUrl } from '../services/api';
import { adminApi } from '../services/api/adminApi';
import { useSettings, defaultHomeContent } from '../context/SettingsContext';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { CourseReviewModal } from '../components/admin/CourseReviewModal';
import { CreateInstructorModal } from '../components/admin/CreateInstructorModal';

const AdminApprovalsTab = lazy(() =>
  import('../components/admin/AdminApprovalsTab').then((m) => ({ default: m.AdminApprovalsTab || m.default }))
);
const AdminUsersTab = lazy(() =>
  import('../components/admin/AdminUsersTab').then((m) => ({ default: m.AdminUsersTab || m.default }))
);
const AdminCoursesTab = lazy(() =>
  import('../components/admin/AdminCoursesTab').then((m) => ({ default: m.AdminCoursesTab || m.default }))
);
const AdminOrdersTab = lazy(() =>
  import('../components/admin/AdminOrdersTab').then((m) => ({ default: m.AdminOrdersTab || m.default }))
);
const AdminBunnyTab = lazy(() =>
  import('../components/admin/AdminBunnyTab').then((m) => ({ default: m.AdminBunnyTab || m.default }))
);
const AdminSystemTab = lazy(() =>
  import('../components/admin/AdminSystemTab').then((m) => ({ default: m.AdminSystemTab || m.default }))
);
const AdminSecurityTab = lazy(() =>
  import('../components/admin/AdminSecurityTab').then((m) => ({ default: m.AdminSecurityTab || m.default }))
);
const AdminCmsSettingsTab = lazy(() => import('../components/admin/AdminCmsSettingsTab'));
const AdminMembershipCmsTab = lazy(() =>
  import('../components/admin/AdminMembershipCmsTab').then((m) => ({ default: m.AdminMembershipCmsTab || m.default }))
);
const AdminAiSettingsTab = lazy(() =>
  import('../components/admin/AdminAiSettingsTab').then((m) => ({ default: m.AdminAiSettingsTab || m.default }))
);
const AdminCorporateInquiriesTab = lazy(() =>
  import('../components/admin/AdminCorporateInquiriesTab').then((m) => ({ default: m.AdminCorporateInquiriesTab || m.default }))
);
const AdminOrganizationsTab = lazy(() =>
  import('../components/admin/AdminOrganizationsTab').then((m) => ({ default: m.AdminOrganizationsTab || m.default }))
);
const AdminPartnersTab = lazy(() => import('../components/admin/AdminPartnersTab'));
const AdminPromoCodesTab = lazy(() =>
  import('../components/admin/AdminPromoCodesTab').then((m) => ({ default: m.AdminPromoCodesTab || m.default }))
);
const AdminBlogTab = lazy(() =>
  import('../components/admin/AdminBlogTab').then((m) => ({ default: m.AdminBlogTab || m.default }))
);
const AdminTrustModerationTab = lazy(() =>
  import('../components/admin/AdminTrustModerationTab').then((m) => ({ default: m.AdminTrustModerationTab || m.default }))
);
const AdminBroadcastTab = lazy(() =>
  import('../components/admin/AdminBroadcastTab').then((m) => ({ default: m.AdminBroadcastTab || m.default }))
);

function AdminTabFallback() {
  return (
    <div className="bg-white rounded-3xl border border-[#E2E8F0] p-12 flex items-center justify-center gap-3 text-xs font-bold text-[#464555]">
      <Loader2 className="w-4 h-4 animate-spin text-[#6D28D9]" />
      <span>სექცია იტვირთება...</span>
    </div>
  );
}

const ADMIN_TAB_PATHS = {
  overview: '/admin',
  courses: '/admin/courses',
  approvals: '/admin/approvals',
  categories: '/admin/categories',
  trust_moderation: '/admin/moderation',
  users: '/admin/users',
  security: '/admin/security',
  broadcast: '/admin/broadcast',
  organizations: '/admin/organizations',
  corporate_inquiries: '/admin/inquiries',
  orders: '/admin/orders',
  membership_cms: '/admin/membership',
  promo_codes: '/admin/promo-codes',
  revenue_rules: '/admin/revenue-rules',
  home_cms: '/admin/cms',
  blog_cms: '/admin/blog',
  partners_cms: '/admin/partners',
  achievement_rewards: '/admin/rewards',
  branding_settings: '/admin/branding',
  ai_settings: '/admin/ai-settings',
  bunny: '/admin/bunny',
  system: '/admin/system',
};

function getAdminTabFromPath(pathname) {
  const normalized = (pathname || '/admin').toLowerCase().replace(/\/+$/, '') || '/admin';
  if (normalized === '/admin' || normalized === '/admin/overview') return 'overview';
  const match = Object.entries(ADMIN_TAB_PATHS).find(([, path]) => path === normalized);
  return match ? match[0] : 'overview';
}

export { CreateInstructorModal };

export default function AdminDashboardPage({ currentUser, setActivePage, setSelectedCourse }) {
  const [activeTab, setActiveTabState] = useState(() =>
    typeof window !== 'undefined' ? getAdminTabFromPath(window.location.pathname) : 'overview'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const setActiveTab = (nextTab) => {
    setActiveTabState(nextTab);
    if (typeof window !== 'undefined') {
      const targetPath = ADMIN_TAB_PATHS[nextTab] || '/admin';
      const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
      if (currentPath !== targetPath) {
        window.history.pushState({ page: 'admin-dashboard', adminTab: nextTab, path: targetPath }, '', targetPath);
      }
    }
  };

  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname.startsWith('/admin')) {
        setActiveTabState(getAdminTabFromPath(window.location.pathname));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  
  // Real live data states from backend API
  const { settings: globalSettings, updateSettings: updateGlobalSettings, updateHomeContent: updateGlobalHomeContent } = useSettings();
  const [stats, setStats] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [coursesList, setCoursesList] = useState([]);
  const [ordersList, setOrdersList] = useState([]);
  const [categoriesList, setCategoriesList] = useState([]);
  const [corporateInquiriesList, setCorporateInquiriesList] = useState([]);
  const [organizationsList, setOrganizationsList] = useState([]);
  const [watchTimeOverview, setWatchTimeOverview] = useState(null);
  const [securityOverview, setSecurityOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionMessage, setActionMessage] = useState(null);

  // Home CMS Form State
  const [homeCmsForm, setHomeCmsForm] = useState(globalSettings?.homeContent || defaultHomeContent);
  const [savingHomeCms, setSavingHomeCms] = useState(false);
  const [cmsSection, setCmsSection] = useState('hero');

  // Categories CRUD states
  const [categoryModal, setCategoryModal] = useState({ isOpen: false, mode: 'create', category: null });
  const [categoryForm, setCategoryForm] = useState({ name: '', slug: '', iconUrl: '' });
  const [savingCategory, setSavingCategory] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');

  // Site Settings & Logo form state
  const [settingsForm, setSettingsForm] = useState({
    logoUrl: '',
    darkLogoUrl: '',
    faviconUrl: '',
    videoWatermarkUrl: '',
    siteName: 'UnarAi',
    heroTitle: 'ისწავლეთ ონლაინ შეუზღუდავად',
    heroSubtitle: '',
    contactEmail: 'support@unarai.ge',
    contactPhone: '+995 32 200 00 00',
    footerText: '',
    instructorReferralShare: 80,
    platformReferralShare: 20,
    instructorOrganicShare: 60,
    platformOrganicShare: 40,
    subscriptionPoolShare: 80,
    platformSubscriptionShare: 20,
    minimumPayoutThreshold: 50,
    payoutScheduleDays: '5-10',
    refundBufferDays: 14,
    socialLinks: {
      facebook: 'https://facebook.com',
      instagram: 'https://instagram.com',
      linkedin: 'https://linkedin.com',
      youtube: 'https://youtube.com',
      discord: 'https://discord.com',
    },
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Search & Filter states
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [courseSearch, setCourseSearch] = useState('');
  const [courseStatusFilter, setCourseStatusFilter] = useState('ALL');

  // Create Instructor Modal state
  const [isCreateInstructorOpen, setIsCreateInstructorOpen] = useState(false);

  // Inspection / Review Modal for Pending Courses
  const [reviewModalCourse, setReviewModalCourse] = useState(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [rejectDialogCourse, setRejectDialogCourse] = useState(null);
  const [rejectionFeedback, setRejectionFeedback] = useState('');

  // Bunny Stream CDN settings
  const [bunnyConfig, setBunnyConfig] = useState({
    libraryId: '',
    apiKey: '',
    cdnHostname: '',
    pullZone: ''
  });
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingBunny, setTestingBunny] = useState(false);
  const [savingBunny, setSavingBunny] = useState(false);
  const [bunnyTestResult, setBunnyTestResult] = useState(null);

  // Sync settings when loaded
  useEffect(() => {
    if (globalSettings) {
      setSettingsForm({
        logoUrl: globalSettings.logoUrl || '',
        darkLogoUrl: globalSettings.darkLogoUrl || '',
        faviconUrl: globalSettings.faviconUrl || '',
        videoWatermarkUrl: globalSettings.videoWatermarkUrl || '',
        siteName: globalSettings.siteName || 'UnarAi',
        heroTitle: globalSettings.heroTitle || 'ისწავლეთ ონლაინ შეუზღუდავად',
        heroSubtitle: globalSettings.heroSubtitle || 'UnarAi არის თანამედროვე საგანმანათლებლო პლატფორმა, რომელიც აერთიანებს ონლაინ და ფიზიკურ სწავლებას.',
        contactEmail: globalSettings.contactEmail || 'support@unarai.ge',
        contactPhone: globalSettings.contactPhone || '+995 32 200 00 00',
        footerText: globalSettings.footerText || 'ვირტუალური საკლასო ოთახი და ონლაინ განათლების სისტემა',
        instructorReferralShare: globalSettings.instructorReferralShare ?? 80,
        platformReferralShare: globalSettings.platformReferralShare ?? 20,
        instructorOrganicShare: globalSettings.instructorOrganicShare ?? 60,
        platformOrganicShare: globalSettings.platformOrganicShare ?? 40,
        subscriptionPoolShare: globalSettings.subscriptionPoolShare ?? 80,
        platformSubscriptionShare: globalSettings.platformSubscriptionShare ?? 20,
        minimumPayoutThreshold: globalSettings.minimumPayoutThreshold ?? 50,
        payoutScheduleDays: globalSettings.payoutScheduleDays || '5-10',
        refundBufferDays: globalSettings.refundBufferDays ?? 14,
        socialLinks: {
          facebook: 'https://facebook.com',
          instagram: 'https://instagram.com',
          linkedin: 'https://linkedin.com',
          youtube: 'https://youtube.com',
          discord: 'https://discord.com',
          ...(globalSettings.homeContent?.socialLinks || {}),
        },
      });
      if (globalSettings.homeContent) {
        setHomeCmsForm(globalSettings.homeContent);
      }
    }
  }, [globalSettings]);

  // Fetch all real admin data from the API
  const loadAdminData = async () => {
    try {
      setRefreshing(true);
      const [statsData, usersData, coursesData, ordersData, categoriesData, inquiriesData, organizationsData, watchTimeData, securityData] = await Promise.all([
        api.admin.getStats(),
        api.admin.getUsers(),
        api.admin.getCourses(),
        api.admin.getOrders(),
        api.categories.getAll(),
        api.corporateInquiries.getAll().catch(() => []),
        api.adminOrganizations.getAll().catch(() => []),
        (typeof api.admin?.getWatchTimeOverview === 'function' ? api.admin.getWatchTimeOverview() : Promise.resolve(null)).catch(() => null),
        (typeof api.admin?.getSecurityOverview === 'function' ? api.admin.getSecurityOverview() : Promise.resolve(null)).catch(() => null),
      ]);

      setStats(statsData);
      setUsersList(usersData || []);
      setCoursesList(coursesData || []);
      setOrdersList(ordersData || []);
      setCategoriesList(categoriesData || []);
      setCorporateInquiriesList(inquiriesData || []);
      setOrganizationsList(Array.isArray(organizationsData) ? organizationsData : []);
      setWatchTimeOverview(watchTimeData);
      setSecurityOverview(securityData);
    } catch (err) {
      console.error('Failed to load admin telemetry:', err);
      setActionMessage({ type: 'error', text: 'ადმინის API-სთან დაკავშირების შეცდომა: ' + err.message });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAdminData();
    api.admin.getBunnyConfig()
      .then(cfg => {
        if (cfg) setBunnyConfig(prev => ({ ...prev, ...cfg }));
      })
      .catch(err => console.warn('Could not load Bunny config:', err));
  }, []);

  const handleTestBunnyConnection = async () => {
    setTestingBunny(true);
    setBunnyTestResult(null);
    try {
      const res = await api.admin.testBunnyConnection();
      setBunnyTestResult(res);
      if (res.success) {
        setActionMessage({ 
          type: 'success', 
          text: `✓ Bunny Stream CDN წარმატებით დაკავშირდა! (HTTP ${res.statusCode} OK - ბიბლიოთეკა: ${res.libraryId || bunnyConfig.libraryId})` 
        });
      } else {
        setActionMessage({ 
          type: 'error', 
          text: `Bunny Stream ავტორიზაცია: ${res.message}. გთხოვთ გადაამოწმოთ API გასაღები dash.bunny.net-დან.` 
        });
      }
    } catch (err) {
      setBunnyTestResult({ success: false, message: err.message });
      setActionMessage({ type: 'error', text: `Bunny Stream ტესტი ვერ მოხერხდა: ${err.message}` });
    } finally {
      setTestingBunny(false);
    }
  };

  const handleSaveBunnyConfig = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingBunny(true);
    try {
      await api.admin.updateBunnyConfig(bunnyConfig);
      setActionMessage({ 
        type: 'success', 
        text: '✓ Bunny Stream CDN კონფიგურაცია განახლდა და გააქტიურდა სერვერზე!' 
      });
    } catch (err) {
      setActionMessage({ type: 'error', text: 'Bunny პარამეტრების განახლება ვერ მოხერხდა: ' + err.message });
    } finally {
      setSavingBunny(false);
    }
  };

  // Inspect full course curriculum
  const handleOpenReviewModal = async (courseId) => {
    setLoadingReview(true);
    try {
      const detailed = await api.admin.getCourseReview(courseId);
      setReviewModalCourse(detailed);
    } catch (err) {
      setActionMessage({ type: 'error', text: 'კურსის პროგრამის ჩატვირთვა ვერ მოხერხდა: ' + err.message });
    } finally {
      setLoadingReview(false);
    }
  };

  // Handle course approval
  const handleApproveCourse = async (courseId, courseTitle) => {
    try {
      await api.admin.approveCourse(courseId);
      setActionMessage({ type: 'success', text: `✓ კურსი „${courseTitle}“ წარმატებით დამტკიცდა და გამოქვეყნდა კატალოგში!` });
      setCoursesList(prev => prev.map(c => c.id === courseId ? { ...c, approvalStatus: 'Approved', isPublished: true } : c));
      setReviewModalCourse(null);
      const updatedStats = await api.admin.getStats();
      setStats(updatedStats);
    } catch (err) {
      setActionMessage({ type: 'error', text: 'კურსის დამტკიცება ვერ მოხერხდა: ' + err.message });
    }
  };

  // Handle course rejection
  const handleConfirmReject = async () => {
    if (!rejectDialogCourse) return;
    try {
      await api.admin.rejectCourse(rejectDialogCourse.id, rejectionFeedback);
      setActionMessage({ type: 'success', text: `კურსი „${rejectDialogCourse.title}“ უარყოფილია და ინსტრუქტორს გაეგზავნა შენიშვნები.` });
      setCoursesList(prev => prev.map(c => c.id === rejectDialogCourse.id ? { ...c, approvalStatus: 'Rejected' } : c));
      setRejectDialogCourse(null);
      setReviewModalCourse(null);
      setRejectionFeedback('');
      const updatedStats = await api.admin.getStats();
      setStats(updatedStats);
    } catch (err) {
      setActionMessage({ type: 'error', text: 'კურსის უარყოფა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Handle user role change
  const handleRoleChange = async (userId, newRole) => {
    const targetUser = usersList.find(u => u.id === userId);
    if (targetUser && targetUser.role === newRole) return;

    const isSelf = currentUser && (
      currentUser.id === userId ||
      (targetUser?.email && currentUser.email && targetUser.email.toLowerCase() === currentUser.email.toLowerCase())
    );
    if (isSelf) {
      setActionMessage({ type: 'error', text: 'საკუთარი ადმინისტრატორის როლის შეცვლა დაუშვებელია.' });
      return;
    }

    const userLabel = targetUser?.email || targetUser?.fullName || userId;
    const confirmText =
      newRole === 'Admin'
        ? `⚠️ ყურადღება: დარწმუნებული ხართ, რომ გსურთ მომხმარებელს „${userLabel}“ მიანიჭოთ სრული ადმინისტრატორის (Admin) უფლებები?`
        : newRole === 'Instructor'
        ? `დარწმუნებული ხართ, რომ გსურთ მომხმარებლის „${userLabel}“ დაწინაურება ინსტრუქტორად (Instructor)?`
        : `დარწმუნებული ხართ, რომ გსურთ მომხმარებლის „${userLabel}“ როლის შეცვლა სტუდენტზე (Student)?`;

    if (!window.confirm(confirmText)) return;

    try {
      await api.admin.updateUserRole(userId, newRole);
      setActionMessage({ type: 'success', text: `მომხმარებლის როლი წარმატებით შეიცვალა (${newRole}).` });
      setUsersList(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
      const updatedStats = await api.admin.getStats();
      setStats(updatedStats);
    } catch (err) {
      setActionMessage({ type: 'error', text: 'როლის შეცვლა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Handle deleting a user
  const handleDeleteUser = async (userId, userEmail) => {
    if (!window.confirm(`დარწმუნებული ხართ, რომ გსურთ მომხმარებლის „${userEmail}“ წაშლა?`)) return;
    try {
      await api.admin.deleteUser(userId);
      setActionMessage({ type: 'success', text: `მომხმარებელი ${userEmail} წაიშალა.` });
      setUsersList(prev => prev.filter(u => u.id !== userId));
      const updatedStats = await api.admin.getStats();
      setStats(updatedStats);
    } catch (err) {
      setActionMessage({ type: 'error', text: 'მომხმარებლის წაშლა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Handle instructor created via modal
  const handleInstructorCreated = async (createdInstructor) => {
    setActionMessage({ 
      type: 'success', 
      text: `✓ ახალი ინსტრუქტორი „${createdInstructor?.fullName || 'ინსტრუქტორი'}“ წარმატებით შეიქმნა!` 
    });
    try {
      const [statsData, usersData] = await Promise.all([
        api.admin.getStats(),
        api.admin.getUsers(),
      ]);
      if (statsData) setStats(statsData);
      if (usersData) setUsersList(usersData);
    } catch (err) {
      console.warn('Could not refresh telemetry after instructor creation:', err);
    }
  };

  // Handle toggle course publish state
  const handleToggleCoursePublish = async (courseId, currentPublishedState) => {
    try {
      const res = await api.admin.toggleCoursePublish(courseId);
      setActionMessage({ 
        type: 'success', 
        text: `კურსი ახლა ${res.isPublished ? 'გამოქვეყნებულია (აქტიური)' : 'მონახაზია (დამალული)'}.` 
      });
      setCoursesList(prev => prev.map(c => c.id === courseId ? { ...c, isPublished: res.isPublished } : c));
      const updatedStats = await api.admin.getStats();
      setStats(updatedStats);
    } catch (err) {
      setActionMessage({ type: 'error', text: 'სტატუსის შეცვლა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Handle deleting a course
  const handleDeleteCourse = async (courseId, courseTitle) => {
    if (!window.confirm(`დარწმუნებული ხართ, რომ გსურთ კურსის „${courseTitle}“ სამუდამოდ წაშლა?`)) return;
    try {
      await api.admin.deleteCourse(courseId);
      setActionMessage({ type: 'success', text: `კურსი „${courseTitle}“ წარმატებით წაიშალა.` });
      setCoursesList(prev => prev.filter(c => c.id !== courseId));
      const updatedStats = await api.admin.getStats();
      setStats(updatedStats);
    } catch (err) {
      setActionMessage({ type: 'error', text: 'კურსის წაშლა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Handle rejecting an instructor's course deletion request
  const handleRejectCourseDeletion = async (courseId, courseTitle) => {
    try {
      await api.admin.rejectCourseDeletion(courseId);
      setActionMessage({ type: 'success', text: `კურსის „${courseTitle}“ წაშლის მოთხოვნა უარყოფილია.` });
      setCoursesList(prev => prev.map(c => c.id === courseId ? { ...c, deletionRequested: false, deletionReason: null, deletionRequestedAt: null } : c));
    } catch (err) {
      setActionMessage({ type: 'error', text: 'მოთხოვნის უარყოფა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Handle toggle course popular status
  const handleToggleCoursePopular = async (courseId, currentPopularStatus) => {
    try {
      const res = await api.admin.toggleCoursePopular(courseId);
      setCoursesList(prev => prev.map(c => c.id === courseId ? { ...c, isPopular: res.isPopular } : c));
      setActionMessage({
        type: 'success',
        text: `✓ კურსის პოპულარობის სტატუსი: ${res.isPopular ? '⭐ მონიშნულია როგორც პოპულარული (გამოდის კატალოგის სათავეში)' : 'სტანდარტული პრიორიტეტი'}.`
      });
    } catch (err) {
      setActionMessage({ type: 'error', text: 'პოპულარობის სტატუსის შეცვლა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Categories CRUD Handlers
  const handleOpenCategoryModal = (category = null) => {
    if (category) {
      setCategoryModal({ isOpen: true, mode: 'edit', category });
      setCategoryForm({ name: category.name, slug: category.slug, iconUrl: category.iconUrl || '' });
    } else {
      setCategoryModal({ isOpen: true, mode: 'create', category: null });
      setCategoryForm({ name: '', slug: '', iconUrl: '' });
    }
  };

  const handleSaveCategory = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!categoryForm.name.trim()) {
      alert('გთხოვთ მიუთითოთ კატეგორიის სახელი.');
      return;
    }

    setSavingCategory(true);
    try {
      if (categoryModal.mode === 'create') {
        const created = await api.categories.create(categoryForm);
        setCategoriesList(prev => [...prev, created]);
        setActionMessage({ type: 'success', text: `✓ კატეგორია „${created.name}“ წარმატებით შეიქმნა!` });
      } else {
        const updated = await api.categories.update(categoryModal.category.id, categoryForm);
        setCategoriesList(prev => prev.map(c => c.id === updated.id ? updated : c));
        setActionMessage({ type: 'success', text: `✓ კატეგორია „${updated.name}“ წარმატებით განახლდა!` });
      }
      setCategoryModal({ isOpen: false, mode: 'create', category: null });
    } catch (err) {
      setActionMessage({ type: 'error', text: 'კატეგორიის შენახვა ვერ მოხერხდა: ' + err.message });
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (catId, catName) => {
    if (!window.confirm(`დარწმუნებული ხართ, რომ გსურთ კატეგორიის „${catName}“ წაშლა?`)) return;
    try {
      await api.categories.delete(catId);
      setCategoriesList(prev => prev.filter(c => c.id !== catId));
      setActionMessage({ type: 'success', text: `✓ კატეგორია „${catName}“ წარმატებით წაიშალა.` });
    } catch (err) {
      setActionMessage({ type: 'error', text: 'კატეგორიის წაშლა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Site Settings & Logo Save Handler
  const handleSaveSettings = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingSettings(true);
    try {
      const { socialLinks, ...restSettings } = settingsForm;
      await updateGlobalSettings({
        ...restSettings,
        homeContent: {
          ...(globalSettings?.homeContent || {}),
          socialLinks,
        },
      });
      setActionMessage({ 
        type: 'success', 
        text: '✓ საიტის პარამეტრები და ლოგო წარმატებით განახლდა! ცვლილებები მყისიერად აისახა ნავბარში, ფუტერსა და სისტემაში.' 
      });
    } catch (err) {
      setActionMessage({ type: 'error', text: 'პარამეტრების განახლება ვერ მოხერხდა: ' + err.message });
    } finally {
      setSavingSettings(false);
    }
  };

  // Home CMS Save & Reset Handlers
  const handleSaveHomeCms = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingHomeCms(true);
    try {
      const res = await updateGlobalHomeContent(homeCmsForm);
      if (res) {
        setActionMessage({
          type: 'success',
          text: '✓ მთავარი გვერდის შიგთავსი წარმატებით განახლდა და მომენტალურად აისახა!'
        });
        setTimeout(() => setActionMessage(null), 5000);
      } else {
        setActionMessage({
          type: 'error',
          text: 'მთავარი გვერდის შენახვა ვერ მოხერხდა.'
        });
      }
    } catch (err) {
      console.error('Home CMS save error:', err);
      setActionMessage({
        type: 'error',
        text: 'შეცდომა მთავარი გვერდის შენახვისას: ' + (err.message || 'დაფიქსირდა შეფერხება')
      });
    } finally {
      setSavingHomeCms(false);
    }
  };

  const handleResetHomeCms = () => {
    if (window.confirm('ნამდვილად გსურთ მთავარი გვერდის შიგთავსის საწყის (სტანდარტულ) მნიშვნელობებზე დაბრუნება?')) {
      setHomeCmsForm(defaultHomeContent);
      setActionMessage({
        type: 'success',
        text: 'საწყისი მნიშვნელობები აღდგენილია. დააჭირეთ „შენახვას“ გასააქტიურებლად.'
      });
    }
  };

  const updateNestedCms = (section, field, value) => {
    setHomeCmsForm(prev => {
      const baseSection = prev?.[section] || defaultHomeContent[section] || {};
      return {
        ...prev,
        [section]: {
          ...baseSection,
          [field]: value
        }
      };
    });
  };

  const updateDeepCms = (section, subSection, field, value) => {
    setHomeCmsForm(prev => {
      const baseSection = prev?.[section] || defaultHomeContent[section] || {};
      const baseSubSection = baseSection[subSection] || defaultHomeContent[section]?.[subSection] || {};
      return {
        ...prev,
        [section]: {
          ...baseSection,
          [subSection]: {
            ...baseSubSection,
            [field]: value
          }
        }
      };
    });
  };

  const updateArrayCms = (section, arrayName, index, field, value) => {
    setHomeCmsForm(prev => {
      const baseSection = prev?.[section] || defaultHomeContent[section] || {};
      const currentList = [...(baseSection[arrayName] || defaultHomeContent[section]?.[arrayName] || [])];
      currentList[index] = {
        ...currentList[index],
        [field]: value
      };
      return {
        ...prev,
        [section]: {
          ...baseSection,
          [arrayName]: currentList
        }
      };
    });
  };

  const updateBulletCms = (section, bulletsField, index, value) => {
    setHomeCmsForm(prev => {
      const baseSection = prev?.[section] || defaultHomeContent[section] || {};
      const currentBullets = [...(baseSection[bulletsField] || defaultHomeContent[section]?.[bulletsField] || [])];
      currentBullets[index] = value;
      return {
        ...prev,
        [section]: {
          ...baseSection,
          [bulletsField]: currentBullets
        }
      };
    });
  };

  // Pending courses for moderation
  const pendingCourses = coursesList.filter(c => c.approvalStatus === 'PendingApproval');
  const deletionRequests = coursesList.filter(c => c.deletionRequested);

  // Filtered users
  const filteredUsers = usersList.filter(user => {
    const matchesSearch = 
      user.fullName.toLowerCase().includes(userSearch.toLowerCase()) ||
      user.email.toLowerCase().includes(userSearch.toLowerCase());
    const matchesRole = userRoleFilter === 'ALL'
      ? true
      : userRoleFilter === 'ORG_ADMIN'
      ? Boolean(user.isOrgAdmin)
      : userRoleFilter === 'STUDENT'
      ? (user.role.toUpperCase() === 'STUDENT' && !user.isOrgAdmin)
      : user.role.toUpperCase() === userRoleFilter.toUpperCase();
    return matchesSearch && matchesRole;
  });

  // Filtered courses
  const filteredCourses = coursesList.filter(course => {
    const matchesSearch = 
      course.title.toLowerCase().includes(courseSearch.toLowerCase()) ||
      course.instructorName.toLowerCase().includes(courseSearch.toLowerCase()) ||
      course.categoryName.toLowerCase().includes(courseSearch.toLowerCase());
    const matchesStatus = 
      courseStatusFilter === 'ALL' ||
      (courseStatusFilter === 'PENDING' && course.approvalStatus === 'PendingApproval') ||
      (courseStatusFilter === 'APPROVED' && course.approvalStatus === 'Approved') ||
      (courseStatusFilter === 'REJECTED' && course.approvalStatus === 'Rejected');
    return matchesSearch && matchesStatus;
  });

  // Clean 7-Section Information Architecture with Contextual Sub-Tabs
  const pendingReviewTotal = pendingCourses.length + deletionRequests.length;
  const highRiskCount = securityOverview?.summary?.highRiskUsersCount || 0;
  const newInquiriesCount = corporateInquiriesList.filter(i => (i.status || 'New') === 'New').length;
  const pendingRefundsCount = ordersList.filter(o => String(o.refundStatus || '').toLowerCase() === 'pending').length;

  const adminSections = [
    {
      id: 'overview_section',
      label: 'მიმოხილვა',
      icon: Activity,
      defaultTab: 'overview',
      alertCount: 0,
      subTabs: [],
    },
    {
      id: 'courses_section',
      label: 'კურსები',
      icon: BookOpen,
      defaultTab: 'courses',
      alertCount: pendingReviewTotal,
      subTabs: [
        { id: 'courses', label: 'კურსების კატალოგი', icon: BookOpen, count: coursesList.length || null, alert: false },
        { id: 'approvals', label: 'მოდერაცია & წაშლა', icon: CheckSquare, count: pendingReviewTotal > 0 ? pendingReviewTotal : null, alert: pendingReviewTotal > 0 },
        { id: 'categories', label: 'კატეგორიები', icon: Layers, count: categoriesList.length || null, alert: false },
        { id: 'trust_moderation', label: 'სერტიფიკატები & შეფასებები', icon: Award, count: null, alert: false },
      ],
    },
    {
      id: 'users_section',
      label: 'მომხმარებლები',
      icon: Users,
      defaultTab: 'users',
      alertCount: highRiskCount,
      subTabs: [
        { id: 'users', label: 'ყველა მომხმარებელი', icon: Users, count: usersList.length || null, alert: false },
        { id: 'security', label: 'საეჭვო აქტივობა', icon: ShieldAlert, count: highRiskCount > 0 ? highRiskCount : null, alert: highRiskCount > 0 },
        { id: 'broadcast', label: 'მასობრივი შეტყობინება', icon: Send, count: null, alert: false },
      ],
    },
    {
      id: 'b2b_section',
      label: 'B2B კომპანიები',
      icon: Building2,
      defaultTab: 'organizations',
      alertCount: newInquiriesCount,
      subTabs: [
        { id: 'organizations', label: 'ორგანიზაციები', icon: Building2, count: organizationsList.length || null, alert: false },
        { id: 'corporate_inquiries', label: 'შემოსული განაცხადები', icon: Bell, count: newInquiriesCount > 0 ? newInquiriesCount : (corporateInquiriesList.length || null), alert: newInquiriesCount > 0 },
      ],
    },
    {
      id: 'finance_section',
      label: 'ფინანსები & ტარიფები',
      icon: CreditCard,
      defaultTab: 'orders',
      alertCount: pendingRefundsCount,
      subTabs: [
        { id: 'orders', label: 'შეკვეთები & დაბრუნება', icon: CreditCard, count: pendingRefundsCount > 0 ? pendingRefundsCount : (ordersList.length || null), alert: pendingRefundsCount > 0 },
        { id: 'membership_cms', label: 'გამოწერის პაკეტები', icon: Sparkles, count: null, alert: false },
        { id: 'promo_codes', label: 'პრომო კოდები', icon: Tag, count: null, alert: false },
        { id: 'revenue_rules', label: '80/20 განაწილების წესები', icon: Percent, count: null, alert: false },
      ],
    },
    {
      id: 'content_section',
      label: 'კონტენტი & ჯილდოები',
      icon: Layout,
      defaultTab: 'home_cms',
      alertCount: 0,
      subTabs: [
        { id: 'home_cms', label: 'მთავარი გვერდის CMS', icon: Layout, count: null, alert: false },
        { id: 'blog_cms', label: 'ბლოგის სტატიები', icon: Newspaper, count: null, alert: false },
        { id: 'partners_cms', label: 'პარტნიორი კომპანიები', icon: Handshake, count: Array.isArray(globalSettings?.partners) ? globalSettings.partners.length : null, alert: false },
        { id: 'achievement_rewards', label: 'მიღწევების ჯილდოები', icon: Gift, count: null, alert: false },
        { id: 'branding_settings', label: 'ბრენდინგი & კონტაქტი', icon: SettingsIcon, count: null, alert: false },
      ],
    },
    {
      id: 'system_section',
      label: 'AI & სისტემა',
      icon: Bot,
      defaultTab: 'ai_settings',
      alertCount: 0,
      subTabs: [
        { id: 'ai_settings', label: 'AI მენტორი & ლიმიტები', icon: Bot, count: null, alert: false },
        { id: 'bunny', label: 'Bunny Stream CDN', icon: Video, count: null, alert: false },
        { id: 'system', label: 'სისტემა & არქიტექტურა', icon: Server, count: null, alert: false },
      ],
    },
  ];

  const currentSection =
    adminSections.find(
      (sec) => sec.defaultTab === activeTab || sec.subTabs.some((st) => st.id === activeTab)
    ) || adminSections[0];

  const activeTabMeta = {
    overview: {
      title: 'მიმოხილვა და ტელემეტრია',
      category: 'მიმოხილვა',
      description: 'პლატფორმის ძირითადი მეტრიკები, როლების განაწილება და ბოლო ტრანზაქციები.',
      icon: Activity
    },
    approvals: {
      title: 'კურსების მოდერაცია და წაშლა',
      category: 'კურსები',
      description: 'ინსტრუქტორების მიერ წარმოდგენილი კურსების განხილვა, დამტკიცება და წაშლის მოთხოვნები.',
      icon: CheckSquare
    },
    users: {
      title: 'მომხმარებლები და როლები',
      category: 'მომხმარებლები',
      description: 'სტუდენტების, ინსტრუქტორებისა და ადმინისტრატორების მართვა და ახალი ინსტრუქტორის რეგისტრაცია.',
      icon: Users
    },
    security: {
      title: 'საეჭვო აქტივობის მონიტორინგი',
      category: 'მომხმარებლები',
      description: 'ექაუნთის გაზიარების, 4-მოწყობილობის ლიმიტის, ერთდროული ვიდეოს ყურებისა და IP ანომალიების კონტროლი.',
      icon: ShieldAlert
    },
    organizations: {
      title: 'B2B ორგანიზაციები და ლიცენზიები',
      category: 'B2B კომპანიები',
      description: 'კორპორატიული ორგანიზაციების, ლიცენზირებული ადგილების (Seats), კურსებზე წვდომისა და HR მენეჯერების მართვა.',
      icon: Building2
    },
    corporate_inquiries: {
      title: 'შემოსული B2B განაცხადები',
      category: 'B2B კომპანიები',
      description: 'ორგანიზაციებისა და უნივერსიტეტების მიერ გამოგზავნილი კორპორატიული შეთავაზების მოთხოვნები.',
      icon: Bell
    },
    courses: {
      title: 'კურსების კატალოგი',
      category: 'კურსები',
      description: 'ყველა შექმნილი კურსის სრული სია, გამოქვეყნების სტატუსი, რედაქტირება და მართვა.',
      icon: BookOpen
    },
    categories: {
      title: 'სწავლების კატეგორიები',
      category: 'კურსები',
      description: 'კურსების თემატური კატეგორიების დამატება, რედაქტირება და ხატულების მართვა.',
      icon: Layers
    },
    orders: {
      title: 'შეკვეთები და თანხის დაბრუნება',
      category: 'ფინანსები & ტარიფები',
      description: 'გაყიდვების ისტორია, ტრანზაქციები და სტუდენტების Refund მოთხოვნების მართვა.',
      icon: CreditCard
    },
    membership_cms: {
      title: 'გამოწერის პაკეტები და ფასები',
      category: 'ფინანსები & ტარიფები',
      description: 'სტუდენტური All-Access და AI გამოწერის ტარიფების, პირობებისა და ფუნქციების მართვა.',
      icon: Sparkles
    },
    revenue_rules: {
      title: '80/20 განაწილების ფინანსური წესები',
      category: 'ფინანსები & ტარიფები',
      description: 'ინსტრუქტორების რეფერალური (80/20), ორგანული (60/40) და საერთო გამოწერის ფონდის პროცენტები.',
      icon: Percent
    },
    home_cms: {
      title: 'მთავარი გვერდის კონტენტი (CMS)',
      category: 'კონტენტი & ჯილდოები',
      description: 'მთავარი გვერდის სექციების, მიმართულებების, მენტორების, შეფასებებისა და FAQ-ს მართვა.',
      icon: Layout
    },
    partners_cms: {
      title: 'პარტნიორი კომპანიების მართვა',
      category: 'კონტენტი & ჯილდოები',
      description: 'პარტნიორების გვერდზე გამოტანილი კომპანიების დამატება, რედაქტირება, ლოგოები და თანმიმდევრობა.',
      icon: Handshake
    },
    blog_cms: {
      title: 'ბლოგის სტატიების მართვა',
      category: 'კონტენტი & ჯილდოები',
      description: 'ბლოგის სტატიების დამატება, რედაქტირება, გარეკანის სურათის ატვირთვა და წაშლა.',
      icon: Newspaper
    },
    promo_codes: {
      title: 'პრომო კოდები და ფასდაკლებები',
      category: 'ფინანსები & ტარიფები',
      description: 'ფასდაკლების კოდების შექმნა, ვადებისა და ლიმიტების კონტროლი და სტატუსის მართვა.',
      icon: Tag
    },
    trust_moderation: {
      title: 'სერტიფიკატების რეესტრი და შეფასებების მოდერაცია',
      category: 'კურსები',
      description: 'გაცემული სერტიფიკატების ძებნა/გაუქმება და კურსების შეფასებების მოდერაცია.',
      icon: Award
    },
    broadcast: {
      title: '1-Click მასობრივი შეტყობინება & Email',
      category: 'მომხმარებლები',
      description: 'სტუდენტებისთვის, ლექტორებისთვის ან B2B გუნდებისთვის ერთი კლიკით ზარისა და ელ-ფოსტის გაგზავნა.',
      icon: Send
    },
    achievement_rewards: {
      title: 'მიღწევების დონეები და ჯილდოები',
      category: 'კონტენტი & ჯილდოები',
      description: 'დონე 1–5 გავლის შემდეგ გასაცემი წამახალისებელი ჯილდოებისა და AI Pro ბონუს ლიმიტების მართვა.',
      icon: Gift
    },
    branding_settings: {
      title: 'ბრენდინგი, ლოგო და კონტაქტი',
      category: 'კონტენტი & ჯილდოები',
      description: 'პლატფორმის ლოგო, საიტის დასახელება, ფუტერი და მხარდაჭერის საკონტაქტო მონაცემები.',
      icon: SettingsIcon
    },
    settings: {
      title: 'ბრენდინგი და პარამეტრები',
      category: 'კონტენტი & ჯილდოები',
      description: 'პლატფორმის ლოგო, საკონტაქტო მონაცემები და ძირითადი პარამეტრები.',
      icon: SettingsIcon
    },
    ai_settings: {
      title: 'AI მენტორი და დღიური ლიმიტები',
      category: 'AI & სისტემა',
      description: 'Gemini მოდელის, API გასაღების, დღიური ლიმიტებისა და AI წვდომის პარამეტრები.',
      icon: Bot
    },
    bunny: {
      title: 'Bunny Stream CDN ინტეგრაცია',
      category: 'AI & სისტემა',
      description: 'ვიდეო ჰოსტინგის API გასაღებები, ბიბლიოთეკის ID, Pull Zone და კავშირის ტესტირება.',
      icon: Video
    },
    system: {
      title: 'სისტემის არქიტექტურა და სტატუსი',
      category: 'AI & სისტემა',
      description: 'პლატფორმის ტექნოლოგიური სტეკი, სერვისების ურთიერთქმედება და უსაფრთხოების ფენები.',
      icon: Server
    }
  }[activeTab] || {
    title: 'ადმინისტრირება',
    category: 'მართვის ცენტრი',
    description: '',
    icon: Shield
  };

  const CurrentTabIcon = activeTabMeta.icon;

  return (
    <div className="pt-24 pb-24 bg-[#FAFAFB] min-h-screen overflow-x-hidden">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 w-full min-w-0">
        
        {/* Mobile Header / Quick Switcher Bar (< lg) */}
        <div className="lg:hidden mb-6 bg-white p-4 rounded-[22px] border border-[#E2E8F0] shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-totc-navy transition-all shrink-0"
              aria-label="მენიუს გახსნა"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-totc-navy text-totc-teal flex items-center justify-center font-black text-sm shrink-0">
                <CurrentTabIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{activeTabMeta.category}</p>
                <h2 className="text-xs sm:text-sm font-bold text-totc-navy truncate">{activeTabMeta.title}</h2>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentSection.id === 'users_section' && (
              <button
                onClick={() => setIsCreateInstructorOpen(true)}
                className="p-2.5 rounded-xl bg-totc-teal text-white hover:bg-[#6D28D9] transition-all shadow-sm"
                title="+ ახალი ინსტრუქტორი"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={loadAdminData}
              disabled={refreshing}
              className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-totc-navy transition-all disabled:opacity-50"
              title="განახლება"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Mobile Slide-Out Drawer / Backdrop (< lg) */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div 
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-80 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10 p-5 overflow-y-auto">
              <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0] mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-totc-navy text-totc-teal flex items-center justify-center font-black">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-poppins font-black text-sm text-totc-navy">UnarAi Admin Center</h3>
                    <p className="text-[10px] font-semibold text-slate-400">სუპერ ადმინისტრატორი</p>
                  </div>
                </div>
                <button 
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Navigation list in drawer (7 Clean Sections) */}
              <nav className="space-y-1.5 flex-1">
                {adminSections.map((sec) => {
                  const Icon = sec.icon;
                  const isSectionActive = currentSection.id === sec.id;
                  return (
                    <button
                      key={sec.id}
                      onClick={() => {
                        setActiveTab(sec.defaultTab);
                        setMobileMenuOpen(false);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`w-full px-3.5 py-3 rounded-xl text-xs font-bold flex items-center justify-between transition-all ${
                        isSectionActive
                          ? 'bg-totc-navy text-white shadow-sm border-l-4 border-totc-teal'
                          : 'text-slate-600 hover:text-totc-navy hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${isSectionActive ? 'text-totc-teal' : 'text-slate-400'}`} />
                        <span className="truncate">{sec.label}</span>
                      </div>
                      {sec.alertCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white animate-pulse shrink-0">
                          {sec.alertCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="pt-4 mt-4 border-t border-[#E2E8F0] text-[11px] text-slate-400">
                🟢 სერვერი: 200 OK ({stats?.dbEngine || 'DB'})
              </div>
            </div>
          </div>
        )}

        {/* Main 2-Column Dashboard Layout */}
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-stretch lg:items-start w-full min-w-0">
          
          {/* Desktop Left Sidebar (Sticky w-72 — Fits Comfortably Without Scrollbar) */}
          <aside className="hidden lg:block w-72 shrink-0 sticky top-24 self-start">
            <div className="bg-white rounded-[26px] border border-[#E2E8F0] shadow-sm p-4 flex flex-col justify-between">
              
              <div>
                {/* Brand Header */}
                <div className="p-3.5 mb-4 rounded-2xl bg-gradient-to-br from-totc-navy via-slate-900 to-totc-navy text-white shadow-md">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-white/10 backdrop-blur-md text-totc-teal flex items-center justify-center font-black shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">სუპერ ადმინი</span>
                      </div>
                      <h2 className="font-poppins font-black text-sm text-white truncate">
                        UnarAi Admin Center
                      </h2>
                    </div>
                  </div>
                </div>

                {/* Clean 7-Item Primary Sidebar Navigation */}
                <nav className="space-y-1.5">
                  {adminSections.map((sec) => {
                    const Icon = sec.icon;
                    const isSectionActive = currentSection.id === sec.id;
                    return (
                      <button
                        key={sec.id}
                        onClick={() => {
                          if (!isSectionActive) {
                            setActiveTab(sec.defaultTab);
                          }
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`w-full px-3.5 py-3 rounded-xl text-[13px] font-bold flex items-center justify-between transition-all cursor-pointer group ${
                          isSectionActive
                            ? 'bg-totc-navy text-white shadow-sm border-l-4 border-totc-teal'
                            : 'text-slate-600 hover:text-totc-navy hover:bg-slate-100/80'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                            isSectionActive ? 'text-totc-teal' : 'text-slate-400 group-hover:text-totc-navy'
                          }`} />
                          <span className="whitespace-nowrap">{sec.label}</span>
                        </div>
                        {sec.alertCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 bg-amber-500 text-white animate-pulse">
                            {sec.alertCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Sidebar Footer: Compact Server Health */}
              <div className="mt-5 pt-4 border-t border-[#E2E8F0] space-y-2">
                <div className="p-3 rounded-xl bg-[#F4F4F6] border border-slate-100 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span className="font-bold text-slate-700">სერვერი: 200 OK</span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">{stats?.dbEngine || 'DB Live'}</span>
                </div>

                <div className="px-2 py-1 flex items-center justify-between text-[10px] text-slate-400">
                  <span className="truncate">{currentUser?.email || 'datiglonti@gmail.com'}</span>
                  <span className="font-bold text-totc-teal">Admin</span>
                </div>
              </div>

            </div>
          </aside>

          {/* Right Main Content Area (w-full on mobile, flex-1 on lg+) */}
          <main className="w-full max-w-full lg:flex-1 min-w-0 space-y-6">
            
            {/* Top Workspace Header Bar + Integrated Sub-Tabs */}
            <div className="bg-white p-4 sm:p-6 md:p-7 rounded-2xl sm:rounded-[26px] border border-[#E2E8F0] shadow-sm space-y-4 sm:space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider">
                    <span className="text-slate-400">ადმინ პანელი</span>
                    <ChevronRight className="w-3 h-3 text-slate-300" />
                    <span className={currentSection.subTabs.length > 0 ? 'text-slate-500' : 'text-totc-teal font-extrabold'}>
                      {currentSection.label}
                    </span>
                    {currentSection.subTabs.length > 0 && (
                      <>
                        <ChevronRight className="w-3 h-3 text-slate-300" />
                        <span className="text-totc-teal font-extrabold">{activeTabMeta.title}</span>
                      </>
                    )}
                  </div>
                  <h1 className="font-poppins font-black text-xl sm:text-2xl md:text-3xl text-totc-navy flex items-center gap-2.5 sm:gap-3">
                    <CurrentTabIcon className="w-6 h-6 sm:w-7 sm:h-7 text-totc-teal shrink-0" />
                    <span className="break-words">{activeTabMeta.title}</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-totc-gray max-w-2xl">
                    {activeTabMeta.description}
                  </p>
                </div>

                {/* Contextual Action Toolbar (No Irrelevant Buttons!) */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {currentSection.id === 'users_section' && (
                    <button
                      onClick={() => setIsCreateInstructorOpen(true)}
                      className="px-5 py-2.5 rounded-full font-bold text-xs bg-totc-teal text-white hover:bg-[#6D28D9] transition-all shadow-md flex items-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>+ ახალი ინსტრუქტორი</span>
                    </button>
                  )}

                  {currentSection.id === 'system_section' && (
                    <a
                      href={getSwaggerUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-full font-bold text-xs bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-sm flex items-center gap-2"
                    >
                      <Database className="w-3.5 h-3.5 text-totc-teal" />
                      <span>API Swagger</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  <button
                    onClick={loadAdminData}
                    disabled={refreshing}
                    className="px-4 py-2.5 rounded-full font-bold text-xs bg-[#F4F4F6] text-totc-navy hover:bg-[#E4E4E9] transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                    title="სერვერის მონაცემების განახლება"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#6D28D9] ${refreshing ? 'animate-spin' : ''}`} />
                    <span>განახლება</span>
                  </button>
                </div>
              </div>

              {/* Clean Segmented Sub-Tab Strip when current section has multiple views */}
              {currentSection.subTabs.length > 0 && (
                <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2">
                  {currentSection.subTabs.map((sub) => {
                    const SubIcon = sub.icon;
                    const isSubActive = activeTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setActiveTab(sub.id)}
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                          isSubActive
                            ? 'bg-[#6D28D9] text-white shadow-sm'
                            : 'bg-[#F8FAFC] text-slate-600 hover:text-totc-navy hover:bg-[#F4F4F6] border border-[#E2E8F0]'
                        }`}
                      >
                        <SubIcon className={`w-3.5 h-3.5 shrink-0 ${isSubActive ? 'text-white' : 'text-[#6D28D9]'}`} />
                        <span>{sub.label}</span>
                        {sub.count !== null && sub.count !== undefined && (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            sub.alert
                              ? 'bg-amber-500 text-white'
                              : isSubActive
                              ? 'bg-white/20 text-white'
                              : 'bg-white border border-[#E2E8F0] text-slate-600'
                          }`}>
                            {sub.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Action Alert Banner */}
            {actionMessage && (
              <div className={`p-4 rounded-2xl flex items-center justify-between border ${
                actionMessage.type === 'success' 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}>
                <div className="flex items-center gap-3 text-sm font-semibold">
                  {actionMessage.type === 'success' ? <CheckCircle className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-red-600" />}
                  <span>{actionMessage.text}</span>
                </div>
                <button 
                  onClick={() => setActionMessage(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Pending Courses Approval Alert Notification (when not already on approvals tab) */}
            {pendingCourses.length > 0 && activeTab !== 'approvals' && (
              <div className="p-5 sm:p-6 bg-gradient-to-r from-amber-500 to-orange-500 rounded-[24px] text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in duration-300">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                    <Bell className="w-6 h-6 text-white animate-bounce" />
                  </div>
                  <div>
                    <h3 className="font-poppins font-black text-lg">
                      {pendingCourses.length} კურსი ელოდება განხილვას და ვერიფიკაციას
                    </h3>
                    <p className="text-xs text-white/90">
                      ინსტრუქტორებმა წარადგინეს ახალი პროგრამები. შეამოწმეთ სილაბუსი და დაამტკიცეთ გამოსაქვეყნებლად.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setActiveTab('approvals');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-6 py-2.5 rounded-full font-bold text-xs bg-white text-orange-600 hover:bg-orange-50 transition-all shadow-md shrink-0 flex items-center gap-2"
                >
                  <span>განხილვა ახლავე</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* If on Overview tab, show the 4 Real Metric Stat Cards */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-5">
                <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                    <Users className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] sm:text-xs font-semibold text-totc-gray uppercase tracking-wider">სულ მომხმარებელი</p>
                    <h3 className="font-poppins font-black text-xl sm:text-2xl text-totc-navy">
                      {stats ? stats.totalUsers : <span className="animate-pulse">...</span>}
                    </h3>
                    <p className="text-[11px] text-indigo-600 font-medium break-words">
                      {stats ? `${stats.proSubscribers} Pro წევრი • ${stats.totalOrganizations || 0} ორგანიზაცია (${stats.organizationStudentsCount || 0} სტუდენტი)` : ''}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
                    <DollarSign className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] sm:text-xs font-semibold text-totc-gray uppercase tracking-wider">მთლიანი შემოსავალი</p>
                    <h3 className="font-poppins font-black text-xl sm:text-2xl text-emerald-600">
                      {stats ? `₾${Number(stats.totalRevenue).toLocaleString()}` : <span className="animate-pulse">...</span>}
                    </h3>
                    <p className="text-[11px] text-totc-gray font-medium break-words">
                      {stats ? `${ordersList.filter(o => String(o.paymentStatus).toLowerCase() === 'paid').length} დადასტურებული ტრანზაქცია` : ''}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#F4F4F6] flex items-center justify-center text-totc-teal shrink-0">
                    <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] sm:text-xs font-semibold text-totc-gray uppercase tracking-wider">კატალოგი და რიგი</p>
                    <h3 className="font-poppins font-black text-xl sm:text-2xl text-totc-navy">
                      {stats ? `${stats.publishedCourses} აქტიური` : <span className="animate-pulse">...</span>}
                    </h3>
                    <p className="text-[11px] text-amber-600 font-bold">
                      {stats ? `${pendingCourses.length} მოლოდინში` : ''}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-purple-50 flex items-center justify-center text-purple-600 shrink-0">
                    <Server className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] sm:text-xs font-semibold text-totc-gray uppercase tracking-wider">სერვერის სტატუსი</p>
                    <h3 className="font-poppins font-black text-base sm:text-lg text-emerald-600 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                      <span>აქტიური (200 OK)</span>
                    </h3>
                    <p className="text-[11px] text-totc-gray font-medium truncate">
                      {stats?.dbEngine || 'SQLite'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 1: Overview */}
            {activeTab === 'overview' && (
              <AdminOverviewTab stats={stats} ordersList={ordersList} watchTimeOverview={watchTimeOverview} setActiveTab={setActiveTab} />
            )}

        <Suspense fallback={<AdminTabFallback />}>
        {/* Tab 2: Approvals */}
        {activeTab === 'approvals' && (
          <AdminApprovalsTab 
            pendingCourses={pendingCourses}
            deletionRequests={deletionRequests}
            handleOpenReviewModal={handleOpenReviewModal}
            setRejectDialogCourse={setRejectDialogCourse}
            handleApproveCourse={handleApproveCourse}
            handleDeleteCourse={handleDeleteCourse}
            handleRejectCourseDeletion={handleRejectCourseDeletion}
          />
        )}

        {/* Tab 3: Users */}
        {activeTab === 'users' && (
          <AdminUsersTab 
            userSearch={userSearch}
            setUserSearch={setUserSearch}
            userRoleFilter={userRoleFilter}
            setUserRoleFilter={setUserRoleFilter}
            usersList={usersList}
            filteredUsers={filteredUsers}
            currentUser={currentUser}
            handleRoleChange={handleRoleChange}
            handleDeleteUser={handleDeleteUser}
            onOpenCreateInstructor={() => setIsCreateInstructorOpen(true)}
          />
        )}

        {/* Tab 3.2: Security & Anti-Sharing Detector */}
        {activeTab === 'security' && (
          <AdminSecurityTab
            securityOverview={securityOverview}
            onReload={loadAdminData}
            setActionMessage={setActionMessage}
          />
        )}

        {/* Tab 3.5: B2B Organizations */}
        {activeTab === 'organizations' && (
          <AdminOrganizationsTab
            organizations={organizationsList}
            courses={coursesList}
            categories={categoriesList}
            onRefresh={loadAdminData}
            setActionMessage={setActionMessage}
          />
        )}

        {/* Tab 3.6: Corporate Inquiries */}
        {activeTab === 'corporate_inquiries' && (
          <AdminCorporateInquiriesTab 
            inquiries={corporateInquiriesList}
            setInquiries={setCorporateInquiriesList}
            onReload={loadAdminData}
            setActionMessage={setActionMessage}
          />
        )}

        {/* Tab 4: Courses */}
        {activeTab === 'courses' && (
          <AdminCoursesTab 
            courseSearch={courseSearch}
            setCourseSearch={setCourseSearch}
            courseStatusFilter={courseStatusFilter}
            setCourseStatusFilter={setCourseStatusFilter}
            pendingCourses={pendingCourses}
            filteredCourses={filteredCourses}
            handleOpenReviewModal={handleOpenReviewModal}
            handleToggleCoursePublish={handleToggleCoursePublish}
            handleToggleCoursePopular={handleToggleCoursePopular}
            setSelectedCourse={setSelectedCourse}
            setActivePage={setActivePage}
            handleDeleteCourse={handleDeleteCourse}
            onRefresh={loadAdminData}
            setActionMessage={setActionMessage}
          />
        )}

        {/* Tab 5: Orders */}
        {activeTab === 'orders' && (
          <AdminOrdersTab
            stats={stats}
            ordersList={ordersList}
            onRefresh={loadAdminData}
            setActionMessage={setActionMessage}
          />
        )}

        {/* Tab 6: Bunny Stream CDN */}
        {activeTab === 'bunny' && (
          <AdminBunnyTab 
            bunnyConfig={bunnyConfig}
            setBunnyConfig={setBunnyConfig}
            testingBunny={testingBunny}
            handleTestBunnyConnection={handleTestBunnyConnection}
            bunnyTestResult={bunnyTestResult}
            setBunnyTestResult={setBunnyTestResult}
            savingBunny={savingBunny}
            handleSaveBunnyConfig={handleSaveBunnyConfig}
            showApiKey={showApiKey}
            setShowApiKey={setShowApiKey}
          />
        )}

        {/* Tab 7: System Architecture */}
        {activeTab === 'system' && (
          <AdminSystemTab />
        )}

        {/* Tab 8: Membership & Pricing CMS */}
        {activeTab === 'membership_cms' && (
          <AdminMembershipCmsTab setActivePage={setActivePage} />
        )}

        {/* Tab 9: AI Mentor Settings */}
        {activeTab === 'ai_settings' && (
          <AdminAiSettingsTab />
        )}

        {activeTab === 'partners_cms' && (
          <AdminPartnersTab setActivePage={setActivePage} />
        )}

        {activeTab === 'blog_cms' && (
          <AdminBlogTab setActionMessage={setActionMessage} setActivePage={setActivePage} />
        )}

        {activeTab === 'promo_codes' && (
          <AdminPromoCodesTab setActionMessage={setActionMessage} />
        )}

        {activeTab === 'trust_moderation' && (
          <AdminTrustModerationTab setActionMessage={setActionMessage} setActivePage={setActivePage} />
        )}

        {activeTab === 'broadcast' && (
          <AdminBroadcastTab setActionMessage={setActionMessage} />
        )}

        {/* Tabs: Categories, Home CMS, Achievement Rewards, Branding Settings, Revenue Rules */}
        {['categories', 'home_cms', 'achievement_rewards', 'branding_settings', 'revenue_rules', 'settings'].includes(activeTab) && (
          <AdminCmsSettingsTab 
            activeTab={activeTab}
            categoriesProps={{
              categoriesList,
              categorySearch,
              setCategorySearch,
              handleOpenCategoryModal,
              handleDeleteCategory,
              categoryModal,
              setCategoryModal,
              categoryForm,
              setCategoryForm,
              handleSaveCategory,
              savingCategory
            }}
            homeCmsProps={{
              homeCmsForm,
              savingHomeCms,
              cmsSection,
              setCmsSection,
              handleSaveHomeCms,
              handleResetHomeCms,
              updateNestedCms,
              updateDeepCms,
              updateArrayCms,
              updateBulletCms,
              setActivePage
            }}
            settingsProps={{
              settingsForm,
              setSettingsForm,
              handleSaveSettings,
              savingSettings
            }}
          />
        )}
        </Suspense>

          </main>
        </div>

      </div>

      {/* Review Modal and Reject Feedback Dialog */}
      <CourseReviewModal 
        reviewModalCourse={reviewModalCourse}
        setReviewModalCourse={setReviewModalCourse}
        rejectDialogCourse={rejectDialogCourse}
        setRejectDialogCourse={setRejectDialogCourse}
        rejectionFeedback={rejectionFeedback}
        setRejectionFeedback={setRejectionFeedback}
        handleApproveCourse={handleApproveCourse}
        handleConfirmReject={handleConfirmReject}
      />

      {/* Create Instructor Modal */}
      <CreateInstructorModal
        isOpen={isCreateInstructorOpen}
        onClose={() => setIsCreateInstructorOpen(false)}
        onSuccess={handleInstructorCreated}
      />

    </div>
  );
}
