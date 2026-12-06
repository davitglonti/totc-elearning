import React, { useState, useEffect, useMemo } from 'react';
import { 
  Play, CheckCircle, Clock, BookOpen, Award, ArrowRight, 
  Search, Filter, Sparkles, TrendingUp, AlertCircle, Compass,
  Trophy, GraduationCap, Printer, Copy, CheckCheck, X,
  Receipt, ShieldCheck, FileDown, CheckSquare, XCircle, Settings,
  Bot, Gift, Flame, Video, Target, Lock
} from 'lucide-react';
import { api, getCertificateDownloadUrl, resolveBackendUrl, resolveAuthorizedMediaUrl } from '../services/api';

function formatWatchedTime(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds || 0)));
  if (sec === 0) return '0 წთ';
  if (sec < 60) return `${sec} წმ`;
  if (sec < 3600) {
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    return remSec > 0 ? `${mins} წთ ${remSec} წმ` : `${mins} წთ`;
  }
  return `${(sec / 3600).toFixed(1)} სთ`;
}

function formatClockSeconds(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds || 0)));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function isDirectVideoFileUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('vimeo.com')) {
    return false;
  }
  return true;
}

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
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'in-progress', 'completed', 'certificates', 'orders'
  const [searchTerm, setSearchTerm] = useState('');
  const [watchStats, setWatchStats] = useState(null);
  const [selectedResumeCourseId, setSelectedResumeCourseId] = useState(null);
  const [videoPreviewFailedId, setVideoPreviewFailedId] = useState(null);
  const [refundOrderId, setRefundOrderId] = useState(null);
  const [refundReasonText, setRefundReasonText] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundNotice, setRefundNotice] = useState(null);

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

  const loadCertificates = async (myCourses = []) => {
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
      loadCertificates(myCourses || []);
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

  // Filter courses based on tab and search
  const filteredCourses = courses.filter((c) => {
    const matchesSearch = c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          c.instructorName.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    if (activeTab === 'in-progress') return !c.isCompleted && c.progressPercentage < 100;
    if (activeTab === 'completed') return c.isCompleted || c.progressPercentage === 100;
    return true;
  });

  // Filter certificates based on search
  const filteredCertificates = certificates.filter((cert) => {
    return (cert.courseTitle || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
           (cert.certificateNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
           (cert.instructorName || '').toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Filter orders based on search
  const filteredOrders = orders.filter((order) => {
    const q = searchTerm.toLowerCase();
    return (order.itemTitle || '').toLowerCase().includes(q) ||
           (order.transactionId || '').toLowerCase().includes(q);
  });

  // Calculate learning stats
  const totalEnrolled = courses.length;
  const completedCount = courses.filter((c) => c.isCompleted || c.progressPercentage === 100).length;
  const inProgressCount = totalEnrolled - completedCount;
  const totalCompletedLessons = courses.reduce((acc, c) => acc + (c.completedLessonsCount || 0), 0);
  const estimatedHours = (totalCompletedLessons * 0.75).toFixed(1);

  // Prioritize courses the student actually watched (ordered by highest watch time),
  // enriched with enrolled course metadata and last watched lesson/video timestamp.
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

    // Add enrolled courses with completed lessons/progress even if watchStats didn't capture seconds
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

    // If user hasn't watched anything yet, fall back to enrolled courses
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

  return (
    <div className="min-h-screen bg-[#FAF8FF] pt-24 sm:pt-28 pb-16 px-4 sm:px-6 lg:px-10">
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
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2FF] text-totc-teal text-xs font-bold tracking-wide border border-[#C7C4D8]/60 shadow-2xs">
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
              className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-full font-semibold text-xs sm:text-sm bg-[#4F46E5] text-white hover:bg-[#3525CD] transition-all shadow-sm hover:shadow flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>კურსების კატალოგი</span>
            </button>
            {!currentUser?.isSubscribed && !currentUser?.hasActiveOrganizationAccess && (
              <button
                onClick={() => setActivePage('membership')}
                className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-full font-semibold text-xs sm:text-sm bg-white border border-[#E2E8F0] text-totc-navy hover:bg-[#F2F3FF] transition-all shadow-sm whitespace-nowrap cursor-pointer"
              >
                Pro პაკეტზე გადასვლა
              </button>
            )}
          </div>
        </div>

        {/* 4 Learning Metrics Cards (1 per row on mobile, 2 on tablet, 4 on desktop) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 mb-8">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center gap-3.5 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#EEF2FF] flex items-center justify-center text-[#4F46E5] shrink-0">
              <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#777587] uppercase tracking-wider leading-snug">ჩემი კურსები</p>
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#131B2E] mt-0.5">{totalEnrolled}</h3>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center gap-3.5 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-500 shrink-0">
              <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#777587] uppercase tracking-wider leading-snug">სასწავლო დრო</p>
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#131B2E] mt-0.5">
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
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#131B2E] mt-0.5">{totalCompletedLessons}</h3>
            </div>
          </div>

          <div 
            onClick={() => {
              setActiveTab('certificates');
              const el = document.getElementById('dashboard-tabs-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center gap-3.5 sm:gap-4 cursor-pointer hover:border-[#4F46E5]/40 transition-all hover:shadow-sm group"
            title="დააწკაპუნეთ სერტიფიკატების ჩამონათვალზე გადასასვლელად"
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-purple-50 group-hover:bg-purple-100 flex items-center justify-center text-purple-600 shrink-0 transition-colors">
              <Award className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#777587] uppercase tracking-wider leading-snug">სერტიფიკატები</p>
              <h3 className="font-poppins font-bold text-xl sm:text-2xl text-[#131B2E] mt-0.5">{certificates.length || completedCount}</h3>
            </div>
          </div>
        </div>

        {/* Featured "Continue Learning" Banner with Video Resume Spot & Other Watched Courses */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-8">
        {continueCourse && (() => {
          const activeCid = String(continueCourse.courseId || continueCourse.id || '');
          const posSeconds = Number(continueCourse.lastWatchedPositionSeconds || 0);
          const lessonTotalSeconds = Number(continueCourse.lastWatchedLessonDurationMinutes || 0) * 60;
          const videoPercent = lessonTotalSeconds > 0 && posSeconds > 0
            ? Math.min(100, Math.max(4, Math.round((posSeconds / lessonTotalSeconds) * 100)))
            : (continueCourse.progressPercentage || 0);
          const posterUrl = continueCourse.thumbnailUrl
            ? resolveBackendUrl(continueCourse.thumbnailUrl)
            : '/assets/course_placeholder.png';
          const canRenderDirectVideo =
            Boolean(continueCourse.lastWatchedVideoUrl) &&
            isDirectVideoFileUrl(continueCourse.lastWatchedVideoUrl) &&
            videoPreviewFailedId !== activeCid;
          const previewVideoSrc = canRenderDirectVideo
            ? `${resolveAuthorizedMediaUrl(continueCourse.lastWatchedVideoUrl)}#t=${Math.max(0, posSeconds)}`
            : '';

          return (
            <div className="bg-gradient-to-br from-[#0F172A] via-totc-navy to-[#1e2746] rounded-[28px] p-5 sm:p-7 text-white mb-8 shadow-xl relative overflow-hidden border border-white/10">
              <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
                {/* Left Column: Course Info & Exact Resume Details */}
                <div className="xl:col-span-6 space-y-3.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-white/15 text-white text-[11px] font-bold uppercase tracking-wider">
                      სწავლის გაგრძელება
                    </span>
                    {isMostWatchedSelected ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/35 text-amber-200 text-[11px] font-bold">
                        <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>ყველაზე ხშირად ნანახი • {formatWatchedTime(continueCourse.watchedSeconds)}</span>
                      </span>
                    ) : Number(continueCourse.watchedSeconds || 0) > 0 ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 text-[11px] font-bold">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>ნანახია {formatWatchedTime(continueCourse.watchedSeconds)}</span>
                      </span>
                    ) : null}
                  </div>

                  <h2 className="font-poppins font-bold text-xl sm:text-2xl text-white leading-snug line-clamp-2">
                    {continueCourse.title}
                  </h2>

                  <p className="text-white/75 text-xs sm:text-sm">
                    ინსტრუქტორი: <span className="font-semibold text-white">{continueCourse.instructorName || 'TOTC მენტორი'}</span> • დასრულებულია {continueCourse.completedLessonsCount || 0} / {continueCourse.totalLessonsCount || 0} ლექცია
                  </p>

                  {continueCourse.lastWatchedLessonTitle && (
                    <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex items-center gap-2.5">
                        <Video className="w-4 h-4 text-[#00C896] shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase tracking-wider text-white/60 block font-semibold">
                            შეჩერებული ლექცია
                          </span>
                          <span className="text-xs sm:text-[13px] font-semibold text-white truncate block">
                            {continueCourse.lastWatchedLessonTitle}
                          </span>
                        </div>
                      </div>
                      {posSeconds > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#00C896]/20 border border-[#00C896]/40 text-[#6FFBBE] text-xs font-mono font-bold shrink-0">
                          {formatClockSeconds(posSeconds)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Overall Course Progress */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs text-white/90 font-medium">
                      <span>კურსის პროგრესი</span>
                      <span className="font-bold text-[#6FFBBE]">{continueCourse.progressPercentage || 0}%</span>
                    </div>
                    <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#00C896] to-totc-teal rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(4, continueCourse.progressPercentage || 0)}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleStartLearning(continueCourse)}
                      className="px-6 py-3 rounded-full font-bold text-xs sm:text-sm bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-lg hover:shadow-xl flex items-center gap-2.5 group cursor-pointer"
                    >
                      <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                      </div>
                      <span>
                        {posSeconds > 0
                          ? `გაგრძელება (${formatClockSeconds(posSeconds)}-დან)`
                          : 'გაგრძელება'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Right Column: Video Resume Preview Box ("ვიდეოს ადგილი") */}
                <div className="xl:col-span-6">
                  <button
                    type="button"
                    onClick={() => handleStartLearning(continueCourse)}
                    className="w-full text-left relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl group cursor-pointer block"
                    title="დააწკაპუნეთ ვიდეოს გასაგრძელებლად"
                  >
                    {canRenderDirectVideo ? (
                      <video
                        key={`${activeCid}-${posSeconds}`}
                        src={previewVideoSrc}
                        poster={posterUrl}
                        muted
                        playsInline
                        preload="metadata"
                        onError={() => setVideoPreviewFailedId(activeCid)}
                        className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform duration-500 pointer-events-none"
                      />
                    ) : (
                      <img
                        src={posterUrl}
                        alt={continueCourse.title}
                        onError={(e) => {
                          e.currentTarget.src = '/assets/course_placeholder.png';
                        }}
                        className="w-full h-full object-cover opacity-85 group-hover:scale-[1.03] transition-transform duration-500"
                      />
                    )}

                    {/* Dark cinematic gradient overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-slate-950/40" />

                    {/* Top badges inside video frame */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white truncate max-w-[70%]">
                        <Play className="w-3 h-3 text-[#6FFBBE] fill-[#6FFBBE] shrink-0" />
                        <span className="truncate">
                          {continueCourse.lastWatchedLessonTitle || continueCourse.title}
                        </span>
                      </span>
                      {posSeconds > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD]/90 backdrop-blur-md border border-white/20 text-[11px] font-mono font-bold text-white shrink-0">
                          {formatClockSeconds(posSeconds)}
                          {lessonTotalSeconds > 0 ? ` / ${formatClockSeconds(lessonTotalSeconds)}` : ''}
                        </span>
                      )}
                    </div>

                    {/* Center Play CTA */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center group-hover:bg-totc-teal group-hover:border-totc-teal group-hover:scale-110 transition-all shadow-2xl">
                        <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-white text-white ml-1" />
                      </div>
                    </div>

                    {/* Bottom Video Scrub Progress Bar */}
                    <div className="absolute bottom-0 inset-x-0 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-white/85 font-medium">
                        <span className="truncate">
                          {posSeconds > 0
                            ? `შეჩერდა ${formatClockSeconds(posSeconds)}-ზე • დააწკაპუნეთ გასაგრძელებლად`
                            : 'დააწკაპუნეთ ლექციის გასახსნელად'}
                        </span>
                        <span className="font-bold text-[#6FFBBE] shrink-0 ml-2">{videoPercent}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-white/25 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00C896] rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(4, videoPercent)}%` }}
                        />
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Other Watched Courses Quick Switcher Tray */}
              {resumeCourses.length > 1 && (
                <div className="relative z-10 mt-6 pt-5 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-white/75 flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-[#6FFBBE]" />
                      <span>კურსები, რომლებსაც უყურებდით ({resumeCourses.length})</span>
                    </span>
                    <span className="text-[11px] text-white/55 hidden sm:inline">
                      აირჩიეთ კურსი ვიდეოს ადგილის სანახავად
                    </span>
                  </div>

                  <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
                    {resumeCourses.map((rc, rcIdx) => {
                      const rcId = String(rc.courseId || rc.id);
                      const isSelected = rcId === activeCid;
                      const rcPos = Number(rc.lastWatchedPositionSeconds || 0);
                      const rcThumb = rc.thumbnailUrl ? resolveBackendUrl(rc.thumbnailUrl) : '/assets/course_placeholder.png';
                      return (
                        <div
                          key={rcId || rcIdx}
                          onClick={() => setSelectedResumeCourseId(rcId)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedResumeCourseId(rcId);
                            }
                          }}
                          className={`min-w-[235px] max-w-[265px] shrink-0 rounded-xl p-2.5 border transition-all cursor-pointer flex items-center gap-3 ${
                            isSelected
                              ? 'bg-white/15 border-[#00C896] shadow-md'
                              : 'bg-white/5 hover:bg-white/10 border-white/10'
                          }`}
                        >
                          <div className="w-16 h-11 rounded-lg overflow-hidden bg-black/50 relative shrink-0 border border-white/10">
                            <img
                              src={rcThumb}
                              alt={rc.title}
                              onError={(e) => {
                                e.currentTarget.src = '/assets/course_placeholder.png';
                              }}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
                              <div
                                className="h-full bg-[#00C896]"
                                style={{ width: `${Math.max(4, rc.progressPercentage || 0)}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {rcIdx === 0 && Number(rc.watchedSeconds || 0) > 0 ? '🔥 ' : ''}
                              {rc.title}
                            </p>
                            <div className="flex items-center gap-2 mt-1 text-[10px] text-white/70 font-medium">
                              {Number(rc.watchedSeconds || 0) > 0 ? (
                                <span>{formatWatchedTime(rc.watchedSeconds)}</span>
                              ) : (
                                <span>{rc.progressPercentage || 0}%</span>
                              )}
                              {rcPos > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-black/35 text-[#6FFBBE] font-mono font-bold">
                                  {formatClockSeconds(rcPos)}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartLearning(rc);
                            }}
                            title="პირდაპირ გაგრძელება"
                            className="w-7 h-7 rounded-full bg-white/15 hover:bg-totc-teal text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-white ml-0.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ambient background graphics */}
              <div className="absolute -top-16 -right-16 w-64 h-64 bg-totc-teal/20 rounded-full blur-3xl pointer-events-none" />
            </div>
          );
        })()}

        {/* Course Catalog Filter & Search Bar */}
        <div id="dashboard-tabs-section" className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-xs mb-6 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#131B2E]">ჩემი სასწავლო პროგრამები</h2>
              <p className="text-[11px] text-[#777587]">კურსები, სერტიფიკატები და შესყიდვების ისტორია</p>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={
                  activeTab === 'certificates'
                    ? "მოძებნეთ სერტიფიკატებში..."
                    : activeTab === 'orders'
                      ? "მოძებნეთ შეკვეთებში..."
                      : "მოძებნეთ ჩემს კურსებში..."
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-xs sm:text-sm text-[#131B2E] focus:outline-none focus:border-[#4F46E5] focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Filter Tabs (Clean Single-Row Scrollable Strip) */}
          <div className="flex items-center gap-1.5 p-1.5 bg-[#F2F3FF] border border-[#E2E8F0] rounded-xl overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-[#4F46E5] text-white shadow-sm'
                  : 'text-[#464555] hover:text-[#131B2E] hover:bg-white/60'
              }`}
            >
              ყველა კურსი ({courses.length})
            </button>
            <button
              onClick={() => setActiveTab('in-progress')}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'in-progress'
                  ? 'bg-[#4F46E5] text-white shadow-sm'
                  : 'text-[#464555] hover:text-[#131B2E] hover:bg-white/60'
              }`}
            >
              მიმდინარე ({inProgressCount})
            </button>
            <button
              onClick={() => setActiveTab('completed')}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'completed'
                  ? 'bg-[#4F46E5] text-white shadow-sm'
                  : 'text-[#464555] hover:text-[#131B2E] hover:bg-white/60'
              }`}
            >
              დასრულებული ({completedCount})
            </button>
            <button
              onClick={() => setActiveTab('certificates')}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-[#131B2E] text-white shadow-sm'
                  : 'text-[#464555] hover:text-[#131B2E] hover:bg-white/60'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span>შესყიდვები &amp; დაბრუნება ({orders.length})</span>
            </button>
          </div>
        </div>

        {/* Main Content Area: Orders OR Certificates Grid OR Courses Grid OR Empty States */}
        {activeTab === 'orders' ? (
          <div className="space-y-6 animate-in fade-in">
            {refundNotice && (
              <div className={`p-4 rounded-2xl flex items-center justify-between border ${
                refundNotice.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}>
                <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
                  {refundNotice.type === 'success'
                    ? <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                    : <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                  <span>{refundNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRefundNotice(null)}
                  className="text-gray-400 hover:text-gray-600 ml-4"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {ordersLoading && orders.length === 0 ? (
              <div className="py-20 text-center space-y-4">
                <div className="w-10 h-10 border-4 border-totc-teal border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-totc-gray text-sm">იტვირთება თქვენი შესყიდვების ისტორია...</p>
              </div>
            ) : filteredOrders.length > 0 ? (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const refundStatus = String(order.refundStatus || 'None').toLowerCase();
                  const paymentStatus = String(order.paymentStatus || '').toLowerCase();
                  const isSub = order.orderType === 'Subscription';
                  const el = order.eligibility;
                  const consumption = Math.min(100, Math.max(0, Number(el?.consumptionPercent ?? 0)));
                  const maxAllowed = Number(el?.maxAllowedConsumptionPercent ?? 20);
                  const isRefundFormOpen = refundOrderId === order.orderId;

                  return (
                    <div
                      key={order.orderId}
                      className="bg-white rounded-[24px] p-6 border border-[#E2E8F0] shadow-sm hover:shadow-md transition-all space-y-5"
                    >
                      {/* Top row: Title, Type, Price, Date, Policy consent */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              isSub ? 'bg-amber-100 text-amber-800' : 'bg-indigo-50 text-indigo-700'
                            }`}>
                              {isSub ? 'Pro გამოწერა' : 'კურსის შეძენა'}
                            </span>
                            {order.refundPolicyAccepted && (
                              <span
                                title={
                                  order.refundPolicyAcceptedAt
                                    ? `თანხმობის დრო: ${new Date(order.refundPolicyAcceptedAt).toLocaleString('ka-GE')}`
                                    : 'დაბრუნების პოლიტიკაზე თანხმობა დადასტურებულია'
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                ✓ დაბრუნების პოლიტიკაზე თანხმობა
                              </span>
                            )}
                            {order.transactionId && (
                              <span className="font-mono text-[11px] text-totc-gray bg-[#F2F3FF] px-2 py-0.5 rounded border border-slate-200">
                                {order.transactionId}
                              </span>
                            )}
                          </div>

                          <h3 className="font-poppins font-bold text-lg text-totc-navy">
                            {isSub ? '⭐ Pro სრული წვდომა' : order.itemTitle}
                          </h3>
                          <p className="text-xs text-totc-gray">
                            შეძენის თარიღი: {new Date(order.createdAt).toLocaleString('ka-GE')}
                          </p>
                        </div>

                        <div className="flex items-center lg:flex-col lg:items-end justify-between gap-2 shrink-0">
                          <span className={`font-poppins font-black text-2xl ${
                            paymentStatus === 'refunded' || refundStatus === 'approved'
                              ? 'text-slate-400 line-through'
                              : 'text-totc-navy'
                          }`}>
                            {order.currency && order.currency !== 'GEL' ? `${order.currency} ` : '₾'}
                            {Number(order.amount || 0).toFixed(2)}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase ${
                            paymentStatus === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : paymentStatus === 'refunded'
                                ? 'bg-slate-100 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}>
                            {paymentStatus === 'paid'
                              ? 'გადახდილია'
                              : paymentStatus === 'refunded'
                                ? 'თანხა დაბრუნებულია'
                                : order.paymentStatus}
                          </span>
                        </div>
                      </div>

                      {/* Middle: Real-time consumption & evidence */}
                      {el && !isSub && (
                        <div className="p-4 rounded-2xl bg-[#F2F3FF]/80 border border-slate-100 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-bold text-totc-navy">
                              <span>კურსის მოხმარება:</span>
                              <span className={consumption >= maxAllowed ? 'text-amber-700' : 'text-totc-teal'}>
                                {consumption.toFixed(0)}%
                              </span>
                              <span className="text-[11px] font-medium text-totc-gray">
                                (დასაშვები ზღვარი: &lt;{maxAllowed}%)
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-totc-gray font-medium">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-totc-teal" />
                                ⏱️ {formatWatchedTime(el.watchedSeconds)}
                              </span>
                              {el.totalLessonsCount != null && (
                                <span>
                                  {el.completedLessonsCount || 0} / {el.totalLessonsCount} ლექცია
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="w-full h-2 bg-gray-200/70 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                consumption >= maxAllowed ? 'bg-amber-500' : 'bg-totc-teal'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(consumption > 0 ? 3 : 0, consumption))}%` }}
                            />
                          </div>

                          {(el.hasCertificate || el.hasPassedQuiz || el.hasDownloadedResources) && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {el.hasCertificate && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                  <Award className="w-3 h-3" />
                                  სერტიფიკატი გაცემულია
                                </span>
                              )}
                              {el.hasPassedQuiz && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                  <CheckSquare className="w-3 h-3" />
                                  ტესტი ჩაბარებულია
                                </span>
                              )}
                              {el.hasDownloadedResources && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                                  <FileDown className="w-3 h-3" />
                                  მასალები ჩამოტვირთულია
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Bottom: Refund Status / Eligibility / Request Form */}
                      <div className="space-y-3">
                        {refundStatus === 'pending' ? (
                          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold">
                                <Clock className="w-3.5 h-3.5" />
                                მოთხოვნა განხილვაშია
                              </span>
                              {order.refundRequestedAt && (
                                <span className="text-[11px] text-amber-800">
                                  გაგზავნილია: {new Date(order.refundRequestedAt).toLocaleString('ka-GE')}
                                </span>
                              )}
                            </div>
                            {order.refundReason && (
                              <p className="text-xs text-amber-950 pt-1">
                                <span className="font-semibold">თქვენი მიზეზი:</span> {order.refundReason}
                              </p>
                            )}
                          </div>
                        ) : refundStatus === 'approved' || paymentStatus === 'refunded' ? (
                          <div className="p-4 rounded-2xl bg-[#F2F3FF] border border-slate-200 space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                              <CheckCircle className="w-3.5 h-3.5" />
                              თანხა დაბრუნებულია
                            </span>
                            {order.refundAdminNote && (
                              <p className="text-xs text-slate-600 pt-1">
                                <span className="font-semibold">ადმინისტრაციის შენიშვნა:</span> {order.refundAdminNote}
                              </p>
                            )}
                          </div>
                        ) : refundStatus === 'rejected' ? (
                          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold">
                              <XCircle className="w-3.5 h-3.5" />
                              მოთხოვნა უარყოფილია
                            </span>
                            {order.refundAdminNote && (
                              <p className="text-xs text-rose-900 pt-1">
                                <span className="font-semibold">ადმინისტრაციის კომენტარი:</span> {order.refundAdminNote}
                              </p>
                            )}
                            {order.refundReason && (
                              <p className="text-[11px] text-rose-700/80">
                                გაგზავნილი მიზეზი: {order.refundReason}
                              </p>
                            )}
                          </div>
                        ) : el?.isEligible ? (
                          <div className="space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                  🟢 დაბრუნება ხელმისაწვდომია
                                </span>
                                <span className="text-totc-gray font-medium">
                                  დარჩენილი ვადა: <strong className="text-totc-navy">{el.daysRemaining ?? el.refundBufferDays ?? 14} დღე</strong>
                                </span>
                              </div>

                              {!isRefundFormOpen && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRefundOrderId(order.orderId);
                                    setRefundReasonText('');
                                    setRefundNotice(null);
                                  }}
                                  className="px-5 py-2.5 rounded-full bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 font-bold text-xs transition-all cursor-pointer shrink-0"
                                >
                                  თანხის დაბრუნების მოთხოვნა
                                </button>
                              )}
                            </div>

                            {isRefundFormOpen && (
                              <form
                                onSubmit={(e) => handleSubmitRefund(e, order.orderId)}
                                className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-3"
                              >
                                <label className="block text-xs font-bold text-totc-navy">
                                  გთხოვთ მიუთითოთ თანხის დაბრუნების მიზეზი:
                                </label>
                                <textarea
                                  rows={3}
                                  required
                                  value={refundReasonText}
                                  onChange={(e) => setRefundReasonText(e.target.value)}
                                  placeholder="მაგ: კურსის შინაარსი არ შეესაბამება ჩემს მიმდინარე დონეს..."
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal"
                                />
                                <div className="flex flex-wrap items-center gap-2 justify-end">
                                  <button
                                    type="button"
                                    disabled={refundSubmitting}
                                    onClick={() => {
                                      setRefundOrderId(null);
                                      setRefundReasonText('');
                                    }}
                                    className="px-4 py-2 rounded-full bg-white border border-[#E2E8F0] text-totc-gray hover:text-totc-navy text-xs font-semibold transition-colors cursor-pointer"
                                  >
                                    გაუქმება
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={refundSubmitting}
                                    className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {refundSubmitting ? 'იგზავნება...' : 'მოთხოვნის გაგზავნა'}
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        ) : (
                          <div className="p-3.5 rounded-2xl bg-[#F2F3FF] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/70 text-slate-700 text-xs font-bold self-start">
                              🔒 დაბრუნება დაბლოკილია
                            </span>
                            {el?.blockReason && (
                              <span className="text-xs text-slate-600 font-medium">
                                {el.blockReason}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-[28px] p-12 text-center border border-[#E2E8F0] shadow-sm space-y-5 max-w-2xl mx-auto my-8">
                <div className="w-20 h-20 rounded-full bg-slate-100 text-totc-navy mx-auto flex items-center justify-center">
                  <Receipt className="w-10 h-10 stroke-[1.5]" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-poppins font-bold text-2xl text-totc-navy">
                    შესყიდვები ჯერ არ ფიქსირდება
                  </h3>
                  <p className="font-poppins text-totc-gray text-sm max-w-md mx-auto">
                    აქ გამოჩნდება თქვენი შეძენილი კურსები, გამოწერები, 14-დღიანი დაბრუნების სტატუსი და მოხმარების პროგრესი.
                  </p>
                </div>
                <button
                  onClick={() => setActivePage('courses')}
                  className="px-8 py-3.5 rounded-full font-bold text-sm bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-md inline-flex items-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                  <span>კურსების დათვალიერება</span>
                </button>
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="py-20 text-center space-y-4">
            <div className="w-10 h-10 border-4 border-totc-teal border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-totc-gray text-sm">იტვირთება თქვენი სასწავლო პროგრამა...</p>
          </div>
        ) : activeTab === 'certificates' ? (
          filteredCertificates.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-in fade-in">
              {filteredCertificates.map((cert) => (
                <div
                  key={cert.id || cert.certificateNumber}
                  className="bg-white rounded-[24px] overflow-hidden border border-amber-200/70 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between group"
                >
                  {/* Certificate Card Header */}
                  <div className="p-6 bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0D9488] text-white relative overflow-hidden">
                    <div className="relative z-10 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1">
                          <Award className="w-3 h-3" />
                          აკრედიტებული
                        </span>
                        <span className="text-[11px] font-mono text-slate-300 font-bold bg-white/10 px-2 py-0.5 rounded-md">
                          № {cert.certificateNumber}
                        </span>
                      </div>
                      <h4 className="font-poppins font-bold text-lg text-white line-clamp-2 leading-snug">
                        {cert.courseTitle}
                      </h4>
                      <p className="text-xs text-teal-200/90">
                        ინსტრუქტორი: <span className="font-semibold text-white">{cert.instructorName}</span>
                      </p>
                    </div>

                    {/* Ambient Glow */}
                    <div className="absolute -bottom-6 -right-6 w-28 h-28 rounded-full bg-amber-400/10 pointer-events-none blur-xl" />
                  </div>

                  {/* Certificate Body Details */}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5 text-xs text-totc-gray">
                      <div className="flex items-center justify-between">
                        <span>მფლობელი:</span>
                        <strong className="text-totc-navy">{cert.studentName || currentUser?.fullName || 'Gloria Rose'}</strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>გაცემის თარიღი:</span>
                        <span className="text-totc-navy font-medium">
                          {new Date(cert.issuedAt).toLocaleDateString('ka-GE', { year: 'numeric', month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-[#E2E8F0]">
                        <span>სტატუსი:</span>
                        <span className="text-emerald-600 font-bold flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" />
                          ვერიფიცირებული (100%)
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="space-y-2 pt-2 border-t border-gray-50">
                      <button
                        onClick={() => setActivePage('certificate-detail', cert)}
                        className="w-full py-3 rounded-full font-bold text-xs bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                      >
                        <Award className="w-4 h-4 text-slate-950" />
                        <span>სერტიფიკატის ნახვა</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => {
                            window.open(getCertificateDownloadUrl(cert.certificateNumber), '_blank');
                          }}
                          className="py-2.5 px-3 rounded-full font-semibold text-xs bg-slate-100 text-totc-navy hover:bg-slate-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          title="სერტიფიკატის ბეჭდვა ან PDF ფაილად ჩამოტვირთვა"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>PDF / ბეჭდვა</span>
                        </button>
                        <button
                          onClick={() => {
                            const num = cert.certificateNumber || cert.verificationHash || cert.id;
                            const url = `${window.location.origin}/certificates/${num}`;
                            navigator.clipboard.writeText(url);
                            setCopiedCertLink(true);
                            setTimeout(() => setCopiedCertLink(false), 2500);
                          }}
                          className="py-2.5 px-3 rounded-full font-semibold text-xs bg-slate-100 text-totc-navy hover:bg-slate-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          title="სერტიფიკატის გვერდის ბმულის კოპირება"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedCertLink ? 'დაკოპირდა!' : 'ბმული'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Certificates Empty State */
            <div className="bg-white rounded-[28px] p-12 text-center border border-[#E2E8F0] shadow-sm space-y-6 max-w-2xl mx-auto my-8 animate-in fade-in">
              <div className="w-20 h-20 rounded-full bg-amber-50 text-amber-500 mx-auto flex items-center justify-center">
                <Award className="w-10 h-10 stroke-[1.5]" />
              </div>
              <div className="space-y-2">
                <h3 className="font-poppins font-bold text-2xl text-totc-navy">
                  თქვენ ჯერ არ გაქვთ მიღებული სერტიფიკატები
                </h3>
                <p className="font-poppins text-totc-gray text-base max-w-md mx-auto">
                  დაასრულეთ თქვენი სასწავლო კურსები 100%-ით, ჩააბარეთ ფინალური გამოცდები და მიიღეთ ოფიციალური აკრედიტებული სერტიფიკატები.
                </p>
              </div>
              <div className="pt-2">
                <button
                  onClick={() => setActiveTab('all')}
                  className="px-8 py-3.5 rounded-full font-bold text-sm bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-md flex items-center justify-center gap-2 mx-auto cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>ჩემი კურსების ნახვა</span>
                </button>
              </div>
            </div>
          )
        ) : filteredCourses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredCourses.map((course) => (
              <div
                key={course.courseId}
                className="bg-white rounded-[24px] overflow-hidden border border-[#E2E8F0] shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col group"
              >
                {/* Thumbnail */}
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

                {/* Body Content */}
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-totc-teal uppercase tracking-wider">
                      ინსტრუქტორი: {course.instructorName}
                    </p>
                    <h3 className="font-poppins font-bold text-lg text-totc-navy line-clamp-2 leading-snug group-hover:text-totc-teal transition-colors">
                      {course.title}
                    </h3>
                  </div>

                  {/* Progress & Lessons Info */}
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

                  {/* Action Buttons */}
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
                            instructorName: course.instructorName || 'TOTC Faculty',
                            certificateNumber: `TOTC-2026-ARCH`,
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
          /* Empty State (როცა სტუდენტს ჯერ არ აქვს კურსები) */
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
                className="w-full sm:w-auto px-6 py-3 rounded-full font-bold text-xs sm:text-sm bg-[#4F46E5] text-white hover:bg-[#3525CD] transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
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

          </div>

          {/* Right Column: Stitch Student Sidebar Widgets */}
          <div className="lg:col-span-4 space-y-6">
            {/* Daily Study Streak Card (Real Backend Telemetry) */}
            {(() => {
              const currentStreak = Number(watchStats?.currentStreakDays ?? watchStats?.CurrentStreakDays ?? 0);
              const longestStreak = Number(watchStats?.longestStreakDays ?? watchStats?.LongestStreakDays ?? 0);
              const studiedToday = Boolean(watchStats?.studiedToday ?? watchStats?.StudiedToday);
              const activeStudyDays = Number(watchStats?.activeStudyDaysCount ?? watchStats?.ActiveStudyDaysCount ?? 0);
              const defaultStreakDays = ['ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ', 'კვი'].map((label, idx) => ({
                dayLabel: label,
                watchedSeconds: 0,
                isToday: false,
                idx,
              }));
              const rawWeekDays = watchStats?.weeklyBreakdown ?? watchStats?.WeeklyBreakdown;
              const streakDays = Array.isArray(rawWeekDays) && rawWeekDays.length === 7 ? rawWeekDays : defaultStreakDays;

              return (
                <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4 relative overflow-hidden">
                  <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-orange-400/10 blur-2xl pointer-events-none" />

                  <div className="flex items-center justify-between gap-3 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                        currentStreak > 0
                          ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white'
                          : 'bg-[#F2F3FF] text-[#4F46E5]'
                      }`}>
                        <Flame className={`w-5 h-5 ${currentStreak > 0 ? 'fill-white/90' : ''}`} />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#777587] block">
                          სწავლის სტრიქი
                        </span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xl font-extrabold text-[#131B2E]">
                            {currentStreak} დღე
                          </span>
                          {longestStreak > 0 && (
                            <span className="text-[11px] font-semibold text-[#777587]">
                              • რეკორდი {longestStreak}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-[#F2F3FF] text-[#3525CD] text-[10px] font-bold whitespace-nowrap">
                      {activeStudyDays} დღე სულ
                    </span>
                  </div>

                  {/* 7-Day Activity Dots (Mon–Sun) */}
                  <div className="grid grid-cols-7 gap-1.5 relative z-10">
                    {streakDays.map((d, idx) => {
                      const sec = Number(d.watchedSeconds ?? d.WatchedSeconds ?? 0);
                      const label = d.dayLabel ?? d.DayLabel ?? ['ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ', 'კვი'][idx];
                      const isToday = Boolean(d.isToday ?? d.IsToday);
                      const active = sec > 0;
                      return (
                        <div
                          key={label + idx}
                          title={`${label}: ${formatWatchedTime(sec)}`}
                          className="flex flex-col items-center gap-1"
                        >
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all border ${
                              active
                                ? 'bg-gradient-to-br from-amber-400 to-orange-500 border-orange-400 text-white shadow-xs'
                                : isToday
                                ? 'bg-amber-50 border-dashed border-amber-400 text-amber-600'
                                : 'bg-[#FAF8FF] border-[#E2E8F0] text-[#94A3B8]'
                            }`}
                          >
                            {active ? (
                              <Flame className="w-4 h-4 fill-white" />
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />
                            )}
                          </div>
                          <span className={`text-[10px] font-semibold ${isToday ? 'text-orange-600 font-bold' : 'text-[#464555]'}`}>
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className={`px-3 py-2 rounded-xl text-[11px] font-semibold relative z-10 ${
                    studiedToday
                      ? 'bg-emerald-50 text-[#006C49] border border-emerald-200/80'
                      : currentStreak > 0
                      ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                      : 'bg-[#F2F3FF] text-[#464555] border border-[#E2E8F0]'
                  }`}>
                    {studiedToday
                      ? '✅ დღევანდელი სწავლა ჩათვლილია — განაგრძე ამ ტემპში!'
                      : currentStreak > 0
                      ? '⏳ ისწავლე დღესაც, რომ სტრიქი არ გაწყდეს!'
                      : '🚀 ნახე ლექცია დღეს და დაიწყე სწავლის სტრიქი!'}
                  </div>
                </div>
              );
            })()}

            {/* Weekly Study Goal Chart (Real Backend Per-Day Telemetry) */}
            {(() => {
              const goalMinutes = Number(
                watchStats?.weeklyGoalMinutes ??
                watchStats?.WeeklyGoalMinutes ??
                currentUser?.weeklyGoalMinutes ??
                300
              );
              const goalHours = Math.max(0.5, goalMinutes / 60);
              const weeklySec = Number(watchStats?.weeklyWatchSeconds ?? watchStats?.WeeklyWatchSeconds ?? 0);
              const goalSec = Math.max(1, goalMinutes * 60);
              const pct = Number(
                watchStats?.weeklyProgressPercent ??
                watchStats?.WeeklyProgressPercent ??
                Math.min(100, Math.round((weeklySec / goalSec) * 100))
              );
              const remainingSec = Math.max(
                0,
                Number(watchStats?.weeklyRemainingSeconds ?? watchStats?.WeeklyRemainingSeconds ?? (goalSec - weeklySec))
              );
              const defaultDays = ['ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ', 'კვი'].map((label, idx) => ({
                dayLabel: label,
                dayOfWeekIndex: idx,
                watchedSeconds: 0,
                date: '',
                isToday: false,
              }));
              const rawDays = watchStats?.weeklyBreakdown ?? watchStats?.WeeklyBreakdown;
              const days = Array.isArray(rawDays) && rawDays.length === 7 ? rawDays : defaultDays;
              const dailyTargetSec = goalSec / 7;
              const maxDaySec = Math.max(...days.map((d) => Number(d.watchedSeconds ?? d.WatchedSeconds ?? 0)), 0);
              const scaleDenom = Math.max(dailyTargetSec, maxDaySec, 60);

              return (
                <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#131B2E]">კვირის მიზანი</span>
                      <button
                        type="button"
                        onClick={() => {
                          sessionStorage.setItem('totc_settings_tab', 'goal');
                          setActivePage('settings');
                        }}
                        title="კვირის მიზნის შეცვლა სეთინგებში"
                        className="p-1 rounded-lg bg-[#F2F3FF] text-[#4F46E5] hover:bg-[#E2E7FF] transition-colors cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-xs font-semibold text-[#006C49] whitespace-nowrap">
                      {formatWatchedTime(weeklySec)} / {goalHours.toFixed(1)} სთ
                    </span>
                  </div>

                  <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
                    {days.map((d, idx) => {
                      const sec = Number(d.watchedSeconds ?? d.WatchedSeconds ?? 0);
                      const label = d.dayLabel ?? d.DayLabel ?? ['ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ', 'კვი'][idx];
                      const isToday = Boolean(d.isToday ?? d.IsToday);
                      const barHeight = sec > 0
                        ? Math.min(100, Math.max(14, Math.round((sec / scaleDenom) * 100)))
                        : 6;
                      const metDailyGoal = sec >= dailyTargetSec;

                      return (
                        <div
                          key={label + idx}
                          title={`${label}${d.date ? ` (${d.date})` : ''}: ${formatWatchedTime(sec)}`}
                          className="flex flex-col items-center gap-1.5 h-full justify-end"
                        >
                          <div
                            className={`w-full rounded-t-lg transition-all duration-300 ${
                              sec === 0
                                ? 'bg-[#E2E7FF]'
                                : metDailyGoal || isToday
                                ? 'bg-[#006C49]'
                                : 'bg-[#4F46E5]/85'
                            }`}
                            style={{ height: `${barHeight}%` }}
                          />
                          <span
                            className={`text-[10px] font-medium ${
                              isToday ? 'text-[#006C49] font-bold' : 'text-[#464555]'
                            }`}
                          >
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#E2E8F0]">
                    <span className="text-[#464555]">{pct}% მიღწეულია</span>
                    <span className="font-semibold text-[#4F46E5]">
                      {remainingSec === 0
                        ? 'მიზანი შესრულებულია! 🎉'
                        : `დარჩენილია ${formatWatchedTime(remainingSec)}`}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Gamification Achievement Badges Card */}
            {(() => {
              const badgeVisualMap = {
                first_step: { icon: Play, activeBg: 'bg-indigo-100 text-[#3525CD]', ring: 'border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white' },
                streak_3: { icon: Flame, activeBg: 'bg-orange-100 text-orange-600', ring: 'border-orange-200 bg-gradient-to-br from-orange-50/70 to-white' },
                streak_7: { icon: Trophy, activeBg: 'bg-amber-100 text-amber-700', ring: 'border-amber-200 bg-gradient-to-br from-amber-50/70 to-white' },
                weekly_goal: { icon: Target, activeBg: 'bg-emerald-100 text-[#006C49]', ring: 'border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white' },
                quiz_master: { icon: Sparkles, activeBg: 'bg-purple-100 text-purple-700', ring: 'border-purple-200 bg-gradient-to-br from-purple-50/70 to-white' },
                certified_pro: { icon: Award, activeBg: 'bg-teal-100 text-totc-teal', ring: 'border-teal-200 bg-gradient-to-br from-teal-50/70 to-white' },
              };

              const rawAchievements = watchStats?.achievements ?? watchStats?.Achievements;
              const badgeList = Array.isArray(rawAchievements) && rawAchievements.length > 0
                ? rawAchievements
                : [
                    { key: 'first_step', title: 'პირველი ნაბიჯი', description: 'დაიწყეთ სწავლა ან დაასრულეთ პირველი ლექცია', unlocked: totalCompletedLessons >= 1, progressCurrent: totalCompletedLessons >= 1 ? 1 : 0, progressTarget: 1, progressPercent: totalCompletedLessons >= 1 ? 100 : 0 },
                    { key: 'streak_3', title: '3-დღიანი სტრიქი', description: 'ისწავლეთ ზედიზედ მინიმუმ 3 დღე', unlocked: false, progressCurrent: 0, progressTarget: 3, progressPercent: 0 },
                    { key: 'streak_7', title: 'კვირის რიტმი', description: 'შეინარჩუნეთ სწავლის სტრიქი 7 დღე', unlocked: false, progressCurrent: 0, progressTarget: 7, progressPercent: 0 },
                    { key: 'weekly_goal', title: 'კვირის მიზანი', description: 'შეასრულეთ მიმდინარე კვირის სასწავლო მიზანი', unlocked: false, progressCurrent: 0, progressTarget: 100, progressPercent: 0 },
                    { key: 'quiz_master', title: 'ქვიზების ოსტატი', description: 'წარმატებით ჩააბარეთ 3 განსხვავებული ქვიზი', unlocked: false, progressCurrent: 0, progressTarget: 3, progressPercent: 0 },
                    { key: 'certified_pro', title: 'სერტიფიცირებული', description: 'მოიპოვეთ პირველი ოფიციალური სერტიფიკატი', unlocked: (certificates.length || completedCount) >= 1, progressCurrent: (certificates.length || completedCount) >= 1 ? 1 : 0, progressTarget: 1, progressPercent: (certificates.length || completedCount) >= 1 ? 100 : 0 },
                  ];

              const unlockedCount = badgeList.filter((b) => Boolean(b.unlocked ?? b.Unlocked)).length;

              return (
                <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="text-sm font-bold text-[#131B2E]">მიღწევების ბეჯები</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                      {unlockedCount} / {badgeList.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {badgeList.map((badge) => {
                      const key = badge.key ?? badge.Key;
                      const title = badge.title ?? badge.Title;
                      const desc = badge.description ?? badge.Description;
                      const unlocked = Boolean(badge.unlocked ?? badge.Unlocked);
                      const pCur = Number(badge.progressCurrent ?? badge.ProgressCurrent ?? 0);
                      const pTgt = Math.max(1, Number(badge.progressTarget ?? badge.ProgressTarget ?? 1));
                      const pPct = Number(badge.progressPercent ?? badge.ProgressPercent ?? 0);
                      const visual = badgeVisualMap[key] || badgeVisualMap.first_step;
                      const BadgeIcon = visual.icon;

                      return (
                        <div
                          key={key}
                          title={desc}
                          className={`rounded-xl p-3 border transition-all flex flex-col justify-between gap-2 ${
                            unlocked
                              ? `${visual.ring} shadow-2xs`
                              : 'border-[#E2E8F0] bg-[#FAF8FF]/80 opacity-80'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              unlocked ? visual.activeBg : 'bg-slate-200/70 text-slate-400'
                            }`}>
                              <BadgeIcon className="w-4 h-4" />
                            </div>
                            {unlocked ? (
                              <span className="w-5 h-5 rounded-full bg-[#006C49] text-white flex items-center justify-center shrink-0">
                                <CheckCircle className="w-3 h-3" />
                              </span>
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            )}
                          </div>

                          <div>
                            <p className={`text-xs font-bold leading-snug ${unlocked ? 'text-[#131B2E]' : 'text-[#464555]'}`}>
                              {title}
                            </p>
                            <p className="text-[10px] text-[#777587] mt-0.5 line-clamp-2 leading-snug">
                              {desc}
                            </p>
                          </div>

                          {!unlocked ? (
                            <div className="space-y-1 pt-0.5">
                              <div className="flex items-center justify-between text-[9px] font-bold text-[#777587]">
                                <span>პროგრესი</span>
                                <span>{pCur}/{pTgt}</span>
                              </div>
                              <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#4F46E5] rounded-full transition-all"
                                  style={{ width: `${Math.min(100, Math.max(0, pPct))}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#006C49]">
                              მიღწეულია ✓
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Live Q&A Card */}
            <div className="bg-gradient-to-br from-[#3525CD] to-[#4F46E5] rounded-2xl p-5 text-white shadow-sm space-y-3">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="px-2.5 py-0.5 rounded-full bg-white/15">• Live Q&amp;A</span>
                <span className="text-white/80">ხუთშაბათი 20:00</span>
              </div>
              <h4 className="font-bold text-base leading-snug">
                პირდაპირი ეთერი და პორტფოლიოს განხილვა მენტორთან
              </h4>
              <p className="text-xs text-white/80 leading-relaxed">
                დასვით შეკითხვები რეალურ დროში და მიიღეთ პრაქტიკული რჩევები ლექტორებისგან.
              </p>
              <button
                type="button"
                onClick={() => continueCourse && handleStartLearning(continueCourse)}
                className="w-full py-2.5 rounded-xl bg-white text-[#3525CD] hover:bg-[#F2F3FF] text-xs font-bold transition-colors cursor-pointer"
              >
                შეხვედრაზე გადასვლა
              </button>
            </div>

            {/* Corporate License or Pro Card */}
            <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#131B2E]">
                <ShieldCheck className="w-4 h-4 text-[#006C49]" />
                <span>
                  {currentUser?.hasActiveOrganizationAccess
                    ? 'კორპორაციული ლიცენზია'
                    : 'B2B გუნდური პორტალი'}
                </span>
              </div>
              <p className="text-xs text-[#464555] leading-relaxed">
                {currentUser?.hasActiveOrganizationAccess
                  ? `თქვენ სარგებლობთ ${currentUser.activeOrganizationName || 'კორპორატიული'} პაკეტით — შეუზღუდავი წვდომა ყველა პრემიუმ კურსზე.`
                  : 'მიიღეთ კორპორატიული ლიცენზიები თქვენი გუნდისთვის, მართეთ პროგრესი და სერტიფიკატები ერთ სივრცეში.'}
              </p>
              <button
                type="button"
                onClick={() => setActivePage(currentUser?.isOrgAdmin ? 'company-dashboard' : 'corporate-inquiry')}
                className="text-xs font-bold text-[#3525CD] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{currentUser?.isOrgAdmin ? 'B2B გუნდის პროგრესის დაფა →' : 'B2B პორტალის ნახვა →'}</span>
              </button>
            </div>

            {/* Referral Invite Widget */}
            {(() => {
              const referralCode = (
                currentUser?.referralCode ||
                (currentUser?.id ? String(currentUser.id).replace(/-/g, '').slice(0, 8).toUpperCase() : 'TOTCPRO1')
              );
              const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://totc.ge';
              const referralLink = `${originUrl}/ref/${referralCode}`;
              const successfulRefs = Number(currentUser?.successfulReferralsCount || 0);

              return (
                <div className="bg-[#F2F3FF] rounded-2xl p-5 border border-[#E2E8F0] space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-[#4F46E5]/10 text-[#4F46E5] flex items-center justify-center shrink-0">
                        <Gift className="w-4 h-4" />
                      </div>
                      <h4 className="font-bold text-sm text-[#131B2E]">მოიწვიე კოლეგა ან მეგობარი</h4>
                    </div>
                    {successfulRefs > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#006C49] text-[10px] font-bold whitespace-nowrap">
                        +{successfulRefs} თვე AI
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#464555] leading-relaxed">
                    გაუზიარე რეფერალური კოდი ან ბმული — თუ მოწვეული მეგობარი <strong className="text-[#131B2E]">Pro პაკეტს</strong> შეიძენს, ორივე მიიღებთ <strong className="text-[#006C49]">1-თვიან უფასო AI გამოწერას</strong>.
                  </p>

                  {currentUser?.hasPendingReferralBonus && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-[#006C49] font-semibold space-y-1.5">
                      <p>🎁 მოწვევის ბონუსი აქტიურია: Pro პაკეტის შეძენისას მიიღებთ 1-თვიან უფასო AI გამოწერას!</p>
                      <button
                        type="button"
                        onClick={() => setActivePage('membership')}
                        className="text-[#3525CD] font-bold hover:underline cursor-pointer"
                      >
                        Pro პაკეტის ნახვა →
                      </button>
                    </div>
                  )}

                  {/* Referral Code Box */}
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-[#464555] uppercase tracking-wider block">
                      თქვენი რეფერალური კოდი
                    </span>
                    <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-[#E2E8F0]">
                      <input
                        type="text"
                        readOnly
                        value={referralCode}
                        aria-label="რეფერალური კოდი"
                        className="flex-1 min-w-0 bg-transparent px-2.5 text-sm font-bold tracking-widest text-[#3525CD] font-mono outline-none select-all"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(referralCode);
                          setCopiedRefCode(true);
                          setTimeout(() => setCopiedRefCode(false), 2000);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#EEF2FF] hover:bg-[#4F46E5] text-[#3525CD] hover:text-white text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                        title="რეფერალური კოდის კოპირება"
                      >
                        {copiedRefCode ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedRefCode ? 'დაკოპირდა' : 'კოდი'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Referral Link Box */}
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-[#464555] uppercase tracking-wider block">
                      რეფერალური ბმული
                    </span>
                    <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-[#E2E8F0]">
                      <input
                        type="text"
                        readOnly
                        value={referralLink}
                        aria-label="რეფერალური ბმული"
                        className="flex-1 min-w-0 bg-transparent px-2 text-xs text-[#464555] font-mono outline-none select-all"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(referralLink);
                          setCopiedRefLink(true);
                          setTimeout(() => setCopiedRefLink(false), 2000);
                        }}
                        className="p-2 rounded-lg bg-[#4F46E5] text-white hover:bg-[#3525CD] shrink-0 cursor-pointer"
                        title="ბმულის კოპირება"
                      >
                        {copiedRefLink ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

      </div>
    </div>
  );
}