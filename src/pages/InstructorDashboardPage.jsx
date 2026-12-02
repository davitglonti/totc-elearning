import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Users, BookOpen, DollarSign, Star, Plus, Video, 
  CheckCircle, Trash2, Sparkles, Eye, EyeOff, Layers, 
  Clock, AlertCircle, RefreshCw, ArrowUpRight, Edit3, Lock, Unlock,
  FileText
} from 'lucide-react';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';
import { InstructorFinanceTab } from '../components/instructor/InstructorFinanceTab';
import TotcPortalShell from '../components/common/TotcPortalShell';
import { useLessonRatingsLive } from '../hooks/useLessonRatingsLive';

export default function InstructorDashboardPage({ currentUser, setActivePage, setSelectedCourse, onEditCourse, onLogout }) {
  const { settings } = useSettings();
  const referralShare = settings?.instructorReferralShare ?? 80;
  const organicShare = settings?.instructorOrganicShare ?? 60;

  const [summary, setSummary] = useState(null);
  const [watchEarnings, setWatchEarnings] = useState(null);
  const [activeTab, setActiveTab] = useState('courses');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionMessage, setActionMessage] = useState(null);

  // Load instructor's own courses and real metrics
  const loadInstructorData = async () => {
    setRefreshing(true);
    try {
      const [data, earnings] = await Promise.all([
        api.instructor.getMyCourses(),
        (typeof api.instructor?.getWatchTimeEarnings === 'function'
          ? api.instructor.getWatchTimeEarnings()
          : Promise.resolve(null)).catch(() => null),
      ]);
      setSummary(data);
      if (earnings) {
        setWatchEarnings(earnings);
      }
    } catch (err) {
      console.warn('Failed to load instructor courses:', err);
      setActionMessage({ type: 'error', text: 'კურსების ჩატვირთვა ვერ მოხერხდა: ' + err.message });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadInstructorData();
  }, []);

  const refreshTimeoutRef = useRef(null);
  const [recentRatedCourseId, setRecentRatedCourseId] = useState(null);

  const handleLiveLessonRating = useCallback((payload) => {
    const targetCourseId = payload?.courseId ? String(payload.courseId).toLowerCase() : null;
    if (targetCourseId) {
      setRecentRatedCourseId(targetCourseId);
      setTimeout(() => setRecentRatedCourseId((prev) => (prev === targetCourseId ? null : prev)), 3000);
    }

    clearTimeout(refreshTimeoutRef.current);
    refreshTimeoutRef.current = setTimeout(async () => {
      try {
        const latest = await api.instructor.getMyCourses();
        if (latest) {
          setSummary(latest);
        }
      } catch {
        // Keep existing summary on transient failure
      }
    }, 250);
  }, []);

  useEffect(() => () => clearTimeout(refreshTimeoutRef.current), []);

  const { sseStatus: ratingSseStatus } = useLessonRatingsLive({
    courseId: null,
    enabled: true,
    onRatingUpdate: handleLiveLessonRating,
  });

  // Handle toggling publish state
  const handleTogglePublish = async (courseId, currentPublished) => {
    try {
      const res = await api.instructor.toggleCoursePublish(courseId);
      setActionMessage({ 
        type: 'success', 
        text: `კურსის სტატუსი შეიცვალა: ${res.isPublished ? 'გამოქვეყნებულია' : 'შავი ვერსია (დამალული)'}.` 
      });
      setSummary(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          courses: prev.courses.map(c => c.id === courseId ? { ...c, isPublished: res.isPublished } : c)
        };
      });
    } catch (err) {
      setActionMessage({ type: 'error', text: 'სტატუსის შეცვლა ვერ მოხერხდა: ' + err.message });
    }
  };

  // Course Deletion Request Modal state (Instructors submit requests to Admin)
  const [deletionRequestCourse, setDeletionRequestCourse] = useState(null);
  const [deletionReason, setDeletionReason] = useState('');
  const [submittingDeletion, setSubmittingDeletion] = useState(false);

  // Handle requesting course deletion from Admin
  const handleSubmitDeletionRequest = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!deletionRequestCourse) return;

    setSubmittingDeletion(true);
    try {
      await api.instructor.requestCourseDeletion(deletionRequestCourse.id, deletionReason);
      setActionMessage({
        type: 'success',
        text: `✓ კურსის "${deletionRequestCourse.title}" წაშლის მოთხოვნა გაეგზავნა ადმინისტრატორს განსახილველად.`
      });
      setDeletionRequestCourse(null);
      setDeletionReason('');
      loadInstructorData();
    } catch (err) {
      setActionMessage({ type: 'error', text: 'წაშლის მოთხოვნის გაგზავნა ვერ მოხერხდა: ' + err.message });
    } finally {
      setSubmittingDeletion(false);
    }
  };

  const courses = summary?.courses || [];

  const availableBalance = Number(summary?.availableBalance ?? summary?.totalRevenue ?? 0);

  return (
    <TotcPortalShell
      variant="instructor"
      activeNavId={activeTab === 'finance' ? 'finance' : 'overview'}
      onSelectNav={(id) => {
        if (id === 'finance') setActiveTab('finance');
        else setActiveTab('courses');
      }}
      currentUser={currentUser}
      setActivePage={setActivePage}
      onLogout={onLogout}
      searchPlaceholder="სწრაფი ძებნა (კურსები, სტუდენტები)..."
      headerActions={
        <button
          type="button"
          onClick={() => setActivePage('create-course')}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#3525CD] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>ახალი კურსის შექმნა</span>
        </button>
      }
      sidebarFooter={
        <div className="flex flex-col gap-3 p-3.5 bg-white rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[#464555]">ხელმისაწვდომი ბალანსი</span>
            <span className="w-2 h-2 rounded-full bg-[#006C49]" />
          </div>
          <div className="text-lg font-extrabold text-[#131B2E]">
            {availableBalance.toLocaleString()} ₾
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('finance')}
            className="w-full py-2 rounded-lg bg-[#E2E7FF] hover:bg-[#DAE2FD] text-[#3525CD] text-xs font-bold transition-colors cursor-pointer"
          >
            გამოტანა / Withdraw
          </button>
        </div>
      }
    >
      <div className="max-w-[1440px] mx-auto">
        
        {/* Header */}
        <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white p-6 sm:p-8 rounded-2xl border border-[#E2E8F0] shadow-sm">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 text-purple-700 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              ინსტრუქტორის სტუდია
            </div>
            <h1 className="font-poppins font-black text-3xl sm:text-4xl text-totc-navy tracking-tight">
              ინსტრუქტორის პანელი
            </h1>
            <p className="font-poppins text-totc-gray text-sm sm:text-base">
              მოგესალმებით, <span className="text-totc-navy font-bold">{currentUser?.fullName || 'ინსტრუქტორო'}</span>! მართეთ თქვენი ლექციები, სტუდენტები და სასწავლო პროგრამა.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadInstructorData}
              disabled={refreshing}
              className="px-4 py-3 rounded-full font-bold text-xs bg-gray-100 text-totc-navy hover:bg-gray-200 transition-all flex items-center gap-2 shadow-sm disabled:opacity-50"
              title="სტატისტიკის განახლება"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>განახლება</span>
            </button>

            {/* Direct navigation to Course Creation Studio page */}
            <button
              onClick={() => setActivePage('create-course')}
              className="px-6 py-3.5 rounded-full font-bold text-xs sm:text-sm bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-md hover:shadow-lg flex items-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>ახალი კურსის შექმნა</span>
            </button>
          </div>
        </div>

        {/* Action Alert Banner */}
        {actionMessage && (
          <div className={`mb-8 p-4 rounded-2xl flex items-center justify-between border ${
            actionMessage.type === 'success' 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
              : 'bg-red-50 text-red-800 border-red-200'
          }`}>
            <div className="flex items-center gap-3 text-sm font-semibold">
              {actionMessage.type === 'success' ? <CheckCircle className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-red-600" />}
              <span>{actionMessage.text}</span>
            </div>
            <button onClick={() => setActionMessage(null)} className="text-gray-400 hover:text-gray-600 text-xs font-bold">
              დახურვა
            </button>
          </div>
        )}

        {/* Instructor Metrics & Watch Time Telemetry */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 sm:gap-6 mb-12">
          {/* My Courses */}
          <div className="bg-white p-6 rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 flex items-center justify-center text-purple-600 shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-totc-gray uppercase tracking-wider">ჩემი კურსები</p>
              <h3 className="font-poppins font-black text-2xl text-totc-navy">
                {summary ? summary.totalCourses : <span className="animate-pulse">...</span>}
              </h3>
              <p className="text-[11px] text-purple-600 font-medium">გამოქვეყნებული და შავი</p>
            </div>
          </div>

          {/* Total Lectures Count */}
          <div className="bg-white p-6 rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
              <Video className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-totc-gray uppercase tracking-wider">სულ ლექცია</p>
              <h3 className="font-poppins font-black text-2xl text-totc-navy">
                {summary ? summary.totalLessons : <span className="animate-pulse">...</span>}
              </h3>
              <p className="text-[11px] text-indigo-600 font-medium">ვიდეო და ტესტები</p>
            </div>
          </div>

          {/* Enrolled Students */}
          <div className="bg-white p-6 rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] flex items-center justify-center text-totc-teal shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-totc-gray uppercase tracking-wider">სტუდენტები</p>
              <h3 className="font-poppins font-black text-2xl text-totc-navy">
                {summary ? summary.totalStudents : <span className="animate-pulse">...</span>}
              </h3>
              <p className="text-[11px] text-totc-teal font-medium">ჩარიცხული მსმენელები</p>
            </div>
          </div>

          {/* Revenue */}
          <div className="bg-white p-6 rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-totc-gray uppercase tracking-wider">გაყიდვები</p>
              <h3 className="font-poppins font-black text-2xl text-emerald-600">
                {summary ? `₾${Number(summary.totalRevenue).toLocaleString()}` : <span className="animate-pulse">...</span>}
              </h3>
              <p className="text-[11px] text-totc-gray font-medium">კურსების პირდაპირი წილი</p>
            </div>
          </div>

          {/* Watch Time Hours Card */}
          <div className="bg-white p-6 rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-totc-gray uppercase tracking-wider">ყურების დრო</p>
              <h3 className="font-poppins font-black text-2xl text-totc-navy">
                ⏱️ {watchEarnings ? Number(watchEarnings.totalInstructorWatchHours ?? watchEarnings.TotalInstructorWatchHours ?? 0).toFixed(1) : '0.0'} სთ
              </h3>
              <p className="text-[11px] text-amber-700 font-medium">
                {watchEarnings?.percentageOfPlatformPool != null || watchEarnings?.PercentageOfPlatformPool != null
                  ? `${Number(watchEarnings?.percentageOfPlatformPool ?? watchEarnings?.PercentageOfPlatformPool ?? 0).toFixed(1)}% ფონდის წილი`
                  : 'სტუდენტების აქტივობა'}
              </p>
            </div>
          </div>

          {/* Subscription Pool Share Card */}
          <div className="bg-white p-6 rounded-[24px] border border-[#E2E8F0] shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-totc-gray uppercase tracking-wider">სააბონენტო ფონდი</p>
              <h3 className="font-poppins font-black text-2xl text-indigo-600">
                ₾{watchEarnings ? Number(watchEarnings.estimatedSubscriptionEarnings ?? watchEarnings.EstimatedSubscriptionEarnings ?? 0).toFixed(2) : '0.00'}
              </h3>
              <p className="text-[11px] text-totc-gray font-medium">სავარაუდო ანაზღაურება</p>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <button
            onClick={() => setActiveTab('courses')}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
              activeTab === 'courses'
                ? 'bg-totc-navy text-white shadow-md'
                : 'bg-white text-totc-gray hover:text-totc-navy hover:bg-[#F2F3FF] border border-[#E2E8F0]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>ჩემი კურსები</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              activeTab === 'courses' ? 'bg-white/20 text-white' : 'bg-gray-100 text-totc-gray'
            }`}>
              {courses.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('finance')}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
              activeTab === 'finance'
                ? 'bg-totc-navy text-white shadow-md'
                : 'bg-white text-totc-gray hover:text-totc-navy hover:bg-[#F2F3FF] border border-[#E2E8F0]'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>თანხის გაყოფის წესები და ანაზღაურება</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              activeTab === 'finance' ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-700'
            }`}>
              {referralShare}% / {organicShare}% წილი
            </span>
          </button>
        </div>

        {/* Curriculum Management Table */}
        {activeTab === 'courses' && (
        <div className="bg-white rounded-[28px] border border-[#E2E8F0] shadow-sm overflow-hidden mb-12">
          <div className="p-6 sm:p-8 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-poppins font-bold text-xl text-totc-navy">ჩემი შექმნილი კურსები</h3>
              <p className="text-xs text-totc-gray">მართეთ მოდულები, ვიდეო ლექციები, სტუდენტები და გამოქვეყნების სტატუსი.</p>
            </div>
            <div className="flex items-center gap-2">
              {ratingSseStatus === 'live' && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#006C49] bg-[#ECFDF5] border border-[#10B981]/30 px-3 py-1.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                  LIVE რეიტინგები
                </span>
              )}
              <span className="text-xs font-bold text-totc-teal bg-[#EEF2FF] px-3 py-1.5 rounded-full">
                {courses.length} კურსი
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-totc-gray">
              <thead className="bg-[#F2F3FF]/80 text-[10px] font-bold uppercase tracking-wider text-totc-navy border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-6 py-4">კურსი</th>
                  <th className="px-6 py-4">კატეგორია და დონე</th>
                  <th className="px-6 py-4">ლექციები</th>
                  <th className="px-6 py-4">ლექციების რეიტინგი</th>
                  <th className="px-6 py-4">სტუდენტები</th>
                  <th className="px-6 py-4">ფასი</th>
                  <th className="px-6 py-4">შემოსავალი</th>
                  <th className="px-6 py-4">სტატუსი</th>
                  <th className="px-6 py-4 text-right">მოქმედებები</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {courses.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F2F3FF]/60 transition-colors">
                    {/* Course Title & Thumbnail */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={c.thumbnailUrl || '/assets/explore_row_1.png'}
                          alt={c.title}
                          className="w-12 h-9 rounded-lg object-cover shrink-0 border border-[#E2E8F0]"
                        />
                        <div className="min-w-0 max-w-xs">
                          <p className="font-bold text-totc-navy truncate flex items-center gap-1.5">
                            <span className="truncate">{c.title}</span>
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${
                              c.isOpenAccess ? 'bg-[#EEF2FF] text-teal-700 border border-[#C7C4D8]/60' : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {c.isOpenAccess ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                              <span>{c.isOpenAccess ? 'ღია წვდომა' : 'ეტაპობრივი'}</span>
                            </span>
                            <span className="text-[10px] text-totc-gray truncate">{c.description}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Category & Level */}
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 rounded-full bg-totc-teal-light text-totc-teal text-[10px] font-bold uppercase">
                        {c.categoryName}
                      </span>
                      <p className="text-[10px] text-totc-gray mt-1">{c.level}</p>
                    </td>

                    {/* Lectures Count */}
                    <td className="px-6 py-4">
                      <span className="font-bold text-totc-navy flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5 text-indigo-600" />
                        <span>{c.lessonsCount} ლექცია</span>
                      </span>
                      <p className="text-[10px] text-totc-gray">{c.sectionsCount} მოდული</p>
                    </td>

                    {/* Live Lesson Ratings Metric */}
                    <td className="px-6 py-4">
                      {Number(c.lessonRatingsCount ?? 0) > 0 ? (
                        <div className={`inline-flex flex-col gap-0.5 px-2.5 py-1.5 rounded-xl border transition-all ${
                          recentRatedCourseId === String(c.id).toLowerCase()
                            ? 'bg-[#ECFDF5] border-[#10B981]/50 ring-2 ring-[#10B981]/25'
                            : 'bg-[#FFFBEB] border-[#F59E0B]/30'
                        }`}>
                          <span className="inline-flex items-center gap-1 font-bold text-[#131B2E] text-xs">
                            <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                            <span>{Number(c.lessonAverageRating ?? 0).toFixed(1)}</span>
                          </span>
                          <span className="text-[10px] font-semibold text-[#92400E]">
                            {c.lessonRatingsCount} შეფასება
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#777587] font-medium">
                          ჯერ არ შეფასებულა
                        </span>
                      )}
                    </td>

                    {/* Students Count */}
                    <td className="px-6 py-4">
                      <span className="font-bold text-totc-teal bg-[#EEF2FF] px-2.5 py-1 rounded-full text-[11px]">
                        {c.studentsCount} სტუდენტი
                      </span>
                    </td>

                    {/* Price */}
                    <td className="px-6 py-4 font-bold text-totc-navy text-sm">
                      ₾{Number(c.price).toFixed(2)}
                    </td>

                    {/* Revenue */}
                    <td className="px-6 py-4 font-poppins font-black text-emerald-600 text-sm">
                      ₾{Number(c.revenue).toFixed(2)}
                    </td>

                    {/* Status with Admin Moderation Info */}
                    <td className="px-6 py-4">
                      {c.approvalStatus === 'PendingApproval' && (
                        <div className="space-y-1">
                          <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600 animate-spin" />
                            <span>განხილვაშია</span>
                          </span>
                          <p className="text-[10px] text-totc-gray">ელოდება ადმინს</p>
                        </div>
                      )}

                      {c.approvalStatus === 'Approved' && (
                        <div className="space-y-1">
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200 inline-flex items-center gap-1">
                            <CheckCircle className="w-3 h-3 text-emerald-600" />
                            <span>დამტკიცებულია</span>
                          </span>
                        </div>
                      )}

                      {c.approvalStatus === 'Rejected' && (
                        <div className="space-y-1.5">
                          <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 font-bold text-[10px] border border-red-200 inline-flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 text-red-600" />
                            <span>საჭიროებს ცვლილებებს</span>
                          </span>
                          {c.rejectionReason && (
                            <p className="text-[10px] text-red-600 font-medium line-clamp-2 max-w-[150px]" title={c.rejectionReason}>
                              შენიშვნა: {c.rejectionReason}
                            </p>
                          )}
                          <button
                            onClick={() => {
                              if (onEditCourse) onEditCourse(c);
                              else setActivePage('edit-course', c);
                            }}
                            className="text-[10px] font-bold text-red-700 underline hover:text-red-900 block"
                          >
                            რედაქტირება და ხელახლა გაგზავნა →
                          </button>
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* Edit Course Curriculum & Lessons */}
                        <button
                          onClick={() => {
                            if (onEditCourse) onEditCourse(c);
                            else setActivePage('edit-course', c);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-600 hover:text-white text-xs font-bold text-indigo-600 transition-colors inline-flex items-center gap-1 shadow-2xs"
                          title="კურსის რედაქტირება"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>რედაქტირება</span>
                        </button>

                        <button
                          onClick={() => {
                            const courseObj = {
                              courseId: c.id,
                              id: c.id,
                              title: c.title,
                              instructorName: c.instructorName || currentUser?.fullName
                            };
                            setActivePage('course-player', courseObj);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#EEF2FF] hover:bg-totc-teal hover:text-white text-xs font-bold text-totc-teal transition-colors inline-flex items-center gap-1 shadow-2xs"
                          title="სასწავლო ოთახში გადასვლა"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>სასწავლო ოთახი</span>
                        </button>

                        <button
                          onClick={() => {
                            const courseObj = {
                              ...c,
                              instructorId: c.instructorId || currentUser?.id,
                              instructorEmail: c.instructorEmail || currentUser?.email,
                              instructor: c.instructorName || currentUser?.fullName
                            };
                            if (setSelectedCourse) setSelectedCourse(courseObj);
                            setActivePage('course-detail', courseObj);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-totc-teal hover:text-white text-xs font-bold text-totc-navy transition-colors"
                          title="კურსის დეტალების ნახვა"
                        >
                          ნახვა
                        </button>

                        {c.deletionRequested ? (
                          <span
                            className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold whitespace-nowrap"
                            title={c.deletionReason || 'წაშლის მოთხოვნა გაგზავნილია ადმინისტრატორთან'}
                          >
                            წაშლა მოთხოვნილია
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              setDeletionRequestCourse(c);
                              setDeletionReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap"
                            title="კურსის წაშლის მოთხოვნის გაგზავნა ადმინთან"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>წაშლის მოთხოვნა</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {courses.length === 0 && (
              <div className="py-16 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h4 className="font-poppins font-bold text-totc-navy text-base">ჯერ არ გაქვთ შექმნილი კურსები</h4>
                <p className="text-xs text-totc-gray max-w-sm mx-auto">
                  დაიწყეთ სასწავლო გეგმის შედგენით, ატვირთეთ ვიდეო ლექციები და ასწავლეთ სტუდენტებს.
                </p>
                <button
                  onClick={() => setActivePage('create-course')}
                  className="px-6 py-2.5 rounded-full font-bold text-xs bg-totc-teal text-white hover:bg-totc-teal-dark transition-all inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>შექმენით პირველი კურსი</span>
                </button>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Tab 2: Financial Terms & Conditions (80/20 Payout) */}
        {activeTab === 'finance' && (
          <InstructorFinanceTab summary={summary} currentUser={currentUser} watchEarnings={watchEarnings} />
        )}

      </div>

      {/* Course Deletion Request Modal */}
      {deletionRequestCourse && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 sm:p-8 shadow-2xl border border-[#E2E8F0] space-y-5">
            <div className="space-y-1.5">
              <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-2">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="font-poppins font-bold text-lg text-totc-navy">
                კურსის წაშლის მოთხოვნა
              </h3>
              <p className="text-xs text-totc-gray leading-relaxed">
                კურსის პირდაპირი წაშლა შეზღუდულია, რადგან მასზე შესაძლოა სტუდენტები უკვე იყვნენ ჩაწერილები. გაუგზავნეთ წაშლის მოთხოვნა ადმინისტრატორს კურსისთვის: <strong className="text-totc-navy">„{deletionRequestCourse.title}“</strong>.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-totc-navy">წაშლის მიზეზი (არასავალდებულო)</label>
              <textarea
                rows={3}
                value={deletionReason}
                onChange={(e) => setDeletionReason(e.target.value)}
                placeholder="მაგ: კურსი მოძველდა და ჩანაცვლდა ახალი ვერსიით..."
                className="w-full px-4 py-3 rounded-2xl border border-[#E2E8F0] focus:border-totc-teal focus:outline-none text-xs text-totc-navy resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeletionRequestCourse(null);
                  setDeletionReason('');
                }}
                disabled={submittingDeletion}
                className="px-4 py-2.5 rounded-full text-xs font-bold text-totc-gray hover:bg-gray-100 transition-colors"
              >
                გაუქმება
              </button>
              <button
                type="button"
                onClick={handleSubmitDeletionRequest}
                disabled={submittingDeletion}
                className="px-5 py-2.5 rounded-full text-xs font-bold bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-60 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{submittingDeletion ? 'იგზავნება...' : 'მოთხოვნის გაგზავნა'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </TotcPortalShell>
  );
}
