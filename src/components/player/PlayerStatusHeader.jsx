import React from 'react';
import { ArrowLeft, ArrowRight, Award, BookOpen, Lock, SkipBack } from 'lucide-react';

export function PlayerStatusHeader({
  isExamFocusActive,
  triggerProctorToast,
  setActivePage,
  activeSecIdx,
  courseContent,
  activeCourse,
  activeLesson,
  authorName,
  currentProgressPercent,
  completedCount,
  allLessons,
  completedLessonIds,
  isCourseFullyCompleted,
  handleLessonSwitch,
  loadEarnedCertificate,
  setShowCompletionCelebration,
  handleCompleteCurrentLesson,
}) {
  const activeLessonIdx = allLessons.findIndex(l => l.id === activeLesson?.id);

  return (
    <section className="w-full bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-3 sm:p-4 mb-4 sm:mb-6 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 sm:gap-4">
      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (isExamFocusActive) {
                  triggerProctorToast('🔒 გამოცდის მიმდინარეობისას კაბინეტში დაბრუნება დაბლოკილია დასრულებამდე');
                  return;
                }
                setActivePage('dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold transition-colors shrink-0 ${
                isExamFocusActive
                  ? 'text-[#777587] cursor-not-allowed opacity-60'
                  : 'text-[#5218E5] hover:text-[#6C2BFF] cursor-pointer'
              }`}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">კაბინეტი</span>
              <span className="hidden sm:inline">პირად კაბინეტში დაბრუნება</span>
            </button>
            <span className="text-[#C7C4D8] text-xs">•</span>
            <span className="bg-[#E2D9FF] text-[#5218E5] text-[10px] sm:text-[11px] px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap">
              სექცია {activeSecIdx + 1} • ლექცია {(courseContent?.sections?.[activeSecIdx]?.lessons?.findIndex(l => l.id === activeLesson?.id) ?? 0) + 1}
            </span>
          </div>

          <button
            type="button"
            onClick={() => document.getElementById('course-syllabus')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3F0FF] text-[#5218E5] text-[11px] font-semibold border border-[#E2E8F0] cursor-pointer shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>სილაბუსი</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <p className="text-sm sm:text-base font-bold text-[#0B0719] truncate">
            {courseContent?.title || activeCourse?.title}
          </p>
          {authorName && (
            <span className="hidden sm:inline text-xs text-[#464555] truncate">
              • ლექტორი: {authorName}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-4 w-full xl:w-auto xl:justify-end">
        {/* Course Overall Progress Meter */}
        <div className="flex flex-col gap-1 sm:w-52 bg-[#F3F0FF] px-3 py-2 rounded-xl border border-[#E2E8F0]/70">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[#0B0719]">პროგრესი: {currentProgressPercent}%</span>
            <span className="text-[#006C49]">{completedCount} / {allLessons.length} ლექცია</span>
          </div>
          <div className="w-full h-1.5 bg-[#DAE2FD] rounded-full overflow-hidden">
            <div
              className="bg-[#006C49] h-full rounded-full transition-all duration-500"
              style={{ width: `${currentProgressPercent}%` }}
            />
          </div>
        </div>

        {/* Action Stepper Controls */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {isExamFocusActive ? (
            <div className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold whitespace-nowrap">
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>საგამოცდო ფოკუს-რეჟიმი</span>
            </div>
          ) : (
            <>
              {activeLessonIdx > 0 && (
                <button
                  type="button"
                  onClick={() => handleLessonSwitch(allLessons[activeLessonIdx - 1])}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-xl bg-[#E2D9FF] text-[#0B0719] hover:bg-[#DAE2FD] text-xs sm:text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                >
                  <SkipBack className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>წინა</span>
                </button>
              )}

              {isCourseFullyCompleted ? (
                <>
                  {activeLessonIdx >= 0 && activeLessonIdx < allLessons.length - 1 && (
                    <button
                      type="button"
                      onClick={() => handleLessonSwitch(allLessons[activeLessonIdx + 1])}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-xl bg-[#6C2BFF] text-white hover:bg-[#5218E5] text-xs sm:text-[13px] font-semibold shadow-sm transition-all cursor-pointer whitespace-nowrap"
                    >
                      <span>შემდეგი</span>
                      <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      loadEarnedCertificate();
                      setShowCompletionCelebration(true);
                    }}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#006C49] text-white hover:bg-[#005236] text-xs sm:text-[13px] font-semibold shadow-sm transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Award className="w-4 h-4 shrink-0" />
                    <span className="sm:hidden">სერტიფიკატი</span>
                    <span className="hidden sm:inline">სერტიფიკატის ნახვა</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCompleteCurrentLesson({ autoAdvance: true, showRatingPrompt: false })}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#6C2BFF] text-white hover:bg-[#5218E5] text-xs sm:text-[13px] font-semibold shadow-sm transition-all cursor-pointer whitespace-nowrap"
                >
                  <span className="sm:hidden">{completedLessonIds.has(activeLesson?.id) ? 'შემდეგი' : 'დასრულება და შემდეგი'}</span>
                  <span className="hidden sm:inline">{completedLessonIds.has(activeLesson?.id) ? 'შემდეგი ლექცია' : 'მონიშნე და შემდეგი'}</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default PlayerStatusHeader;
