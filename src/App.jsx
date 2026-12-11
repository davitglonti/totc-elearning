import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AppRoutes from './components/AppRoutes';
import AchievementUnlockToast from './components/common/AchievementUnlockToast';
import { AuthModal, VideoModal, AssessmentModal } from './components/Modals';
import { api } from './services/api';
import { findBlogPostBySlug } from './data/blogPosts';
import {
  SESSION_KEYS,
  readSessionJson,
  writeSessionJson,
  resolveInitialPageHint,
  slugify,
  getPathForPage,
  resolveAuthorizedRoute,
} from './utils/appRouting';
import { buildPageSeoConfig, applyPageSeo } from './utils/seo';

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

  // Dynamic per-page SEO meta tags, canonical URL, OpenGraph, Twitter Card, and JSON-LD structured data
  useEffect(() => {
    const seoConfig = buildPageSeoConfig({
      activePage,
      selectedCourse,
      activeCourseToPlay,
      selectedBlogPost,
      selectedInstructor,
      selectedCertificateData,
      certificateIdentifier,
    });
    applyPageSeo(seoConfig);
  }, [
    activePage,
    selectedCourse,
    activeCourseToPlay,
    selectedBlogPost,
    selectedInstructor,
    selectedCertificateData,
    certificateIdentifier,
  ]);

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
    const keepAdminSubpath = targetPage === 'admin-dashboard' && window.location.pathname.startsWith('/admin/');
    if (currentFullUrl !== newPath && !keepAdminSubpath) {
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
        <AppRoutes
          activePage={activePage}
          currentUser={currentUser}
          setCurrentUser={setCurrentUser}
          effectiveRenderUser={effectiveRenderUser}
          renderAuthDecision={renderAuthDecision}
          handleSafePageTransition={handleSafePageTransition}
          openAuthModal={openAuthModal}
          handleOpenVideoModal={handleOpenVideoModal}
          setAssessmentModalOpen={setAssessmentModalOpen}
          handleAuthSuccess={handleAuthSuccess}
          handleLogout={handleLogout}
          setSecurityNotice={setSecurityNotice}
          selectedCourse={selectedCourse}
          setSelectedCourse={setSelectedCourse}
          activeCourseToPlay={activeCourseToPlay}
          setActiveCourseToPlay={setActiveCourseToPlay}
          courseToEdit={courseToEdit}
          setCourseToEdit={setCourseToEdit}
          selectedInstructor={selectedInstructor}
          selectedBlogPost={selectedBlogPost}
          selectedCertificateData={selectedCertificateData}
          certificateIdentifier={certificateIdentifier}
          resetPasswordToken={resetPasswordToken}
          verifyEmailToken={verifyEmailToken}
          inviteToken={inviteToken}
          enrolledCourseIds={enrolledCourseIds}
          setEnrolledCourseIds={setEnrolledCourseIds}
        />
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
