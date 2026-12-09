import React from 'react';
import { Brain, Sparkles } from 'lucide-react';
import { api } from '../../../services/api';
import FlipFlashcardDeck from '../../common/FlipFlashcardDeck';

export function AiFlashcardsPanel({
  lessonId,
  isValidLessonId,
  lessonFlashcards,
  setLessonFlashcards,
  generatingFlashcards,
  setGeneratingFlashcards,
  flashcardToast,
  setFlashcardToast,
  setError,
  formatSeconds,
  handleSeekToTime,
}) {
  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-[#FAFAFB] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#F4F4F6] border border-[#7C3AED]/20 text-[#7C3AED] flex items-center justify-center shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h5 className="font-bold text-sm text-[#0B0719]">
              სასწავლო ბარათები (Flashcards)
            </h5>
            <p className="text-xs text-[#464555] leading-relaxed">
              გადაიმეორე ლექციის მთავარი საკითხები მოკლე კითხვა-პასუხის ბარათებით და შეამოწმე ცოდნა.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={generatingFlashcards || !isValidLessonId}
          onClick={async () => {
            if (!isValidLessonId || generatingFlashcards) return;
            setGeneratingFlashcards(true);
            setError('');
            try {
              const cards = await api.ai.generateLessonFlashcards(lessonId);
              setLessonFlashcards(Array.isArray(cards) ? cards : []);
              setFlashcardToast('✨ ლექციის Flashcard-ები განახლდა და სინქრონიზდა კაბინეტთან!');
              setTimeout(() => setFlashcardToast(''), 3500);
            } catch (err) {
              setError(err.message || 'Flashcard-ების გენერირება ვერ მოხერხდა.');
            } finally {
              setGeneratingFlashcards(false);
            }
          }}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50 shrink-0 cursor-pointer shadow-sm"
        >
          <Sparkles className={`w-3.5 h-3.5 ${generatingFlashcards ? 'animate-spin' : ''}`} />
          <span>{generatingFlashcards ? 'იქმნება...' : lessonFlashcards.length > 0 ? 'ბარათების განახლება' : 'ბარათების შექმნა'}</span>
        </button>
      </div>

      {flashcardToast && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#10B981]/30 text-[#006C49] text-xs font-semibold animate-in fade-in">
          {flashcardToast}
        </div>
      )}

      {lessonFlashcards.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#F4F4F6]/70 border border-[#E2E8F0] text-center space-y-2.5">
          <Brain className="w-8 h-8 text-[#7C3AED] mx-auto" />
          <h6 className="font-bold text-sm text-[#0B0719]">ამ ლექციაზე ბარათები ჯერ არ შექმნილა</h6>
          <p className="text-xs text-[#464555] max-w-md mx-auto leading-relaxed">
            დააჭირე „ბარათების შექმნა“-ს — AI შეადგენს მოკლე კითხვა-პასუხის ბარათებს ლექციის მასალიდან.
          </p>
        </div>
      ) : (
        <FlipFlashcardDeck
          cards={lessonFlashcards}
          formatSeconds={formatSeconds}
          onJumpToTimestamp={(card) => {
            if (handleSeekToTime && typeof card.timestampSeconds === 'number' && card.timestampSeconds >= 0) {
              handleSeekToTime(card.timestampSeconds);
            }
          }}
          onReviewCard={async (card, quality) => {
            const res = await api.ai.reviewFlashcard(card.id, quality);
            if (res?.card) {
              setLessonFlashcards(prev => prev.map(item => item.id === card.id ? res.card : item));
            }
            setFlashcardToast(`შენახულია — შემდეგი გამეორება ${res?.card?.intervalDays || 1} დღეში`);
            setTimeout(() => setFlashcardToast(''), 2500);
          }}
        />
      )}
    </div>
  );
}

export default AiFlashcardsPanel;
