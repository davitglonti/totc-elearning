import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles, RotateCw, Play, Flame, CheckCircle2, Lock, ArrowRight, Brain, Loader2
} from 'lucide-react';
import { api } from '../../services/api';

export function DailyFlashcardsWidget({ onJumpToLesson, setActivePage, onReviewedAny }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState('');

  const loadDue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.ai.getDueFlashcards(5);
      setData(res || null);
      setFlipped(false);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDue();
  }, [loadDue]);

  const cards = data?.cards || [];
  const activeCard = cards[0] || null;

  const handleReview = async (quality) => {
    if (!activeCard || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.ai.reviewFlashcard(activeCard.id, quality);
      const nextDays = res?.card?.intervalDays || 1;
      setFeedbackToast(
        quality === 'again'
          ? 'ხვალ ისევ შეგახსენებთ (1 დღეში)'
          : quality === 'hard'
            ? `შენახულია — შემდეგი გამეორება ${nextDays} დღეში`
            : `შესანიშნავია! შემდეგი გამეორება ${nextDays} დღეში`
      );
      setTimeout(() => setFeedbackToast(''), 3000);

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          cards: (prev.cards || []).slice(1),
          dueTodayCount: res?.remainingDueCount ?? Math.max(0, (prev.dueTodayCount || 1) - 1),
          reviewedTodayCount: res?.reviewedTodayCount ?? (prev.reviewedTodayCount || 0) + 1,
          streakDays: res?.streakDays ?? prev.streakDays,
        };
      });
      setFlipped(false);
      if (onReviewedAny) onReviewedAny();
    } catch {
      setFeedbackToast('შეფასების შენახვა ვერ მოხერხდა.');
      setTimeout(() => setFeedbackToast(''), 3000);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex items-center justify-center min-h-[260px]">
        <div className="flex items-center gap-2 text-xs text-[#777587] font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
          <span>იტვირთება დღის Flashcard-ები...</span>
        </div>
      </div>
    );
  }

  const reviewedToday = data?.reviewedTodayCount || 0;
  const dailyGoal = data?.dailyGoalCount || 5;
  const progressPct = Math.min(100, Math.round((reviewedToday / Math.max(1, dailyGoal)) * 100));
  const isTeaserOnly = Boolean(data?.isTeaserOnly);

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-xs flex flex-col justify-between gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] border border-[#4F46E5]/20 text-[#4F46E5] flex items-center justify-center shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm sm:text-base font-bold text-[#131B2E] truncate">
                დღის 5 გასამეორებელი კითხვა
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#4F46E5] text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                SM-2 AI
              </span>
            </div>
            <p className="text-[11px] text-[#777587]">
              ინტერვალური გამეორება ქვიზის შეცდომებიდან და ლექციებიდან
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>{data?.streakDays || 0} დღე</span>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#F2F3FF] text-[#3525CD] text-[11px] font-bold">
            {reviewedToday} / {dailyGoal}
          </span>
        </div>
      </div>

      {/* Daily Progress Bar */}
      <div className="w-full h-1.5 bg-[#E2E7FF] rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#4F46E5] to-[#00CBB8] rounded-full transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {feedbackToast && (
        <div className="px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#10B981]/30 text-[#006C49] text-xs font-semibold animate-in fade-in">
          {feedbackToast}
        </div>
      )}

      {/* Active Flashcard OR Empty/Completed State */}
      {activeCard ? (
        <div className="flex-1 flex flex-col justify-between gap-3">
          <div className="rounded-2xl bg-[#FAF8FF] border border-[#C7C4D8]/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[#464555] text-[10px] font-bold truncate max-w-[200px]">
                {activeCard.courseTitle || activeCard.topicTag || 'კურსი'}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                activeCard.sourceType === 'QuizMistake'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-[#EEF2FF] text-[#4F46E5] border border-[#4F46E5]/20'
              }`}>
                {activeCard.sourceType === 'QuizMistake' ? 'ქვიზის შეცდომიდან' : 'ლექციიდან'}
              </span>
            </div>

            <p className="text-sm font-bold text-[#131B2E] leading-relaxed">
              {activeCard.question}
            </p>

            {flipped ? (
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5 animate-in fade-in">
                <div className="p-3 rounded-xl bg-white border border-[#10B981]/30">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#006C49] mb-1">
                    სწორი პასუხი
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-[#131B2E] leading-relaxed">
                    {activeCard.answer}
                  </p>
                  {activeCard.explanation && (
                    <p className="text-[11px] text-[#464555] mt-1.5 leading-relaxed">
                      {activeCard.explanation}
                    </p>
                  )}
                </div>

                {onJumpToLesson && activeCard.lessonId && (
                  <button
                    type="button"
                    onClick={() => onJumpToLesson(
                      activeCard.courseId,
                      activeCard.courseTitle,
                      activeCard.lessonId,
                      activeCard.timestampSeconds || 0
                    )}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#3525CD] hover:text-[#4F46E5] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      ვიდეოში ნახვა: {activeCard.lessonTitle}
                      {activeCard.timestampLabel ? ` (${activeCard.timestampLabel})` : ''}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#3525CD] font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>პასუხის ნახვა</span>
              </button>
            )}
          </div>

          {flipped && (
            <div className="grid grid-cols-3 gap-2 animate-in fade-in">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleReview('again')}
                className="py-2.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                არ მახსოვდა
                <span className="block text-[9px] font-medium text-rose-500 mt-0.5">1 დღე</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleReview('hard')}
                className="py-2.5 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                გამიჭირდა
                <span className="block text-[9px] font-medium text-amber-600 mt-0.5">2–3 დღე</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleReview('easy')}
                className="py-2.5 px-2 rounded-xl bg-[#ECFDF5] hover:bg-emerald-100 border border-[#10B981]/30 text-[#006C49] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                მარტივად
                <span className="block text-[9px] font-medium text-emerald-600 mt-0.5">3–7+ დღე</span>
              </button>
            </div>
          )}

          {isTeaserOnly && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
              <span className="text-[11px] text-[#464555] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#4F46E5]" />
                <span>საცდელი 1 ბარათი • სრული 5+ ყოველდღიური ბარათი AI Pro-ში</span>
              </span>
              {setActivePage && (
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('membership');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-[11px] font-extrabold text-[#4F46E5] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>AI Pro</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 rounded-2xl bg-[#F2F3FF]/70 border border-[#E2E8F0] p-5 text-center flex flex-col items-center justify-center gap-2.5">
          {isTeaserOnly && (data?.dueTodayCount || 0) > 0 ? (
            <>
              <div className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-[#131B2E]">
                დარჩენილია კიდევ {data.dueTodayCount} გასამეორებელი ბარათი
              </p>
              <p className="text-xs text-[#464555] max-w-xs">
                გაააქტიურე AI Pro, რომ ყოველდღიურად გაიარო ყველა პერსონალური Flashcard ინტერვალური ალგორითმით.
              </p>
              {setActivePage && (
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('membership');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="mt-1 px-4 py-2 rounded-full bg-gradient-to-r from-cyan-400 to-teal-400 text-[#131B2E] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI პაკეტის გააქტიურება</span>
                </button>
              )}
            </>
          ) : (data?.totalCardsCount || 0) > 0 ? (
            <>
              <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#006C49] flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-[#131B2E]">
                🎉 დღის გამეორება შესრულებულია!
              </p>
              <p className="text-xs text-[#464555]">
                სულ ბაზაში გაქვს {data.totalCardsCount} ბარათი — შემდეგი გამეორებები ავტომატურად გამოჩნდება გრაფიკის მიხედვით.
              </p>
            </>
          ) : (
            <>
              <div className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-[#131B2E]">
                ბარათები შეიქმნება ავტომატურად
              </p>
              <p className="text-xs text-[#464555] max-w-xs">
                გაიარე პირველი ქვიზი ან ლექციის AI ანალიზი და აქ გამოჩნდება შენზე მორგებული დღის 5 შეკითხვა.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default DailyFlashcardsWidget;
