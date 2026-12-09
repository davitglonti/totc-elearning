import React from 'react';
import {
  Sparkles, FileText, BookmarkPlus, Video, Play, Check, Copy, Clock
} from 'lucide-react';
import LessonStudyMaterialsCard from '../LessonStudyMaterialsCard';

export function AiVideoAnalysisPanel({
  lessonId,
  hasVideo,
  isValidLessonId,
  analysis,
  analyzingVideo,
  handleAnalyzeVideo,
  currentVideoTime,
  formatSeconds,
  generatingInstantNote,
  handleCreateAiNoteAtCurrentTime,
  savedTimestampMap,
  handleSaveNoteAtTimestamp,
  copiedTranscript,
  handleCopyTranscript,
  cheatSheet,
  loadingCheatSheet,
  handleLoadCheatSheet,
  canRefreshMaterials,
  handleSeekToTime,
}) {
  if (!hasVideo) {
    return (
      <div className="p-7 rounded-2xl bg-[#F3F0FF] border border-[#E2E8F0] text-center space-y-2.5">
        <div className="w-12 h-12 rounded-2xl bg-[#ECE6FF] border border-[#E2E8F0] text-[#464555] flex items-center justify-center mx-auto">
          <Video className="w-6 h-6" />
        </div>
        <h5 className="font-bold text-sm text-[#0B0719]">ამ გაკვეთილზე ვიდეო არ არის ატვირთული</h5>
        <p className="text-xs text-[#464555] max-w-md mx-auto leading-relaxed">
          ვიდეო-ანალიზი, ტრანსკრიპტი და დროის ნიშნულები გამოჩნდება მას შემდეგ, რაც გაკვეთილს ვიდეო დაემატება.
        </p>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="p-7 rounded-2xl bg-[#F3F0FF] border border-[#E2E8F0] text-center space-y-3.5">
        <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] border border-[#6C2BFF]/25 text-totc-cyan flex items-center justify-center mx-auto">
          <Video className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h5 className="font-bold text-sm text-[#0B0719]">ვიდეოს ანალიზი მზადდება / არ არის ჩატარებული</h5>
          <p className="text-xs text-[#464555] max-w-md mx-auto leading-relaxed">
            გააანალიზეთ ვიდეო ერთხელ — ამოღებული ტექსტი შეინახება ფაილში და გამოიყოფა შეჯამება, დროის ნიშნულები და ჩანაწერები.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAnalyzeVideo}
          disabled={analyzingVideo || !isValidLessonId}
          className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#6C2BFF] to-[#5218E5] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-lg shadow-cyan-500/20"
        >
          <Sparkles className="w-4 h-4" />
          <span>{analyzingVideo ? 'მიმდინარეობს ვიდეოდან ტექსტის ამოღება...' : 'ვიდეოს ანალიზის დაწყება'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary & Extracted Transcript Card */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-[#F3F0FF] via-white to-[#EEF2FF]/60 border border-[#6C2BFF]/20 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#EEF2FF] border border-[#6C2BFF]/25 text-[11px] font-bold text-totc-cyan inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{analysis.sourceType === 'GeminiVideoFile' ? 'მულტიმოდალური ვიდეო-ანალიზი' : 'გაკვეთილის ანალიზი'}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateAiNoteAtCurrentTime}
              disabled={generatingInstantNote}
              className="px-3 py-1.5 rounded-full bg-[#EEF2FF] hover:bg-[#E2D9FF] border border-[#6C2BFF]/25 text-[11px] font-bold text-[#5218E5] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              title="AI კონსპექტის ჩანიშვნა ვიდეოს მიმდინარე წამზე"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {generatingInstantNote
                  ? 'იქმნება...'
                  : `AI ჩანაწერი • ${formatSeconds ? formatSeconds(Math.floor(currentVideoTime || 0)) : '00:00'}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSaveNoteAtTimestamp('summary', `🤖 ვიდეოს შეჯამება:\n${analysis.summary}`, 0)}
              disabled={savedTimestampMap['summary']}
              className="px-3.5 py-1.5 rounded-full bg-[#ECE6FF] hover:bg-[#E2D9FF] border border-[#E2E8F0] text-[11px] font-bold text-[#0B0719] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-totc-cyan" />
              <span>{savedTimestampMap['summary'] ? 'შენახულია ჩანაწერებში ✓' : 'შეჯამების შენახვა'}</span>
            </button>
          </div>
        </div>

        <p className="text-xs sm:text-[13px] text-[#0B0719] leading-relaxed whitespace-pre-wrap">
          {analysis.summary}
        </p>

        {analysis.topicsAndKeyPoints && (
          <div className="pt-3 border-t border-[#E2E8F0]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-totc-cyan mb-1.5">ძირითადი საკითხები</p>
            <p className="text-xs text-[#464555] whitespace-pre-wrap leading-relaxed">{analysis.topicsAndKeyPoints}</p>
          </div>
        )}

        {analysis.transcriptText && (
          <details className="pt-3 border-t border-[#E2E8F0] group">
            <summary className="text-[11px] font-bold text-totc-cyan cursor-pointer select-none flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>ვიდეოდან ამოღებული სრული ტექსტი (Transcript)</span>
              </span>
              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F3F0FF] border border-[#E2E8F0] text-[#464555] group-open:bg-[#EEF2FF] group-open:text-[#5218E5]">
                ტექსტის ნახვა / კოპირება
              </span>
            </summary>
            <div className="mt-2.5 relative">
              <button
                type="button"
                onClick={handleCopyTranscript}
                className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-[#ECE6FF] hover:bg-[#E2D9FF] border border-[#E2E8F0] text-[10px] font-bold text-[#0B0719] inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                {copiedTranscript ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedTranscript ? 'დაკოპირდა' : 'კოპირება'}</span>
              </button>
              <p className="p-3.5 pr-24 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] text-xs text-[#0B0719] whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto font-mono">
                {analysis.transcriptText}
              </p>
            </div>
          </details>
        )}
      </div>

      {/* Cached Lecture Cheat Sheet */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="font-bold text-sm text-[#0B0719] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#6C2BFF]" />
              <span>{cheatSheet?.title || 'ლექციის კონსპექტი / Cheat Sheet'}</span>
            </h5>
            <p className="text-[11px] text-[#464555] mt-0.5">
              მთავარი თეგები, ბრძანებები და მოკლე წესები ამ ლექციიდან (ქეშირებულია ყველასთვის).
            </p>
          </div>
          {!cheatSheet && (
            <button
              type="button"
              onClick={handleLoadCheatSheet}
              disabled={loadingCheatSheet}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#6C2BFF] to-[#5218E5] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{loadingCheatSheet ? 'იქმნება კონსპექტი...' : 'კონსპექტის ნახვა'}</span>
            </button>
          )}
        </div>

        {cheatSheet && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            {Array.isArray(cheatSheet.keyItems) && cheatSheet.keyItems.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {cheatSheet.keyItems.map((item, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] space-y-1">
                    {item.label && (
                      <code className="inline-block px-2 py-0.5 rounded-md bg-white border border-[#6C2BFF]/20 text-[11px] font-mono font-bold text-[#6C2BFF]">
                        {item.label}
                      </code>
                    )}
                    <p className="text-xs text-[#0B0719] leading-relaxed">{item.description}</p>
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(cheatSheet.quickRules) && cheatSheet.quickRules.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#ECFDF5]/60 border border-[#006C49]/20 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#006C49]">მოკლე წესები</p>
                <ul className="space-y-1">
                  {cheatSheet.quickRules.map((rule, idx) => (
                    <li key={idx} className="text-xs text-[#0B0719] flex items-start gap-2 leading-relaxed">
                      <span className="text-[#006C49] font-bold">•</span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cached Adaptive Study Materials & Practical Examples */}
      <LessonStudyMaterialsCard
        lessonId={lessonId}
        initialMaterials={analysis?.studyMaterials || null}
        canRefresh={canRefreshMaterials}
      />

      {/* Collapsible Vertical Chapter Timeline for Key Timestamps */}
      {Array.isArray(analysis.keyTimestamps) && analysis.keyTimestamps.length > 0 && (
        <details className="rounded-2xl bg-[#F8F7FC] border border-[#E2E8F0] p-4 group">
          <summary className="text-xs font-bold text-[#0B0719] cursor-pointer select-none flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#6C2BFF]" />
              <span>ვიდეოს მთავარი მომენტები ({analysis.keyTimestamps.length})</span>
            </span>
            <span className="text-[11px] font-semibold text-[#6C2BFF] px-2.5 py-0.5 rounded-full bg-[#EEF2FF] border border-[#6C2BFF]/20">
              <span className="group-open:hidden">გაშლა</span>
              <span className="hidden group-open:inline">ჩაკეცვა</span>
            </span>
          </summary>
          <div className="mt-4 space-y-2.5 relative before:absolute before:left-[17px] before:top-4 before:bottom-4 before:w-[1px] before:bg-[#E2E8F0]">
            {analysis.keyTimestamps.map((ts, idx) => (
              <div key={idx} className="relative pl-10 group/ts">
                <span className="absolute left-3 top-4 w-2.5 h-2.5 rounded-full bg-[#6C2BFF] ring-4 ring-[#F3F0FF] group-hover/ts:scale-125 transition-transform" />
                <div className="p-3.5 rounded-2xl bg-[#F3F0FF] hover:bg-white border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSeekToTime && handleSeekToTime(ts.seconds)}
                        className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 hover:bg-cyan-400 hover:text-[#0B0719] text-totc-cyan font-mono text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>{ts.timestamp}</span>
                      </button>
                      <span className="text-xs font-bold text-[#0B0719]">{ts.title}</span>
                    </div>
                    {ts.note && <p className="text-xs text-[#464555] leading-relaxed">{ts.note}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSaveNoteAtTimestamp(`ts_${idx}`, `⏱️ ${ts.title}: ${ts.note || ''}`, ts.seconds)}
                    disabled={savedTimestampMap[`ts_${idx}`]}
                    className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#EEF2FF] border border-[#E2E8F0] text-[11px] font-bold text-[#0B0719] inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-totc-cyan" />
                    <span>{savedTimestampMap[`ts_${idx}`] ? 'ჩანაწერებშია ✓' : '+ ჩანაწერად შენახვა'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export default AiVideoAnalysisPanel;
