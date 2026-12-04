import React, { useState, useEffect, useCallback } from 'react';
import {
  Lightbulb, Volume2, Star, Shuffle, Play, Pause,
  ArrowLeft, ArrowRight, RotateCw, CheckCircle2
} from 'lucide-react';

/**
 * Tactile 3D-flipping Quizlet-style Flashcard Deck with SM-2 review actions,
 * hint reveal, speech synthesis, shuffle, auto-advance, and keyboard navigation.
 */
export function FlipFlashcardDeck({
  cards = [],
  onReviewCard = null,
  onJumpToTimestamp = null,
  formatSeconds = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
  compact = false,
}) {
  const [deck, setDeck] = useState(cards);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [starredIds, setStarredIds] = useState({});
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setDeck(cards);
    setCurrentIdx((prev) => (cards.length > 0 ? Math.min(prev, cards.length - 1) : 0));
    setIsFlipped(false);
    setShowHint(false);
  }, [cards]);

  const activeCard = deck[currentIdx] || null;

  const goPrev = useCallback(() => {
    if (deck.length <= 1) return;
    setIsFlipped(false);
    setShowHint(false);
    setCurrentIdx((prev) => (prev - 1 + deck.length) % deck.length);
  }, [deck.length]);

  const goNext = useCallback(() => {
    if (deck.length <= 1) return;
    setIsFlipped(false);
    setShowHint(false);
    setCurrentIdx((prev) => (prev + 1) % deck.length);
  }, [deck.length]);

  const handleShuffle = () => {
    if (deck.length <= 1) return;
    const copy = [...deck];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setDeck(copy);
    setCurrentIdx(0);
    setIsFlipped(false);
    setShowHint(false);
  };

  const handleSpeak = (e) => {
    e.stopPropagation();
    if (!activeCard || typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const text = isFlipped ? activeCard.answer : activeCard.question;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  // Auto-play mode: flips card then advances cleanly
  useEffect(() => {
    if (!isAutoPlaying || deck.length === 0) return;
    const timer = setInterval(() => {
      setIsFlipped((prevFlipped) => {
        if (!prevFlipped) return true;
        setShowHint(false);
        setCurrentIdx((idx) => (idx + 1) % deck.length);
        return false;
      });
    }, 3800);
    return () => clearInterval(timer);
  }, [isAutoPlaying, deck.length]);

  const handleReviewClick = async (quality) => {
    if (!activeCard || !onReviewCard || submitting) return;
    setSubmitting(true);
    try {
      await onReviewCard(activeCard, quality);
      setIsFlipped(false);
      setShowHint(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeCard) return null;

  const isStarred = Boolean(starredIds[activeCard.id]);
  const progressPct = Math.round(((currentIdx + 1) / deck.length) * 100);
  const hintText = activeCard.explanation
    || (activeCard.topicTag ? `თემა: ${activeCard.topicTag}` : null)
    || (activeCard.timestampLabel ? `იხილეთ ლექციის ${activeCard.timestampLabel} მონაკვეთში` : 'დაფიქრდით ლექციის მთავარ კონცეფციაზე.');

  return (
    <div className="space-y-3.5 select-none">
      {/* 3D Flip Card Stage */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            setIsFlipped((f) => !f);
          } else if (e.key === 'ArrowLeft') {
            goPrev();
          } else if (e.key === 'ArrowRight') {
            goNext();
          }
        }}
        className="w-full cursor-pointer outline-none group"
        style={{ perspective: '1400px' }}
      >
        <div
          className={`relative w-full transition-transform duration-500 ease-out ${
            compact ? 'min-h-[230px] sm:min-h-[250px]' : 'min-h-[270px] sm:min-h-[320px]'
          }`}
          style={{
            transformStyle: 'preserve-3d',
            transform: isFlipped ? 'rotateX(180deg)' : 'rotateX(0deg)',
          }}
        >
          {/* FRONT FACE (Question) */}
          <div
            className="absolute inset-0 rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_10px_35px_-12px_rgba(19,27,46,0.12)] group-hover:shadow-[0_14px_40px_-12px_rgba(79,70,229,0.18)] p-4 sm:p-6 flex flex-col justify-between transition-shadow"
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          >
            {/* Card Top Action Bar */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHint((h) => !h);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  showHint
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'text-[#464555] hover:bg-[#F2F3FF]'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                <span>მინიშნება</span>
              </button>

              <div className="flex items-center gap-1">
                {typeof window !== 'undefined' && window.speechSynthesis && (
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className="p-2 rounded-full text-[#777587] hover:text-[#131B2E] hover:bg-[#F2F3FF] transition-colors cursor-pointer"
                    title="ხმოვანი წაკითხვა"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStarredIds((prev) => ({ ...prev, [activeCard.id]: !prev[activeCard.id] }));
                  }}
                  className="p-2 rounded-full text-[#777587] hover:text-amber-500 hover:bg-[#F2F3FF] transition-colors cursor-pointer"
                  title="ფავორიტებში დამატება"
                >
                  <Star className={`w-4 h-4 ${isStarred ? 'text-amber-500 fill-amber-500' : ''}`} />
                </button>
              </div>
            </div>

            {/* Centered Question */}
            <div className="flex-1 flex flex-col items-center justify-center px-2 sm:px-6 py-4 text-center gap-3">
              <p className={`${compact ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'} font-bold text-[#131B2E] leading-snug max-w-xl`}>
                {activeCard.question}
              </p>

              {showHint && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs max-w-md animate-in fade-in"
                >
                  💡 {hintText}
                </div>
              )}
            </div>

            {/* Subtle Bottom Flip Cue */}
            <div className="flex items-center justify-between text-[11px] text-[#777587]">
              <span className="px-2.5 py-0.5 rounded-full bg-[#F2F3FF] text-[#464555] font-semibold truncate max-w-[190px]">
                {activeCard.courseTitle || activeCard.topicTag || (activeCard.sourceType === 'QuizMistake' ? 'ქვიზის შეცდომიდან' : 'ლექციიდან')}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#4F46E5]">
                <RotateCw className="w-3 h-3" />
                <span>დააჭირე ამოსატრიალებლად</span>
              </span>
            </div>
          </div>

          {/* BACK FACE (Answer) */}
          <div
            className="absolute inset-0 rounded-3xl bg-gradient-to-br from-white via-[#FAF8FF] to-[#EEF2FF] border-2 border-[#4F46E5]/30 shadow-[0_14px_40px_-12px_rgba(79,70,229,0.2)] p-4 sm:p-6 flex flex-col justify-between"
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateX(180deg)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] border border-[#10B981]/30 text-[#006C49] text-[11px] font-extrabold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>სწორი პასუხი</span>
              </span>

              <div className="flex items-center gap-1">
                {typeof window !== 'undefined' && window.speechSynthesis && (
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className="p-2 rounded-full text-[#777587] hover:text-[#131B2E] hover:bg-white transition-colors cursor-pointer"
                    title="პასუხის წაკითხვა"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center px-2 sm:px-6 py-3 text-center gap-2.5 overflow-y-auto">
              <p className={`${compact ? 'text-sm sm:text-lg' : 'text-base sm:text-xl'} font-bold text-[#131B2E] leading-snug max-w-xl`}>
                {activeCard.answer}
              </p>
              {activeCard.explanation && (
                <p className="text-xs text-[#464555] max-w-lg leading-relaxed">
                  {activeCard.explanation}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              {onJumpToTimestamp && activeCard.lessonId && (activeCard.timestampSeconds > 0 || activeCard.lessonTitle) ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onJumpToTimestamp(activeCard);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] text-[#3525CD] hover:bg-[#EEF2FF] font-bold cursor-pointer transition-colors truncate max-w-[260px]"
                >
                  <Play className="w-3 h-3 fill-current shrink-0" />
                  <span className="truncate">
                    ვიდეოში ნახვა
                    {activeCard.timestampLabel
                      ? ` (${activeCard.timestampLabel})`
                      : activeCard.timestampSeconds > 0
                        ? ` (${formatSeconds(activeCard.timestampSeconds)})`
                        : ''}
                  </span>
                </button>
              ) : (
                <span />
              )}

              <span className="hidden sm:inline text-[#777587] font-semibold shrink-0">
                {activeCard.intervalDays > 0 ? `შემდეგი: ${activeCard.intervalDays} დღეში` : 'დააჭირე კითხვაზე დასაბრუნებლად'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SM-2 Rating Buttons (Shown when card is flipped & review handler provided) */}
      {isFlipped && onReviewCard && (
        <div className="grid grid-cols-3 gap-2 animate-in fade-in">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleReviewClick('again')}
            className="py-2.5 px-2 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            არ მახსოვდა
            <span className="block text-[10px] font-medium text-rose-500 mt-0.5">1 დღე</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleReviewClick('hard')}
            className="py-2.5 px-2 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            გამიჭირდა
            <span className="block text-[10px] font-medium text-amber-600 mt-0.5">2–3 დღე</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleReviewClick('easy')}
            className="py-2.5 px-2 rounded-2xl bg-[#ECFDF5] hover:bg-emerald-100 border border-[#10B981]/30 text-[#006C49] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            მარტივად
            <span className="block text-[10px] font-medium text-emerald-600 mt-0.5">3–7+ დღე</span>
          </button>
        </div>
      )}

      {/* Bottom Deck Controls (Play/Shuffle + Counter + Arrows + Progress Bar) */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAutoPlaying((p) => !p)}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                isAutoPlaying
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#464555] border-[#E2E8F0]'
              }`}
              title={isAutoPlaying ? 'ავტო-დაკვრის შეჩერება' : 'ავტო-დაკვრა'}
            >
              {isAutoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={handleShuffle}
              disabled={deck.length <= 1}
              className="w-9 h-9 rounded-full bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#464555] border border-[#E2E8F0] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
              title="ბარათების არევა"
            >
              <Shuffle className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={goPrev}
              disabled={deck.length <= 1}
              className="w-9 h-9 rounded-full bg-white hover:bg-[#F2F3FF] text-[#131B2E] border border-[#E2E8F0] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shadow-xs"
              title="წინა ბარათი (←)"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm font-bold text-[#131B2E] font-mono min-w-[52px] text-center">
              {currentIdx + 1} / {deck.length}
            </span>
            <button
              type="button"
              onClick={goNext}
              disabled={deck.length <= 1}
              className="w-9 h-9 rounded-full bg-white hover:bg-[#F2F3FF] text-[#131B2E] border border-[#E2E8F0] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shadow-xs"
              title="შემდეგი ბარათი (→)"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center text-[11px] font-semibold text-[#777587]">
            Space — ამოტრიალება
          </div>
        </div>

        {/* Thin Quizlet-style bottom progress bar */}
        <div className="w-full h-1 bg-[#E2E7FF] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#4F46E5] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export default FlipFlashcardDeck;
