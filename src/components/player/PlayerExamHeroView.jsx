import React from 'react';
import {
  ArrowLeft, ArrowRight, Award, CheckCircle, HelpCircle, ShieldCheck, Sparkles, Timer, Clock
} from 'lucide-react';
import { ExamEnvironmentView } from './ExamEnvironmentView';
import { LessonRatingWidget } from './LessonRatingWidget';

export function PlayerExamHeroView({
  courseContent,
  activeSecIdx,
  activeLesson,
  quizData,
  quizResult,
  completedLessonIds,
  cooldownRemainingSeconds,
  formatCooldownTime,
  allLessons,
  handleLessonSwitch,
  moduleUnlockNotice,
  setModuleUnlockNotice,
  successNotice,
  setActiveTab,
  isExamStarted,
  handleStartExam,
  examStrikes,
  examTimerSeconds,
  formatExamTime,
  isFullscreenExam,
  toggleFullscreenExam,
  proctorToast,
  triggerProctorToast,
  selectedAnswers,
  handleSelectOption,
  examTerminated,
  handleSubmitQuiz,
  isSubmittingQuiz,
  handleRetakeQuiz,
  examQuestionIdx,
  handleExamQuestionIdxChange,
  loadEarnedCertificate,
  setShowCompletionCelebration,
  hasRatedActiveLesson,
  activeLessonLiveRating,
  ratingSseStatus,
}) {
  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Exam Hero Banner */}
      <div className="bg-slate-900/90 rounded-3xl p-6 md:p-8 border border-slate-700/80 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-totc-teal/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3 py-1 rounded-full bg-totc-teal/15 text-totc-teal border border-totc-teal/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                <span>🎓 ფინალური გამოცდა (Final Examination)</span>
              </span>
              <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-xs font-medium">
                {courseContent?.sections?.[activeSecIdx]?.title || 'საგამოცდო მოდული'}
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>AI პროქტორინგი ჩართულია</span>
              </span>
            </div>

            <div>
              <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
                {activeLesson?.title || 'საგამოცდო ტესტირება'}
              </h1>
              <p className="text-xs md:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
                {quizData?.description || 'გაიარეთ ოფიციალური შემაჯამებელი ტესტირება. მინიმუმ 70%-იანი ბარიერის დაძლევა ხსნის შემდეგ მოდულს და უზრუნველყოფს სერტიფიკატის მიღებას.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-300">
              <span className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700/80">
                <Timer className="w-3.5 h-3.5 text-amber-400" />
                <span>ხანგრძლივობა: <strong>{activeLesson?.durationMinutes || 20} წუთი</strong></span>
              </span>
              <span className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700/80">
                <HelpCircle className="w-3.5 h-3.5 text-totc-cyan" />
                <span>შეკითხვები: <strong>{quizData?.questions?.length || 3}</strong></span>
              </span>
              <span className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700/80">
                <Award className="w-3.5 h-3.5 text-emerald-400" />
                <span>ბარიერი: <strong className="text-totc-teal">{quizData?.passingScorePercentage || 70}%</strong></span>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
            {quizResult?.passed || completedLessonIds.has(activeLesson?.id) ? (
              <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-2 shadow-lg">
                <CheckCircle className="w-4 h-4 text-emerald-400" />
                <span>ჩაბარებულია ({quizResult?.scorePercentage || 100}%)</span>
              </div>
            ) : cooldownRemainingSeconds > 0 ? (
              <div className="px-4 py-2.5 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-2 shadow-lg">
                <Clock className="w-4 h-4 text-amber-400" />
                <span>საგამოცდო პაუზა</span>
              </div>
            ) : (
              <div className="px-4 py-2.5 rounded-2xl bg-totc-teal/20 text-totc-teal border border-totc-teal/40 text-xs font-bold flex items-center gap-2 shadow-lg">
                <Sparkles className="w-4 h-4 text-totc-teal" />
                <span>მზადაა ჩასაბარებლად</span>
              </div>
            )}

            {allLessons.findIndex(l => l.id === activeLesson?.id) > 0 && (
              <button
                onClick={() => {
                  const idx = allLessons.findIndex(l => l.id === activeLesson?.id);
                  handleLessonSwitch(allLessons[idx - 1]);
                }}
                className="text-xs text-slate-400 hover:text-white transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>წინა ლექციაზე დაბრუნება</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {moduleUnlockNotice && (
        <div className="p-5 bg-gradient-to-r from-emerald-950/60 via-teal-950/40 to-slate-900 border border-emerald-500/50 rounded-2xl shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-in zoom-in-95">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0 shadow">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-white flex items-center gap-2">
                <span>🎉 გილოცავთ! თქვენ წარმატებით ჩააბარეთ მოდულის ფინალური გამოცდა ({moduleUnlockNotice.score}%)</span>
              </h4>
              <p className="text-xs text-emerald-300/90 mt-0.5">
                {moduleUnlockNotice.currentModuleTitle} დასრულებულია. შემდეგი მოდული (<strong>{moduleUnlockNotice.nextModuleTitle}</strong>) განბლოკილია!
              </p>
            </div>
          </div>
          {moduleUnlockNotice.nextLesson && (
            <button
              onClick={() => {
                handleLessonSwitch(moduleUnlockNotice.nextLesson);
                setModuleUnlockNotice(null);
              }}
              className="px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md transition-all shrink-0 flex items-center gap-2"
            >
              <span>გადადით შემდეგ მოდულზე</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {successNotice && (
        <div className="p-3.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold rounded-xl flex items-center gap-2 animate-in fade-in">
          <Sparkles className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{successNotice}</span>
        </div>
      )}

      <ExamEnvironmentView
        quizData={quizData}
        cooldownRemainingSeconds={cooldownRemainingSeconds}
        formatCooldownTime={formatCooldownTime}
        quizResult={quizResult}
        activeLesson={activeLesson}
        allLessons={allLessons}
        handleLessonSwitch={handleLessonSwitch}
        setActiveTab={setActiveTab}
        isExamStarted={isExamStarted}
        handleStartExam={handleStartExam}
        examStrikes={examStrikes}
        examTimerSeconds={examTimerSeconds}
        formatExamTime={formatExamTime}
        isFullscreenExam={isFullscreenExam}
        toggleFullscreenExam={toggleFullscreenExam}
        proctorToast={proctorToast}
        triggerProctorToast={triggerProctorToast}
        selectedAnswers={selectedAnswers}
        handleSelectOption={handleSelectOption}
        examTerminated={examTerminated}
        handleSubmitQuiz={handleSubmitQuiz}
        isSubmittingQuiz={isSubmittingQuiz}
        handleRetakeQuiz={handleRetakeQuiz}
        courseContent={courseContent}
        controlledQuestionIdx={examQuestionIdx}
        setControlledQuestionIdx={handleExamQuestionIdxChange}
        loadEarnedCertificate={loadEarnedCertificate}
        setShowCompletionCelebration={setShowCompletionCelebration}
      />

      {activeLesson && completedLessonIds.has(activeLesson.id) && !hasRatedActiveLesson && (
        <LessonRatingWidget
          lesson={activeLesson}
          liveRating={activeLessonLiveRating}
          isCompleted={true}
          variant="card"
          sseStatus={ratingSseStatus}
        />
      )}
    </div>
  );
}

export default PlayerExamHeroView;
