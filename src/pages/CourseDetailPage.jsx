import React, { useState, useEffect, useMemo } from 'react';
import {
  Star, Play, CheckCircle, Clock, BookOpen, Award, ShieldCheck,
  ArrowRight, User, Sparkles, Lock, Unlock, ChevronDown,
  ArrowLeft, Edit3, Zap, Share2, Check, Heart
} from 'lucide-react';
import { api, resolveBackendUrl } from '../services/api';
import { useLessonRatingsLive, getLiveLessonRating, isGuidValue } from '../hooks/useLessonRatingsLive';
import { isCourseWishlisted, toggleWishlistCourse, subscribeWishlistChanges } from '../utils/wishlist';
import { buildPageSeoConfig, applyPageSeo } from '../utils/seo';
import { useSettings, getProPlanPricing } from '../context/SettingsContext';

const LEVEL_LABELS_KA = {
  Beginner: 'დამწყები',
  Intermediate: 'საშუალო',
  Advanced: 'გაღრმავებული',
  All: 'ყველა დონე',
};

function parseNumericPrice(rawPrice) {
  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice)) return rawPrice;
  const cleaned = String(rawPrice ?? '').replace(/[^0-9.]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatGelPrice(rawPrice) {
  const num = parseNumericPrice(rawPrice);
  if (num <= 0) return 'უფასო';
  return Number.isInteger(num) ? `₾${num}` : `₾${num.toFixed(2)}`;
}

function formatDurationKa(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes || 0)));
  if (mins === 0) return '15 წთ';
  if (mins < 60) return `${mins} წთ`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} სთ ${rem} წთ` : `${hrs} სთ`;
}

export default function CourseDetailPage({
  selectedCourse,
  setActivePage,
  openVideoModal,
  currentUser,
  enrolledCourseIds,
  onCourseEnrolled,
  onSelectCourseToPlay,
}) {
  const { settings } = useSettings();
  const proPricing = useMemo(() => getProPlanPricing(settings), [settings]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [startingCourse, setStartingCourse] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [expandedSections, setExpandedSections] = useState({});

  const defaultFallback = {
    id: 'a027e9f8-f06e-48c6-8fab-58222f839625',
    courseId: 'a027e9f8-f06e-48c6-8fab-58222f839625',
    title: 'კურსის მიმოხილვა',
    category: 'განათლება',
    instructor: 'UnarAi ინსტრუქტორი',
    instructorEmail: '',
    instructorAvatar: '',
    rating: 0,
    reviews: 0,
    students: 0,
    price: 0,
    level: 'Beginner',
    thumbnailUrl: '/assets/explore_row_1.png',
    sections: [],
  };

  const [courseData, setCourseData] = useState(() => {
    if (!selectedCourse) return defaultFallback;
    return {
      ...defaultFallback,
      ...selectedCourse,
      id: selectedCourse.id || selectedCourse.courseId,
      instructor: selectedCourse.instructor || selectedCourse.instructorName || defaultFallback.instructor,
      instructorEmail: selectedCourse.instructorEmail || '',
      instructorId: selectedCourse.instructorId || '',
      category: selectedCourse.category || selectedCourse.categoryName || defaultFallback.category,
      price: parseNumericPrice(selectedCourse.price),
    };
  });

  const [isWishlisted, setIsWishlisted] = useState(() =>
    isCourseWishlisted(courseData?.id || selectedCourse?.id || selectedCourse?.courseId, currentUser)
  );

  useEffect(() => {
    const cid = courseData?.id || selectedCourse?.id || selectedCourse?.courseId;
    setIsWishlisted(isCourseWishlisted(cid, currentUser));
    return subscribeWishlistChanges(() => {
      setIsWishlisted(isCourseWishlisted(cid, currentUser));
    });
  }, [courseData?.id, selectedCourse?.id, selectedCourse?.courseId, currentUser?.id, currentUser?.email]);

  useEffect(() => {
    if (!courseData?.title) return;
    applyPageSeo(buildPageSeoConfig({
      activePage: 'course-detail',
      selectedCourse: courseData,
    }));
  }, [courseData]);

  useEffect(() => {
    const targetCourseId = selectedCourse?.id || selectedCourse?.courseId;
    if (!targetCourseId) return;

    let isMounted = true;
    setLoadingDetails(true);

    api.courses
      .getById(targetCourseId)
      .then((data) => {
        if (isMounted && data) {
          setCourseData((prev) => ({
            ...prev,
            ...data,
            id: data.id,
            courseId: data.id,
            title: data.title || prev.title,
            description: data.description || prev.description,
            category: data.categoryName || prev.category,
            instructor: data.instructorName || prev.instructor,
            instructorEmail: data.instructorEmail || '',
            instructorAvatar: data.instructorAvatar || prev.instructorAvatar,
            instructorId: data.instructorId || '',
            rating: Number(data.averageRating ?? prev.rating ?? 0),
            reviews: Number(data.reviewsCount ?? prev.reviews ?? 0),
            students: Number(data.studentsCount ?? prev.students ?? 0),
            price: parseNumericPrice(data.price),
            isEnrolled: data.isEnrolled,
            sections: data.sections || [],
          }));
        }
      })
      .catch((err) => {
        console.warn('Could not fetch latest course details from backend:', err.message);
      })
      .finally(() => {
        if (isMounted) setLoadingDetails(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedCourse]);

  const courseId = courseData.id || courseData.courseId;
  const userEmail = (currentUser?.email || '').toLowerCase().trim();
  const authorEmail = (courseData.instructorEmail || '').toLowerCase().trim();
  const userFullName = (currentUser?.fullName || '').toLowerCase().trim();
  const authorName = (courseData.instructor || courseData.instructorName || '').toLowerCase().trim();
  const courseInstructorId = (courseData.instructorId || '').toString().toLowerCase().trim();
  const currentUserId = (currentUser?.id || '').toString().toLowerCase().trim();

  const isAuthor = Boolean(
    currentUser &&
      (currentUser.role === 'Instructor' || currentUser.role === 'Admin') &&
      ((courseInstructorId && currentUserId && courseInstructorId === currentUserId) ||
        (authorEmail && userEmail && authorEmail === userEmail) ||
        (!courseInstructorId && !authorEmail && authorName && userFullName && authorName === userFullName))
  );

  const isAdmin = currentUser?.role === 'Admin';
  const isSubscribed = Boolean(currentUser?.isSubscribed);
  const hasOrgAccess = Boolean(currentUser?.hasActiveOrganizationAccess);
  const isStartedInMyCourses = Boolean(
    courseId && enrolledCourseIds && enrolledCourseIds.has(String(courseId).toLowerCase())
  );
  const isEnrolled = Boolean(
    courseData.isEnrolled || isAuthor || isAdmin || isSubscribed || isStartedInMyCourses
  );

  const { ratingsByLesson: liveRatingsByLesson, sseStatus: ratingSseStatus } = useLessonRatingsLive({
    courseId,
    enabled: Boolean(courseId && isGuidValue(String(courseId)) && !isEnrolled),
  });

  const liveCourseLessonStats = useMemo(() => {
    const lessons = (courseData.sections || []).flatMap((s) => s.lessons || []);
    let weightedSum = 0;
    let totalCount = 0;
    lessons.forEach((lesson) => {
      const { averageRating, ratingsCount } = getLiveLessonRating(lesson, liveRatingsByLesson);
      if (ratingsCount > 0) {
        weightedSum += averageRating * ratingsCount;
        totalCount += ratingsCount;
      }
    });
    if (totalCount > 0) {
      return {
        averageRating: weightedSum / totalCount,
        ratingsCount: totalCount,
      };
    }
    return {
      averageRating: Number(courseData.lessonAverageRating) || 0,
      ratingsCount: Number(courseData.lessonRatingsCount) || 0,
    };
  }, [courseData.sections, courseData.lessonAverageRating, courseData.lessonRatingsCount, liveRatingsByLesson]);

  const sections = courseData.sections || [];
  const allCourseLessons = useMemo(() => sections.flatMap((s) => s.lessons || []), [sections]);
  const totalLessonsCount = allCourseLessons.length || Number(courseData.totalLessonsCount || 0);
  const totalMinutes = useMemo(() => {
    const lessonSum = allCourseLessons.reduce((acc, l) => acc + (Number(l.durationMinutes) || 0), 0);
    return lessonSum > 0 ? lessonSum : Number(courseData.totalDurationMinutes || 0);
  }, [allCourseLessons, courseData.totalDurationMinutes]);

  const formattedDuration = formatDurationKa(totalMinutes);
  const levelLabel = LEVEL_LABELS_KA[courseData.level] || courseData.level || 'ყველა დონე';
  const numericPrice = parseNumericPrice(courseData.price);
  const numericOldPrice = courseData.oldPrice
    ? parseNumericPrice(courseData.oldPrice)
    : numericPrice > 0
      ? Math.round(numericPrice * 1.3)
      : 0;
  const discountPct =
    numericPrice > 0 && numericOldPrice > numericPrice
      ? Math.round(((numericOldPrice - numericPrice) / numericOldPrice) * 100)
      : 0;

  // Dynamic learning outcomes tailored to the actual course & syllabus
  const learningOutcomes = useMemo(() => {
    if (Array.isArray(courseData.learningOutcomes) && courseData.learningOutcomes.length > 0) {
      return courseData.learningOutcomes;
    }
    const items = [];
    sections.forEach((sec) => {
      if (sec?.title && items.length < 2) {
        items.push(`„${sec.title}“ — ძირითადი კონცეფციების პრაქტიკული ათვისება`);
      }
    });
    allCourseLessons.forEach((lesson) => {
      if (lesson?.title && items.length < 4) {
        items.push(`პრაქტიკული მუშაობა თემაზე: ${lesson.title}`);
      }
    });
    if (items.length < 5) {
      items.push('ცოდნის შემოწმება ინტერაქტიული ქვიზებითა და AI სასწავლო სტუდიით');
    }
    if (items.length < 6) {
      items.push('დასრულების ოფიციალური ვერიფიცირებული სერტიფიკატის მიღება');
    }
    return items;
  }, [courseData.learningOutcomes, sections, allCourseLessons]);

  const handleStartClassroom = async (targetLesson = null) => {
    if (
      currentUser &&
      courseId &&
      isGuidValue(String(courseId)) &&
      !isStartedInMyCourses &&
      !isAuthor &&
      !isAdmin &&
      isEnrolled
    ) {
      setStartingCourse(true);
      try {
        await api.enrollments.enroll(courseId);
        onCourseEnrolled?.(courseId);
        window.dispatchEvent(new CustomEvent('totc-course-enrolled', { detail: { courseId } }));
      } catch (err) {
        console.warn('Could not register course start:', err?.message);
      } finally {
        setStartingCourse(false);
      }
    }

    const courseObj = {
      courseId,
      id: courseId,
      title: courseData.title,
      instructorName: courseData.instructor || courseData.instructorName,
      targetLessonId: targetLesson?.id,
      isOpenAccess: courseData?.isOpenAccess,
    };

    if (onSelectCourseToPlay) {
      onSelectCourseToPlay(courseObj);
    }
    setActivePage('course-player', courseObj);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBuyNow = () => {
    setActivePage('checkout', { ...courseData, price: numericPrice });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const firstVideoLesson =
    allCourseLessons.find((l) => Boolean(l.videoUrl && l.isFreePreview)) ||
    allCourseLessons.find((l) => Boolean(l.videoUrl));
  const firstVideoUrl = firstVideoLesson?.videoUrl || courseData.introVideoUrl || courseData.videoUrl;

  const handleHeroVideoClick = () => {
    if (isEnrolled) {
      handleStartClassroom();
      return;
    }

    if (openVideoModal) {
      openVideoModal({
        videoUrl: firstVideoUrl,
        title: firstVideoLesson?.title || 'კურსის შესავალი ვიდეო',
        courseTitle: courseData.title,
        poster: courseData.thumbnailUrl || '/assets/classroom_feature.png',
      });
    }
  };

  const handleShareCourse = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    }
  };

  const toggleSection = (idx) => {
    setExpandedSections((prev) => ({
      ...prev,
      [idx]: prev[idx] === false,
    }));
  };

  const previewThumbnail =
    !courseData.thumbnailUrl || courseData.thumbnailUrl.includes('explore_row_')
      ? 'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=800&q=80'
      : resolveBackendUrl(courseData.thumbnailUrl);

  const instructorAvatarSrc = courseData.instructorAvatar
    ? resolveBackendUrl(courseData.instructorAvatar)
    : '';

  return (
    <div className="pt-22 sm:pt-24 pb-28 lg:pb-24 bg-[#FAFAFB] min-h-screen overflow-x-clip">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Breadcrumb Navigation */}
        <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-[#464555] mb-5 sm:mb-6">
          <button onClick={() => setActivePage('home')} className="hover:text-[#6D28D9] cursor-pointer">
            მთავარი
          </button>
          <span>/</span>
          <button onClick={() => setActivePage('courses')} className="hover:text-[#6D28D9] cursor-pointer">
            კურსები
          </button>
          <span>/</span>
          <span className="text-[#464555]">{courseData.category}</span>
          <span>/</span>
          <span className="text-[#0B0719] font-semibold truncate max-w-[200px] sm:max-w-md">
            {courseData.title}
          </span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Main Details Left (8 cols) */}
          <div className="lg:col-span-8 space-y-6 sm:space-y-8 min-w-0">
            {/* Course Hero Block */}
            <div className="bg-[#F4F4F6] rounded-2xl p-5 sm:p-8 border border-[#E2E8F0] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {courseData.isPopular && (
                    <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                      ბესტსელერი
                    </span>
                  )}
                  <span className="px-3 py-1 rounded-full bg-[#6CF8BB] text-[#00714D] text-[11px] font-bold">
                    {levelLabel}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-white text-[#464555] border border-[#E2E8F0] text-[11px] font-semibold">
                    {courseData.category}
                  </span>
                  {isAuthor && (
                    <span className="px-3 py-1 rounded-full bg-[#F1F0F5] text-[#6D28D9] font-bold text-[11px] inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>ავტორი</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser?.id && !currentUser?.email) {
                        setActivePage('login');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        return;
                      }
                      toggleWishlistCourse(courseData, currentUser);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                      isWishlisted
                        ? 'bg-rose-50 border-rose-300 text-rose-600'
                        : 'bg-white border-[#E2E8F0] text-[#464555] hover:text-rose-600 hover:border-rose-300'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
                    <span>{isWishlisted ? 'შენახულია' : 'შენახვა'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareCourse}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#464555] hover:text-[#6D28D9] hover:border-[#7C3AED]/40 transition-colors cursor-pointer"
                  >
                    {copiedShare ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">ბმული დაკოპირდა</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span>გაზიარება</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0B0719] leading-tight">
                {courseData.title}
              </h1>

              {/* Mobile-only Video Preview inside Hero so mobile visitors can preview immediately */}
              <div
                onClick={handleHeroVideoClick}
                className="lg:hidden relative rounded-xl overflow-hidden bg-[#0B0719] group cursor-pointer aspect-video shadow-md"
              >
                <img
                  src={previewThumbnail}
                  alt={courseData.title || 'Course Preview'}
                  className="w-full h-full object-cover opacity-85"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                  <div className="w-12 h-12 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shadow-lg">
                    <Play className="w-5 h-5 fill-white ml-0.5" />
                  </div>
                </div>
                <span className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-md bg-black/70 text-white text-[11px] font-semibold">
                  {isEnrolled ? 'სასწავლო ოთახის გახსნა' : 'შესავალი ვიდეო'}
                </span>
              </div>

              <p className="text-[#464555] text-sm sm:text-base leading-relaxed max-w-3xl">
                {courseData.description ||
                  'პრაქტიკაზე დაფუძნებული სასწავლო პროგრამა რეალური მაგალითებით, ტესტებითა და ვერიფიცირებული სერტიფიკატით.'}
              </p>

              {/* Key Metrics Row */}
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1 text-xs sm:text-sm text-[#464555]">
                {Number(courseData.reviews) > 0 ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E2E8F0]">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span className="font-bold text-[#0B0719]">{Number(courseData.rating).toFixed(1)}</span>
                    <span>({courseData.reviews} შეფასება)</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-xs font-semibold text-[#27272A] bg-[#F4F4F6]">
                    <Sparkles className="w-3.5 h-3.5 text-[#6C2BFF]" />
                    <span>ახალი კურსი</span>
                  </div>
                )}

                {liveCourseLessonStats.ratingsCount > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 text-[#B45309] text-xs font-semibold">
                    {ratingSseStatus === 'live' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                    )}
                    <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                    <span>
                      ლექციები: <strong>{liveCourseLessonStats.averageRating.toFixed(1)}</strong> (
                      {liveCourseLessonStats.ratingsCount})
                    </span>
                  </div>
                )}

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F4F6] border border-[#E4E4E7] text-xs text-[#27272A]">
                  <User className="w-3.5 h-3.5 text-[#52525B]" />
                  <span>{Number(courseData.students || 0).toLocaleString()} სტუდენტი</span>
                </div>

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F4F6] border border-[#E4E4E7] text-xs text-[#27272A]">
                  <Clock className="w-3.5 h-3.5 text-[#006C49]" />
                  <span>{formattedDuration}</span>
                </div>

                {totalLessonsCount > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F4F6] border border-[#E4E4E7] text-xs text-[#27272A]">
                    <BookOpen className="w-3.5 h-3.5 text-[#52525B]" />
                    <span>{totalLessonsCount} ლექცია</span>
                  </div>
                )}
              </div>

              {/* Instructor Card (no private email leaked) */}
              <div className="pt-4 mt-1 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  {instructorAvatarSrc ? (
                    <img
                      src={instructorAvatarSrc}
                      alt={courseData.instructor}
                      className="w-11 h-11 rounded-full object-cover border border-[#7C3AED]/30 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[#7C3AED] text-white flex items-center justify-center font-bold text-sm shrink-0">
                      {(courseData.instructor || 'TC').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-[#52525B] uppercase tracking-wider">
                        მთავარი ლექტორი
                      </span>
                      <span className="text-xs text-[#71717A]">• ვერიფიცირებული UnarAi ინსტრუქტორი</span>
                    </div>
                    <div className="font-bold text-base text-[#0B0719]">
                      {courseData.instructor}{' '}
                      {isAuthor && <span className="text-[#7C3AED]">(თქვენ)</span>}
                    </div>
                    <p className="text-xs text-[#464555] leading-relaxed max-w-2xl">
                      პრაქტიკოსი მენტორი და კურსის ავტორი. იხილეთ სრული პროფილი კვალიფიკაციისა და სხვა კურსების სანახავად.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const instPayload = {
                      id: courseData.instructorId,
                      instructorId: courseData.instructorId,
                      fullName: courseData.instructor,
                      instructorName: courseData.instructor,
                      avatarUrl: courseData.instructorAvatar,
                    };
                    setActivePage('instructor-profile', instPayload);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-[#7C3AED] text-[#6D28D9] hover:text-white border border-[#E2E8F0] font-semibold text-xs transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
                >
                  <span>სრული პროფილი</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Overview: What You'll Learn (Dynamic) */}
            <div className="space-y-4 sm:space-y-5 bg-white p-5 sm:p-8 rounded-2xl border border-[#E2E8F0] shadow-xs">
              <h3 className="font-bold text-lg sm:text-xl text-[#0B0719]">რას ისწავლით ამ კურსში</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {learningOutcomes.map((item, i) => (
                  <div key={i} className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F4F4F6]">
                    <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-[#006C49] shrink-0 mt-0.5" />
                    <span className="text-[#0B0719] text-xs sm:text-sm leading-relaxed">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Curriculum with Interactive Lesson Clicking */}
            <div className="space-y-4 bg-white p-5 sm:p-8 rounded-2xl border border-[#E2E8F0] shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
                <div>
                  <h3 className="font-poppins font-bold text-xl sm:text-2xl text-totc-navy">
                    სასწავლო გეგმა
                  </h3>
                  <p className="text-xs text-totc-gray mt-1">
                    {sections.length > 0
                      ? `${sections.length} მოდული • ${totalLessonsCount} ლექცია • ${formattedDuration}`
                      : 'გაეცანით კურსის სტრუქტურასა და გაკვეთილებს.'}
                  </p>
                </div>

                {isEnrolled && (
                  <button
                    onClick={() => handleStartClassroom()}
                    className="px-4 py-2.5 rounded-full bg-totc-teal text-white font-bold text-xs hover:bg-totc-teal-dark transition-colors inline-flex items-center justify-center gap-1.5 shadow-sm self-start sm:self-auto cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>დაწყება 1-ლი ლექციიდან</span>
                  </button>
                )}
              </div>

              {loadingDetails && sections.length === 0 ? (
                <div className="py-10 text-center text-xs text-totc-gray">იტვირთება სილაბუსი...</div>
              ) : sections.length > 0 ? (
                sections.map((section, sIdx) => {
                  const isOpen = expandedSections[sIdx] !== false;
                  const sectionMins = (section.lessons || []).reduce(
                    (acc, l) => acc + (Number(l.durationMinutes) || 0),
                    0
                  );
                  return (
                    <div
                      key={section.id || sIdx}
                      className="border border-[#E2E8F0] rounded-2xl bg-[#F4F4F6]/60 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSection(sIdx)}
                        className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F4F6] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <h4 className="font-semibold text-totc-navy text-sm sm:text-base leading-snug">
                            {section.title}
                          </h4>
                          <span className="text-[11px] text-totc-gray font-medium">
                            {section.lessons?.length || 0} ლექცია • {formatDurationKa(sectionMins)}
                          </span>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-[#464555] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="px-4 sm:px-5 pb-4 sm:pb-5 space-y-2">
                          {section.lessons?.map((lesson, lIdx) => {
                            const canPlay = isEnrolled || lesson.isFreePreview;
                            const { averageRating, ratingsCount } = getLiveLessonRating(
                              lesson,
                              liveRatingsByLesson
                            );
                            return (
                              <div
                                key={lesson.id || lIdx}
                                onClick={() => {
                                  if (isEnrolled) {
                                    handleStartClassroom(lesson);
                                  } else if (lesson.isFreePreview && lesson.videoUrl && openVideoModal) {
                                    openVideoModal({
                                      videoUrl: lesson.videoUrl,
                                      title: lesson.title,
                                      courseTitle: courseData.title,
                                      poster: courseData.thumbnailUrl || '/assets/classroom_feature.png',
                                    });
                                  } else if (canPlay) {
                                    handleStartClassroom(lesson);
                                  }
                                }}
                                className={`p-3 rounded-xl flex items-center justify-between gap-3 transition-all ${
                                  canPlay
                                    ? 'bg-white hover:bg-[#F4F4F6]/70 border border-[#E2E8F0] hover:border-totc-teal/40 cursor-pointer shadow-xs group'
                                    : 'bg-white/60 border border-[#E2E8F0] text-gray-400 cursor-not-allowed opacity-80'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                      canPlay
                                        ? 'bg-[#F4F4F6] text-totc-teal group-hover:bg-totc-teal group-hover:text-white transition-colors'
                                        : 'bg-gray-100 text-gray-400'
                                    }`}
                                  >
                                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span
                                      className={`text-xs sm:text-sm font-medium block leading-snug line-clamp-2 sm:truncate ${
                                        canPlay
                                          ? 'text-totc-navy group-hover:text-totc-teal transition-colors'
                                          : 'text-gray-400'
                                      }`}
                                    >
                                      {lesson.title}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-totc-gray">
                                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                        <Clock className="w-3 h-3 text-gray-400 shrink-0" />
                                        <span>{lesson.durationMinutes || 15} წთ</span>
                                      </span>
                                      {ratingsCount > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 text-[#B45309] text-[10px] font-bold whitespace-nowrap">
                                          <Star className="w-2.5 h-2.5 text-[#F59E0B] fill-[#F59E0B]" />
                                          <span>{averageRating.toFixed(1)}</span>
                                          <span className="text-[#92400E]">({ratingsCount})</span>
                                        </span>
                                      )}
                                      {lesson.isFreePreview && !isEnrolled && (
                                        <span className="text-totc-teal font-bold bg-[#F4F4F6] px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap">
                                          უფასო ნახვა
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="shrink-0">
                                  {canPlay ? (
                                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1">
                                      <Unlock className="w-3 h-3 text-emerald-600" />
                                      <span className="hidden sm:inline">ჩართვა</span>
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-500 text-[11px] font-medium inline-flex items-center gap-1">
                                      <Lock className="w-3 h-3 text-gray-400" />
                                      <span className="hidden sm:inline">დაბლოკილია</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="p-6 rounded-2xl bg-[#F4F4F6]/60 border border-[#E2E8F0] text-center text-xs text-[#464555]">
                  სილაბუსის მოდულები მალე განახლდება.
                </div>
              )}
            </div>

            {/* Reviews */}
            <div className="bg-white p-5 sm:p-8 rounded-2xl border border-[#E2E8F0] shadow-xs space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-lg sm:text-xl text-[#0B0719]">სტუდენტების შეფასებები</h3>
                {liveCourseLessonStats.ratingsCount > 0 && (
                  <span className="text-xs font-bold text-[#006C49] bg-emerald-50 px-2.5 py-1 rounded-full">
                    ★ {liveCourseLessonStats.averageRating.toFixed(1)} საშუალო
                  </span>
                )}
              </div>
              <div className="space-y-4">
                {[
                  {
                    name: 'ნინო ბერიძე',
                    rating: 5,
                    date: '2 კვირის წინ',
                    text: 'ძალიან პრაქტიკული და საინტერესო კურსია. ყველა თემა მარტივად და გასაგებად არის ახსნილი.',
                  },
                  {
                    name: 'გიორგი მაისურაძე',
                    rating: 5,
                    date: '1 თვის წინ',
                    text: 'საუკეთესო ხარისხი, პრაქტიკული დავალებები და ძალიან გამოსადეგი ტესტები.',
                  },
                ].map((r, i) => (
                  <div
                    key={i}
                    className="border-b border-[#E2E8F0] last:border-b-0 pb-4 last:pb-0 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0B0719] text-sm">{r.name}</span>
                      <span className="text-xs text-[#777587]">{r.date}</span>
                    </div>
                    <div className="flex text-amber-500">
                      {[...Array(r.rating)].map((_, s) => (
                        <Star key={s} className="w-3.5 h-3.5 fill-amber-500" />
                      ))}
                    </div>
                    <p className="text-[#464555] text-xs sm:text-sm pt-1 leading-relaxed">{r.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sticky Access / Purchase Card Right (4 cols) */}
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4E4E7] shadow-[0_20px_50px_-15px_rgba(11,7,25,0.10)] space-y-5">
              {/* Desktop Video Preview Thumbnail */}
              <div
                onClick={handleHeroVideoClick}
                className="hidden lg:block relative rounded-2xl overflow-hidden bg-[#0B0719] group cursor-pointer aspect-video ring-1 ring-black/5"
              >
                <img
                  src={previewThumbnail}
                  alt={courseData.title || 'Course Preview'}
                  className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0719]/80 via-black/15 to-transparent flex items-center justify-center group-hover:bg-black/30 transition-colors">
                  <div className="w-14 h-14 rounded-full bg-white/95 hover:bg-[#6C2BFF] text-[#0B0719] hover:text-white flex items-center justify-center shadow-xl ring-4 ring-white/25 group-hover:scale-110 transition-all">
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </div>
                </div>
                <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-white text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A855F7]" />
                  შესავალი ვიდეო
                </span>
              </div>

              {isAuthor ? (
                <div className="space-y-3.5">
                  <div className="p-4 bg-purple-50 rounded-2xl border border-purple-200 space-y-1.5">
                    <div className="flex items-center gap-2 text-purple-900 text-xs font-bold uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
                      <span>ინსტრუქტორის და ავტორის წვდომა</span>
                    </div>
                    <p className="text-xs text-purple-800 leading-relaxed font-medium">
                      თქვენ ხართ ამ კურსის ავტორი. სრული წვდომა ყველა ლექციასა და რესურსზე მუდმივად გახსნილია.
                    </p>
                  </div>

                  <button
                    onClick={() => handleStartClassroom()}
                    className="w-full py-3.5 sm:py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-sm sm:text-base transition-all shadow-lg shadow-totc-teal/20 flex items-center justify-center gap-2 group cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-white group-hover:scale-110 transition-transform" />
                    <span>სასწავლო ოთახის გახსნა</span>
                  </button>

                  <button
                    onClick={() => setActivePage('edit-course', courseData)}
                    className="w-full py-3 rounded-full bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4 text-purple-700" />
                    <span>კურსის რედაქტირება</span>
                  </button>

                  <button
                    onClick={() => setActivePage('instructor-dashboard')}
                    className="w-full py-3 rounded-full bg-gray-100 hover:bg-gray-200 text-totc-navy font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>ინსტრუქტორის სტუდიაში დაბრუნება</span>
                  </button>
                </div>
              ) : isAdmin ? (
                <div className="space-y-3.5">
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-200 space-y-1.5">
                    <div className="flex items-center gap-2 text-blue-900 text-xs font-bold uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>ადმინისტრატორის წვდომა</span>
                    </div>
                    <p className="text-xs text-blue-800 leading-relaxed font-medium">
                      სრული წვდომა მოდერაციისთვის: შეგიძლიათ შეამოწმოთ ყველა მოდული, ვიდეო და ტესტი.
                    </p>
                  </div>

                  <button
                    onClick={() => handleStartClassroom()}
                    className="w-full py-3.5 sm:py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-sm sm:text-base transition-all shadow-lg shadow-totc-teal/20 flex items-center justify-center gap-2 group cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-white group-hover:scale-110 transition-transform" />
                    <span>სასწავლო ფლეიერის გახსნა</span>
                  </button>

                  <button
                    onClick={() => setActivePage('admin-dashboard')}
                    className="w-full py-3 rounded-full bg-gray-100 hover:bg-gray-200 text-totc-navy font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>ადმინ პანელში დაბრუნება</span>
                  </button>
                </div>
              ) : isEnrolled ? (
                <div className="space-y-3.5">
                  <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-900 text-xs font-bold uppercase tracking-wider">
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {isSubscribed
                          ? 'Pro გამოწერა აქტიურია'
                          : hasOrgAccess && !isStartedInMyCourses
                            ? 'კორპორატიული B2B წვდომა'
                            : isStartedInMyCourses
                              ? 'კურსი თქვენს პროგრამაშია'
                              : 'წვდომა გახსნილია'}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed font-medium">
                      {isSubscribed
                        ? `ხელმისაწვდომია თქვენი ${currentUser?.subscriptionPlan || 'Pro'} გამოწერით.`
                        : hasOrgAccess
                          ? `ხელმისაწვდომია ${currentUser?.activeOrganizationName || 'კორპორატიული'} პაკეტით.`
                          : 'თქვენ გაქვთ სრული წვდომა ამ კურსზე.'}
                    </p>
                  </div>

                  <button
                    disabled={startingCourse}
                    onClick={() => handleStartClassroom()}
                    className="w-full py-3.5 sm:py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-sm sm:text-base transition-all shadow-lg shadow-totc-teal/20 flex items-center justify-center gap-2 group disabled:opacity-60 cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-white group-hover:scale-110 transition-transform" />
                    <span>
                      {startingCourse
                        ? 'იხსნება...'
                        : isStartedInMyCourses
                          ? 'სწავლის გაგრძელება'
                          : 'სწავლის დაწყება'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Option 1: Buy Course Individually (Consistent GEL currency) */}
                  <div className="space-y-3.5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
                        <span className="font-poppins font-extrabold text-3xl sm:text-4xl text-[#0B0719] tracking-tight whitespace-nowrap">
                          {formatGelPrice(numericPrice)}
                        </span>
                        {discountPct > 0 && (
                          <>
                            <span className="text-base sm:text-lg text-zinc-400 line-through whitespace-nowrap">
                              {formatGelPrice(numericOldPrice)}
                            </span>
                            <span className="text-[11px] font-extrabold text-[#006C49] bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-full whitespace-nowrap">
                              -{discountPct}% ფასდაკლება
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-[#52525B] font-medium">
                        მომენტალური გახსნა • სამუდამო წვდომა კურსზე
                      </p>
                    </div>

                    <button
                      onClick={handleBuyNow}
                      className="w-full py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-[#6C2BFF] to-[#7C3AED] hover:from-[#5218E5] hover:to-[#6C2BFF] text-white font-bold text-sm sm:text-base transition-all shadow-[0_12px_26px_-6px_rgba(108,43,255,0.45)] hover:shadow-[0_14px_30px_-6px_rgba(108,43,255,0.58)] hover:-translate-y-0.5 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{numericPrice > 0 ? 'კურსის შეძენა' : 'უფასოდ დაწყება'}</span>
                      <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                  </div>

                  {/* Divider */}
                  <div className="relative flex items-center justify-center py-0.5">
                    <div className="border-t border-[#E4E4E7] w-full" />
                    <span className="bg-white px-3 text-[11px] text-zinc-400 uppercase font-bold tracking-widest">
                      ან
                    </span>
                    <div className="border-t border-[#E4E4E7] w-full" />
                  </div>

                  {/* Option 2: All-Access Membership Subscription (UnarAi Pro VIP Card) */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B0719] via-[#150E32] to-[#231252] p-4 sm:p-5 text-white border border-[#6C2BFF]/40 shadow-[0_16px_32px_-12px_rgba(11,7,25,0.55)] space-y-3.5 group">
                    {/* Ambient Violet Glow */}
                    <div className="pointer-events-none -top-10 -right-10 absolute w-36 h-36 rounded-full bg-[#6C2BFF]/35 blur-2xl group-hover:bg-[#A855F7]/40 transition-colors" />

                    <div className="relative flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#6C2BFF] to-[#A855F7] text-[10px] font-black uppercase tracking-wider text-white shadow-sm">
                          <Sparkles className="w-3 h-3" />
                          PRO
                        </span>
                        <span className="text-xs font-extrabold tracking-wide uppercase text-white">
                          UnarAi Pro გამოწერა
                        </span>
                      </div>
                      <span className="text-[11px] font-extrabold text-white bg-white/12 backdrop-blur-sm px-2.5 py-1 rounded-full border border-white/15 whitespace-nowrap">
                        {proPricing.formattedPerMonth}
                      </span>
                    </div>

                    <p className="relative text-xs text-[#D4CEE6] leading-relaxed">
                      გახსენით <span className="font-bold text-white">ულიმიტო წვდომა</span> ყველა კურსზე, AI სტუდიასა და ოფიციალურ სერტიფიკატებზე.
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        setActivePage('membership');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="relative w-full py-3 rounded-xl bg-white hover:bg-[#F3EEFF] text-[#0B0719] font-extrabold text-xs sm:text-sm transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Zap className="w-4 h-4 text-[#6C2BFF] fill-[#6C2BFF]" />
                      <span>გამოწერით დაწყება (ყველა კურსი)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Course Value Props Checklist (Aligned with real 14-day refund policy) */}
              <div className="space-y-3 pt-4 border-t border-[#E4E4E7] text-xs sm:text-sm text-[#3F3F46]">
                <div className="font-bold text-[#0B0719] text-xs uppercase tracking-wider">კურსი მოიცავს</div>
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-[#F4F4F6] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                      <Clock className="w-3.5 h-3.5 text-[#3F3F46]" />
                    </span>
                    <span className="font-medium">
                      {totalLessonsCount > 0
                        ? `${totalLessonsCount} ვიდეო ლექცია (${formattedDuration})`
                        : 'ვიდეო ლექციები სრული წვდომით'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-[#F4F4F6] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                      <BookOpen className="w-3.5 h-3.5 text-[#3F3F46]" />
                    </span>
                    <span className="font-medium">ჩამოსატვირთი სასწავლო მასალები</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-[#F4F4F6] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                      <Award className="w-3.5 h-3.5 text-[#3F3F46]" />
                    </span>
                    <span className="font-medium">დასრულების ოფიციალური სერტიფიკატი</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200/70 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#006C49]" />
                    </span>
                    <span className="font-medium text-[#0B0719]">თანხის დაბრუნების 14-დღიანი გარანტია</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom CTA Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] flex items-center justify-between gap-3">
        {isEnrolled ? (
          <>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#006C49] truncate">წვდომა გახსნილია</p>
              <p className="text-xs font-bold text-[#0B0719] truncate">{courseData.title}</p>
            </div>
            <button
              type="button"
              disabled={startingCourse}
              onClick={() => handleStartClassroom()}
              className="px-5 py-2.5 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>
                {startingCourse
                  ? 'იხსნება...'
                  : isStartedInMyCourses
                    ? 'გაგრძელება'
                    : 'დაწყება'}
              </span>
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-poppins font-bold text-lg text-[#7C3AED]">
                  {formatGelPrice(numericPrice)}
                </span>
                {discountPct > 0 && (
                  <span className="text-xs text-gray-400 line-through">
                    {formatGelPrice(numericOldPrice)}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[#464555] truncate">14-დღიანი დაბრუნების გარანტია</p>
            </div>
            <button
              type="button"
              onClick={handleBuyNow}
              className="px-5 py-2.5 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
            >
              <span>{numericPrice > 0 ? 'კურსის შეძენა' : 'უფასოდ დაწყება'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
