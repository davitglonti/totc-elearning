import React, { useState, useEffect, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import LandingPage from './pages/LandingPage';
import ErrorBoundary from './components/common/ErrorBoundary';
import AchievementUnlockToast from './components/common/AchievementUnlockToast';
import { AuthProvider } from './context/AuthContext';
import { AuthModal, VideoModal, AssessmentModal } from './components/Modals';
import { api } from './services/api';
import { BLOG_POSTS, findBlogPostBySlug } from './data/blogPosts';

const SESSION_KEYS = {
  SELECTED_COURSE: 'totc_selected_course',
  ACTIVE_COURSE: 'totc_active_course',
  COURSE_TO_EDIT: 'totc_course_to_edit',
  BLOG_POST: 'totc_selected_blog_post',
};

const readSessionJson = (key) => {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeSessionJson = (key, value) => {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {}
};

const resolveInitialPageHint = () => {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.pathname.toLowerCase();
  const clean = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  if (clean === '/' || clean === '') return 'home';
  if (clean === '/login') return 'login';
  if (clean === '/register') return 'register';
  if (clean === '/forgot-password') return 'forgot-password';
  if (clean.startsWith('/reset-password')) return 'reset-password';
  if (clean.startsWith('/verify-email')) return 'verify-email';
  if (clean === '/invite' || clean.startsWith('/invite/')) return 'invite';
  if (clean.startsWith('/ref/')) return 'register';
  if (clean === '/company-dashboard' || clean.startsWith('/company-dashboard/')) return 'company-dashboard';
  if (clean === '/instructor/courses/new' || clean === '/create-course') return 'create-course';
  if (clean === '/instructor/courses/edit') return 'edit-course';
  if (clean === '/instructor' || clean.startsWith('/instructor/studio') || clean.startsWith('/instructor/courses')) return 'instructor-dashboard';
  if (clean.startsWith('/instructor/')) return 'instructor-profile';
  if (clean === '/courses') return 'courses';
  if (clean.startsWith('/courses/')) return 'course-detail';
  if (clean === '/learn' || clean.startsWith('/learn/')) return 'course-player';
  if (clean === '/my-courses' || clean === '/dashboard') return 'dashboard';
  if (clean === '/achievements') return 'achievements';
  if (clean === '/settings') return 'settings';
  if (clean === '/admin' || clean.startsWith('/admin/')) return 'admin-dashboard';
  if (clean === '/membership') return 'membership';
  if (clean === '/partners') return 'partners';
  if (clean === '/corporate-inquiry' || clean === '/corporateinquiry' || clean === '/enterprise') return 'corporate-inquiry';
  if (clean === '/blog') return 'blog';
  if (clean.startsWith('/blog/')) return 'blog-detail';
  if (clean === '/checkout') return 'checkout';
  if (clean === '/faq') return 'faq';
  if (clean === '/refund-policy') return 'refund-policy';
  if (clean === '/privacy-policy') return 'privacy-policy';
  if (clean === '/terms') return 'terms';
  if (clean.startsWith('/certificates/') || clean.startsWith('/verify/certificate/') || clean.startsWith('/certificate/')) return 'certificate-detail';
  return 'not-found';
};

// Route-level code-splitting (TSK-017)
const CoursesPage = lazy(() => import('./pages/CoursesPage'));
const CourseDetailPage = lazy(() => import('./pages/CourseDetailPage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));
const BlogDetailPage = lazy(() => import('./pages/BlogDetailPage'));
const MembershipPage = lazy(() => import('./pages/MembershipPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const StudentDashboardPage = lazy(() => import('./pages/StudentDashboardPage'));
const AchievementsPage = lazy(() => import('./pages/AchievementsPage'));
const CoursePlayerPage = lazy(() => import('./pages/CoursePlayerPage'));
const InstructorDashboardPage = lazy(() => import('./pages/InstructorDashboardPage'));
const CreateCoursePage = lazy(() => import('./pages/CreateCoursePage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const InstructorProfilePage = lazy(() => import('./pages/InstructorProfilePage'));
const CertificateDetailPage = lazy(() => import('./pages/CertificateDetailPage'));
const CorporateInquiryPage = lazy(() => import('./pages/CorporateInquiryPage'));
const PartnersPage = lazy(() => import('./pages/PartnersPage'));
const CompanyDashboardPage = lazy(() => import('./pages/CompanyDashboardPage'));
const InvitePage = lazy(() => import('./pages/InvitePage'));
const UserSettingsPage = lazy(() => import('./pages/UserSettingsPage'));
const SupportLegalPage = lazy(() => import('./pages/SupportLegalPage'));

function PageLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 space-y-4 font-poppins">
      <div className="w-12 h-12 border-4 border-totc-teal border-t-transparent rounded-full animate-spin" />
      <p className="text-xs font-semibold text-totc-gray tracking-wide uppercase">
        იტვირთება...
      </p>
    </div>
  );
}

/**
 * Generate clean, human-readable URL slugs for courses and articles with Unicode support
 */
const slugify = (text, id) => {
  if (!text && !id) return 'course';
  const clean = text
    ? text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\p{L}\p{N}\-]+/gu, '')
        .replace(/\-\-+/g, '-')
        .replace(/^-+|-+$/g, '')
    : '';
  return clean || (id ? String(id).substring(0, 8) : 'course');
};

/**
 * Maps page state to the browser's address bar URL path
 */
const getPathForPage = (page, course, playCourse, instructor, extraToken, blogPost) => {
  switch (page) {
    case 'home':
      return '/';
    case 'login':
      return '/login';
    case 'register':
      return '/register';
    case 'forgot-password':
      return '/forgot-password';
    case 'reset-password':
      return '/reset-password';
    case 'verify-email':
      return '/verify-email';
    case 'invite': {
      const tok = typeof extraToken === 'string' ? extraToken.trim() : '';
      return tok ? `/invite?token=${encodeURIComponent(tok)}` : '/invite';
    }
    case 'company-dashboard':
      return '/company-dashboard';
    case 'instructor-profile': {
      const name = instructor?.fullName || instructor?.instructorName || instructor?.name || (typeof instructor === 'string' ? instructor : 'profile');
      return `/instructor/${slugify(name, instructor?.id)}`;
    }
    case 'courses':
      return '/courses';
    case 'course-detail': {
      const active = course || playCourse;
      const slug = active ? (active.slug || slugify(active.title, active.id || active.courseId)) : 'overview';
      return `/courses/${slug}`;
    }
    case 'course-player': {
      const active = playCourse || course;
      const slug = active ? (active.slug || slugify(active.title, active.id || active.courseId)) : 'classroom';
      return `/learn/${slug}`;
    }
    case 'dashboard':
      return '/my-courses';
    case 'achievements':
      return '/achievements';
    case 'settings':
      return '/settings';
    case 'instructor-dashboard':
      return '/instructor/studio';
    case 'create-course':
      return '/instructor/courses/new';
    case 'edit-course':
      return '/instructor/courses/edit';
    case 'admin-dashboard':
      return '/admin';
    case 'membership':
      return '/membership';
    case 'partners':
      return '/partners';
    case 'corporate-inquiry':
    case 'corporate_inquiry':
      return '/corporate-inquiry';
    case 'blog':
      return '/blog';
    case 'blog-detail':
      return `/blog/${blogPost?.slug || BLOG_POSTS[0].slug}`;
    case 'checkout':
      return '/checkout';
    case 'faq':
      return '/faq';
    case 'refund-policy':
      return '/refund-policy';
    case 'privacy-policy':
      return '/privacy-policy';
    case 'terms':
      return '/terms';
    case 'certificate-detail': {
      const activeCert = course || playCourse;
      const certNum = activeCert?.certificateNumber || activeCert?.verificationHash || activeCert?.id || 'TOTC-2026-ARCH';
      return `/certificates/${certNum}`;
    }
    default:
      return '/';
  }
};

/**
 * Pure authorization resolver for protected routes
 */
const resolveAuthorizedRoute = (targetPage, user) => {
  if (targetPage === 'dashboard' || targetPage === 'achievements' || targetPage === 'course-player' || targetPage === 'settings') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'პირადი კაბინეტისა და კურსების სანახავად გთხოვთ გაიაროთ ავტორიზაცია.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  if (targetPage === 'instructor-dashboard' || targetPage === 'create-course' || targetPage === 'edit-course') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'ლექტორის სტუდიაში შესასვლელად საჭიროა ავტორიზაცია.',
      };
    }
    if (user.role !== 'Instructor' && user.role !== 'Admin') {
      return {
        allowed: false,
        page: 'dashboard',
        notice: 'წვდომა შეზღუდულია: ამ გვერდის სანახავად საჭიროა ლექტორის ანგარიში.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  if (targetPage === 'admin-dashboard') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'ადმინ-პანელში შესასვლელად საჭიროა ავტორიზაცია.',
      };
    }
    if (user.role !== 'Admin') {
      return {
        allowed: false,
        page: user.role === 'Instructor' ? 'instructor-dashboard' : 'dashboard',
        notice: 'წვდომა შეზღუდულია: საჭიროა ადმინისტრატორის უფლებები.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  if (targetPage === 'company-dashboard') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'კომპანიის პანელში შესასვლელად საჭიროა ორგანიზაციის ადმინისტრატორის ანგარიში.',
      };
    }
    if (!user.isOrgAdmin) {
      return {
        allowed: false,
        page: user.role === 'Admin'
          ? 'admin-dashboard'
          : user.role === 'Instructor'
          ? 'instructor-dashboard'
          : 'dashboard',
        notice: 'წვდომა შეზღუდულია: საჭიროა ორგანიზაციის ადმინისტრატორის უფლებები.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  return { allowed: true, page: targetPage, notice: '' };
};

export default function App() {
  const [activePage, setActivePage] = useState(() => resolveInitialPageHint());
  const [isScrolled, setIsScrolled] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(() => readSessionJson(SESSION_KEYS.SELECTED_COURSE));
  const [activeCourseToPlay, setActiveCourseToPlay] = useState(() => readSessionJson(SESSION_KEYS.ACTIVE_COURSE));
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [courseToEdit, setCourseToEdit] = useState(() => readSessionJson(SESSION_KEYS.COURSE_TO_EDIT));
  const [selectedBlogPost, setSelectedBlogPost] = useState(() => readSessionJson(SESSION_KEYS.BLOG_POST));
  const [selectedCertificateData, setSelectedCertificateData] = useState(null);
  const [certificateIdentifier, setCertificateIdentifier] = useState('');
  const [currentUser, setCurrentUser] = useState(() => api.auth.getCurrentUser());
  const [resetPasswordToken, setResetPasswordToken] = useState('');
  const [verifyEmailToken, setVerifyEmailToken] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [enrolledCourseIds, setEnrolledCourseIds] = useState(new Set());
  const [securityNotice, setSecurityNotice] = useState('');

  // Modals state
  const [authModal, setAuthModal] = useState({ isOpen: false, mode: 'login' });
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoModalData, setVideoModalData] = useState(null);
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);

  const handleOpenVideoModal = (data = null) => {
    setVideoModalData(data);
    setVideoModalOpen(true);
  };
  const handleCloseVideoModal = () => {
    setVideoModalOpen(false);
    setVideoModalData(null);
  };

  // Synchronize enrolled / started courses set for direct classroom routing
  useEffect(() => {
    const syncEnrolledCourses = () => {
      const user = currentUser || api.auth.getCurrentUser();
      if (!user) {
        setEnrolledCourseIds(new Set());
        return;
      }

      api.enrollments.getMyCourses()
        .then(courses => {
          if (Array.isArray(courses)) {
            const ids = new Set(courses.map(c => String(c.id || c.courseId).toLowerCase()));
            setEnrolledCourseIds(ids);
          }
        })
        .catch(err => console.warn('Could not sync enrolled course IDs:', err.message));
    };

    syncEnrolledCourses();
    window.addEventListener('totc-course-enrolled', syncEnrolledCourses);
    return () => window.removeEventListener('totc-course-enrolled', syncEnrolledCourses);
  }, [currentUser]);

  useEffect(() => {
    let mounted = true;
    // 1. Check local storage for existing session & sync fresh profile if token exists
    const user = api.auth.getCurrentUser();
    if (user) {
      setCurrentUser(user);
    }

    const syncProfileOnMount = async () => {
      if (!api.auth.getToken()) return null;
      try {
        const profile = await api.users.getProfile();
        if (mounted && profile) {
          setCurrentUser(profile);
          localStorage.setItem('totc_user', JSON.stringify(profile));
        }
        return profile;
      } catch {
        // Handle 401 or transient network errors silently
        return null;
      }
    };

    const profilePromise = syncProfileOnMount();

    // 2. Synchronize route and load course from browser URL on initial visit or refresh (F5)
    const syncRouteFromUrl = async () => {
      const path = window.location.pathname.toLowerCase();
      const cleanPath = path.length > 1 ? path.replace(/\/+$/, '') : path;
      const rawUrlParams = new URLSearchParams(window.location.search);
      const queryRefCode = (rawUrlParams.get('ref') || '').trim().toUpperCase();
      if (queryRefCode) {
        try {
          localStorage.setItem('totc_referral_code', queryRefCode);
        } catch {}
      }

      if (cleanPath.startsWith('/ref/')) {
        const pathRefCode = decodeURIComponent(cleanPath.replace('/ref/', '').replace(/\/$/, '')).trim().toUpperCase();
        if (pathRefCode) {
          try {
            localStorage.setItem('totc_referral_code', pathRefCode);
          } catch {}
        }
        const activeUser = api.auth.getCurrentUser();
        if (!activeUser) {
          const regUrl = pathRefCode ? `/register?ref=${encodeURIComponent(pathRefCode)}` : '/register';
          window.history.replaceState({ page: 'register', path: regUrl }, '', regUrl);
          setSecurityNotice('');
          setActivePage('register');
          return;
        }
        const target = activeUser.isSubscribed ? 'dashboard' : 'membership';
        const targetUrl = getPathForPage(target);
        window.history.replaceState({ page: target, path: targetUrl }, '', targetUrl);
        setSecurityNotice('');
        setActivePage(target);
        return;
      }

      const navigateGuardedFromUrl = (targetPage) => {
        const activeUser = api.auth.getCurrentUser();
        const decision = resolveAuthorizedRoute(targetPage, activeUser);
        if (!decision.allowed) {
          setSecurityNotice(decision.notice);
          const fallbackPath = getPathForPage(decision.page);
          window.history.replaceState({ page: decision.page, path: fallbackPath }, '', fallbackPath);
        } else {
          setSecurityNotice('');
        }
        setActivePage(decision.page);
      };

      if ((path.startsWith('/learn/') || cleanPath === '/learn') && !api.auth.getCurrentUser()) {
        navigateGuardedFromUrl('course-player');
        return;
      }

      if (path.startsWith('/learn/') || cleanPath === '/learn' || path.startsWith('/courses/')) {
        const isLearnRoute = path.startsWith('/learn/') || cleanPath === '/learn';
        const rawSlug = decodeURIComponent(
          (isLearnRoute ? path.replace(/^\/learn\/?/, '') : path.replace(/^\/courses\/?/, '')).replace(/\/$/, '')
        );

        const matchesCourseSlug = (c) =>
          c &&
          ((c.id && String(c.id).toLowerCase() === rawSlug) ||
            (c.courseId && String(c.courseId).toLowerCase() === rawSlug) ||
            (c.slug && String(c.slug).toLowerCase() === rawSlug) ||
            slugify(c.title, c.id) === rawSlug ||
            (c.title && rawSlug.length >= 3 && c.title.toLowerCase().startsWith(rawSlug.replace(/-+$/, ''))));

        try {
          // 1. Try instant match from sessionStorage (works even for draft/unpublished courses)
          const cachedCandidates = [
            readSessionJson(SESSION_KEYS.ACTIVE_COURSE),
            readSessionJson(SESSION_KEYS.SELECTED_COURSE),
          ].filter(Boolean);
          let matched = rawSlug ? cachedCandidates.find(matchesCourseSlug) : cachedCandidates[0];

          // 2. Fetch published courses from API if not cached
          if (!matched) {
            const coursesRes = await api.courses.getAll({ pageSize: 100 });
            const allAvailableCourses = Array.isArray(coursesRes) ? coursesRes : (coursesRes?.items || []);
            matched = rawSlug ? allAvailableCourses.find(matchesCourseSlug) : allAvailableCourses[0];
          }

          // 3. Direct GUID fallback via getById
          if (!matched && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawSlug)) {
            matched = await api.courses.getById(rawSlug).catch(() => null);
          }

          if (isLearnRoute) {
            if (matched) {
              setActiveCourseToPlay(matched);
              setSelectedCourse(matched);
              writeSessionJson(SESSION_KEYS.ACTIVE_COURSE, matched);
              writeSessionJson(SESSION_KEYS.SELECTED_COURSE, matched);
            }
            navigateGuardedFromUrl('course-player');
            return;
          }

          if (rawSlug && rawSlug !== 'all' && rawSlug !== 'catalog') {
            if (!matched) {
              setSecurityNotice('');
              setActivePage('not-found');
              return;
            }
            setSelectedCourse(matched);
            setActiveCourseToPlay(matched);
            writeSessionJson(SESSION_KEYS.SELECTED_COURSE, matched);
            writeSessionJson(SESSION_KEYS.ACTIVE_COURSE, matched);

            const activeUser = api.auth.getCurrentUser();
            if (activeUser && activeUser.role === 'Admin') {
              navigateGuardedFromUrl('course-player');
              return;
            }
            setSecurityNotice('');
            setActivePage('course-detail');
            return;
          }

          setSecurityNotice('');
          setActivePage('courses');
          return;
        } catch (err) {
          console.warn('Could not sync course from URL:', err.message);
          if (isLearnRoute) {
            navigateGuardedFromUrl('course-player');
            return;
          }
        }
      }

      // Standard route mappings
      const loggedInUser = api.auth.getCurrentUser();
      if (loggedInUser && (cleanPath === '/login' || cleanPath === '/register')) {
        const dest = loggedInUser.role === 'Instructor'
          ? 'instructor-dashboard'
          : loggedInUser.role === 'Admin'
          ? 'admin-dashboard'
          : 'dashboard';
        const destPath = getPathForPage(dest);
        window.history.replaceState({ page: dest, path: destPath }, '', destPath);
        setSecurityNotice('');
        setActivePage(dest);
        return;
      }

      setSecurityNotice('');

      if (cleanPath === '/invite' || cleanPath.startsWith('/invite/')) {
        const params = new URLSearchParams(window.location.search);
        const tok = (params.get('token') || '').trim();
        setInviteToken(tok);
        setActivePage('invite');
      } else if (cleanPath === '/company-dashboard' || cleanPath.startsWith('/company-dashboard/')) {
        if (api.auth.getToken() && !api.auth.getCurrentUser()?.isOrgAdmin) {
          await profilePromise;
        }
        navigateGuardedFromUrl('company-dashboard');
      } else if (cleanPath === '/reset-password' || cleanPath.startsWith('/reset-password')) {
        const params = new URLSearchParams(window.location.search);
        const tok = params.get('token') || params.get('resetToken') || '';
        setResetPasswordToken(tok);
        setActivePage('reset-password');
      } else if (cleanPath === '/verify-email' || cleanPath.startsWith('/verify-email')) {
        const params = new URLSearchParams(window.location.search);
        const tok = params.get('token') || '';
        setVerifyEmailToken(tok);
        setActivePage('verify-email');
      } else if (cleanPath === '/forgot-password') {
        setActivePage('forgot-password');
      } else if (cleanPath === '/login') {
        setActivePage('login');
      } else if (cleanPath === '/register') {
        setActivePage('register');
      } else if (cleanPath === '/instructor/courses/new' || cleanPath === '/create-course') {
        setCourseToEdit(null);
        writeSessionJson(SESSION_KEYS.COURSE_TO_EDIT, null);
        navigateGuardedFromUrl('create-course');
      } else if (cleanPath === '/instructor/courses/edit') {
        const cachedEdit = readSessionJson(SESSION_KEYS.COURSE_TO_EDIT);
        if (cachedEdit) {
          setCourseToEdit(cachedEdit);
          navigateGuardedFromUrl('edit-course');
        } else {
          navigateGuardedFromUrl('instructor-dashboard');
        }
      } else if (
        cleanPath === '/instructor' ||
        cleanPath.startsWith('/instructor/studio') ||
        cleanPath.startsWith('/instructor/courses')
      ) {
        navigateGuardedFromUrl('instructor-dashboard');
      } else if (cleanPath.startsWith('/instructor/')) {
        const rawInstructor = decodeURIComponent(cleanPath.replace('/instructor/', '').replace(/\/$/, ''));
        setSelectedInstructor(rawInstructor);
        setActivePage('instructor-profile');
      } else if (cleanPath.startsWith('/instructor')) {
        navigateGuardedFromUrl('instructor-dashboard');
      } else if (cleanPath === '/courses') {
        setActivePage('courses');
      } else if (cleanPath === '/my-courses' || cleanPath === '/dashboard') {
        navigateGuardedFromUrl('dashboard');
      } else if (cleanPath === '/achievements') {
        navigateGuardedFromUrl('achievements');
      } else if (cleanPath === '/settings') {
        navigateGuardedFromUrl('settings');
      } else if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
        navigateGuardedFromUrl('admin-dashboard');
      } else if (cleanPath === '/membership') {
        setActivePage('membership');
      } else if (cleanPath === '/partners') {
        setActivePage('partners');
      } else if (cleanPath === '/corporate-inquiry' || cleanPath === '/corporateinquiry' || cleanPath === '/enterprise') {
        setActivePage('corporate-inquiry');
      } else if (cleanPath.startsWith('/blog/')) {
        const rawSlug = decodeURIComponent(cleanPath.replace('/blog/', '').replace(/\/$/, ''));
        const matchedPost = findBlogPostBySlug(rawSlug);
        setSelectedBlogPost(matchedPost);
        writeSessionJson(SESSION_KEYS.BLOG_POST, matchedPost);
        setActivePage('blog-detail');
      } else if (cleanPath === '/blog') {
        setActivePage('blog');
      } else if (cleanPath === '/checkout') {
        setActivePage('checkout');
      } else if (cleanPath === '/faq') {
        setActivePage('faq');
      } else if (cleanPath === '/refund-policy') {
        setActivePage('refund-policy');
      } else if (cleanPath === '/privacy-policy') {
        setActivePage('privacy-policy');
      } else if (cleanPath === '/terms') {
        setActivePage('terms');
      } else if (cleanPath.startsWith('/certificates/') || cleanPath.startsWith('/verify/certificate/') || cleanPath.startsWith('/certificate/')) {
        const parts = cleanPath.split('/').filter(Boolean);
        const rawId = decodeURIComponent(parts[parts.length - 1] || '');
        setSelectedCertificateData(null);
        setCertificateIdentifier(rawId);
        setActivePage('certificate-detail');
      } else if (cleanPath === '/' || cleanPath === '') {
        setActivePage('home');
      } else {
        setActivePage('not-found');
      }
    };

    syncRouteFromUrl();

    // 3. Handle browser Back/Forward (← / →) buttons
    const handlePopState = () => {
      syncRouteFromUrl();
    };
    window.addEventListener('popstate', handlePopState);

    // 4. Glassmorphism navbar scroll listener
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    window.addEventListener('scroll', handleScroll);

    // 5. Sync session state when token is cleared/expired/refreshed globally
    const handleAuthChanged = () => {
      setCurrentUser(api.auth.getCurrentUser());
    };
    window.addEventListener('totc-auth-changed', handleAuthChanged);

    return () => {
      mounted = false;
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('totc-auth-changed', handleAuthChanged);
    };
  }, []);

  // Reactive authorization guard on activePage / currentUser changes
  useEffect(() => {
    const activeUser = currentUser || api.auth.getCurrentUser();
    const decision = resolveAuthorizedRoute(activePage, activeUser);
    if (!decision.allowed) {
      setSecurityNotice(decision.notice);
      const fallbackPath = getPathForPage(decision.page);
      window.history.replaceState({ page: decision.page, path: fallbackPath }, '', fallbackPath);
      setActivePage(decision.page);
    }
  }, [activePage, currentUser]);

  const openAuthModal = (mode = 'login') => {
    const effectiveUser = currentUser || api.auth.getCurrentUser();
    if (effectiveUser) return; // If already logged in, auth modal does not exist
    setAuthModal({ isOpen: true, mode });
  };

  const closeAuthModal = () => {
    setAuthModal({ isOpen: false, mode: 'login' });
  };

  /**
   * Protected Route Transition and Browser Address Bar URL Synchronization
   */
  const handleSafePageTransition = (targetPage, extraData = null, overrideUser = null) => {
    const effectiveUser = overrideUser || currentUser || api.auth.getCurrentUser();

    // Guard: If user is already authenticated, login and registration pages NO LONGER EXIST for them!
    if ((targetPage === 'login' || targetPage === 'register') && effectiveUser) {
      targetPage = effectiveUser.role === 'Instructor'
        ? 'instructor-dashboard'
        : effectiveUser.role === 'Admin'
        ? 'admin-dashboard'
        : 'dashboard';
    }

    // Direct Learning Classroom Routing:
    // Skip the overview page ONLY when the user has already started/enrolled in this course,
    // or is the course author / admin. Pro/B2B users who haven't started the course yet
    // visit CourseDetailPage first and explicitly click "Start Learning" to add it to My Courses.
    if (targetPage === 'course-detail' && effectiveUser) {
      const courseIdStr = String(extraData?.id || extraData?.courseId || selectedCourse?.id || selectedCourse?.courseId || '').toLowerCase();
      const isAlreadyInMyCourses = Boolean(courseIdStr && enrolledCourseIds.has(courseIdStr));
      const isAdmin = effectiveUser.role === 'Admin';
      const isAuthor = Boolean(
        (extraData?.instructorId && String(extraData.instructorId) === String(effectiveUser.id)) ||
        (extraData?.instructorEmail && effectiveUser.email && extraData.instructorEmail.toLowerCase() === effectiveUser.email.toLowerCase())
      );

      if (isAlreadyInMyCourses || isAuthor || isAdmin) {
        targetPage = 'course-player';
      }
    }

    // Guard protected routes uniformly via resolveAuthorizedRoute
    const authDecision = resolveAuthorizedRoute(targetPage, effectiveUser);
    if (!authDecision.allowed) {
      setSecurityNotice(authDecision.notice);
      if (!effectiveUser) {
        openAuthModal('login');
      } else {
        const fallbackPath = getPathForPage(authDecision.page);
        if (window.location.pathname !== fallbackPath) {
          window.history.replaceState({ page: authDecision.page, path: fallbackPath }, '', fallbackPath);
        }
        setActivePage(authDecision.page);
      }
      return;
    }

    // Save relevant payload if provided & persist in sessionStorage for safe F5 reloads
    let nextBlogPost = selectedBlogPost;
    if (extraData) {
      if (targetPage === 'course-detail' || targetPage === 'checkout') {
        setSelectedCourse(extraData);
        writeSessionJson(SESSION_KEYS.SELECTED_COURSE, extraData);
      } else if (targetPage === 'course-player') {
        setActiveCourseToPlay(extraData);
        setSelectedCourse(extraData);
        writeSessionJson(SESSION_KEYS.ACTIVE_COURSE, extraData);
        writeSessionJson(SESSION_KEYS.SELECTED_COURSE, extraData);
      } else if (targetPage === 'blog-detail') {
        nextBlogPost = extraData;
        setSelectedBlogPost(extraData);
        writeSessionJson(SESSION_KEYS.BLOG_POST, extraData);
      } else if (targetPage === 'instructor-profile') {
        setSelectedInstructor(extraData);
      } else if (targetPage === 'certificate-detail') {
        setSelectedCertificateData(extraData);
      } else if (targetPage === 'reset-password' && typeof extraData === 'string') {
        setResetPasswordToken(extraData);
      } else if (targetPage === 'invite' && typeof extraData === 'string') {
        setInviteToken(extraData);
      }
    } else if (targetPage === 'course-player' && selectedCourse && !activeCourseToPlay) {
      setActiveCourseToPlay(selectedCourse);
      writeSessionJson(SESSION_KEYS.ACTIVE_COURSE, selectedCourse);
    }

    if (targetPage === 'edit-course') {
      if (extraData) {
        setCourseToEdit(extraData);
        writeSessionJson(SESSION_KEYS.COURSE_TO_EDIT, extraData);
      }
    } else if (targetPage === 'create-course' && !extraData) {
      setCourseToEdit(null);
      writeSessionJson(SESSION_KEYS.COURSE_TO_EDIT, null);
    }

    setSecurityNotice('');
    setActivePage(targetPage);

    // Update Browser Address Bar URL with clean, SEO-friendly path
    const activeC = extraData || (targetPage === 'course-player' ? activeCourseToPlay : selectedCourse);
    const activeTok = targetPage === 'invite' ? (typeof extraData === 'string' ? extraData : inviteToken) : null;
    const newPath = getPathForPage(targetPage, activeC, activeC, extraData || selectedInstructor, activeTok, nextBlogPost);
    const currentFullUrl = newPath.includes('?') ? (window.location.pathname + window.location.search) : window.location.pathname;
    if (currentFullUrl !== newPath) {
      window.history.pushState({ page: targetPage, path: newPath }, '', newPath);
    }
  };

  /**
   * Role-Based Redirection upon successful login or registration
   */
  const handleAuthSuccess = (user) => {
    setCurrentUser(user);
    setSecurityNotice('');

    if (!user) return;

    const dest = user.role === 'Instructor'
      ? 'instructor-dashboard'
      : user.role === 'Admin'
      ? 'admin-dashboard'
      : 'dashboard';

    // Direct transition passing effective user so no asynchronous state race condition occurs
    handleSafePageTransition(dest, null, user);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    api.auth.logout();
    writeSessionJson(SESSION_KEYS.ACTIVE_COURSE, null);
    writeSessionJson(SESSION_KEYS.COURSE_TO_EDIT, null);
    setActiveCourseToPlay(null);
    setCourseToEdit(null);
    setCurrentUser(null);
    setSecurityNotice('');
    handleSafePageTransition('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const effectiveRenderUser = currentUser || api.auth.getCurrentUser();
  const renderAuthDecision = resolveAuthorizedRoute(activePage, effectiveRenderUser);

  return (
    <div className="min-h-screen flex flex-col font-poppins text-totc-navy bg-white selection:bg-totc-teal selection:text-white">
      {/* Sticky/Floating Responsive Navbar with User Dropdown (hidden on dedicated classroom, instructor studio & B2B console) */}
      {!['course-player', 'instructor-dashboard', 'create-course', 'edit-course', 'company-dashboard'].includes(activePage) && (
        <Navbar
          activePage={activePage}
          setActivePage={handleSafePageTransition}
          openAuthModal={openAuthModal}
          isScrolled={isScrolled}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      )}

      {/* Security notice banner if unauthorized page was accessed */}
      {securityNotice && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-amber-500 text-white px-6 py-2.5 rounded-full text-xs font-bold shadow-lg flex items-center gap-2 animate-bounce">
          <span>⚠️ {securityNotice}</span>
        </div>
      )}

      {/* Main Page Content */}
      <main className="flex-1">
        <Suspense fallback={<PageLoadingFallback />}>
          {activePage === 'home' && (
            <LandingPage
              currentUser={currentUser}
              openAuthModal={openAuthModal}
              openVideoModal={() => handleOpenVideoModal(null)}
              openAssessmentModal={() => setAssessmentModalOpen(true)}
              setActivePage={handleSafePageTransition}
            />
          )}

          {/* Student Dashboard / My Courses (Protected) */}
          {activePage === 'dashboard' && renderAuthDecision.allowed && (
            <StudentDashboardPage
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              onLogout={handleLogout}
              onSelectCourseToPlay={(course) => {
                setActiveCourseToPlay(course);
                handleSafePageTransition('course-player', course);
              }}
            />
          )}

          {/* Dedicated Achievements & XP Page (Protected) */}
          {activePage === 'achievements' && renderAuthDecision.allowed && (
            <AchievementsPage
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              onSelectCourseToPlay={(course) => {
                setActiveCourseToPlay(course);
                handleSafePageTransition('course-player', course);
              }}
            />
          )}

          {/* User Settings & Learning Goals (Protected) */}
          {activePage === 'settings' && renderAuthDecision.allowed && (
            <UserSettingsPage
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              onLogout={handleLogout}
              onUserUpdated={(updatedUser) => {
                if (updatedUser) {
                  const { newToken, ...clean } = updatedUser;
                  setCurrentUser(clean);
                  localStorage.setItem('totc_user', JSON.stringify(clean));
                }
              }}
            />
          )}

          {/* Interactive Classroom Video Player (Protected) */}
          {activePage === 'course-player' && renderAuthDecision.allowed && (
            <CoursePlayerPage
              activeCourse={activeCourseToPlay}
              setActivePage={handleSafePageTransition}
              currentUser={currentUser}
              onLogout={handleLogout}
            />
          )}

          {/* Instructor Studio (Protected) */}
          {activePage === 'instructor-dashboard' && renderAuthDecision.allowed && (
            <InstructorDashboardPage
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              onLogout={handleLogout}
              onEditCourse={(course) => {
                setCourseToEdit(course);
                handleSafePageTransition('edit-course', course);
              }}
              setSelectedCourse={(course) => {
                setSelectedCourse(course);
                handleSafePageTransition('course-detail', course);
              }}
            />
          )}

          {/* Course Creation & Editing Studio (Protected) */}
          {(activePage === 'create-course' || activePage === 'edit-course') && renderAuthDecision.allowed && (
            <CreateCoursePage
              currentUser={currentUser}
              courseToEdit={courseToEdit}
              setActivePage={handleSafePageTransition}
              onLogout={handleLogout}
              setSelectedCourse={(course) => {
                setSelectedCourse(course);
                handleSafePageTransition('course-detail', course);
              }}
            />
          )}

          {/* Admin Console (Protected) */}
          {activePage === 'admin-dashboard' && renderAuthDecision.allowed && (
            <AdminDashboardPage
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              setSelectedCourse={(course) => {
                setSelectedCourse(course);
                handleSafePageTransition('course-detail', course);
              }}
            />
          )}

          {/* HR Company Representative Dashboard (Protected - OrgAdmin) */}
          {activePage === 'company-dashboard' && renderAuthDecision.allowed && (
            <CompanyDashboardPage
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              onLogout={handleLogout}
            />
          )}

          {/* Organization Invitation Onboarding Page */}
          {activePage === 'invite' && (
            <InvitePage
              token={inviteToken}
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              onUserUpdated={(updatedUser) => {
                setCurrentUser(updatedUser);
                if (updatedUser) {
                  localStorage.setItem('totc_user', JSON.stringify(updatedUser));
                } else {
                  localStorage.removeItem('totc_user');
                }
                window.dispatchEvent(new Event('totc-auth-changed'));
              }}
              onLogout={() => {
                api.auth.logout();
                setCurrentUser(null);
                setSecurityNotice('');
              }}
            />
          )}

          {/* Defense-in-depth fallback if a protected route is active without authorization */}
          {!renderAuthDecision.allowed && (
            !effectiveRenderUser ? (
              <AuthPage
                initialMode="login"
                setActivePage={handleSafePageTransition}
                onAuthSuccess={handleAuthSuccess}
              />
            ) : (
              <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center space-y-4">
                <div className="max-w-md w-full bg-amber-50 border border-amber-200 rounded-2xl p-6 space-y-4 shadow-sm">
                  <h2 className="text-lg font-bold text-totc-navy">წვდომა შეზღუდულია</h2>
                  <p className="text-sm text-totc-gray">{renderAuthDecision.notice}</p>
                  <button
                    type="button"
                    onClick={() => handleSafePageTransition(renderAuthDecision.page)}
                    className="px-5 py-2.5 rounded-full bg-totc-teal text-white text-xs font-bold hover:bg-totc-teal-dark transition-colors cursor-pointer"
                  >
                    კაბინეტში დაბრუნება
                  </button>
                </div>
              </div>
            )
          )}

          {/* Dedicated Login & Registration Pages */}
          {activePage === 'login' && (
            <AuthPage
              initialMode="login"
              setActivePage={handleSafePageTransition}
              onAuthSuccess={handleAuthSuccess}
            />
          )}

          {activePage === 'register' && (
            <AuthPage
              initialMode="register"
              setActivePage={handleSafePageTransition}
              onAuthSuccess={handleAuthSuccess}
            />
          )}

          {activePage === 'forgot-password' && (
            <AuthPage
              initialMode="forgot-password"
              setActivePage={handleSafePageTransition}
              onAuthSuccess={handleAuthSuccess}
            />
          )}

          {activePage === 'reset-password' && (
            <ResetPasswordPage
              token={resetPasswordToken}
              setActivePage={handleSafePageTransition}
              openAuthModal={openAuthModal}
            />
          )}

          {activePage === 'verify-email' && (
            <VerifyEmailPage
              token={verifyEmailToken}
              setActivePage={handleSafePageTransition}
              onAuthSuccess={handleAuthSuccess}
            />
          )}

          {/* Public Instructor Bio & Authored Courses */}
          {activePage === 'instructor-profile' && (
            <InstructorProfilePage
              instructor={selectedInstructor}
              currentUser={currentUser}
              setActivePage={handleSafePageTransition}
              setSelectedCourse={(course) => {
                setSelectedCourse(course);
                handleSafePageTransition('course-detail', course);
              }}
            />
          )}

          {activePage === 'courses' && (
            <CoursesPage
              currentUser={currentUser}
              enrolledCourseIds={enrolledCourseIds}
              setActivePage={handleSafePageTransition}
              setSelectedCourse={(course) => {
                setSelectedCourse(course);
                handleSafePageTransition('course-detail', course);
              }}
            />
          )}

          {activePage === 'course-detail' && (
            <CourseDetailPage
              selectedCourse={selectedCourse}
              setActivePage={handleSafePageTransition}
              openVideoModal={handleOpenVideoModal}
              currentUser={currentUser}
              enrolledCourseIds={enrolledCourseIds}
              onCourseEnrolled={(cId) => {
                if (!cId) return;
                setEnrolledCourseIds(prev => {
                  const next = new Set(prev);
                  next.add(String(cId).toLowerCase());
                  return next;
                });
              }}
              onSelectCourseToPlay={(course) => {
                setActiveCourseToPlay(course);
                handleSafePageTransition('course-player', course);
              }}
            />
          )}

          {activePage === 'blog' && (
            <BlogPage setActivePage={handleSafePageTransition} />
          )}

          {activePage === 'blog-detail' && (
            <BlogDetailPage
              setActivePage={handleSafePageTransition}
              post={selectedBlogPost}
              currentUser={currentUser}
            />
          )}

          {activePage === 'not-found' && (
            <div className="min-h-[70vh] pt-28 pb-20 px-6 flex flex-col items-center justify-center text-center bg-[#FAF8FF]">
              <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-[#E2E8F0] shadow-sm space-y-5">
                <span className="inline-block px-3.5 py-1 rounded-full bg-[#EEF2FF] text-[#3525CD] text-xs font-bold uppercase tracking-wider">
                  404 • გვერდი ვერ მოიძებნა
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#131B2E]">
                  ეს ბმული აღარ არსებობს
                </h1>
                <p className="text-sm text-[#464555] leading-relaxed">
                  მითითებული მისამართი არასწორია ან გვერდი გადატანილია სხვა მისამართზე.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleSafePageTransition('home')}
                    className="px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#3525CD] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    მთავარ გვერდზე დაბრუნება
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSafePageTransition('courses')}
                    className="px-5 py-2.5 rounded-xl bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#131B2E] text-xs font-bold transition-colors cursor-pointer"
                  >
                    კურსების კატალოგი
                  </button>
                </div>
              </div>
            </div>
          )}

          {activePage === 'membership' && (
            <MembershipPage
              setActivePage={handleSafePageTransition}
              openAuthModal={openAuthModal}
              currentUser={currentUser}
              onSubscriptionUpdated={(updatedUser) => setCurrentUser(updatedUser)}
            />
          )}

          {activePage === 'partners' && (
            <PartnersPage
              setActivePage={handleSafePageTransition}
              currentUser={currentUser}
            />
          )}

          {(activePage === 'corporate-inquiry' || activePage === 'corporate_inquiry') && (
            <CorporateInquiryPage
              setActivePage={handleSafePageTransition}
              currentUser={currentUser}
            />
          )}

          {activePage === 'checkout' && (
            <CheckoutPage
              setActivePage={handleSafePageTransition}
              selectedCourse={selectedCourse}
              currentUser={currentUser}
            />
          )}

          {activePage === 'certificate-detail' && (
            <CertificateDetailPage
              certificateData={selectedCertificateData}
              certificateIdentifier={certificateIdentifier}
              setActivePage={handleSafePageTransition}
              currentUser={currentUser}
            />
          )}

          {['faq', 'refund-policy', 'privacy-policy', 'terms'].includes(activePage) && (
            <SupportLegalPage
              pageType={activePage}
              setActivePage={handleSafePageTransition}
            />
          )}
        </Suspense>
      </main>

      {/* Global Footer (hidden on portal workspaces, login & register for distraction-free view) */}
      {!['course-player', 'dashboard', 'achievements', 'settings', 'instructor-dashboard', 'create-course', 'edit-course', 'company-dashboard', 'login', 'register'].includes(activePage) && (
        <Footer setActivePage={handleSafePageTransition} />
      )}

      {/* Modals */}
      <AuthModal
        isOpen={authModal.isOpen}
        onClose={closeAuthModal}
        initialMode={authModal.mode}
        onAuthSuccess={handleAuthSuccess}
      />

      <VideoModal
        isOpen={videoModalOpen}
        onClose={handleCloseVideoModal}
        videoUrl={videoModalData?.videoUrl}
        title={videoModalData?.title}
        courseTitle={videoModalData?.courseTitle}
        poster={videoModalData?.poster}
        currentUser={currentUser}
      />

      <AssessmentModal
        isOpen={assessmentModalOpen}
        onClose={() => setAssessmentModalOpen(false)}
      />

      <AchievementUnlockToast
        currentUser={currentUser}
        activePage={activePage}
        onOpenAchievements={() => {
          handleSafePageTransition('achievements');
          window.dispatchEvent(new CustomEvent('totc-achievements-focus-changed'));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
