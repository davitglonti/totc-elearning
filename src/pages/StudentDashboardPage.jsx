import React, { useState, useEffect, useMemo } from 'react';
import {
  Play, CheckCircle, Clock, BookOpen, Award, Search, Sparkles, Compass,
  Receipt, Bot, Flame, Heart
} from 'lucide-react';
import { api } from '../services/api';
import { EarnedBadgesShowcaseBar } from '../components/student/StudentAchievementsSection';
import { getWishlistCourses, subscribeWishlistChanges } from '../utils/wishlist';
import { formatWatchedTime } from '../utils/formatters';
import ContinueLearningBanner from '../components/student/dashboard/ContinueLearningBanner';
import StudentWishlistTab from '../components/student/dashboard/StudentWishlistTab';
import StudentOrdersTab from '../components/student/dashboard/StudentOrdersTab';
import StudentCertificatesTab from '../components/student/dashboard/StudentCertificatesTab';
import StudentSidebarWidgets from '../components/student/dashboard/StudentSidebarWidgets';

export default function StudentDashboardPage({ currentUser, setActivePage, onSelectCourseToPlay, onLogout }) {
  const [courses, setCourses] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [copiedCertLink, setCopiedCertLink] = useState(false);
  const [copiedRefCode, setCopiedRefCode] = useState(false);
  const [copiedRefLink, setCopiedRefLink] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'in-progress', 'completed', 'certificates', 'orders', 'wishlist'
  const [searchTerm, setSearchTerm] = useState('');
  const [watchStats, setWatchStats] = useState(null);
  const [selectedResumeCourseId, setSelectedResumeCourseId] = useState(null);
  const [videoPreviewFailedId, setVideoPreviewFailedId] = useState(null);
  const [wishlistCourses, setWishlistCourses] = useState(() => getWishlistCourses(currentUser));
  const [refundOrderId, setRefundOrderId] = useState(null);
  const [refundReasonText, setRefundReasonText] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundNotice, setRefundNotice] = useState(null);

  useEffect(() => {
    setWishlistCourses(getWishlistCourses(currentUser));
    return subscribeWishlistChanges(() => {
      setWishlistCourses(getWishlistCourses(currentUser));
    });
  }, [currentUser?.id, currentUser?.email]);

  const loadWatchStats = async () => {
    try {
      const stats = typeof api.learning?.getStudentWatchStats === 'function'
        ? await api.learning.getStudentWatchStats()
        : null;
      if (stats) {
        setWatchStats(stats);
      }
    } catch (err) {
      console.warn('Could not load student watch stats:', err?.message);
    }
  };

  const loadCertificates = async () => {
    try {
      const myCerts = await api.certificates.getMyCertificates();
      if (myCerts && myCerts.length > 0) {
        setCertificates(myCerts);
        return;
      }
    } catch (e) {
      console.warn('Could not load certificates from API:', e.message);
    }
    setCertificates([]);
  };

  const loadMyCourses = async () => {
    try {
      const myCourses = await api.enrollments.getMyCourses();
      setCourses(myCourses || []);
      loadCertificates();
    } catch (err) {
      console.warn('Could not load enrolled courses from API:', err.message);
      setError('სერვერთან დაკავშირება ვერ მოხერხდა. ნაჩვენებია ოფლაინ მონაცემები.');
    } finally {
      setLoading(false);
    }
  };

  const loadMyOrders = async () => {
    if (typeof api.payments?.getMyOrders !== 'function') return;
    setOrdersLoading(true);
    try {
      const myOrders = await api.payments.getMyOrders();
      setOrders(Array.isArray(myOrders) ? myOrders : []);
    } catch (err) {
      console.warn('Could not load student orders from API:', err?.message);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    loadMyCourses();
    loadWatchStats();
    loadMyOrders();

    const handleProgressUpdate = () => {
      loadMyCourses();
      loadWatchStats();
      loadMyOrders();
    };

    window.addEventListener('totc-lesson-completed', handleProgressUpdate);
    window.addEventListener('focus', handleProgressUpdate);

    return () => {
      window.removeEventListener('totc-lesson-completed', handleProgressUpdate);
      window.removeEventListener('focus', handleProgressUpdate);
    };
  }, []);

  const handleSubmitRefund = async (e, orderId) => {
    e.preventDefault();
    const trimmed = refundReasonText.trim();
    if (!trimmed) {
      setRefundNotice({ type: 'error', text: 'გთხოვთ მიუთითოთ თანხის დაბრუნების მიზეზი.' });
      return;
    }

    setRefundSubmitting(true);
    setRefundNotice(null);
    try {
      await api.payments.requestRefund(orderId, trimmed);
      setRefundOrderId(null);
      setRefundReasonText('');
      setRefundNotice({
        type: 'success',
        text: 'თანხის დაბრუნების მოთხოვნა წარმატებით გაიგზავნა და განიხილება ადმინისტრაციის მიერ.'
      });
      await loadMyOrders();
    } catch (err) {
      setRefundNotice({
        type: 'error',
        text: err?.message || 'თანხის დაბრუნების მოთხოვნის გაგზავნა ვერ მოხერხდა.'
      });
    } finally {
      setRefundSubmitting(false);
    }
  };

  const filteredCourses = courses.filter((c) => {
    const matchesSearch = c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          c.instructorName.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    if (activeTab === 'in-progress') return !c.isCompleted && c.progressPercentage < 100;
    if (activeTab === 'completed') return c.isCompleted || c.progressPercentage === 100;
    return true;
  });

  const filteredCertificates = certificates.filter((cert) => (
    (cert.courseTitle || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (cert.certificateNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (cert.instructorName || '').toLowerCase().includes(searchTerm.toLowerCase())
  ));

  const filteredOrders = orders.filter((order) => {
    const q = searchTerm.toLowerCase();
    return (order.itemTitle || '').toLowerCase().includes(q) ||
           (order.transactionId || '').toLowerCase().includes(q);
  });

  const totalEnrolled = courses.length;
  const completedCount = courses.filter((c) => c.isCompleted || c.progressPercentage === 100).length;
  const inProgressCount = totalEnrolled - completedCount;
  const totalCompletedLessons = courses.reduce((acc, c) => acc + (c.completedLessonsCount || 0), 0);
  const estimatedHours = (totalCompletedLessons * 0.75).toFixed(1);

  const resumeCourses = useMemo(() => {
    const enrolledById = new Map();
    for (const c of courses) {
      const cid = c.courseId || c.id;
      if (cid) enrolledById.set(String(cid), c);
    }

    const statsList = Array.isArray(watchStats?.courseStats) ? watchStats.courseStats : [];
    const seenIds = new Set();
    const combined = [];

    for (const st of statsList) {
      const cid = String(st.courseId);
      const enrolled = enrolledById.get(cid);
      seenIds.add(cid);
      combined.push({
        ...(enrolled || {}),
        courseId: st.courseId,
        id: st.courseId,
        title: enrolled?.title || st.courseTitle || 'კურსი',
        thumbnailUrl: enrolled?.thumbnailUrl || st.thumbnailUrl,
        instructorName: enrolled?.instructorName || st.instructorName || '',
        completedLessonsCount: st.completedLessonsCount ?? enrolled?.completedLessonsCount ?? 0,
        totalLessonsCount: st.totalLessonsCount ?? enrolled?.totalLessonsCount ?? 0,
        progressPercentage: st.progressPercentage ?? enrolled?.progressPercentage ?? 0,
        watchedSeconds: Number(st.watchedSeconds || 0),
        lastWatchedLessonId: st.lastWatchedLessonId || null,
        lastWatchedLessonTitle: st.lastWatchedLessonTitle || null,
        lastWatchedPositionSeconds: Number(st.lastWatchedPositionSeconds || 0),
        lastWatchedLessonDurationMinutes: Number(st.lastWatchedLessonDurationMinutes || 0),
        lastWatchedVideoUrl: st.lastWatchedVideoUrl || null,
        lastWatchedAt: st.lastWatchedAt || null,
      });
    }

    for (const c of courses) {
      const cid = String(c.courseId || c.id || '');
      if (!cid || seenIds.has(cid)) continue;
      if ((c.completedLessonsCount || 0) > 0 || (c.progressPercentage || 0) > 0) {
        seenIds.add(cid);
        combined.push({
          ...c,
          watchedSeconds: 0,
          lastWatchedLessonId: null,
          lastWatchedLessonTitle: null,
          lastWatchedPositionSeconds: 0,
          lastWatchedLessonDurationMinutes: 0,
          lastWatchedVideoUrl: null,
        });
      }
    }

    if (combined.length === 0) {
      for (const c of courses.slice(0, 4)) {
        combined.push({
          ...c,
          watchedSeconds: 0,
          lastWatchedLessonId: null,
          lastWatchedLessonTitle: null,
          lastWatchedPositionSeconds: 0,
          lastWatchedLessonDurationMinutes: 0,
          lastWatchedVideoUrl: null,
        });
      }
    }

    return combined;
  }, [courses, watchStats]);

  const continueCourse =
    resumeCourses.find((c) => String(c.courseId || c.id) === String(selectedResumeCourseId)) ||
    resumeCourses[0] ||
    null;

  const isMostWatchedSelected = Boolean(
    continueCourse &&
    resumeCourses[0] &&
    String(continueCourse.courseId || continueCourse.id) === String(resumeCourses[0].courseId || resumeCourses[0].id) &&
    Number(continueCourse.watchedSeconds || 0) > 0
  );

  const handleStartLearning = (course) => {
    const cid = course?.courseId || course?.id;
    const payload = {
      ...course,
      ...(cid ? { id: cid, courseId: cid } : {}),
      ...(course?.lastWatchedLessonId ? { targetLessonId: course.lastWatchedLessonId } : {}),
      ...(course?.lastWatchedPositionSeconds > 0 ? { targetSeconds: course.lastWatchedPositionSeconds } : {}),
    };
    if (onSelectCourseToPlay) {
      onSelectCourseToPlay(payload);
    }
    setActivePage('course-player', payload);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAchievementsPage = (badgeKey) => {
    try {
      if (badgeKey) sessionStorage.setItem('totc_focus_badge_key', badgeKey);
      else sessionStorage.removeItem('totc_focus_badge_key');
    } catch {}
    setActivePage('achievements');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] pt-24 sm:pt-28 pb-16 px-4 sm:px-6 lg:px-10">
      <div className="max-w-[1440px] mx-auto">
        {/* Welcome Header */}
        <div className="bg-white rounded-2xl p-6 lg:p-7 shadow-sm border border-[#E2E8F0] mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-totc-teal-light text-totc-teal text-xs font-bold tracking-wide uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                სტუდენტის სასწავლო სივრცე
              </div>

              {currentUser?.isSubscribed && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-black tracking-wide uppercase shadow-sm border border-amber-200">
                  <span>⭐ {currentUser.subscriptionPlan || 'PRO'} სრული წვდომა აქტიურია</span>
                </div>
              )}

              {currentUser?.hasActiveOrganizationAccess && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-black tracking-wide uppercase shadow-sm border border-indigo-200">
                  <span>🏢 {currentUser.activeOrganizationName || 'კორპორატიული'} — B2B წვდომა აქტიურია</span>
                </div>
              )}

              {currentUser?.hasAiSubscription && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-[#006C49] text-xs font-black tracking-wide uppercase shadow-sm border border-emerald-200">
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    AI გამოწერა აქტიურია
                    {currentUser?.aiSubscriptionExpiresAt
                      ? ` (${new Date(currentUser.aiSubscriptionExpiresAt).toLocaleDateString('ka-GE', { month: 'short', day: 'numeric' })}-მდე)`
                      : ''}
                  </span>
                </div>
              )}

              {(watchStats?.mostWatchedCourseTitle || watchStats?.MostWatchedCourseTitle || watchStats?.mostActiveCourseTitle || watchStats?.MostActiveCourseTitle) && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F4F6] text-totc-teal text-xs font-bold tracking-wide border border-[#C7C4D8]/60 shadow-2xs">
                  <span className="text-totc-gray">ყველაზე აქტიური კურსი:</span>
                  <span className="font-extrabold">
                    {watchStats.mostWatchedCourseTitle || watchStats.MostWatchedCourseTitle || watchStats.mostActiveCourseTitle || watchStats.MostActiveCourseTitle}
                  </span>
                </div>
              )}

              {Number(watchStats?.currentStreakDays ?? watchStats?.CurrentStreakDays ?? 0) > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-extrabold tracking-wide border border-amber-200 shadow-2xs">
                  <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-400 shrink-0" />
                  <span>{watchStats.currentStreakDays ?? watchStats.CurrentStreakDays}-დღიანი სტრიქი</span>
                </div>
              )}
            </div>

            <h1 className="font-poppins font-bold text-2xl sm:text-3xl lg:text-4xl text-totc-navy">
              გამარჯობა, {currentUser?.fullName || 'სტუდენტო'}! 👋
            </h1>
            <p className="font-poppins text-totc-gray text-sm sm:text-base">
              განაგრძეთ სწავლა იქიდან, სადაც გაჩერდით და მიაღწიეთ ახალ შედეგებს.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              onClick={() => setActivePage('courses')}
              className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-full font-semibold text-xs sm:text-sm bg-[#7C3AED] text-white hover:bg-[#6D28D9] transition-all shadow-sm hover:shadow flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>კურსების კატალოგი</span>
            </button>
            {!currentUser?.isSubscribed && !currentUser?.hasActiveOrganizationAccess && (
              <button
                onClick={() => setActivePage('membership')}
                className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-full font-semibold text-xs sm:text-sm bg-white border border-[#E2E8F0] text-totc-navy hover:bg-[#F4F4F6] transition-all shadow-sm whitespace-nowrap cursor-pointer"
              >
                Pro პაკეტზე გადასვლა
              </button>
            )}
          </div>
        </div>

        {/* 4 Learning Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 mb-8">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center gap-3.5 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#F4F4F6] flex items-center justify-center text-[#7C3AED] shrink-0">
              <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#777587] uppercase tracking-wider leading-snug">ჩემი კურსები</p>
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#0B0719] mt-0.5">{totalEnrolled}</h3>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center gap-3.5 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-500 shrink-0">
              <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#777587] uppercase tracking-wider leading-snug">სასწავლო დრო</p>
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#0B0719] mt-0.5">
                {watchStats
                  ? formatWatchedTime(watchStats.totalWatchSeconds ?? watchStats.TotalWatchSeconds ?? 0)
                  : `${estimatedHours} სთ`}
              </h3>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center gap-3.5 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-[#006C49] shrink-0">
              <CheckCircle className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#777587] uppercase tracking-wider leading-snug">გავლილი ლექციები</p>
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#0B0719] mt-0.5">{totalCompletedLessons}</h3>
            </div>
          </div>

          <div
            onClick={() => {
              setActiveTab('certificates');
              const el = document.getElementById('dashboard-tabs-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center gap-3.5 sm:gap-4 cursor-pointer hover:border-[#7C3AED]/40 transition-all hover:shadow-sm group"
            title="დააწკაპუნეთ სერტიფიკატების ჩამონათვალზე გადასასვლელად"
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-purple-50 group-hover:bg-purple-100 flex items-center justify-center text-purple-600 shrink-0 transition-colors">
              <Award className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#777587] uppercase tracking-wider leading-snug">სერტიფიკატები</p>
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#0B0719] mt-0.5">{certificates.length || completedCount}</h3>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-8">
            <ContinueLearningBanner
              continueCourse={continueCourse}
              resumeCourses={resumeCourses}
              isMostWatchedSelected={isMostWatchedSelected}
              setSelectedResumeCourseId={setSelectedResumeCourseId}
              videoPreviewFailedId={videoPreviewFailedId}
              setVideoPreviewFailedId={setVideoPreviewFailedId}
              onStartLearning={handleStartLearning}
            />

            {/* Course Catalog Filter & Search Bar */}
            <div id="dashboard-tabs-section" className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-xs mb-6 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-[#0B0719]">ჩემი სასწავლო პროგრამები</h2>
                  <p className="text-[11px] text-[#777587]">კურსები, სერტიფიკატები და შესყიდვების ისტორია</p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setActiveTab(activeTab === 'wishlist' ? 'all' : 'wishlist')}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border cursor-pointer ${
                      activeTab === 'wishlist'
                        ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
                        : 'bg-[#FFF1F2] hover:bg-rose-100 text-rose-600 border-rose-200'
                    }`}
                    title="შენახული კურსების (Wishlist) ნახვა"
                  >
                    <Heart className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'wishlist' ? 'fill-white' : 'fill-rose-500/20'}`} />
                    <span>შენახული ({wishlistCourses.length})</span>
                  </button>

                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder={
                        activeTab === 'certificates'
                          ? 'მოძებნეთ სერტიფიკატებში...'
                          : activeTab === 'orders'
                            ? 'მოძებნეთ შეკვეთებში...'
                            : 'მოძებნეთ ჩემს კურსებში...'
                      }
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F4F4F6] border border-[#E2E8F0] text-xs sm:text-sm text-[#0B0719] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition-colors"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F4F4F6] border border-[#E2E8F0] rounded-xl">
                <button
                  onClick={() => setActiveTab('all')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'all'
                      ? 'bg-[#7C3AED] text-white shadow-sm'
                      : 'text-[#464555] hover:text-[#0B0719] hover:bg-white/60'
                  }`}
                >
                  ყველა კურსი ({courses.length})
                </button>
                <button
                  onClick={() => setActiveTab('in-progress')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'in-progress'
                      ? 'bg-[#7C3AED] text-white shadow-sm'
                      : 'text-[#464555] hover:text-[#0B0719] hover:bg-white/60'
                  }`}
                >
                  მიმდინარე ({inProgressCount})
                </button>
                <button
                  onClick={() => setActiveTab('completed')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'completed'
                      ? 'bg-[#7C3AED] text-white shadow-sm'
                      : 'text-[#464555] hover:text-[#0B0719] hover:bg-white/60'
                  }`}
                >
                  დასრულებული ({completedCount})
                </button>
                <button
                  onClick={() => setActiveTab('certificates')}
                  className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    activeTab === 'certificates'
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm'
                      : 'text-[#464555] hover:text-amber-600 hover:bg-white/60'
                  }`}
                >
                  <Award className="w-3.5 h-3.5 shrink-0" />
                  <span>სერტიფიკატები ({certificates.length || completedCount})</span>
                </button>
                <button
                  onClick={() => setActiveTab('orders')}
                  className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    activeTab === 'orders'
                      ? 'bg-[#0B0719] text-white shadow-sm'
                      : 'text-[#464555] hover:text-[#0B0719] hover:bg-white/60'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5 shrink-0" />
                  <span>შესყიდვები &amp; დაბრუნება ({orders.length})</span>
                </button>
              </div>
            </div>

            {activeTab === 'wishlist' ? (
              <StudentWishlistTab
                wishlistCourses={wishlistCourses}
                searchTerm={searchTerm}
                currentUser={currentUser}
                setActivePage={setActivePage}
              />
            ) : activeTab === 'orders' ? (
              <StudentOrdersTab
                orders={orders}
                filteredOrders={filteredOrders}
                ordersLoading={ordersLoading}
                refundOrderId={refundOrderId}
                setRefundOrderId={setRefundOrderId}
                refundReasonText={refundReasonText}
                setRefundReasonText={setRefundReasonText}
                refundSubmitting={refundSubmitting}
                refundNotice={refundNotice}
                setRefundNotice={setRefundNotice}
                handleSubmitRefund={handleSubmitRefund}
                setActivePage={setActivePage}
              />
            ) : loading ? (
              <div className="py-20 text-center space-y-4">
                <div className="w-10 h-10 border-4 border-totc-teal border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-totc-gray text-sm">იტვირთება თქვენი სასწავლო პროგრამა...</p>
              </div>
            ) : activeTab === 'certificates' ? (
              <StudentCertificatesTab
                filteredCertificates={filteredCertificates}
                currentUser={currentUser}
                copiedCertLink={copiedCertLink}
                setCopiedCertLink={setCopiedCertLink}
                setActivePage={setActivePage}
                setActiveTab={setActiveTab}
              />
            ) : filteredCourses.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredCourses.map((course) => (
                  <div
                    key={course.courseId}
                    className="bg-white rounded-[24px] overflow-hidden border border-[#E2E8F0] shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col group"
                  >
                    <div className="relative h-48 overflow-hidden bg-slate-100">
                      <img
                        src={course.thumbnailUrl || '/assets/explore_row_1.png'}
                        alt={course.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      {course.isCompleted ? (
                        <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-emerald-500 text-white font-bold text-xs shadow-md flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" />
                          დასრულებულია
                        </div>
                      ) : course.isProAccess ? (
                        <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-amber-500 text-white font-bold text-[11px] shadow-md flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          {currentUser?.hasActiveOrganizationAccess && !currentUser?.isSubscribed ? 'B2B წვდომა' : 'Pro წვდომა'}
                        </div>
                      ) : null}
                    </div>

                    <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-totc-teal uppercase tracking-wider">
                          ინსტრუქტორი: {course.instructorName}
                        </p>
                        <h3 className="font-poppins font-bold text-lg text-totc-navy line-clamp-2 leading-snug group-hover:text-totc-teal transition-colors">
                          {course.title}
                        </h3>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-gray-50">
                        <div className="flex items-center justify-between text-xs text-totc-gray font-medium">
                          <span>{course.completedLessonsCount || 0} / {course.totalLessonsCount || 10} ლექცია</span>
                          <span className="font-bold text-totc-navy">{course.progressPercentage || 0}%</span>
                        </div>
                        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              course.progressPercentage === 100 ? 'bg-emerald-500' : 'bg-totc-teal'
                            }`}
                            style={{ width: `${Math.max(4, course.progressPercentage || 0)}%` }}
                          />
                        </div>
                      </div>

                      {course.progressPercentage === 100 ? (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            onClick={() => handleStartLearning(course)}
                            className="py-2.5 px-3 rounded-full font-semibold text-xs bg-slate-100 text-totc-navy hover:bg-slate-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            title="კურსის მასალების გადახედვა"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>გადახედვა</span>
                          </button>
                          <button
                            onClick={() => {
                              const cert = certificates.find(c => c.courseId === course.courseId || c.courseTitle === course.title) || {
                                id: course.courseId,
                                courseId: course.courseId,
                                courseTitle: course.title,
                                studentName: currentUser?.fullName || 'Gloria Rose',
                                instructorName: course.instructorName || 'Unario Faculty',
                                certificateNumber: `UNARIO-2026-ARCH`,
                                verificationHash: `7e8b2a1c0d4e5f6a7b8c9d0e1f2a3b4c`,
                                issuedAt: new Date().toISOString()
                              };
                              setActivePage('certificate-detail', cert);
                            }}
                            className="py-2.5 px-3 rounded-full font-extrabold text-xs bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                            title="აკრედიტებული სერტიფიკატის ნახვა"
                          >
                            <Award className="w-3.5 h-3.5" />
                            <span>სერტიფიკატი</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleStartLearning(course)}
                          className="w-full py-3 rounded-full font-semibold text-sm bg-totc-teal-light text-totc-teal hover:bg-totc-teal hover:text-white transition-all flex items-center justify-center gap-2 group/btn cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                          <span>სწავლის გაგრძელება</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-[28px] p-12 text-center border border-[#E2E8F0] shadow-sm space-y-6 max-w-2xl mx-auto my-8">
                <div className="w-20 h-20 rounded-full bg-totc-teal-light text-totc-teal mx-auto flex items-center justify-center">
                  <Compass className="w-10 h-10 stroke-[1.5]" />
                </div>

                <div className="space-y-2">
                  <h3 className="font-poppins font-bold text-2xl text-totc-navy">
                    თქვენ ჯერ არ გაქვთ კურსები
                  </h3>
                  <p className="font-poppins text-totc-gray text-base max-w-md mx-auto">
                    გაეცანით ჩვენს კატალოგს, აირჩიეთ სასურველი მიმართულება და დაიწყეთ სწავლა დღესვე!
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setActivePage('courses')}
                    className="w-full sm:w-auto px-6 py-3 rounded-full font-bold text-xs sm:text-sm bg-[#7C3AED] text-white hover:bg-[#6D28D9] transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <Compass className="w-4 h-4 shrink-0" />
                    <span>კურსების დათვალიერება</span>
                  </button>

                  {!currentUser?.isSubscribed && !currentUser?.hasActiveOrganizationAccess && (
                    <button
                      onClick={() => setActivePage('membership')}
                      className="w-full sm:w-auto px-6 py-3 rounded-full font-bold text-xs sm:text-sm bg-totc-orange text-white hover:bg-[#e07f04] transition-all shadow-md flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>Pro გამოწერაზე გადასვლა</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <EarnedBadgesShowcaseBar
              watchStats={watchStats}
              totalCompletedLessons={totalCompletedLessons}
              onOpenAchievementsPage={handleOpenAchievementsPage}
            />
          </div>

          <StudentSidebarWidgets
            watchStats={watchStats}
            currentUser={currentUser}
            totalCompletedLessons={totalCompletedLessons}
            certificatesCount={certificates.length || completedCount}
            continueCourse={continueCourse}
            onStartLearning={handleStartLearning}
            onOpenAchievementsPage={handleOpenAchievementsPage}
            setActivePage={setActivePage}
            copiedRefCode={copiedRefCode}
            setCopiedRefCode={setCopiedRefCode}
            copiedRefLink={copiedRefLink}
            setCopiedRefLink={setCopiedRefLink}
          />
        </div>
      </div>
    </div>
  );
}
