import React, { useState, useEffect } from 'react';
import { Star, Lock, CheckCircle, Sparkles, ArrowRight, Award, MessageSquare, X } from 'lucide-react';
import { api } from '../../services/api';
import {
  dispatchLessonRatingUpdated,
  isGuidValue,
} from '../../hooks/useLessonRatingsLive';

const STAR_LABELS = {
  1: 'სუსტი',
  2: 'დამაკმაყოფილებელი',
  3: 'კარგი',
  4: 'ძალიან კარგი',
  5: 'შესანიშნავი',
};

/**
 * Reusable TOTC Pro 5-star per-lesson rating widget.
 * Supports persistent 'card' mode (locked until completed) and 'celebration' banner mode on lesson completion.
 */
export function LessonRatingWidget({
  lesson,
  liveRating,
  isCompleted = false,
  variant = 'card', // 'card' | 'celebration'
  sseStatus = 'idle',
  nextLesson = null,
  isLastLesson = false,
  onNextLesson,
  onOpenCertificate,
  onDismiss,
  onRated,
}) {
  const lessonId = lesson?.id;
  const initialAvg = liveRating?.averageRating ?? lesson?.averageRating ?? 0;
  const initialCount = liveRating?.ratingsCount ?? lesson?.ratingsCount ?? 0;
  const initialMyRating = liveRating?.myRating ?? lesson?.myRating ?? null;
  const initialMyComment = liveRating?.myComment ?? lesson?.myComment ?? '';

  const [hoveredStar, setHoveredStar] = useState(0);
  const [myRating, setMyRating] = useState(initialMyRating);
  const [comment, setComment] = useState(initialMyComment || '');
  const [showCommentBox, setShowCommentBox] = useState(Boolean(initialMyComment));
  const [averageRating, setAverageRating] = useState(Number(initialAvg) || 0);
  const [ratingsCount, setRatingsCount] = useState(Number(initialCount) || 0);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(''); // 'saved' | 'error' | ''
  const [errorMsg, setErrorMsg] = useState('');

  // Sync with live SSE / window updates from props
  useEffect(() => {
    if (liveRating) {
      setAverageRating(Number(liveRating.averageRating) || 0);
      setRatingsCount(Number(liveRating.ratingsCount) || 0);
      if (liveRating.myRating !== undefined && liveRating.myRating !== null) {
        setMyRating(Number(liveRating.myRating));
      }
      if (liveRating.myComment !== undefined && liveRating.myComment !== null && !showCommentBox) {
        setComment(liveRating.myComment);
      }
    }
  }, [liveRating?.averageRating, liveRating?.ratingsCount, liveRating?.myRating, liveRating?.myComment, showCommentBox]);

  // Reset local state & fetch latest per-lesson rating details when lesson changes
  useEffect(() => {
    setHoveredStar(0);
    setSaveStatus('');
    setErrorMsg('');
    setMyRating(liveRating?.myRating ?? lesson?.myRating ?? null);
    const nextComment = liveRating?.myComment ?? lesson?.myComment ?? '';
    setComment(nextComment);
    setShowCommentBox(Boolean(nextComment));
    setAverageRating(Number(liveRating?.averageRating ?? lesson?.averageRating ?? 0) || 0);
    setRatingsCount(Number(liveRating?.ratingsCount ?? lesson?.ratingsCount ?? 0) || 0);

    if (!lessonId || !isGuidValue(String(lessonId))) return undefined;

    let cancelled = false;
    api.learning.getLessonRating(lessonId)
      .then((res) => {
        if (cancelled || !res) return;
        const avg = Number(res.averageRating ?? res.AverageRating ?? 0) || 0;
        const cnt = Number(res.ratingsCount ?? res.RatingsCount ?? 0) || 0;
        const mine = res.myRating ?? res.MyRating ?? null;
        const myCmt = res.myComment ?? res.MyComment ?? '';
        setAverageRating(avg);
        setRatingsCount(cnt);
        setMyRating(mine != null ? Number(mine) : null);
        setComment(myCmt);
        if (myCmt) setShowCommentBox(true);
        dispatchLessonRatingUpdated({
          lessonId,
          courseId: res.courseId ?? res.CourseId,
          averageRating: avg,
          ratingsCount: cnt,
          myRating: mine != null ? Number(mine) : undefined,
          myComment: myCmt,
          updatedAt: res.updatedAt ?? res.UpdatedAt,
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  if (!lesson) return null;

  const displayStar = hoveredStar || myRating || 0;

  const submitRating = async (nextRating, nextComment = comment) => {
    if (!isCompleted || isSaving || nextRating < 1 || nextRating > 5) return;

    const prevRating = myRating;
    const prevAvg = averageRating;
    const prevCount = ratingsCount;
    const trimmedComment = nextComment.trim();

    // Optimistic UI computation
    let optimisticCount = prevCount;
    let optimisticAvg = prevAvg;
    if (prevRating && prevCount > 0) {
      optimisticAvg = Number((((prevAvg * prevCount) - prevRating + nextRating) / prevCount).toFixed(2));
    } else {
      optimisticCount = prevCount + 1;
      optimisticAvg = Number((((prevAvg * prevCount) + nextRating) / optimisticCount).toFixed(2));
    }

    setMyRating(nextRating);
    setAverageRating(optimisticAvg);
    setRatingsCount(optimisticCount);
    setErrorMsg('');
    setSaveStatus('');
    setIsSaving(true);

    // Demo / non-GUID fallback
    if (!isGuidValue(String(lessonId))) {
      dispatchLessonRatingUpdated({
        lessonId,
        courseId: lesson.courseId || null,
        averageRating: optimisticAvg,
        ratingsCount: optimisticCount,
        myRating: nextRating,
        myComment: trimmedComment,
      });
      setIsSaving(false);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus(''), 2500);
      if (onRated) {
        onRated({
          lessonId,
          myRating: nextRating,
          myComment: trimmedComment,
          averageRating: optimisticAvg,
          ratingsCount: optimisticCount,
        });
      }
      return;
    }

    try {
      const res = await api.learning.rateLesson(lessonId, {
        rating: nextRating,
        comment: trimmedComment || undefined,
      });

      const serverAvg = Number(res.averageRating ?? res.AverageRating ?? optimisticAvg) || 0;
      const serverCount = Number(res.ratingsCount ?? res.RatingsCount ?? optimisticCount) || 0;
      const serverMyRating = Number(res.myRating ?? res.MyRating ?? nextRating);
      const serverMyComment = res.myComment ?? res.MyComment ?? trimmedComment;

      setMyRating(serverMyRating);
      setComment(serverMyComment);
      setAverageRating(serverAvg);
      setRatingsCount(serverCount);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus(''), 2800);

      const updatePayload = {
        lessonId,
        courseId: res.courseId ?? res.CourseId ?? lesson.courseId,
        averageRating: serverAvg,
        ratingsCount: serverCount,
        myRating: serverMyRating,
        myComment: serverMyComment,
        distribution: res.distribution ?? res.Distribution,
        updatedAt: res.updatedAt ?? res.UpdatedAt,
      };
      dispatchLessonRatingUpdated(updatePayload);
      if (onRated) onRated(updatePayload);
    } catch (err) {
      // Rollback optimistic update on failure
      setMyRating(prevRating);
      setAverageRating(prevAvg);
      setRatingsCount(prevCount);
      setSaveStatus('error');
      setErrorMsg(err?.message || 'შეფასების შენახვა ვერ მოხერხდა.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveComment = (e) => {
    e.preventDefault();
    if (!myRating) {
      setErrorMsg('კომენტარის შენახვამდე აირჩიეთ ვარსკვლავების რაოდენობა (1–5).');
      return;
    }
    submitRating(myRating, comment);
  };

  const isCelebration = variant === 'celebration';

  return (
    <div
      className={
        isCelebration
          ? 'relative overflow-hidden rounded-2xl border-2 border-[#6C2BFF]/30 bg-gradient-to-br from-[#F8F7FC] via-white to-[#EEF2FF] p-5 sm:p-6 shadow-md animate-in fade-in duration-300'
          : 'rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-totc-card'
      }
    >
      <div className="flex flex-col gap-4">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {isCelebration ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#006C49] border border-[#10B981]/30 text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>ლექცია სრულად ნახეთ!</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F3F0FF] text-[#6C2BFF] border border-[#6C2BFF]/20 text-[11px] font-bold">
                  <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                  <span>ლექციის შეფასება</span>
                </span>
              )}

              {sseStatus === 'live' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#006C49] bg-[#ECFDF5] px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                  LIVE
                </span>
              )}

              {ratingsCount > 0 ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 text-[#B45309] text-[11px] font-bold">
                  <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                  <span>{averageRating.toFixed(1)}</span>
                  <span className="font-semibold text-[#92400E]">({ratingsCount})</span>
                </span>
              ) : (
                <span className="text-[11px] text-[#777587] font-medium">
                  ჯერ არ შეფასებულა
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-bold text-[#0B0719] leading-snug">
              {isCelebration
                ? (myRating
                    ? `შეაფასეთ ეს ლექცია ★ 1–5 — თქვენი შეფასება: ${myRating}/5`
                    : 'შეაფასეთ ეს ლექცია ★ 1–5')
                : (isCompleted
                    ? (myRating ? `თქვენი შეფასება: ${myRating}/5 ★` : 'შეაფასეთ გავლილი ლექცია (1–5 ვარსკვლავი)')
                    : 'ლექციის 5-ვარსკვლავიანი შეფასება')}
            </h3>

            {isCelebration && (
              <p className="text-xs text-[#464555] truncate">
                {lesson.title}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCelebration && isLastLesson && onOpenCertificate && (
              <button
                type="button"
                onClick={onOpenCertificate}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#006C49] hover:bg-[#005236] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>სერტიფიკატის ნახვა</span>
              </button>
            )}

            {isCelebration && !isLastLesson && nextLesson && onNextLesson && (
              <button
                type="button"
                onClick={onNextLesson}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6C2BFF] hover:bg-[#5218E5] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <span>შემდეგ ლექციაზე გადასვლა</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {isCelebration && onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="დახურვა"
                className="p-2 rounded-xl bg-[#F3F0FF] hover:bg-[#E2D9FF] text-[#464555] hover:text-[#0B0719] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Interactive Stars OR Locked State */}
        {!isCompleted ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-[#464555]">
              <span className="w-7 h-7 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-[#777587] shrink-0">
                <Lock className="w-3.5 h-3.5" />
              </span>
              <span className="font-medium">
                შეფასება გაიხსნება ლექციის სრულად ნახვის შემდეგ
              </span>
            </div>
            <div className="flex items-center gap-1 opacity-45 pointer-events-none select-none" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star key={star} className="w-5 h-5 text-[#94A3B8]" />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8F7FC] border border-[#E2E8F0] px-4 py-3">
              <div className="flex items-center gap-1.5" onMouseLeave={() => setHoveredStar(0)}>
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= displayStar;
                  return (
                    <button
                      key={star}
                      type="button"
                      disabled={isSaving}
                      onMouseEnter={() => setHoveredStar(star)}
                      onClick={() => submitRating(star)}
                      aria-label={`${star} ვარსკვლავი`}
                      title={`${star} - ${STAR_LABELS[star]}`}
                      className="p-1 rounded-lg transition-transform hover:scale-110 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#6C2BFF]/30 cursor-pointer disabled:opacity-60"
                    >
                      <Star
                        className={`w-6 h-6 sm:w-7 sm:h-7 transition-colors ${
                          active
                            ? 'text-[#F59E0B] fill-[#F59E0B] drop-shadow-xs'
                            : 'text-[#CBD5E1] hover:text-[#F59E0B]/70'
                        }`}
                      />
                    </button>
                  );
                })}
                {displayStar > 0 && (
                  <span className="ml-2 text-xs font-bold text-[#0B0719] bg-white border border-[#E2E8F0] px-2.5 py-1 rounded-full">
                    {displayStar}/5 • {STAR_LABELS[displayStar]}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {saveStatus === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#006C49] bg-[#ECFDF5] px-2.5 py-1 rounded-full">
                    <CheckCircle className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>შენახულია</span>
                  </span>
                )}
                {isSaving && (
                  <span className="text-xs font-semibold text-[#6C2BFF]">ინახება...</span>
                )}
                <button
                  type="button"
                  onClick={() => setShowCommentBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F0FF] hover:bg-[#E2D9FF] text-[#6C2BFF] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{showCommentBox ? 'კომენტარის დამალვა' : (comment ? 'კომენტარის რედაქტირება' : 'მოკლე კომენტარი')}</span>
                </button>
              </div>
            </div>

            {(showCommentBox || isCelebration) && (
              <form onSubmit={handleSaveComment} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  maxLength={500}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="დატოვეთ მოკლე უკუკავშირი ამ ლექციაზე (არასავალდებულო)..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] focus:border-[#6C2BFF] text-xs sm:text-sm text-[#0B0719] placeholder:text-[#777587] outline-none transition-colors"
                />
                <button
                  type="submit"
                  disabled={isSaving || !myRating}
                  className="px-4 py-2.5 rounded-xl bg-[#6C2BFF] hover:bg-[#5218E5] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  კომენტარის შენახვა
                </button>
              </form>
            )}

            {errorMsg && (
              <p className="text-xs font-semibold text-red-600">
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default LessonRatingWidget;
