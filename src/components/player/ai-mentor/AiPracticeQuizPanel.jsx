import React from 'react';
import { Sparkles, Check } from 'lucide-react';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function AiPracticeQuizPanel({
  isValidLessonId,
  aiQuiz,
  generatingQuiz,
  handleGenerateQuiz,
  quizAnswers,
  setQuizAnswers,
  quizChecked,
  setQuizChecked,
  aiQuizScore,
}) {
  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h5 className="font-bold text-sm text-[#131B2E]">სავარჯიშო ტესტი ვიდეოდან</h5>
          <p className="text-[11px] text-[#464555] mt-0.5">
            კითხვები იქმნება ვიდეოდან ამოღებული რეალური ტრანსკრიპტის საფუძველზე.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateQuiz}
          disabled={generatingQuiz || !isValidLessonId}
          className="px-4 py-2 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-md shadow-cyan-500/15"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{generatingQuiz ? 'ტესტი იქმნება...' : (aiQuiz ? 'ახალი ტესტის გენერაცია' : 'ტესტის შექმნა')}</span>
        </button>
      </div>

      {aiQuiz?.questions && (
        <div className="space-y-4">
          {aiQuiz.questions.map((q, qIdx) => {
            const chosen = quizAnswers[qIdx];
            return (
              <div key={qIdx} className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-3">
                <p className="text-xs sm:text-sm font-bold text-[#131B2E] leading-relaxed">
                  <span className="text-totc-cyan mr-1.5">#{qIdx + 1}</span>
                  {q.questionText}
                </p>
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => {
                    const isSelected = chosen === oIdx;
                    const isCorrectOpt = oIdx === q.correctIndex;
                    let style = 'bg-[#F2F3FF] border-[#E2E8F0] text-[#131B2E] hover:border-[#4F46E5]/40 hover:bg-[#EAEDFF]';
                    let badgeStyle = 'bg-white text-[#464555] border-[#E2E8F0]';
                    if (quizChecked) {
                      if (isCorrectOpt) {
                        style = 'bg-[#ECFDF5] border-[#006C49] text-[#006C49] font-semibold';
                        badgeStyle = 'bg-[#006C49] text-white border-[#006C49] font-black';
                      } else if (isSelected) {
                        style = 'bg-red-50 border-red-400 text-[#93000A]';
                        badgeStyle = 'bg-red-600 text-white border-red-600 font-black';
                      }
                    } else if (isSelected) {
                      style = 'bg-[#EEF2FF] border-[#4F46E5] text-[#131B2E] font-semibold';
                      badgeStyle = 'bg-[#4F46E5] text-white border-[#4F46E5] font-black';
                    }

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={quizChecked}
                        onClick={() => setQuizAnswers(prev => ({ ...prev, [qIdx]: oIdx }))}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-all flex items-center justify-between gap-3 cursor-pointer ${style}`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`w-6 h-6 rounded-lg border text-[11px] flex items-center justify-center shrink-0 ${badgeStyle}`}>
                            {OPTION_LETTERS[oIdx] || oIdx + 1}
                          </span>
                          <span className="leading-relaxed">{opt}</span>
                        </div>
                        {quizChecked && isCorrectOpt && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {quizChecked && q.explanation && (
                  <p className="text-[11px] text-[#3525CD] bg-[#EEF2FF] p-3 rounded-xl border border-[#4F46E5]/20 leading-relaxed">
                    💡 {q.explanation}
                  </p>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {quizChecked ? (
              <span className="px-4 py-2 rounded-full bg-[#EEF2FF] border border-cyan-500/30 text-xs font-extrabold text-totc-cyan">
                შედეგი: {aiQuizScore} / {aiQuiz.questions.length} სწორი პასუხი
              </span>
            ) : (
              <span className="text-xs text-[#464555]">აირჩიეთ ყველა კითხვის პასუხი</span>
            )}

            {!quizChecked && (
              <button
                type="button"
                onClick={() => setQuizChecked(true)}
                disabled={Object.keys(quizAnswers).length < aiQuiz.questions.length}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer shadow-lg"
              >
                პასუხების შემოწმება
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default AiPracticeQuizPanel;
