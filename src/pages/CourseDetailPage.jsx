import React, { useState, useEffect } from 'react';
import { 
  Star, Play, CheckCircle, Clock, BookOpen, Award, ShieldCheck, 
  ArrowRight, User, Sparkles, Lock, Unlock, Video, HelpCircle, 
  Layers, ArrowLeft, Edit3, Zap
} from 'lucide-react';
import { api } from '../services/api';
import { useLessonRatingsLive, getLiveLessonRating, isGuidValue } from '../hooks/useLessonRatingsLive';

export default function CourseDetailPage({ 
  selectedCourse, 
  setActivePage, 
  openVideoModal, 
  currentUser, 
  enrolledCourseIds,
  onCourseEnrolled,
  onSelectCourseToPlay 
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [startingCourse, setStartingCourse] = useState(false);

  // Initialize course data with fallback
  const defaultFallback = {
    id: 'a027e9f8-f06e-48c6-8fab-58222f839625',
    courseId: 'a027e9f8-f06e-48c6-8fab-58222f839625',
    title: 'AWS Certified Solutions Architect & Cloud Operations',
    category: 'Cloud Architecture & DevOps',
    instructor: 'Lina Wilson',
    instructorEmail: 'lina@totc.com',
    instructorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    rating: 4.9,
    reviews: 1420,
    hours: '32 hrs',
    students: '12,500',
    price: '$450',
    oldPrice: '$600',
    image: '/assets/explore_row_1.png',
    sections: []
  };

  const [courseData, setCourseData] = useState(() => {
    if (!selectedCourse) return defaultFallback;
    return {
      ...defaultFallback,
      ...selectedCourse,
      id: selectedCourse.id || selectedCourse.courseId,
      instructor: selectedCourse.instructor || selectedCourse.instructorName || '',
      instructorEmail: selectedCourse.instructorEmail || '',
      instructorId: selectedCourse.instructorId || '',
      category: selectedCourse.category || selectedCourse.categoryName || '',
      price: selectedCourse.price ? (String(selectedCourse.price).startsWith('$') ? selectedCourse.price : `$${selectedCourse.price}`) : defaultFallback.price
    };
  });

  // Fetch full and up-to-date course syllabus, sections, and enrollment status from API
  useEffect(() => {
    const targetCourseId = selectedCourse?.id || selectedCourse?.courseId;
    if (!targetCourseId) return;

    let isMounted = true;
    setLoadingDetails(true);

    api.courses.getById(targetCourseId)
      .then(data => {
        if (isMounted && data) {
          setCourseData(prev => ({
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
            rating: data.averageRating || prev.rating,
            reviews: data.reviewsCount || prev.reviews,
            students: data.studentsCount ? data.studentsCount.toLocaleString() : prev.students,
            price: `$${data.price}`,
            isEnrolled: data.isEnrolled,
            sections: data.sections || []
          }));
        }
      })
      .catch(err => {
        console.warn('Could not fetch latest course details from backend:', err.message);
      })
      .finally(() => {
        if (isMounted) setLoadingDetails(false);
      });

    return () => { isMounted = false; };
  }, [selectedCourse]);

  // Determine current user permissions and strict author ownership
  const courseId = courseData.id || courseData.courseId;
  const userEmail = (currentUser?.email || '').toLowerCase().trim();
  const authorEmail = (courseData.instructorEmail || '').toLowerCase().trim();
  const userFullName = (currentUser?.fullName || '').toLowerCase().trim();
  const authorName = (courseData.instructor || courseData.instructorName || '').toLowerCase().trim();
  const courseInstructorId = (courseData.instructorId || '').toString().toLowerCase().trim();
  const currentUserId = (currentUser?.id || '').toString().toLowerCase().trim();

  // An instructor is author IF AND ONLY IF they are the verified author of THIS specific course
  const isAuthor = Boolean(
    currentUser && (currentUser.role === 'Instructor' || currentUser.role === 'Admin') && (
      (courseInstructorId && currentUserId && courseInstructorId === currentUserId) ||
      (authorEmail && userEmail && authorEmail === userEmail) ||
      (!courseInstructorId && !authorEmail && authorName && userFullName && authorName === userFullName)
    )
  );

  const isAdmin = currentUser?.role === 'Admin';
  const isSubscribed = Boolean(currentUser?.isSubscribed);
  const hasOrgAccess = Boolean(currentUser?.hasActiveOrganizationAccess);
  const isStartedInMyCourses = Boolean(
    courseId && enrolledCourseIds && enrolledCourseIds.has(String(courseId).toLowerCase())
  );
  const isEnrolled = Boolean(courseData.isEnrolled || isAuthor || isAdmin || isSubscribed || isStartedInMyCourses);

  const { ratingsByLesson: liveRatingsByLesson, sseStatus: ratingSseStatus } = useLessonRatingsLive({
    courseId,
    enabled: Boolean(courseId && isGuidValue(String(courseId)) && !isEnrolled),
  });

  const liveCourseLessonStats = (() => {
    const lessons = (courseData.sections || []).flatMap(s => s.lessons || []);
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
  })();

  // Transition to the interactive video classroom player (recording course start for Pro/B2B users)
  const handleStartClassroom = async (targetLesson = null) => {
    if (currentUser && courseId && isGuidValue(String(courseId)) && !isStartedInMyCourses && !isAuthor && !isAdmin && isEnrolled) {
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
      courseId: courseId,
      id: courseId,
      title: courseData.title,
      instructorName: courseData.instructor || courseData.instructorName,
      targetLessonId: targetLesson?.id,
      isOpenAccess: courseData?.isOpenAccess
    };

    if (onSelectCourseToPlay) {
      onSelectCourseToPlay(courseObj);
    }
    setActivePage('course-player', courseObj);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBuyNow = () => {
    setActivePage('checkout', courseData);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Find first playable video lecture in this course (prefer free preview, or first lesson with a videoUrl)
  const allCourseLessons = (courseData.sections || []).flatMap(s => s.lessons || []);
  const firstVideoLesson = allCourseLessons.find(l => Boolean(l.videoUrl && l.isFreePreview))
    || allCourseLessons.find(l => Boolean(l.videoUrl));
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
        poster: courseData.thumbnailUrl || '/assets/classroom_feature.png'
      });
    }
  };

  // Fallback curriculum when backend has no sections populated
  const fallbackCurriculum = [
    {
      module: 'Module 1: Introduction to Cloud Infrastructure and Virtual Classrooms',
      lessons: ['Course overview & setup', 'Designing scalable VPCs', 'Security groups & IAM roles']
    },
    {
      module: 'Module 2: Real-time Gradebook & Zoom Integration Pipelines',
      lessons: ['API handshakes with Zoom', 'Webhooks for attendance tracking', 'Storing quiz data in DynamoDB']
    },
    {
      module: 'Module 3: Serverless Microservices and Assessment Deployments',
      lessons: ['AWS Lambda triggers', 'API Gateway endpoints', 'Real-time student feedback loops']
    },
    {
      module: 'Module 4: Final Capstone Project & Certification Exam Preparation',
      lessons: ['Building a full e-learning portal', 'Live architectural review', 'Certification mock exam']
    }
  ];

  const hasRealSections = courseData.sections && courseData.sections.length > 0;

  return (
    <div className="pt-24 pb-24 bg-[#FAF8FF] min-h-screen">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12">
        
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs sm:text-sm text-[#464555] mb-6">
          <button onClick={() => setActivePage('home')} className="hover:text-[#3525CD] cursor-pointer">მთავარი</button>
          <span>/</span>
          <button onClick={() => setActivePage('courses')} className="hover:text-[#3525CD] cursor-pointer">კურსები</button>
          <span>/</span>
          <span className="text-[#464555]">{courseData.category}</span>
          <span>/</span>
          <span className="text-[#131B2E] font-semibold truncate max-w-xs sm:max-w-md">{courseData.title}</span>
        </div>

        {/* 2 Column Layout starting right from Top (1-to-1 Stitch course_details) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Main Details Left (8 cols) */}
          <div className="lg:col-span-8 space-y-8">
            {/* Course Hero Block */}
            <div className="bg-[#F2F3FF] rounded-2xl p-6 sm:p-8 border border-[#E2E8F0] space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                  ბესტსელერი
                </span>
                <span className="px-3 py-1 rounded-full bg-[#6CF8BB] text-[#00714D] text-[11px] font-bold">
                  განახლებულია
                </span>
                <span className="px-3 py-1 rounded-full bg-white text-[#464555] border border-[#E2E8F0] text-[11px] font-semibold">
                  {courseData.category}
                </span>
                {isAuthor && (
                  <span className="px-3 py-1 rounded-full bg-[#E2DFFF] text-[#3525CD] font-bold text-[11px] inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    <span>ავტორი</span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-bold text-[#131B2E] leading-tight">
                {courseData.title}
              </h1>
              <p className="text-[#464555] text-sm sm:text-base leading-relaxed max-w-3xl">
                {courseData.description || 'დაეუფლეთ თანამედროვე სწავლებისა და ინტერაქტიული ონლაინ პლატფორმების მართვის პრაქტიკულ უნარებს.'}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs sm:text-sm text-[#464555]">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E2E8F0]">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                  <span className="font-bold text-[#131B2E]">{courseData.rating}</span>
                  <span>({courseData.reviews} შეფასება)</span>
                </div>
                {liveCourseLessonStats.ratingsCount > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 text-[#B45309] text-xs font-semibold">
                    {ratingSseStatus === 'live' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                    )}
                    <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                    <span>ლექციები: <strong>{liveCourseLessonStats.averageRating.toFixed(1)}</strong> ({liveCourseLessonStats.ratingsCount})</span>
                  </div>
                )}
                <div className="inline-flex items-center gap-1.5">
                  <User className="w-4 h-4 text-[#4F46E5]" />
                  <span>{courseData.students} სტუდენტი</span>
                </div>
              </div>

              <div className="pt-3 mt-1 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#4F46E5] text-white flex items-center justify-center font-bold text-sm shrink-0">
                    {(courseData.instructor || 'TC').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-[#4F46E5] uppercase tracking-wider">მთავარი ლექტორი</span>
                      <span className="text-xs text-[#777587]">• {courseData.instructorEmail || 'ვერიფიცირებული TOTC ინსტრუქტორი'}</span>
                    </div>
                    <div className="font-bold text-base text-[#131B2E]">
                      {courseData.instructor} {isAuthor && <span className="text-[#4F46E5]">(თქვენ)</span>}
                    </div>
                    <p className="text-xs text-[#464555] leading-relaxed max-w-2xl">
                      {courseData.instructor} არის გამოცდილი პრაქტიკოსი და მენტორი. ეწვიეთ ინსტრუქტორის პროფილს მისი განათლების, გამოცდილებისა და სხვა კურსების სანახავად.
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
                      email: courseData.instructorEmail
                    };
                    setActivePage('instructor-profile', instPayload);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-[#4F46E5] text-[#3525CD] hover:text-white border border-[#E2E8F0] font-semibold text-xs transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
                >
                  <span>სრული პროფილი</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Overview: What You'll Learn */}
            <div className="space-y-6 bg-white p-8 rounded-2xl border border-[#E2E8F0] shadow-sm">
              <h3 className="font-bold text-xl text-[#131B2E]">რას ისწავლით ამ კურსში</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  'მდგრადი და მასშტაბირებადი არქიტექტურის დაპროექტება',
                  'ინტერაქტიული ვიდეო გაკვეთილებისა და სისტემების მართვა',
                  'სტუდენტების პროგრესისა და დასწრების ავტომატიზებული აღრიცხვა',
                  'ინტერაქტიული ონლაინ ტესტებისა და შეფასების სისტემების შექმნა',
                  'პირადი კონსულტაციები და პრაქტიკული დავალებების განხილვა',
                  'ოფიციალური სერტიფიკატის მომზადება და კარიერული ზრდა'
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F2F3FF]">
                    <CheckCircle className="w-5 h-5 text-[#006C49] shrink-0 mt-0.5" />
                    <span className="text-[#131B2E] text-sm leading-relaxed">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Curriculum with Interactive Lesson Clicking */}
            <div className="space-y-4 bg-white p-8 rounded-2xl border border-[#E2E8F0] shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-poppins font-bold text-2xl text-totc-navy">სასწავლო გეგმა</h3>
                    <p className="text-xs text-totc-gray mt-1">
                      {isEnrolled 
                        ? 'ყველა ლექცია და ტესტი გახსნილია. დააჭირეთ სასურველ ლექციას ყურების დასაწყებად.' 
                        : 'გაეცანით კურსის მოდულებსა და უფასო გაცნობით ლექციებს.'}
                    </p>
                  </div>

                  {isEnrolled && (
                    <button
                      onClick={() => handleStartClassroom()}
                      className="px-4 py-2 rounded-full bg-totc-teal text-white font-bold text-xs hover:bg-totc-teal-dark transition-colors inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>დაწყება 1-ლი ლექციიდან</span>
                    </button>
                  )}
                </div>

                {hasRealSections ? (
                  courseData.sections.map((section, sIdx) => (
                    <div key={section.id || sIdx} className="border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 bg-[#F2F3FF]/70 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-totc-navy text-sm sm:text-base">
                          {section.title}
                        </h4>
                        <span className="text-xs text-totc-gray font-medium whitespace-nowrap shrink-0">
                          {section.lessons?.length || 0} ლექცია
                        </span>
                      </div>

                      <div className="space-y-2">
                        {section.lessons?.map((lesson, lIdx) => {
                          const canPlay = isEnrolled || lesson.isFreePreview;
                          const { averageRating, ratingsCount } = getLiveLessonRating(lesson, liveRatingsByLesson);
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
                                    poster: courseData.thumbnailUrl || '/assets/classroom_feature.png'
                                  });
                                } else if (canPlay) {
                                  handleStartClassroom(lesson);
                                }
                              }}
                              className={`p-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 transition-all ${
                                canPlay 
                                  ? 'bg-white hover:bg-[#EEF2FF]/70 border border-[#E2E8F0] hover:border-totc-teal/40 cursor-pointer shadow-xs group' 
                                  : 'bg-white/50 border border-[#E2E8F0] text-gray-400 cursor-not-allowed opacity-75'
                              }`}
                            >
                              <div className="flex items-start sm:items-center gap-3 min-w-0">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${
                                  canPlay ? 'bg-[#EEF2FF] text-totc-teal group-hover:bg-totc-teal group-hover:text-white transition-colors' : 'bg-gray-100 text-gray-400'
                                }`}>
                                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <span className={`text-sm font-medium block leading-snug line-clamp-2 sm:truncate ${canPlay ? 'text-totc-navy group-hover:text-totc-teal transition-colors' : 'text-gray-400'}`}>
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
                                      <span className="text-totc-teal font-bold bg-[#EEF2FF] px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap">
                                        უფასო ნახვა
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0 self-end sm:self-center">
                                {canPlay ? (
                                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold inline-flex items-center gap-1">
                                    <Unlock className="w-3 h-3 text-emerald-600" />
                                    <span>ჩართვა</span>
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-500 text-xs font-medium inline-flex items-center gap-1">
                                    <Lock className="w-3 h-3 text-gray-400" />
                                    <span>დაბლოკილია</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                ) : (
                  fallbackCurriculum.map((item, idx) => (
                    <div key={idx} className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F2F3FF]/60">
                      <h4 className="font-semibold text-totc-navy text-base mb-2">{item.module}</h4>
                      <ul className="space-y-1.5 pl-4">
                        {item.lessons.map((lesson, lIdx) => (
                          <li key={lIdx} className="text-sm text-totc-gray flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Play className="w-3.5 h-3.5 text-totc-teal" />
                              <span>{lesson}</span>
                            </div>
                            {isEnrolled && (
                              <span className="text-xs text-totc-teal font-semibold">Unlocked</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </div>

            {/* Reviews */}
            <div className="bg-white p-8 rounded-2xl border border-[#E2E8F0] shadow-sm space-y-6">
              <h3 className="font-bold text-xl text-[#131B2E]">სტუდენტების შეფასებები</h3>
              <div className="space-y-4">
                {[
                  { name: 'ნინო ბერიძე', rating: 5, date: '2 კვირის წინ', text: 'ძალიან პრაქტიკული და საინტერესო კურსია. ყველა თემა მარტივად და გასაგებად არის ახსნილი.' },
                  { name: 'გიორგი მაისურაძე', rating: 5, date: '1 თვის წინ', text: 'საუკეთესო ხარისხი, პრაქტიკული დავალებები და ძალიან გამოსადეგი ტესტები.' }
                ].map((r, i) => (
                  <div key={i} className="border-b border-[#E2E8F0] last:border-b-0 pb-4 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#131B2E] text-sm">{r.name}</span>
                      <span className="text-xs text-[#777587]">{r.date}</span>
                    </div>
                    <div className="flex text-amber-500">
                      {[...Array(r.rating)].map((_, s) => (
                        <Star key={s} className="w-3.5 h-3.5 fill-amber-500" />
                      ))}
                    </div>
                    <p className="text-[#464555] text-sm pt-1">{r.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sticky Access / Purchase Card Right (4 cols) */}
          <div className="lg:col-span-4 sticky top-24 space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-lg space-y-5">
              {/* Compact Video Preview Thumbnail inside Checkout Card (1-to-1 Stitch) */}
              <div
                onClick={handleHeroVideoClick}
                className="relative rounded-xl overflow-hidden bg-[#131B2E] group cursor-pointer aspect-video"
              >
                <img
                  src={
                    !courseData.thumbnailUrl || courseData.thumbnailUrl.includes('explore_row_')
                      ? 'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=800&q=80'
                      : courseData.thumbnailUrl
                  }
                  alt={courseData.title || 'Course Preview'}
                  className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors">
                  <div className="w-12 h-12 rounded-full bg-[#4F46E5] text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                    <Play className="w-5 h-5 fill-white ml-0.5" />
                  </div>
                </div>
                <span className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-md bg-black/65 text-white text-[11px] font-semibold">
                  შესავალი ვიდეო
                </span>
              </div>
              
              {/* 1. INSTRUCTOR / AUTHOR MODE */}
              {isAuthor ? (
                <div className="space-y-4">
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
                    className="w-full py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-base sm:text-lg transition-all shadow-lg shadow-totc-teal/20 flex items-center justify-center gap-2 group active:scale-98"
                  >
                    <Play className="w-5 h-5 fill-white group-hover:scale-110 transition-transform" />
                    <span>სასწავლო ოთახის გახსნა</span>
                  </button>

                  <button
                    onClick={() => setActivePage('edit-course', courseData)}
                    className="w-full py-3 rounded-full bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 shadow-2xs"
                  >
                    <Edit3 className="w-4 h-4 text-purple-700" />
                    <span>კურსის რედაქტირება</span>
                  </button>

                  <button
                    onClick={() => setActivePage('instructor-dashboard')}
                    className="w-full py-3 rounded-full bg-gray-100 hover:bg-gray-200 text-totc-navy font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>ინსტრუქტორის სტუდიაში დაბრუნება</span>
                  </button>
                </div>
              ) 
              /* 2. ADMIN OVERSIGHT MODE */
              : isAdmin ? (
                <div className="space-y-4">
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
                    className="w-full py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-base sm:text-lg transition-all shadow-lg shadow-totc-teal/20 flex items-center justify-center gap-2 group active:scale-98"
                  >
                    <Play className="w-5 h-5 fill-white group-hover:scale-110 transition-transform" />
                    <span>სასწავლო ფლეიერის გახსნა</span>
                  </button>

                  <button
                    onClick={() => setActivePage('admin-dashboard')}
                    className="w-full py-3 rounded-full bg-gray-100 hover:bg-gray-200 text-totc-navy font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>ადმინ პანელში დაბრუნება</span>
                  </button>
                </div>
              )
              /* 3. PRO SUBSCRIBER, B2B MEMBER, OR ENROLLED STUDENT */
              : isEnrolled ? (
                <div className="space-y-4">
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
                    className="w-full py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-base sm:text-lg transition-all shadow-lg shadow-totc-teal/20 flex items-center justify-center gap-2 group active:scale-98 disabled:opacity-60 cursor-pointer"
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
              )
              /* 4. NON-ENROLLED GUEST / STUDENT */
              : (
                <div className="space-y-4">
                  {/* Option 1: Buy Course Individually */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
                        <span className="font-poppins font-bold text-3xl sm:text-4xl text-totc-purple whitespace-nowrap">
                          {courseData.price}
                        </span>
                        <span className="text-base sm:text-lg text-gray-400 line-through whitespace-nowrap">
                          {courseData.oldPrice || '₾600'}
                        </span>
                        <span className="text-xs font-bold text-totc-mint bg-totc-mint/10 px-2.5 py-1 rounded-full uppercase whitespace-nowrap">
                          -25% ფასდაკლება
                        </span>
                      </div>
                      <p className="text-xs text-red-500 font-medium">შეზღუდული შეთავაზება მთავრდება 2 დღეში</p>
                    </div>

                    <button
                      onClick={handleBuyNow}
                      className="w-full py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-semibold text-base sm:text-lg transition-colors shadow-lg shadow-totc-teal/20 active:scale-98 flex items-center justify-center gap-2"
                    >
                      <span>კურსის შეძენა</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                    <p className="text-[11px] text-center text-totc-gray">სამუდამო წვდომა მხოლოდ ამ კურსზე</p>
                  </div>

                  {/* Divider */}
                  <div className="relative flex items-center justify-center pt-1 pb-1">
                    <div className="border-t border-[#E2E8F0] w-full"></div>
                    <span className="bg-white px-3 text-xs text-totc-gray uppercase font-bold tracking-wider">ან</span>
                    <div className="border-t border-[#E2E8F0] w-full"></div>
                  </div>

                  {/* Option 2: All-Access Membership Subscription (TOTC Pro) */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-totc-teal/10 via-totc-purple/5 to-amber-500/10 border-2 border-totc-teal/30 space-y-3 relative overflow-hidden group hover:border-totc-teal transition-all shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-totc-navy uppercase tracking-wider">
                        <Sparkles className="w-4 h-4 text-totc-amber fill-totc-amber" />
                        <span>TOTC Pro გამოწერა</span>
                      </div>
                      <span className="text-[11px] font-black text-totc-teal bg-totc-teal/10 px-2.5 py-0.5 rounded-full border border-totc-teal/20">
                        ₾49 / თვე
                      </span>
                    </div>

                    <p className="text-xs text-totc-navy leading-relaxed font-medium">
                      გახსენით <span className="font-bold text-totc-teal">ულიმიტო წვდომა</span> ამ და ყველა სხვა კურსზე, სერტიფიკატებსა და პრაქტიკულ მასალებზე.
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        setActivePage('membership');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="w-full py-3 rounded-full bg-white hover:bg-totc-navy text-totc-navy hover:text-white border-2 border-totc-navy/15 hover:border-totc-navy font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-sm active:scale-98"
                    >
                      <Zap className="w-4 h-4 text-totc-amber fill-totc-amber" />
                      <span>გამოწერით დაწყება (ყველა კურსი)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Course Value Props Checklist */}
              <div className="space-y-4 pt-4 border-t border-[#E2E8F0] text-sm text-totc-gray">
                <div className="font-semibold text-totc-navy">კურსი მოიცავს:</div>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Clock className="w-4 h-4 text-totc-teal" />
                    <span>ვიდეო ლექციები სრული წვდომით</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <BookOpen className="w-4 h-4 text-totc-teal" />
                    <span>ჩამოსატვირთი სასწავლო მასალები</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Award className="w-4 h-4 text-totc-teal" />
                    <span>დასრულების ოფიციალური სერტიფიკატი</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-totc-teal" />
                    <span>თანხის დაბრუნების 30-დღიანი გარანტია</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
