import React, { useState } from 'react';
import {
  Lock, Award, CheckCircle, HelpCircle, Code, Play, Search,
  ChevronDown, ChevronUp, BookOpen, Check, Upload, Star,
  BookmarkPlus, Sparkles, Clock, Loader2
} from 'lucide-react';
import { getLiveLessonRating } from '../../hooks/useLessonRatingsLive';

export function PlayerCurriculumSidebar({
  courseContent,
  allLessons,
  isCourseFullyCompleted,
  loadEarnedCertificate,
  setShowCompletionCelebration,
  isSectionUnlocked,
  isLessonUnlocked,
  activeLesson,
  completedLessonIds,
  liveRatingsByLesson = {},
  handleLessonSwitch,
  isExamFocusActive = false,
  lessonChapters = [],
  generatingChapters = false,
  onGenerateChapters,
  currentVideoTime = 0,
  onSeekToTime,
  onQuickBookmark,
}) {
  const [syllabusQuery, setSyllabusQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'incomplete'
  const [collapsedSections, setCollapsedSections] = useState({});
  const [quickNoteText, setQuickNoteText] = useState('');
  const [savingQuickNote, setSavingQuickNote] = useState(false);
  const [quickNoteSaved, setQuickNoteSaved] = useState(false);

  const formatTimestampClock = (secs) => {
    const t = Math.max(0, Math.floor(Number(secs || 0)));
    const m = Math.floor(t / 60);
    const s = t % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleQuickSaveSubmit = async (e) => {
    e.preventDefault();
    if (!onQuickBookmark || savingQuickNote) return;
    setSavingQuickNote(true);
    try {
      await onQuickBookmark(quickNoteText);
      setQuickNoteText('');
      setQuickNoteSaved(true);
      setTimeout(() => setQuickNoteSaved(false), 2200);
    } finally {
      setSavingQuickNote(false);
    }
  };

  const completedCount = allLessons.filter(l => completedLessonIds.has(l.id)).length;
  const incompleteCount = Math.max(0, allLessons.length - completedCount);
  const remainingCount = incompleteCount;

  const toggleSection = (key) => {
    setCollapsedSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <aside id="course-syllabus" className="lg:col-span-4 flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
      {/* 1-to-1 Syllabus Container */}
      <div className="w-full bg-white rounded-2xl shadow-sm p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4 border border-[#E2E8F0]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-5 h-5 sm:w-6 sm:h-6 text-[#3525CD] shrink-0" />
            <h2 className="text-lg sm:text-xl text-[#131B2E] font-bold truncate">კურსის სილაბუსი</h2>
          </div>
          <span className="text-[11px] text-[#464555] font-semibold shrink-0">
            {completedCount} / {allLessons.length} ლექცია
          </span>
        </div>

        {isExamFocusActive && (
          <div className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold leading-snug flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>გამოცდის მიმდინარეობისას სხვა ლექციაზე გადასვლა დაბლოკილია.</span>
          </div>
        )}

        {/* Search & Filter Controls */}
        <div className="flex flex-col gap-2">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#777587] absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={syllabusQuery}
              onChange={(e) => setSyllabusQuery(e.target.value)}
              placeholder="მოძებნე თემა ან ლექცია..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F2F3FF] text-[#131B2E] text-sm placeholder:text-[#777587] outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
            />
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-[#4F46E5] text-white'
                  : 'bg-[#E2E7FF] text-[#464555] hover:bg-[#DAE2FD]'
              }`}
            >
              ყველა ({allLessons.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('incomplete')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                filterMode === 'incomplete'
                  ? 'bg-[#4F46E5] text-white'
                  : 'bg-[#E2E7FF] text-[#464555] hover:bg-[#DAE2FD]'
              }`}
            >
              დაუსრულებელი ({incompleteCount})
            </button>
          </div>
        </div>

        {/* Modules Accordion List */}
        <div className="flex flex-col gap-3 mt-1 overflow-y-auto max-h-[420px] lg:max-h-[calc(100vh-21rem)] pr-1">
          {courseContent?.sections?.map((section, sIdx) => {
            const isSecUnlocked = isSectionUnlocked(sIdx);
            const lessonsInSec = section.lessons || [];
            const secCompletedCount = lessonsInSec.filter(l => completedLessonIds.has(l.id)).length;
            const isSecCompleted = lessonsInSec.length > 0 && secCompletedCount === lessonsInSec.length;
            const hasActiveLesson = lessonsInSec.some(l => l.id === activeLesson?.id);

            const filteredLessons = lessonsInSec.filter(l => {
              if (filterMode === 'incomplete' && completedLessonIds.has(l.id)) return false;
              if (syllabusQuery.trim()) {
                const q = syllabusQuery.trim().toLowerCase();
                return (l.title || '').toLowerCase().includes(q) || (section.title || '').toLowerCase().includes(q);
              }
              return true;
            });

            if (syllabusQuery.trim() && filteredLessons.length === 0) return null;

            const secKey = section.id || sIdx;
            const defaultExpanded = hasActiveLesson || Boolean(syllabusQuery.trim());
            const isExpanded = collapsedSections[secKey] !== undefined ? !collapsedSections[secKey] : defaultExpanded;
            const totalMinutes = lessonsInSec.reduce((sum, l) => sum + (l.durationMinutes || 15), 0);

            return (
              <div
                key={secKey}
                className={`flex flex-col rounded-xl overflow-hidden transition-all ${
                  !isSecUnlocked
                    ? 'bg-[#F2F3FF] opacity-80'
                    : hasActiveLesson
                    ? 'bg-[#E2E7FF]/60'
                    : 'bg-[#F2F3FF]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleSection(secKey)}
                  className={`w-full p-3.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                    hasActiveLesson ? 'bg-[#E2E7FF]' : 'hover:bg-[#EAEDFF]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    {!isSecUnlocked ? (
                      <Lock className="w-4 h-4 text-[#777587] shrink-0" />
                    ) : isSecCompleted ? (
                      <span className="w-6 h-6 rounded-full bg-[#006C49]/15 text-[#006C49] flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 font-bold" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-[#4F46E5] text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {sIdx + 1}
                      </span>
                    )}
                    <span className={`text-[13px] font-bold truncate ${
                      hasActiveLesson ? 'text-[#3525CD]' : !isSecUnlocked ? 'text-[#464555]' : 'text-[#131B2E]'
                    }`}>
                      {section.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isSecCompleted ? (
                      <span className="text-[11px] text-[#006C49] font-semibold">
                        {secCompletedCount}/{lessonsInSec.length} • {totalMinutes} წთ
                      </span>
                    ) : !isSecUnlocked ? (
                      <span className="text-[11px] text-[#777587]">
                        {lessonsInSec.length} ლექცია • {totalMinutes} წთ
                      </span>
                    ) : isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[#3525CD]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#464555]" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="flex flex-col p-2 gap-1.5">
                    {filteredLessons.map((lesson, lIdx) => {
                      const isCurrent = activeLesson?.id === lesson.id;
                      const isDone = completedLessonIds.has(lesson.id);
                      const isUnlocked = isLessonUnlocked(lesson.id);
                      const type = lesson.lessonType || 'Video';
                      const { averageRating, ratingsCount } = getLiveLessonRating(lesson, liveRatingsByLesson);

                      const isLockedByExam = isExamFocusActive && !isCurrent;
                      return (
                        <button
                          key={lesson.id || lIdx}
                          type="button"
                          onClick={() => handleLessonSwitch(lesson)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-lg text-left transition-colors ${
                            !isUnlocked || isLockedByExam
                              ? 'text-[#777587] opacity-65 cursor-not-allowed'
                              : isCurrent
                              ? 'bg-[#4F46E5] text-white shadow-sm cursor-pointer'
                              : 'bg-white/70 hover:bg-white text-[#131B2E] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            {isCurrent ? (
                              <Play className="w-4 h-4 text-white fill-white shrink-0 animate-pulse" />
                            ) : isLockedByExam ? (
                              <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                            ) : isDone ? (
                              <CheckCircle className="w-4 h-4 text-[#006C49] shrink-0" />
                            ) : !isUnlocked ? (
                              <Lock className="w-4 h-4 text-[#777587] shrink-0" />
                            ) : type === 'Quiz' ? (
                              <HelpCircle className="w-4 h-4 text-[#3525CD] shrink-0" />
                            ) : type === 'Assignment' ? (
                              <Upload className="w-4 h-4 text-amber-600 shrink-0" />
                            ) : (
                              <Play className="w-4 h-4 text-[#464555] shrink-0" />
                            )}
                            <span className={`text-xs truncate ${isCurrent ? 'font-semibold' : ''}`}>
                              {lesson.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {ratingsCount > 0 && (
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  isCurrent
                                    ? 'bg-white/15 text-[#FDE68A]'
                                    : 'bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]/25'
                                }`}
                                title={`ლექციის შეფასება: ${averageRating.toFixed(1)} (${ratingsCount})`}
                              >
                                <Star className={`w-2.5 h-2.5 ${isCurrent ? 'text-[#FBBF24] fill-[#FBBF24]' : 'text-[#F59E0B] fill-[#F59E0B]'}`} />
                                <span>{averageRating.toFixed(1)}</span>
                                <span className={isCurrent ? 'text-[#E0E7FF]' : 'text-[#92400E]'}>({ratingsCount})</span>
                              </span>
                            )}
                            {isCurrent && (
                              <span className="w-2 h-2 rounded-full bg-[#6FFBBF] animate-ping" />
                            )}
                            <span className={`font-mono text-xs ${
                              isCurrent ? 'font-bold text-[#DAD7FF]' : 'text-[#464555]'
                            }`}>
                              {lesson.durationMinutes ? `${lesson.durationMinutes}:00` : '15:00'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Gamification Milestone Box */}
        <div className="mt-2 p-4 rounded-xl bg-[#F2F3FF] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#006C49]/15 text-[#006C49] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-bold text-[#131B2E]">
                {isCourseFullyCompleted ? 'კურსი დასრულებულია!' : 'სერტიფიკატის მიღებამდე'}
              </span>
              <span className="text-xs text-[#006C49] font-semibold truncate">
                {isCourseFullyCompleted
                  ? 'სერტიფიკატი მზადაა ჩამოსატვირთად'
                  : `დარჩენილია მხოლოდ ${remainingCount} ლექცია`}
              </span>
            </div>
          </div>
          {isCourseFullyCompleted && (
            <button
              type="button"
              onClick={() => {
                if (loadEarnedCertificate) loadEarnedCertificate();
                if (setShowCompletionCelebration) setShowCompletionCelebration(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#006C49] text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              ნახვა
            </button>
          )}
        </div>
      </div>

      {/* Quick Bookmark at Current Video Timestamp */}
      {!isExamFocusActive && activeLesson?.videoUrl && onQuickBookmark && (
        <form
          onSubmit={handleQuickSaveSubmit}
          className="w-full bg-white rounded-2xl shadow-sm p-4 border border-[#E2E8F0] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#131B2E] flex items-center gap-1.5">
              <BookmarkPlus className="w-4 h-4 text-[#3525CD]" />
              <span>სწრაფი ჩანიშვნა</span>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#3525CD] font-mono text-[11px] font-bold">
              {formatTimestampClock(currentVideoTime)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={quickNoteText}
              onChange={(e) => setQuickNoteText(e.target.value)}
              placeholder="კომენტარი ამ წამზე (არასავალდებულო)..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#FAF8FF] border border-[#E2E8F0] focus:border-[#4F46E5] focus:bg-white text-xs text-[#131B2E] outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={savingQuickNote}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer disabled:opacity-50 ${
                quickNoteSaved
                  ? 'bg-[#006C49] text-white'
                  : 'bg-[#3525CD] hover:bg-[#4F46E5] text-white'
              }`}
            >
              {savingQuickNote ? '...' : quickNoteSaved ? '✓ შენახულია' : 'ჩანიშვნა'}
            </button>
          </div>
        </form>
      )}

      {/* Clickable AI Video Chapters */}
      {!isExamFocusActive && activeLesson?.videoUrl && (
        <div className="w-full bg-white rounded-2xl shadow-sm p-4 border border-[#E2E8F0] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#131B2E] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#3525CD]" />
              <span>ვიდეოს თავები (AI Chapters)</span>
            </span>
            {lessonChapters.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#3525CD] text-[10px] font-extrabold">
                {lessonChapters.length}
              </span>
            )}
          </div>

          {lessonChapters.length > 0 ? (
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {lessonChapters.map((ch, idx) => {
                const nextSec = lessonChapters[idx + 1]?.seconds ?? Infinity;
                const isCurrent =
                  currentVideoTime >= Number(ch.seconds || 0) &&
                  currentVideoTime < Number(nextSec);

                return (
                  <button
                    key={`${ch.seconds}-${idx}`}
                    type="button"
                    onClick={() => onSeekToTime && onSeekToTime(Number(ch.seconds || 0))}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-all flex items-center gap-2.5 cursor-pointer ${
                      isCurrent
                        ? 'bg-[#EEF2FF] border-[#3525CD]/40 text-[#3525CD] shadow-2xs'
                        : 'bg-[#FAF8FF] hover:bg-white border-[#E2E8F0] text-[#131B2E]'
                    }`}
                  >
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold shrink-0 inline-flex items-center gap-1 ${
                        isCurrent
                          ? 'bg-[#3525CD] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#464555]'
                      }`}
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      {ch.timestamp || formatTimestampClock(ch.seconds)}
                    </span>
                    <span className="text-xs font-semibold truncate flex-1">
                      {ch.title || ch.note || `თავი ${idx + 1}`}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-[#FAF8FF] border border-[#E2E8F0] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#464555] leading-snug">
                გამოყავით ვიდეოს მთავარი მომენტები 1 კლიკით
              </span>
              <button
                type="button"
                onClick={onGenerateChapters}
                disabled={generatingChapters}
                className="px-3 py-1.5 rounded-lg bg-[#EEF2FF] hover:bg-[#3525CD] text-[#3525CD] hover:text-white text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
              >
                {generatingChapters ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>{generatingChapters ? 'მუშავდება...' : 'თავების შექმნა'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
export default PlayerCurriculumSidebar;
