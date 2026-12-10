import React from 'react';
import { Search, X, Play } from 'lucide-react';
import { api } from '../../services/api';

export function CourseSearchBar({
  courseContent,
  activeCourse,
  activeLesson,
  allLessons,
  courseSearchQuery,
  setCourseSearchQuery,
  courseSearchResults,
  setCourseSearchResults,
  isSearchingCourse,
  setIsSearchingCourse,
  hasSearchedCourse,
  setHasSearchedCourse,
  handleLessonSwitch,
  handleSeekToTime,
}) {
  return (
    <div className="bg-white p-3 sm:p-4 rounded-2xl border border-[#E2E8F0] shadow-totc-card space-y-3">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const q = courseSearchQuery.trim();
          const cId = courseContent?.id || activeCourse?.courseId || activeCourse?.id;
          if (!q || !cId) return;
          setIsSearchingCourse(true);
          setHasSearchedCourse(true);
          try {
            const res = await api.ai.searchCourse(cId, q);
            setCourseSearchResults(Array.isArray(res) ? res : []);
          } catch {
            setCourseSearchResults([]);
          } finally {
            setIsSearchingCourse(false);
          }
        }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#7C3AED] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={courseSearchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setCourseSearchQuery(val);
              if (!val.trim()) {
                setCourseSearchResults([]);
                setHasSearchedCourse(false);
              }
            }}
            placeholder="ძებნა კურსში სიტყვით ან მომენტით (მაგ: სიტყვა, 01:49)..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#F4F4F6] border border-[#C7C4D8]/60 focus:border-[#7C3AED] focus:bg-white text-xs sm:text-sm text-[#0B0719] placeholder:text-[#777587] outline-none transition-colors"
          />
          {courseSearchQuery && (
            <button
              type="button"
              onClick={() => {
                setCourseSearchQuery('');
                setCourseSearchResults([]);
                setHasSearchedCourse(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777587] hover:text-[#0B0719] cursor-pointer"
              title="გასუფთავება"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={isSearchingCourse || !courseSearchQuery.trim()}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
        >
          <Search className="w-3.5 h-3.5" />
          <span>{isSearchingCourse ? 'იძებნება...' : 'ძებნა კურსში'}</span>
        </button>
      </form>

      {hasSearchedCourse && (
        <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
          {courseSearchResults.length === 0 ? (
            <p className="text-xs text-[#777587] py-2 text-center">
              „{courseSearchQuery}“ — შესაბამისი მომენტი ან სიტყვა კურსში ვერ მოიძებნა.
            </p>
          ) : (
            courseSearchResults.map((item, idx) => {
              const typeLabel = item.matchType === 'moment'
                ? 'მომენტი'
                : item.matchType === 'transcript'
                ? 'ტრანსკრიპტი'
                : item.matchType === 'summary'
                ? 'შეჯამება'
                : 'გაკვეთილი';
              return (
                <button
                  key={`${item.lessonId}-${idx}`}
                  type="button"
                  onClick={() => {
                    const target = allLessons.find(l => l.id === item.lessonId);
                    if (!target) return;
                    if (target.id !== activeLesson?.id) {
                      handleLessonSwitch(target);
                    }
                    if (item.seconds !== null && item.seconds !== undefined) {
                      setTimeout(() => {
                        handleSeekToTime(item.seconds);
                      }, target.id !== activeLesson?.id ? 450 : 0);
                    }
                  }}
                  className="w-full text-left p-3 rounded-xl bg-[#F4F4F6]/80 hover:bg-[#F4F4F6] border border-[#E2E8F0] hover:border-[#7C3AED]/35 transition-all flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-[#F4F4F6] border border-[#7C3AED]/25 text-[10px] font-bold text-[#7C3AED]">
                        {typeLabel}
                      </span>
                      <span className="text-xs font-bold text-[#0B0719] truncate">{item.lessonTitle}</span>
                      {item.sectionTitle && (
                        <span className="text-[11px] text-[#777587] truncate">• {item.sectionTitle}</span>
                      )}
                    </div>
                    <p className="text-xs text-[#464555] line-clamp-2 leading-relaxed">{item.snippet}</p>
                  </div>
                  {item.timestampLabel && (
                    <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#10B981]/30 text-[#006C49] text-[11px] font-mono font-bold inline-flex items-center gap-1 shrink-0">
                      <Play className="w-3 h-3" />
                      <span>{item.timestampLabel}</span>
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default CourseSearchBar;
