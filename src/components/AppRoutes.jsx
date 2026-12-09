import React, { lazy, Suspense } from 'react';
import LandingPage from '../pages/LandingPage';
import { api } from '../services/api';

// Route-level code-splitting (TSK-017)
const CoursesPage = lazy(() => import('../pages/CoursesPage'));
const CourseDetailPage = lazy(() => import('../pages/CourseDetailPage'));
const BlogPage = lazy(() => import('../pages/BlogPage'));
const BlogDetailPage = lazy(() => import('../pages/BlogDetailPage'));
const MembershipPage = lazy(() => import('../pages/MembershipPage'));
const CheckoutPage = lazy(() => import('../pages/CheckoutPage'));
const StudentDashboardPage = lazy(() => import('../pages/StudentDashboardPage'));
const AchievementsPage = lazy(() => import('../pages/AchievementsPage'));
const CoursePlayerPage = lazy(() => import('../pages/CoursePlayerPage'));
const InstructorDashboardPage = lazy(() => import('../pages/InstructorDashboardPage'));
const CreateCoursePage = lazy(() => import('../pages/CreateCoursePage'));
const AdminDashboardPage = lazy(() => import('../pages/AdminDashboardPage'));
const AuthPage = lazy(() => import('../pages/AuthPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('../pages/VerifyEmailPage'));
const InstructorProfilePage = lazy(() => import('../pages/InstructorProfilePage'));
const CertificateDetailPage = lazy(() => import('../pages/CertificateDetailPage'));
const CorporateInquiryPage = lazy(() => import('../pages/CorporateInquiryPage'));
const PartnersPage = lazy(() => import('../pages/PartnersPage'));
const CompanyDashboardPage = lazy(() => import('../pages/CompanyDashboardPage'));
const InvitePage = lazy(() => import('../pages/InvitePage'));
const UserSettingsPage = lazy(() => import('../pages/UserSettingsPage'));
const SupportLegalPage = lazy(() => import('../pages/SupportLegalPage'));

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

export function AppRoutes({
  activePage,
  currentUser,
  setCurrentUser,
  effectiveRenderUser,
  renderAuthDecision,
  handleSafePageTransition,
  openAuthModal,
  handleOpenVideoModal,
  setAssessmentModalOpen,
  handleAuthSuccess,
  handleLogout,
  setSecurityNotice,
  selectedCourse,
  setSelectedCourse,
  activeCourseToPlay,
  setActiveCourseToPlay,
  courseToEdit,
  setCourseToEdit,
  selectedInstructor,
  selectedBlogPost,
  selectedCertificateData,
  certificateIdentifier,
  resetPasswordToken,
  verifyEmailToken,
  inviteToken,
  enrolledCourseIds,
  setEnrolledCourseIds,
}) {
  return (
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

      {activePage === 'course-player' && renderAuthDecision.allowed && (
        <CoursePlayerPage
          activeCourse={activeCourseToPlay}
          setActivePage={handleSafePageTransition}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      )}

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

      {activePage === 'company-dashboard' && renderAuthDecision.allowed && (
        <CompanyDashboardPage
          currentUser={currentUser}
          setActivePage={handleSafePageTransition}
          onLogout={handleLogout}
        />
      )}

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
  );
}

export default AppRoutes;
