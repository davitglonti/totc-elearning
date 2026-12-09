import React, { useState, useEffect } from 'react';
import { 
  HelpCircle, Clock, BookOpen, Award, Timer, ShieldCheck, 
  ShieldAlert, Lock, Play, EyeOff, AlertTriangle, Minimize2, 
  Maximize2, Check, X, AlertCircle, ArrowLeft, ArrowRight, RefreshCw, Sparkles, Bot 
} from 'lucide-react';
import { api } from '../../services/api';

export function ExamEnvironmentView({
  quizData,
  cooldownRemainingSeconds,
  formatCooldownTime,
  quizResult,
  activeLesson,
  allLessons,
  handleLessonSwitch,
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
  courseContent,
  loadEarnedCertificate,
  setShowCompletionCelebration,
  controlledQuestionIdx = null,
  setControlledQuestionIdx = null,
}) {
  const [aiExplanation, setAiExplanation] = useState('');
  const [loadingAiExplain, setLoadingAiExplain] = useState(false);
  const [aiExplainError, setAiExplainError] = useState('');
  const [localQuestionIdx, setLocalQuestionIdx] = useState(0);
  const currentQuestionIdx = controlledQuestionIdx !== null ? controlledQuestionIdx : localQuestionIdx;
  const setCurrentQuestionIdx = setControlledQuestionIdx || setLocalQuestionIdx;

  useEffect(() => {
    setAiExplanation('');
    setAiExplainError('');
  }, [quizResult, activeLesson?.id]);

  useEffect(() => {
    if (!isExamStarted && setControlledQuestionIdx === null) {
      setLocalQuestionIdx(0);
    }
  }, [activeLesson?.id, quizData?.id, isExamStarted, setControlledQuestionIdx]);

  const wrongFeedbacks = (quizResult?.questionFeedbacks || []).filter(f => !f.isCorrect);

  const handleExplainMistakes = async () => {
    if (wrongFeedbacks.length === 0 || loadingAiExplain) return;
    setLoadingAiExplain(true);
    setAiExplainError('');
    try {
      const mistakes = wrongFeedbacks.map(fb => {
        const q = (quizData?.questions || []).find(item => item.id === fb.questionId);
        const userOpt = q?.options?.find(o => o.id === selectedAnswers?.[q?.id]);
        const correctOpt = q?.options?.find(o => o.id === fb.correctOptionId);
        return {
          questionText: q?.questionText || 'კითხვა',
          userAnswer: userOpt?.optionText || 'არჩეული პასუხი',
          correctAnswer: correctOpt?.optionText || 'სწორი პასუხი',
        };
      });

      const res = await api.ai.explainQuiz(
        courseContent?.courseId || courseContent?.id || null,
        activeLesson?.id || null,
        mistakes
      );
      setAiExplanation(res.reply);
    } catch (err) {
      setAiExplainError(err.message || 'AI ახსნის მიღება ვერ მოხერხდა.');
    } finally {
      setLoadingAiExplain(false);
    }
  };
  if (!quizData || !quizData.questions || quizData.questions.length === 0) {
    return (
      <div className="p-8 text-center bg-[#F3F0FF] rounded-2xl border border-[#E2E8F0] space-y-2">
        <HelpCircle className="w-8 h-8 text-[#777587] mx-auto" />
        <h4 className="font-bold text-sm text-[#0B0719]">ამ ლექციაზე ქვიზი არ არის</h4>
        <p className="text-xs text-[#464555]">
          ლექტორს ამ ლექციისთვის ქვიზი ჯერ არ დაუმატებია.
        </p>
      </div>
    );
  }

  if (cooldownRemainingSeconds > 0 && !quizResult?.passed) {
    /* VIEW 1: COOLDOWN LOCKOUT SCREEN (1-Hour Retake Delay) */
    return (
      <div className="p-6 md:p-9 bg-white rounded-3xl border border-amber-300 shadow-sm text-center space-y-6 relative overflow-hidden animate-in fade-in zoom-in-95 duration-300">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-96 bg-amber-400/10 rounded-full blur-3xl pointer-events-none" />

        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold tracking-wide">
          <Clock className="w-4 h-4 animate-spin" style={{ animationDuration: '8s' }} />
          <span>⏳ საგამოცდო პაუზა (Cool-down Period)</span>
        </div>

        <div className="space-y-2 max-w-xl mx-auto">
          <h3 className="text-2xl md:text-3xl font-black text-[#0B0719] tracking-tight">
            შემდეგი ცდა დროებით შეზღუდულია
          </h3>
          <p className="text-xs md:text-sm text-[#464555] leading-relaxed">
            {quizResult
              ? `თქვენი ბოლო შედეგია ${quizResult.scorePercentage}% (გამსვლელი ბარიერი: ${quizData.passingScorePercentage || 70}%). საგამოცდო რეგულაციით, წარუმატებელი ცდის ან დისკვალიფიკაციის შემდეგ დაწესებულია 1-საათიანი მოსამზადებელი პაუზა.`
              : 'საგამოცდო წესების დარღვევის ან წარუმატებელი ცდის გამო, შემდეგი მცდელობა ხელმისაწვდომი იქნება ქვემოთ მითითებული დროის ამოწურვის შემდეგ.'}
          </p>
        </div>

        {/* Live Countdown Display Widget */}
        <div className="p-6 md:p-8 bg-[#F8F7FC] rounded-2xl border border-amber-200 max-w-md mx-auto shadow-inner space-y-2">
          <p className="text-[11px] font-bold tracking-widest uppercase text-amber-700">
            ⏱️ დარჩენილი დრო შემდეგ ცდამდე
          </p>
          <div className="text-4xl md:text-5xl font-mono font-black text-amber-700 tracking-wider">
            {formatCooldownTime(cooldownRemainingSeconds)}
          </div>
          <p className="text-[11px] text-[#464555]">
            დროის ამოწურვის შემდეგ ავტომატურად გაიხსნება გამოცდის ხელახალი ცდა
          </p>
        </div>

        {/* Advice Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg mx-auto text-left">
          <div className="p-3.5 bg-[#F3F0FF] rounded-xl border border-[#E2E8F0] space-y-1">
            <p className="text-xs font-bold text-[#0B0719] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-totc-teal" />
              <span>გადახედეთ მასალებს</span>
            </p>
            <p className="text-[11px] text-[#464555]">
              გამოიყენეთ ეს დრო ვიდეო ლექციებისა და რესურსების გასამეორებლად.
            </p>
          </div>
          <div className="p-3.5 bg-[#F3F0FF] rounded-xl border border-[#E2E8F0] space-y-1">
            <p className="text-xs font-bold text-[#0B0719] flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-emerald-400" />
              <span>მოდულის გახსნა</span>
            </p>
            <p className="text-[11px] text-[#464555]">
              მინიმუმ {quizData.passingScorePercentage || 70}%-ის დაგროვება ხსნის შემდეგ მოდულს.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          {allLessons.findIndex(l => l.id === activeLesson?.id) > 0 ? (
            <button
              onClick={() => {
                const idx = allLessons.findIndex(l => l.id === activeLesson?.id);
                handleLessonSwitch(allLessons[idx - 1]);
              }}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
            >
              <BookOpen className="w-4 h-4" />
              <span>📖 წინა მასალების გადამეორება</span>
            </button>
          ) : (
            <button
              onClick={() => setActiveTab('overview')}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
            >
              <BookOpen className="w-4 h-4" />
              <span>📖 მასალების გადამეორება (Overview)</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!isExamStarted && (!quizResult || !quizResult.passed)) {
    /* VIEW 2: PRE-EXAM BRIEFING & START SCREEN */
    return (
      <div className="p-6 md:p-8 bg-white rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6 animate-in fade-in duration-300">
        {/* Briefing Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-totc-teal/15 text-totc-teal border border-totc-teal/30 text-xs font-bold mb-1">
              <Award className="w-3.5 h-3.5" />
              <span>ოფიციალური შემაჯამებელი ტესტირება</span>
            </div>
            <h3 className="text-xl md:text-2xl font-black text-[#0B0719]">
              {quizData?.title || `ცოდნის შემოწმება: ${activeLesson?.title || 'ლექციის ტესტი'}`}
            </h3>
            <p className="text-xs md:text-sm text-[#464555] max-w-2xl leading-relaxed">
              {quizData?.description || 'შეაფასეთ თქვენი ცოდნა და მიიღეთ შემდეგ მოდულზე გადასვლის უფლება.'}
            </p>
          </div>

          <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
            <span className="text-[11px] text-[#464555] font-medium">საგამოცდო ბარიერი:</span>
            <span className="px-3.5 py-1.5 rounded-xl bg-totc-teal/15 text-totc-teal border border-totc-teal/30 text-xs font-black">
              გამსვლელი: {quizData.passingScorePercentage || 70}%
            </span>
          </div>
        </div>

        {/* Examination Key Metrics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          <div className="p-3.5 sm:p-4 bg-[#F3F0FF] rounded-2xl border border-[#E2E8F0]/70 space-y-1 min-w-0">
            <span className="text-[11px] text-[#464555] uppercase font-semibold flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-totc-cyan shrink-0" />
              <span className="truncate">კითხვები</span>
            </span>
            <p className="text-sm sm:text-base lg:text-lg font-black text-[#0B0719] leading-tight">
              {quizData.questions.length} შეკითხვა
            </p>
            <p className="text-[10px] text-[#464555]">არჩევითი პასუხებით</p>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#F3F0FF] rounded-2xl border border-[#E2E8F0]/70 space-y-1 min-w-0">
            <span className="text-[11px] text-[#464555] uppercase font-semibold flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="truncate">საგამოცდო დრო</span>
            </span>
            <p className="text-sm sm:text-base lg:text-lg font-black text-[#0B0719] leading-tight">
              {activeLesson?.durationMinutes || 20} წუთი
            </p>
            <p className="text-[10px] text-[#464555]">ათვლა დაიწყება სტარტზე</p>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#F3F0FF] rounded-2xl border border-[#E2E8F0]/70 space-y-1 min-w-0">
            <span className="text-[11px] text-[#464555] uppercase font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#006C49] shrink-0" />
              <span className="truncate">მონიტორინგი</span>
            </span>
            <p className="text-sm sm:text-base lg:text-lg font-black text-[#006C49] leading-tight break-words">
              პროქტორინგი
            </p>
            <p className="text-[10px] text-[#464555]">3 დარღვევის ლიმიტი</p>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#F3F0FF] rounded-2xl border border-[#E2E8F0]/70 space-y-1 min-w-0">
            <span className="text-[11px] text-[#464555] uppercase font-semibold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#6C2BFF] shrink-0" />
              <span className="truncate">მოდულის გახსნა</span>
            </span>
            <p className="text-sm sm:text-base lg:text-lg font-black text-[#5218E5] leading-tight break-words">
              ავტომატური
            </p>
            <p className="text-[10px] text-[#464555]">70%-ზე მეტისას</p>
          </div>
        </div>

        {/* Rules and Security Regulations Box */}
        <div className="p-5 bg-[#F8F7FC] rounded-2xl border border-slate-800 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-totc-cyan flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-totc-cyan" />
            <span>საგამოცდო წესები და უსაფრთხოების რეგულაციები:</span>
          </h4>
          <ul className="text-xs text-[#464555] space-y-2.5 pl-1">
            <li className="flex items-start gap-2">
              <span className="text-totc-teal font-bold shrink-0">1.</span>
              <span><strong>ჩანართის დატოვება აკრძალულია:</strong> გამოცდის მსვლელობისას სხვა ჩანართზე გადასვლა, ფანჯრის მინიმიზაცია ან სხვა პროგრამაზე გადართვა ფიქსირდება როგორც დარღვევა (მაქსიმუმ 3 გაფრთხილება დისკვალიფიკაციამდე).</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-totc-teal font-bold shrink-0">2.</span>
              <span><strong>კოპირებისა და კონტექსტური მენიუს ბლოკირება:</strong> ტექსტის მონიშვნა, კოპირება (Ctrl+C), ჩასმა (Ctrl+V) და დეველოპერის პანელი (F12) ავტომატურად დაბლოკილია.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-totc-teal font-bold shrink-0">3.</span>
              <span><strong>1-საათიანი ლიმიტი წარუმატებლობის შემთხვევაში:</strong> თუ ვერ გადალახავთ {quizData.passingScorePercentage || 70}%-იან ბარიერს, შემდეგი ცდა ხელმისაწვდომი იქნება ზუსტად 1 საათის შემდეგ.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-totc-teal font-bold shrink-0">4.</span>
              <span><strong>დროის ათვლა:</strong> ტაიმერი დაიწყებს ათვლას მხოლოდ მას შემდეგ, რაც დააჭერთ ღილაკს <strong>„გამოცდის დაწყება“</strong>.</span>
            </li>
          </ul>
        </div>

        {/* Start Button Area */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-[#464555]">
            დარწმუნდით, რომ გაქვთ მყარი ინტერნეტ კავშირი და მზად ხართ საგამოცდო პროცესისთვის.
          </div>

          <button
            onClick={handleStartExam}
            className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-totc-teal to-emerald-500 hover:from-totc-teal-dark hover:to-emerald-600 text-[#0B0719] font-black text-sm shadow-xl shadow-totc-teal/25 hover:shadow-totc-teal/40 transition-all flex items-center justify-center gap-2.5 transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>🚀 გამოცდის დაწყება (Start Examination)</span>
          </button>
        </div>
      </div>
    );
  }

  /* VIEW 3 & 4: ACTIVE EXAM OR PASSED RESULT SCREEN */
  return (
    <div className="space-y-6">
      {/* PROCTORING INTEGRITY HEADER BAR */}
      <div className="p-4 bg-white rounded-2xl border border-[#E2E8F0] space-y-3 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Live Proctor Shield & Strikes Badge */}
          <div className="flex items-center gap-2.5">
            <div className={`px-3 py-1.5 rounded-xl flex items-center gap-2 text-xs font-bold border transition-colors ${
              examStrikes === 0
                ? 'bg-emerald-500/15 text-[#006C49] border-emerald-500/30'
                : examStrikes === 1
                ? 'bg-amber-500/15 text-amber-700 border-amber-500/30'
                : examStrikes === 2
                ? 'bg-orange-500/15 text-orange-300 border-orange-500/30'
                : 'bg-red-500/20 text-red-300 border-red-500/40'
            }`}>
              {examStrikes === 0 ? (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-400 animate-pulse" />
              )}
              <span>
                {examStrikes === 0
                  ? '🛡️ საგამოცდო კონტროლი: აქტიური (დარღვევები: 0/3)'
                  : examStrikes === 1
                  ? '⚠️ გაფრთხილება: 1 / 3'
                  : examStrikes === 2
                  ? '🚨 კრიტიკული გაფრთხილება: 2 / 3'
                  : '❌ დისკვალიფიცირებული (3/3)'}
              </span>
            </div>

            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#464555] bg-[#F3F0FF] px-2.5 py-1 rounded-lg border border-[#E2E8F0]">
              <EyeOff className="w-3.5 h-3.5 text-[#464555]" />
              <span>ჩანართის დატოვება და გადაწერა აკრძალულია</span>
            </span>
          </div>

          {/* Live Countdown Timer & Fullscreen */}
          <div className="flex items-center gap-2.5">
            <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 font-mono text-xs font-bold ${
              examTimerSeconds <= 120
                ? 'bg-red-500/20 text-red-300 border-red-500/40 animate-pulse'
                : 'bg-[#ECE6FF] text-[#0B0719] border-[#E2E8F0]'
            }`}>
              <Timer className="w-4 h-4 text-totc-teal" />
              <span>⏱️ {formatExamTime(examTimerSeconds)}</span>
            </div>

            <button
              onClick={toggleFullscreenExam}
              className="px-3 py-1.5 rounded-xl bg-[#ECE6FF] hover:bg-[#DCE2FF] border border-[#E2E8F0] text-[#0B0719] text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer"
              title="სრულ ეკრანზე გაშლა"
            >
              {isFullscreenExam ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isFullscreenExam ? 'ფანჯარა' : 'სრული ეკრანი'}</span>
            </button>
          </div>
        </div>

        {/* Proctoring Alert Toast */}
        {proctorToast && (
          <div className="p-2.5 bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-semibold rounded-xl flex items-center gap-2 animate-in fade-in">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{proctorToast}</span>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
        <div>
          <h3 className="font-bold text-lg text-[#0B0719]">
            {quizData?.title || `ცოდნის შემოწმება: ${activeLesson?.title || 'ლექციის ტესტი'}`}
          </h3>
          <p className="text-xs text-[#464555]">
            {quizData?.description || 'უპასუხეთ ქვემოთ მოცემულ შეკითხვებს მასალის ასათვისებლად.'}
          </p>
        </div>

        {quizData && (
          <div className="px-3 py-1 rounded-full bg-totc-teal/15 text-totc-teal text-xs font-bold shrink-0">
            გამსვლელი: {quizData.passingScorePercentage || 70}%
          </div>
        )}
      </div>

      {/* Step-by-Step Single Question View with Anti-Copy & Anti-Selection Protection */}
      {(() => {
        const questions = quizData?.questions || [];
        const totalQuestions = questions.length;
        const safeIdx = Math.min(Math.max(0, currentQuestionIdx), Math.max(0, totalQuestions - 1));
        const q = questions[safeIdx];
        const answeredCount = questions.filter((item) => selectedAnswers?.[item.id] !== undefined).length;
        const progressPct = totalQuestions > 0 ? Math.round(((safeIdx + 1) / totalQuestions) * 100) : 0;

        if (!q) return null;

        const selectedOptId = selectedAnswers[q.id];
        const feedback = quizResult?.questionFeedbacks?.find(f => f.questionId === q.id);

        return (
          <div
            className="space-y-4 select-none"
            style={{ userSelect: 'none', WebkitUserSelect: 'none', MozUserSelect: 'none' }}
            onContextMenu={(e) => {
              e.preventDefault();
              triggerProctorToast('🚫 მარჯვენა ღილაკის კონტექსტური მენიუ დაბლოკილია საგამოცდო რეჟიმში');
            }}
            onCopy={(e) => {
              e.preventDefault();
              triggerProctorToast('🚫 ტექსტის კოპირება დაბლოკილია საგამოცდო რეჟიმში');
            }}
            onCut={(e) => {
              e.preventDefault();
              triggerProctorToast('🚫 ამოჭრა დაბლოკილია');
            }}
            onPaste={(e) => {
              e.preventDefault();
              triggerProctorToast('🚫 ჩასმა დაბლოკილია');
            }}
          >
            {/* Progress & Question Number Pills */}
            <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F3F0FF] border border-[#E2E8F0] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span className="text-[#5218E5]">
                  კითხვა {safeIdx + 1} / {totalQuestions}
                </span>
                <span className="text-[#464555]">
                  პასუხგაცემულია: <strong className="text-[#0B0719]">{answeredCount}</strong> / {totalQuestions}
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#6C2BFF] rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                {questions.map((item, idx) => {
                  const isCurrent = idx === safeIdx;
                  const isAnswered = selectedAnswers?.[item.id] !== undefined;
                  const itemFeedback = quizResult?.questionFeedbacks?.find(f => f.questionId === item.id);
                  let pillClass = 'bg-white border-[#E2E8F0] text-[#464555] hover:border-[#6C2BFF]/40';
                  if (itemFeedback) {
                    pillClass = itemFeedback.isCorrect
                      ? (isCurrent ? 'bg-[#006C49] border-[#006C49] text-white' : 'bg-[#ECFDF5] border-[#006C49]/40 text-[#006C49]')
                      : (isCurrent ? 'bg-red-600 border-red-600 text-white' : 'bg-red-50 border-red-300 text-[#93000A]');
                  } else if (isCurrent) {
                    pillClass = 'bg-[#6C2BFF] border-[#6C2BFF] text-white shadow-xs';
                  } else if (isAnswered) {
                    pillClass = 'bg-[#ECFDF5] border-[#006C49]/35 text-[#006C49]';
                  }
                  return (
                    <button
                      key={item.id || idx}
                      type="button"
                      onClick={() => setCurrentQuestionIdx(idx)}
                      className={`w-8 h-8 rounded-lg border text-xs font-bold shrink-0 flex items-center justify-center transition-all cursor-pointer ${pillClass}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Single Focused Question Card */}
            <div
              key={q.id || safeIdx}
              className={`p-4 sm:p-6 rounded-2xl border transition-all animate-in fade-in duration-150 ${
                feedback
                  ? feedback.isCorrect
                    ? 'bg-emerald-50 border-emerald-400'
                    : 'bg-red-50 border-red-400'
                  : 'bg-[#F3F0FF] border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-start gap-3 mb-4">
                <span className="w-7 h-7 rounded-full bg-[#EEF2FF] border border-[#6C2BFF]/25 text-[#6C2BFF] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {safeIdx + 1}
                </span>
                <h4 className="font-bold text-sm sm:text-base text-[#0B0719] leading-snug">
                  {q.questionText}
                </h4>
              </div>

              {/* Options */}
              <div className="space-y-2.5 sm:pl-10">
                {q.options?.map((opt) => {
                  const isSelected = selectedOptId === opt.id;
                  const isCorrectAnswer = feedback && feedback.correctOptionId === opt.id;
                  const isSelectedWrong = feedback && isSelected && !feedback.isCorrect;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={quizResult !== null || examTerminated}
                      onClick={() => handleSelectOption(q.id, opt.id)}
                      className={`w-full text-left p-3.5 rounded-xl border text-xs sm:text-[13px] font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        isCorrectAnswer
                          ? 'bg-[#ECFDF5] border-[#006C49] text-[#006C49] font-bold'
                          : isSelectedWrong
                          ? 'bg-red-50 border-red-500 text-[#93000A] font-bold'
                          : isSelected
                          ? 'bg-[#6C2BFF] border-[#6C2BFF] text-white shadow-sm font-semibold'
                          : 'bg-white border-[#E2E8F0] text-[#0B0719] hover:bg-[#ECE6FF] hover:border-[#6C2BFF]/40'
                      }`}
                    >
                      <span>{opt.optionText}</span>
                      {isCorrectAnswer && <Check className="w-4 h-4 text-[#006C49] shrink-0" />}
                      {isSelectedWrong && <X className="w-4 h-4 text-red-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Explanation Feedback */}
              {feedback && feedback.explanation && (
                <div className={`mt-4 p-3 rounded-xl text-xs flex items-start gap-2 ${
                  feedback.isCorrect
                    ? 'bg-emerald-500/10 text-[#006C49] border border-emerald-500/20'
                    : 'bg-red-50 text-[#93000A] border border-red-300'
                }`}>
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span><strong>ახსნა-განმარტება:</strong> {feedback.explanation}</span>
                </div>
              )}
            </div>

            {/* Step Navigation Controls */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setCurrentQuestionIdx(Math.max(0, safeIdx - 1))}
                disabled={safeIdx === 0}
                className="px-4 py-2.5 rounded-full bg-white hover:bg-[#F3F0FF] border border-[#E2E8F0] text-xs font-bold text-[#0B0719] inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>წინა</span>
              </button>

              {safeIdx < totalQuestions - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentQuestionIdx(Math.min(totalQuestions - 1, safeIdx + 1))}
                  className="px-5 py-2.5 rounded-full bg-[#6C2BFF] hover:bg-[#5218E5] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
                >
                  <span>შემდეგი</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-[#464555]">
                  ბოლო კითხვა ({totalQuestions}/{totalQuestions})
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* Quiz Action / Result Summary */}
      <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#E2E8F0]">
        {quizResult ? (
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 shadow-md ${
              quizResult.passed ? 'bg-emerald-500 text-[#0B0719] shadow-emerald-500/20' : 'bg-red-500 text-[#0B0719] shadow-red-500/20'
            }`}>
              {quizResult.scorePercentage}%
            </div>
            <div>
              <p className={`font-bold text-sm ${quizResult.passed ? 'text-emerald-400' : 'text-red-400'}`}>
                {quizResult.passed ? 'ტესტი წარმატებით ჩაბარებულია! 🎉' : 'ტესტი ვერ ჩაბარდა'}
              </p>
              <p className="text-xs text-[#464555]">
                {quizResult.passed
                  ? `🎉 შესანიშნავი შედეგია! თქვენ წარმატებით ჩააბარეთ ტესტი ${quizResult.scorePercentage}% ქულით და ლექცია დასრულებულია.`
                  : (quizResult.feedbackMessage || `თქვენი შედეგია ${quizResult.scorePercentage}%. გამსვლელი ბარიერია ${quizData?.passingScorePercentage || 70}%. გაიმეორეთ მასალა და სცადეთ ხელახლა!`)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#464555]">
            შეავსეთ ყველა შეკითხვა და დააჭირეთ პასუხების შემოწმებას.
          </p>
        )}

        <div className="flex items-center gap-3">
          {quizResult ? (
            quizResult.passed ? (
              (() => {
                const allLessonsList = courseContent?.sections?.flatMap(s => s.lessons) || [];
                const currentIdx = allLessonsList.findIndex(l => l.id === activeLesson?.id);
                const nextLessonObj = currentIdx >= 0 && currentIdx < allLessonsList.length - 1 ? allLessonsList[currentIdx + 1] : null;

                if (nextLessonObj) {
                  return (
                    <button
                      onClick={() => handleLessonSwitch(nextLessonObj)}
                      className="px-6 py-3 rounded-full text-xs font-bold bg-totc-teal hover:bg-totc-teal-dark text-white transition-all shadow-lg shadow-teal-500/20 flex items-center gap-2 group cursor-pointer active:scale-98"
                    >
                      <span>შემდეგ ლექციაზე გადასვლა</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  );
                } else {
                  return (
                    <button
                      onClick={() => {
                        if (loadEarnedCertificate) loadEarnedCertificate();
                        if (setShowCompletionCelebration) setShowCompletionCelebration(true);
                      }}
                      className="px-6 py-3 rounded-full text-xs font-extrabold bg-gradient-to-r from-amber-400 via-amber-500 to-emerald-500 hover:brightness-110 text-[#0B0719] transition-all shadow-xl shadow-amber-500/20 flex items-center gap-2 cursor-pointer active:scale-95 animate-pulse"
                    >
                      <Award className="w-4 h-4 text-[#0B0719]" />
                      <span>გილოცავთ! სერტიფიკატის მიღება 🎉</span>
                    </button>
                  );
                }
              })()
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {wrongFeedbacks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExplainMistakes}
                    disabled={loadingAiExplain}
                    className="px-4 py-2.5 rounded-full text-xs font-bold bg-[#6C2BFF] hover:bg-[#5218E5] text-white transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>{loadingAiExplain ? 'AI აანალიზებს...' : 'AI-ით შეცდომების ახსნა'}</span>
                  </button>
                )}
                <button
                  onClick={handleRetakeQuiz}
                  className="px-5 py-2.5 rounded-full text-xs font-bold bg-[#ECE6FF] hover:bg-[#DCE2FF] text-[#0B0719] border border-[#E2E8F0] transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>ხელახლა ცდა</span>
                </button>
              </div>
            )
          ) : (
            <button
              onClick={handleSubmitQuiz}
              disabled={isSubmittingQuiz || Object.keys(selectedAnswers).length < (quizData?.questions?.length || 1) || examTerminated}
              className={`px-8 py-3 rounded-full font-bold text-xs shadow-sm transition-all flex items-center gap-2 ${
                Object.keys(selectedAnswers).length >= (quizData?.questions?.length || 1) && !examTerminated
                  ? 'bg-[#6C2BFF] text-white hover:bg-[#5218E5] cursor-pointer'
                  : 'bg-[#E2E8F0] text-[#64748B] cursor-not-allowed'
              }`}
            >
              {isSubmittingQuiz ? 'მოწმდება...' : 'პასუხების შემოწმება'}
            </button>
          )}
        </div>
      </div>

      {aiExplainError && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-[#93000A] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{aiExplainError}</span>
        </div>
      )}

      {aiExplanation && (
        <div className="p-5 rounded-2xl bg-[#EEF2FF] border border-[#6C2BFF]/30 space-y-2 animate-in fade-in duration-200">
          <div className="flex items-center gap-2 text-xs font-bold text-[#6C2BFF]">
            <Bot className="w-4 h-4" />
            <span>AI შეცდომების ანალიზი და ახსნა</span>
          </div>
          <p className="text-xs text-[#0B0719] leading-relaxed whitespace-pre-wrap">{aiExplanation}</p>
        </div>
      )}
    </div>
  );
}
export default ExamEnvironmentView;
