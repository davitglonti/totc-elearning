import React from 'react';
import { Clock, Award, CheckCircle, Star, Sparkles, Lock, ArrowRight } from 'lucide-react';

export function LessonOverviewTab({ activeLesson, liveRating, showAiPromo = false, setActivePage }) {
  const avgRating = Number(liveRating?.averageRating ?? activeLesson?.averageRating ?? 0) || 0;
  const ratingsCount = Number(liveRating?.ratingsCount ?? activeLesson?.ratingsCount ?? 0) || 0;

  return (
    <div className="space-y-6 text-sm text-[#464555] leading-relaxed animate-in fade-in duration-200">
      {showAiPromo && (
        <div className="relative overflow-hidden p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#F4F4F6] via-white to-[#F4F4F6] border border-[#7C3AED]/25 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#F4F4F6] border border-[#7C3AED]/25 text-[#7C3AED] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F4F4F6] text-[#7C3AED] text-[10px] font-black uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                <span>AI PRO სტუდია</span>
              </div>
              <h5 className="font-bold text-sm text-[#0B0719]">
                გახსენი შენი პერსონალური AI მენტორი
              </h5>
              <p className="text-xs text-[#464555] leading-relaxed">
                მიიღე ვიდეოს ანალიზი, ქეშირებული კონსპექტი, შენს პროექტზე მორგებული დავალებები და 24/7 AI მენტორის ჩატი.
              </p>
            </div>
          </div>

          {setActivePage && (
            <button
              type="button"
              onClick={() => {
                setActivePage('membership');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-cyan-400 to-teal-400 hover:brightness-110 text-[#0B0719] font-extrabold text-xs shadow-md inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-all whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>AI პაკეტის გააქტიურება</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      )}
      <div className="space-y-2">
        <h4 className="font-bold text-base text-[#0B0719]">ლექციის შეჯამება და მიზნები</h4>
        <p className="text-[#464555] text-sm leading-relaxed">
          {activeLesson?.contentText || 'შეისწავლეთ ლექციის ძირითადი კონცეფციები, პრაქტიკული მაგალითები და გაამყარეთ ცოდნა ქვიზითა და რესურსებით.'}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 pt-1">
        <div className="p-3 sm:p-3.5 bg-[#F4F4F6] rounded-2xl border border-[#E2E8F0] flex items-center gap-2.5">
          <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] text-[#464555] uppercase font-semibold">ხანგრძლივობა</p>
            <p className="font-bold text-xs sm:text-[13px] text-[#0B0719] leading-tight">{activeLesson?.durationMinutes || 15} წუთი</p>
          </div>
        </div>

        <div className="p-3 sm:p-3.5 bg-[#F4F4F6] rounded-2xl border border-[#E2E8F0] flex items-center gap-2.5">
          <Award className="w-4 h-4 sm:w-5 sm:h-5 text-[#7C3AED] shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] text-[#464555] uppercase font-semibold">ტიპი</p>
            <p className="font-bold text-xs sm:text-[13px] text-[#0B0719] leading-tight">
              {activeLesson?.lessonType === 'Assignment' ? 'დავალება' : 'ვიდეო ლექცია'}
            </p>
          </div>
        </div>

        <div className="p-3 sm:p-3.5 bg-[#F4F4F6] rounded-2xl border border-[#E2E8F0] flex items-center gap-2.5">
          <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-[#10B981] shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] text-[#464555] uppercase font-semibold">მასალები</p>
            <p className="font-bold text-xs sm:text-[13px] text-[#0B0719] leading-tight">
              {activeLesson?.resources?.length > 0 ? `${activeLesson.resources.length} ფაილი` : 'ჩაშენებული'}
            </p>
          </div>
        </div>

        <div className="p-3 sm:p-3.5 bg-[#F4F4F6] rounded-2xl border border-[#E2E8F0] flex items-center gap-2.5">
          <Star className="w-4 h-4 sm:w-5 sm:h-5 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] text-[#464555] uppercase font-semibold">რეიტინგი</p>
            <p className="font-bold text-xs sm:text-[13px] text-[#0B0719] leading-tight">
              {ratingsCount > 0 ? `★ ${avgRating.toFixed(1)} (${ratingsCount})` : 'შეუფასებელი'}
            </p>
          </div>
        </div>
      </div>

      {Array.isArray(activeLesson?.learningObjectives) && activeLesson.learningObjectives.length > 0 && (
        <div className="p-4 bg-[#F4F4F6]/70 rounded-2xl border border-[#E2E8F0] space-y-2">
          <h5 className="font-bold text-xs uppercase tracking-wider text-[#7C3AED]">მთავარი საკითხები:</h5>
          <ul className="list-disc pl-5 text-xs text-[#464555] space-y-1.5">
            {activeLesson.learningObjectives.map((obj, i) => (
              <li key={i}>{obj}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
export default LessonOverviewTab;
