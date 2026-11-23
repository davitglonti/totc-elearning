import React, { useState, useEffect } from 'react';
import { 
  Star, Play, CheckCircle, Clock, BookOpen, Award, ShieldCheck, 
  ArrowRight, User, Sparkles, Lock, Unlock, Video, HelpCircle, 
  Layers, ArrowLeft, Edit3, Zap
} from 'lucide-react';
import { api } from '../services/api';

export default function CourseDetailPage({ 
  selectedCourse, 
  setActivePage, 
  openVideoModal, 
  currentUser, 
  onSelectCourseToPlay 
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [loadingDetails, setLoadingDetails] = useState(false);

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
  const isEnrolled = Boolean(courseData.isEnrolled || isAuthor || isAdmin || isSubscribed);

  // Transition to the interactive video classroom player
  const handleStartClassroom = (targetLesson = null) => {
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

  // Auto-redirect enrolled or subscribed students directly to the course classroom player
  useEffect(() => {
    if (isEnrolled && (courseData.id || selectedCourse?.id || selectedCourse?.courseId)) {
      handleStartClassroom();
    }
  }, [isEnrolled, courseData.id, selectedCourse]);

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

  // If user has subscription, has purchased the course, or is enrolled, do NOT show the sales/overview page!
  // Instead, render smooth direct transition into the learning environment
  if (isEnrolled) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex flex-col items-center justify-center text-white p-6">
        <div className="w-14 h-14 rounded-2xl bg-teal-500/20 text-totc-teal border border-teal-500/30 flex items-center justify-center animate-pulse mb-4 shadow-lg shadow-teal-500/10">
          <Play className="w-7 h-7 fill-current" />
        </div>
        <p className="font-bold text-xl text-slate-100">გადამისამართება სასწავლო გარემოში...</p>
        <p className="text-xs text-slate-400 mt-2">თქვენ გაქვთ სრული წვდომა ამ კურსზე. იხსნება სასწავლო ოთახი.</p>
      </div>
    );
  }

  return (
    <div className="pt-32 pb-24 bg-[#F8FAFC]">
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-sm text-totc-gray mb-6">
          <button onClick={() => setActivePage('home')} className="hover:text-totc-teal">მთავარი</button>
          <span>/</span>
          <button onClick={() => setActivePage('courses')} className="hover:text-totc-teal">კურსები</button>
          <span>/</span>
          <span className="text-totc-navy font-medium truncate max-w-xs sm:max-w-md">{courseData.title}</span>
        </div>

        {/* Course Header Banner */}
        <div className="bg-white rounded-[28px] p-6 sm:p-10 border border-gray-100 shadow-sm mb-12 relative overflow-hidden">
          {/* Role badge indicator on top right */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <span className="px-4 py-1.5 rounded-full bg-totc-teal-light text-totc-teal font-semibold text-xs tracking-wider uppercase">
              {courseData.category}
            </span>

            {isAuthor && (
              <span className="px-3.5 py-1.5 rounded-full bg-purple-100 text-purple-700 font-bold text-xs inline-flex items-center gap-1.5 shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                <span>ინსტრუქტორი და ავტორი</span>
              </span>
            )}

            {isAdmin && !isAuthor && (
              <span className="px-3.5 py-1.5 rounded-full bg-blue-100 text-blue-700 font-bold text-xs inline-flex items-center gap-1.5 shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>ადმინისტრატორის რეჟიმი</span>
              </span>
            )}

            {isSubscribed && !isAuthor && !isAdmin && (
              <span className="px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5 shadow-sm">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>Pro წვდომა აქტიურია</span>
              </span>
            )}
          </div>

          <div className="max-w-4xl space-y-4">
            <h1 className="font-poppins font-bold text-3xl sm:text-4xl text-totc-navy leading-snug">
              {courseData.title}
            </h1>
            <p className="font-poppins text-totc-gray text-base sm:text-lg">
              {courseData.description || 'დაეუფლეთ თანამედროვე სწავლებისა და ინტერაქტიული ონლაინ პლატფორმების მართვის პრაქტიკულ უნარებს.'}
            </p>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-sm text-totc-gray">
              {/* Clickable Instructor / Author Profile Trigger */}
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
                className="flex items-center gap-2 group text-left transition-colors focus:outline-none"
                title="დააჭირეთ ინსტრუქტორის პროფილის სანახავად"
              >
                <img
                  src={courseData.instructorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'}
                  alt={courseData.instructor}
                  className="w-8 h-8 rounded-full object-cover border border-totc-teal group-hover:scale-105 transition-transform shadow-sm"
                />
                <span className="font-medium text-totc-navy group-hover:text-totc-teal group-hover:underline">
                  ინსტრუქტორი: <span className="font-bold">{courseData.instructor}</span> {isAuthor && <span className="text-purple-600 font-bold">(თქვენ)</span>}
                </span>
              </button>

              <div className="flex items-center gap-1.5 text-totc-orange">
                <Star className="w-4 h-4 fill-totc-orange" />
                <span className="font-bold text-totc-navy">{courseData.rating}</span>
                <span>({courseData.reviews} შეფასება)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <User className="w-4 h-4 text-gray-400" />
                <span>{courseData.students} ჩარიცხული სტუდენტი</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2 Column Layout: Details Left, Sticky Access Card Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          
          {/* Main Details Left (8 cols) */}
          <div className="lg:col-span-8 space-y-10">
            {/* Video Hero Preview */}
            <div
              onClick={handleHeroVideoClick}
              className="relative rounded-[24px] overflow-hidden bg-slate-900 group cursor-pointer shadow-xl"
            >
              <img
                src={courseData.thumbnailUrl || "/assets/classroom_feature.png"}
                alt={courseData.title || "Course Video Preview"}
                className="w-full h-[320px] sm:h-[420px] object-cover opacity-85 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-colors">
                <div className="w-20 h-20 rounded-full bg-white flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                  <Play className="w-8 h-8 text-totc-cyan fill-totc-cyan ml-1" />
                </div>
              </div>
              <div className="absolute bottom-4 left-6 text-white text-sm font-medium drop-shadow flex items-center gap-2">
                <span>
                  {isEnrolled 
                    ? 'დააჭირეთ სასწავლო ფლეიერში გადასასვლელად' 
                    : (firstVideoUrl 
                        ? `დააჭირეთ პირველი ვიდეოს სანახავად (${firstVideoLesson?.title || 'შესავალი ლექცია'})` 
                        : 'დააჭირეთ კურსის გაცნობითი ვიდეოს სანახავად')}
                </span>
                {isAuthor && (
                  <span className="px-2 py-0.5 rounded bg-purple-600 text-[11px] font-bold text-white uppercase tracking-wider">
                    ავტორის წვდომა
                  </span>
                )}
              </div>
            </div>

            {/* Content Tabs */}
            <div className="flex border-b border-gray-200 gap-8 overflow-x-auto">
              {[
                { id: 'overview', label: 'მიმოხილვა' },
                { id: 'curriculum', label: 'სასწავლო გეგმა' },
                { id: 'instructor', label: 'ინსტრუქტორი' },
                { id: 'reviews', label: 'შეფასებები' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-4 font-poppins text-lg transition-colors border-b-2 font-medium whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-totc-teal text-totc-teal font-semibold'
                      : 'border-transparent text-totc-gray hover:text-totc-navy'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab: Overview */}
            {activeTab === 'overview' && (
              <div className="space-y-6 bg-white p-8 rounded-[24px] border border-gray-100">
                <h3 className="font-poppins font-bold text-2xl text-totc-navy">რას ისწავლით ამ კურსში</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    'მდგრადი და მასშტაბირებადი არქიტექტურის დაპროექტება',
                    'ინტერაქტიული ვიდეო გაკვეთილებისა და სისტემების მართვა',
                    'სტუდენტების პროგრესისა და დასწრების ავტომატიზებული აღრიცხვა',
                    'ინტერაქტიული ონლაინ ტესტებისა და შეფასების სისტემების შექმნა',
                    'პირადი კონსულტაციები და პრაქტიკული დავალებების განხილვა',
                    'ოფიციალური სერტიფიკატის მომზადება და კარიერული ზრდა'
                  ].map((item, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <CheckCircle className="w-5 h-5 text-totc-mint shrink-0 mt-0.5" />
                      <span className="text-totc-gray text-sm leading-relaxed">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab: Curriculum with Interactive Lesson Clicking */}
            {activeTab === 'curriculum' && (
              <div className="space-y-4 bg-white p-8 rounded-[24px] border border-gray-100">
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
                    <div key={section.id || sIdx} className="border border-gray-100 rounded-2xl p-5 bg-gray-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-totc-navy text-base">
                          {section.title}
                        </h4>
                        <span className="text-xs text-totc-gray font-medium">
                          {section.lessons?.length || 0} ლექცია
                        </span>
                      </div>

                      <div className="space-y-2">
                        {section.lessons?.map((lesson, lIdx) => {
                          const canPlay = isEnrolled || lesson.isFreePreview;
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
                              className={`p-3 rounded-xl flex items-center justify-between transition-all ${
                                canPlay 
                                  ? 'bg-white hover:bg-teal-50/70 border border-gray-100 hover:border-totc-teal/40 cursor-pointer shadow-xs group' 
                                  : 'bg-white/50 border border-gray-100 text-gray-400 cursor-not-allowed opacity-75'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                  canPlay ? 'bg-teal-50 text-totc-teal group-hover:bg-totc-teal group-hover:text-white transition-colors' : 'bg-gray-100 text-gray-400'
                                }`}>
                                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                </div>
                                <div>
                                  <span className={`text-sm font-medium ${canPlay ? 'text-totc-navy group-hover:text-totc-teal transition-colors' : 'text-gray-400'}`}>
                                    {lesson.title}
                                  </span>
                                  <div className="flex items-center gap-2 text-[11px] text-totc-gray">
                                    <Clock className="w-3 h-3 text-gray-400" />
                                    <span>{lesson.durationMinutes || 15} წთ</span>
                                    {lesson.isFreePreview && !isEnrolled && (
                                      <span className="text-totc-teal font-bold bg-teal-50 px-1.5 py-0.5 rounded text-[10px]">
                                        უფასო ნახვა
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div>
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
                    <div key={idx} className="border border-gray-100 rounded-xl p-4 bg-gray-50/60">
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
            )}

            {/* Tab: Instructor */}
            {activeTab === 'instructor' && (
              <div className="bg-white p-8 rounded-[24px] border border-gray-100 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <img
                      src={courseData.instructorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'}
                      alt={courseData.instructor}
                      className="w-16 h-16 rounded-full object-cover border-2 border-totc-teal shadow"
                    />
                    <div>
                      <h3 className="font-poppins font-bold text-xl text-totc-navy">{courseData.instructor}</h3>
                      <p className="text-totc-gray text-sm">{courseData.instructorEmail || 'ვერიფიცირებული TOTC ინსტრუქტორი'}</p>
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
                    className="px-5 py-2.5 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-colors self-start sm:self-center flex items-center gap-2 shadow-sm"
                  >
                    <span>სრული ბიოგრაფია და კურსები</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-totc-gray text-sm leading-relaxed">
                  {courseData.instructor} არის გამოცდილი პრაქტიკოსი და მენტორი. ეწვიეთ ინსტრუქტორის პროფილს მისი განათლების, გამოცდილებისა და სხვა კურსების სანახავად.
                </p>
              </div>
            )}

            {/* Tab: Reviews */}
            {activeTab === 'reviews' && (
              <div className="bg-white p-8 rounded-[24px] border border-gray-100 space-y-6">
                <h3 className="font-poppins font-bold text-2xl text-totc-navy">სტუდენტების შეფასებები</h3>
                <div className="space-y-4">
                  {[
                    { name: 'ნინო ბერიძე', rating: 5, date: '2 კვირის წინ', text: 'ძალიან პრაქტიკული და საინტერესო კურსია. ყველა თემა მარტივად და გასაგებად არის ახსნილი.' },
                    { name: 'გიორგი მაისურაძე', rating: 5, date: '1 თვის წინ', text: 'საუკეთესო ხარისხი, პრაქტიკული დავალებები და ძალიან გამოსადეგი ტესტები.' }
                  ].map((r, i) => (
                    <div key={i} className="border-b border-gray-100 pb-4 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-totc-navy text-sm">{r.name}</span>
                        <span className="text-xs text-gray-400">{r.date}</span>
                      </div>
                      <div className="flex text-totc-orange">
                        {[...Array(r.rating)].map((_, s) => (
                          <Star key={s} className="w-3.5 h-3.5 fill-totc-orange" />
                        ))}
                      </div>
                      <p className="text-totc-gray text-sm pt-1">{r.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sticky Access / Purchase Card Right (4 cols) */}
          <div className="lg:col-span-4 sticky top-28 space-y-6">
            <div className="bg-white rounded-[28px] p-8 border border-gray-100 shadow-xl space-y-6">
              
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
              /* 3. PRO SUBSCRIBER OR ENROLLED STUDENT */
              : isEnrolled ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-900 text-xs font-bold uppercase tracking-wider">
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{isSubscribed ? 'Pro გამოწერა აქტიურია' : 'კურსი შეძენილია'}</span>
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed font-medium">
                      {isSubscribed 
                        ? `ხელმისაწვდომია თქვენი ${currentUser?.subscriptionPlan || 'Pro'} გამოწერით.` 
                        : 'თქვენ ჩარიცხული ხართ ამ კურსზე. გააგრძელეთ სწავლა!'}
                    </p>
                  </div>

                  <button
                    onClick={() => handleStartClassroom()}
                    className="w-full py-4 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-base sm:text-lg transition-all shadow-lg shadow-totc-teal/20 flex items-center justify-center gap-2 group active:scale-98"
                  >
                    <Play className="w-5 h-5 fill-white group-hover:scale-110 transition-transform" />
                    <span>სწავლის გაგრძელება</span>
                  </button>
                </div>
              )
              /* 4. NON-ENROLLED GUEST / STUDENT */
              : (
                <div className="space-y-4">
                  {/* Option 1: Buy Course Individually */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-3">
                        <span className="font-poppins font-bold text-4xl text-totc-purple">
                          {courseData.price}
                        </span>
                        <span className="text-lg text-gray-400 line-through">
                          {courseData.oldPrice || '₾600'}
                        </span>
                        <span className="text-xs font-bold text-totc-mint bg-totc-mint/10 px-2.5 py-1 rounded-full uppercase">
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
                    <div className="border-t border-gray-200 w-full"></div>
                    <span className="bg-white px-3 text-xs text-totc-gray uppercase font-bold tracking-wider">ან</span>
                    <div className="border-t border-gray-200 w-full"></div>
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
              <div className="space-y-4 pt-4 border-t border-gray-100 text-sm text-totc-gray">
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
