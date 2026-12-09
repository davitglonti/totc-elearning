import React from 'react';
import { Play, Clock, Flame, Video } from 'lucide-react';
import { resolveBackendUrl, resolveAuthorizedMediaUrl } from '../../../services/api';
import { formatWatchedTime } from '../../../utils/formatters';

function formatClockSeconds(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds || 0)));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function isDirectVideoFileUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('vimeo.com')) {
    return false;
  }
  return true;
}

export function ContinueLearningBanner({
  continueCourse,
  resumeCourses,
  isMostWatchedSelected,
  setSelectedResumeCourseId,
  videoPreviewFailedId,
  setVideoPreviewFailedId,
  onStartLearning,
}) {
  if (!continueCourse) return null;

  const activeCid = String(continueCourse.courseId || continueCourse.id || '');
  const posSeconds = Number(continueCourse.lastWatchedPositionSeconds || 0);
  const lessonTotalSeconds = Number(continueCourse.lastWatchedLessonDurationMinutes || 0) * 60;
  const videoPercent = lessonTotalSeconds > 0 && posSeconds > 0
    ? Math.min(100, Math.max(4, Math.round((posSeconds / lessonTotalSeconds) * 100)))
    : (continueCourse.progressPercentage || 0);
  const posterUrl = continueCourse.thumbnailUrl
    ? resolveBackendUrl(continueCourse.thumbnailUrl)
    : '/assets/course_placeholder.png';
  const canRenderDirectVideo =
    Boolean(continueCourse.lastWatchedVideoUrl) &&
    isDirectVideoFileUrl(continueCourse.lastWatchedVideoUrl) &&
    videoPreviewFailedId !== activeCid;
  const previewVideoSrc = canRenderDirectVideo
    ? `${resolveAuthorizedMediaUrl(continueCourse.lastWatchedVideoUrl)}#t=${Math.max(0, posSeconds)}`
    : '';

  return (
    <div className="bg-gradient-to-br from-[#0F172A] via-totc-navy to-[#1e2746] rounded-[28px] p-5 sm:p-7 text-white mb-8 shadow-xl relative overflow-hidden border border-white/10">
      <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
        {/* Left Column: Course Info & Exact Resume Details */}
        <div className="xl:col-span-6 space-y-3.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-white/15 text-white text-[11px] font-bold uppercase tracking-wider">
              სწავლის გაგრძელება
            </span>
            {isMostWatchedSelected ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/35 text-amber-200 text-[11px] font-bold">
                <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>ყველაზე ხშირად ნანახი • {formatWatchedTime(continueCourse.watchedSeconds)}</span>
              </span>
            ) : Number(continueCourse.watchedSeconds || 0) > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 text-[11px] font-bold">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>ნანახია {formatWatchedTime(continueCourse.watchedSeconds)}</span>
              </span>
            ) : null}
          </div>

          <h2 className="font-poppins font-bold text-xl sm:text-2xl text-white leading-snug line-clamp-2">
            {continueCourse.title}
          </h2>

          <p className="text-white/75 text-xs sm:text-sm">
            ინსტრუქტორი: <span className="font-semibold text-white">{continueCourse.instructorName || 'Unario მენტორი'}</span> • დასრულებულია {continueCourse.completedLessonsCount || 0} / {continueCourse.totalLessonsCount || 0} ლექცია
          </p>

          {continueCourse.lastWatchedLessonTitle && (
            <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2.5">
                <Video className="w-4 h-4 text-[#00C896] shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-white/60 block font-semibold">
                    შეჩერებული ლექცია
                  </span>
                  <span className="text-xs sm:text-[13px] font-semibold text-white truncate block">
                    {continueCourse.lastWatchedLessonTitle}
                  </span>
                </div>
              </div>
              {posSeconds > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#00C896]/20 border border-[#00C896]/40 text-[#6FFBBE] text-xs font-mono font-bold shrink-0">
                  {formatClockSeconds(posSeconds)}
                </span>
              )}
            </div>
          )}

          {/* Overall Course Progress */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs text-white/90 font-medium">
              <span>კურსის პროგრესი</span>
              <span className="font-bold text-[#6FFBBE]">{continueCourse.progressPercentage || 0}%</span>
            </div>
            <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#00C896] to-totc-teal rounded-full transition-all duration-500"
                style={{ width: `${Math.max(4, continueCourse.progressPercentage || 0)}%` }}
              />
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartLearning(continueCourse)}
              className="px-6 py-3 rounded-full font-bold text-xs sm:text-sm bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-lg hover:shadow-xl flex items-center gap-2.5 group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
              </div>
              <span>
                {posSeconds > 0
                  ? `გაგრძელება (${formatClockSeconds(posSeconds)}-დან)`
                  : 'გაგრძელება'}
              </span>
            </button>
          </div>
        </div>

        {/* Right Column: Video Resume Preview Box */}
        <div className="xl:col-span-6">
          <button
            type="button"
            onClick={() => onStartLearning(continueCourse)}
            className="w-full text-left relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl group cursor-pointer block"
            title="დააწკაპუნეთ ვიდეოს გასაგრძელებლად"
          >
            {canRenderDirectVideo ? (
              <video
                key={`${activeCid}-${posSeconds}`}
                src={previewVideoSrc}
                poster={posterUrl}
                muted
                playsInline
                preload="metadata"
                onError={() => setVideoPreviewFailedId(activeCid)}
                className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform duration-500 pointer-events-none"
              />
            ) : (
              <img
                src={posterUrl}
                alt={continueCourse.title}
                onError={(e) => {
                  e.currentTarget.src = '/assets/course_placeholder.png';
                }}
                className="w-full h-full object-cover opacity-85 group-hover:scale-[1.03] transition-transform duration-500"
              />
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-slate-950/40" />

            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white truncate max-w-[70%]">
                <Play className="w-3 h-3 text-[#6FFBBE] fill-[#6FFBBE] shrink-0" />
                <span className="truncate">
                  {continueCourse.lastWatchedLessonTitle || continueCourse.title}
                </span>
              </span>
              {posSeconds > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-[#6D28D9]/90 backdrop-blur-md border border-white/20 text-[11px] font-mono font-bold text-white shrink-0">
                  {formatClockSeconds(posSeconds)}
                  {lessonTotalSeconds > 0 ? ` / ${formatClockSeconds(lessonTotalSeconds)}` : ''}
                </span>
              )}
            </div>

            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center group-hover:bg-totc-teal group-hover:border-totc-teal group-hover:scale-110 transition-all shadow-2xl">
                <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-white text-white ml-1" />
              </div>
            </div>

            <div className="absolute bottom-0 inset-x-0 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-white/85 font-medium">
                <span className="truncate">
                  {posSeconds > 0
                    ? `შეჩერდა ${formatClockSeconds(posSeconds)}-ზე • დააწკაპუნეთ გასაგრძელებლად`
                    : 'დააწკაპუნეთ ლექციის გასახსნელად'}
                </span>
                <span className="font-bold text-[#6FFBBE] shrink-0 ml-2">{videoPercent}%</span>
              </div>
              <div className="w-full h-1.5 bg-white/25 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#00C896] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(4, videoPercent)}%` }}
                />
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Other Watched Courses Quick Switcher Tray */}
      {resumeCourses.length > 1 && (
        <div className="relative z-10 mt-6 pt-5 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/75 flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 text-[#6FFBBE]" />
              <span>კურსები, რომლებსაც უყურებდით ({resumeCourses.length})</span>
            </span>
            <span className="text-[11px] text-white/55 hidden sm:inline">
              აირჩიეთ კურსი ვიდეოს ადგილის სანახავად
            </span>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {resumeCourses.map((rc, rcIdx) => {
              const rcId = String(rc.courseId || rc.id);
              const isSelected = rcId === activeCid;
              const rcPos = Number(rc.lastWatchedPositionSeconds || 0);
              const rcThumb = rc.thumbnailUrl ? resolveBackendUrl(rc.thumbnailUrl) : '/assets/course_placeholder.png';
              return (
                <div
                  key={rcId || rcIdx}
                  onClick={() => setSelectedResumeCourseId(rcId)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedResumeCourseId(rcId);
                    }
                  }}
                  className={`min-w-[235px] max-w-[265px] shrink-0 rounded-xl p-2.5 border transition-all cursor-pointer flex items-center gap-3 ${
                    isSelected
                      ? 'bg-white/15 border-[#00C896] shadow-md'
                      : 'bg-white/5 hover:bg-white/10 border-white/10'
                  }`}
                >
                  <div className="w-16 h-11 rounded-lg overflow-hidden bg-black/50 relative shrink-0 border border-white/10">
                    <img
                      src={rcThumb}
                      alt={rc.title}
                      onError={(e) => {
                        e.currentTarget.src = '/assets/course_placeholder.png';
                      }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
                      <div
                        className="h-full bg-[#00C896]"
                        style={{ width: `${Math.max(4, rc.progressPercentage || 0)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {rcIdx === 0 && Number(rc.watchedSeconds || 0) > 0 ? '🔥 ' : ''}
                      {rc.title}
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-[10px] text-white/70 font-medium">
                      {Number(rc.watchedSeconds || 0) > 0 ? (
                        <span>{formatWatchedTime(rc.watchedSeconds)}</span>
                      ) : (
                        <span>{rc.progressPercentage || 0}%</span>
                      )}
                      {rcPos > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-black/35 text-[#6FFBBE] font-mono font-bold">
                          {formatClockSeconds(rcPos)}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartLearning(rc);
                    }}
                    title="პირდაპირ გაგრძელება"
                    className="w-7 h-7 rounded-full bg-white/15 hover:bg-totc-teal text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-white ml-0.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="absolute -top-16 -right-16 w-64 h-64 bg-totc-teal/20 rounded-full blur-3xl pointer-events-none" />
    </div>
  );
}

export default ContinueLearningBanner;
