import React from 'react';
import {
  Play, Pause, Volume2, Volume1, VolumeX, Maximize, Minimize,
  RotateCcw, RotateCw, Settings, Check, Loader2, Tv, Hand,
  ListVideo, ChevronRight, ChevronLeft, SlidersHorizontal, Lock, Sparkles
} from 'lucide-react';

export function BunnyPlayerControlsBar({
  showControls,
  isPlaying,
  showAiChat,
  showChaptersMenu,
  setShowChaptersMenu,
  showSettingsMenu,
  setShowSettingsMenu,
  settingsPanel,
  setSettingsPanel,
  hasMediaError,
  handleScrubberChange,
  handleScrubberMouseMove,
  handleScrubberMouseLeave,
  effectiveShowChapterSegments,
  chapterSegments,
  duration,
  bufferedTime,
  currentTime,
  hoveredSegment,
  progressPercent,
  bufferedPercent,
  hoverTime,
  hoverPosition,
  formatTime,
  togglePlay,
  seekRelative,
  toggleMute,
  isMuted,
  volume,
  handleVolumeChange,
  normalizedChapters,
  activeChapter,
  resetControlsTimeout,
  handleSeekToChapterSeconds,
  onGenerateChapters,
  generatingChapters,
  handleToggleAiHandRaise,
  hasAiAccess,
  selectedQuality,
  playbackSpeed,
  showChapterSegments,
  handleToggleChapterSegments,
  onRequireAiPro,
  qualityOptions,
  handleQualitySelect,
  handleSpeedSelect,
  toggleFullscreen,
  isFullscreen,
}) {
  return (
    <div
      className={`absolute bottom-0 inset-x-0 z-20 px-2.5 sm:px-6 pb-2.5 sm:pb-4 pt-10 sm:pt-16 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-all duration-300 ${showControls || !isPlaying || showAiChat || showChaptersMenu || showSettingsMenu || hasMediaError ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}`}
    >
      {/* Scrubber Progress Bar */}
      <div
        onClick={handleScrubberChange}
        onMouseMove={handleScrubberMouseMove}
        onMouseLeave={handleScrubberMouseLeave}
        className="relative h-4 cursor-pointer mb-1.5 sm:mb-2.5 group/bar flex items-center"
      >
        {effectiveShowChapterSegments && chapterSegments.length > 0 ? (
          <>
            {chapterSegments.map((seg, idx) => {
              const isLast = idx === chapterSegments.length - 1;
              const segSpan = Math.max(0.01, seg.end - seg.start);
              const leftPct = (seg.start / duration) * 100;
              const widthPct = (segSpan / duration) * 100;
              const segBuffered = Math.max(0, Math.min(100, ((bufferedTime - seg.start) / segSpan) * 100));
              const segPlayed = Math.max(0, Math.min(100, ((currentTime - seg.start) / segSpan) * 100));
              const isHoveredSeg = hoveredSegment?.id === seg.id;

              return (
                <div
                  key={seg.id}
                  className="absolute inset-y-0 flex items-center"
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                    paddingRight: isLast ? 0 : '3px',
                  }}
                >
                  <div
                    className={`relative w-full rounded-full overflow-hidden bg-white/25 transition-all duration-150 ${
                      isHoveredSeg ? 'h-3' : 'h-1.5 group-hover/bar:h-2'
                    }`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-white/35 transition-all duration-300"
                      style={{ width: `${segBuffered}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-white/95"
                      style={{ width: `${segPlayed}%` }}
                    />
                  </div>
                </div>
              );
            })}

            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.75)] border border-white/80 scale-0 group-hover/bar:scale-100 transition-transform duration-150 pointer-events-none z-10"
              style={{ left: `${progressPercent}%` }}
            />
          </>
        ) : (
          <div className="relative w-full h-1.5 group-hover/bar:h-2.5 bg-white/20 rounded-full transition-all duration-200 flex items-center">
            <div
              className="absolute left-0 top-0 bottom-0 bg-white/35 rounded-full transition-all duration-300"
              style={{ width: `${bufferedPercent}%` }}
            />
            <div
              className="relative h-full bg-white/95 rounded-full"
              style={{ width: `${progressPercent}%` }}
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.75)] border border-white/80 scale-0 group-hover/bar:scale-100 transition-transform duration-150" />
            </div>
          </div>
        )}

        {/* Hover Time + Chapter Title Tooltip */}
        {hoverTime !== null && (
          <div
            className="absolute bottom-full mb-2 -translate-x-1/2 px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-white/15 shadow-2xl pointer-events-none flex flex-col items-center gap-0.5 max-w-[230px] z-30"
            style={{
              left: `${effectiveShowChapterSegments && hoveredSegment ? Math.min(88, Math.max(12, hoverPosition)) : Math.min(94, Math.max(6, hoverPosition))}%`,
            }}
          >
            {effectiveShowChapterSegments && hoveredSegment && (
              <span className="text-[11px] font-bold text-white truncate max-w-[205px]">
                {hoveredSegment.shortTitle || hoveredSegment.title}
              </span>
            )}
            <span className="text-[10px] font-mono font-bold text-white/90">
              {formatTime(hoverTime)}
            </span>
          </div>
        )}
      </div>

      {/* Control Buttons Row */}
      <div className="flex items-center justify-between gap-2 text-white text-sm">
        {/* Left Controls */}
        <div className="flex-1 min-w-0 flex items-center gap-0.5 sm:gap-1.5 md:gap-2">
          <button
            onClick={togglePlay}
            className="p-1 sm:p-2 rounded-xl text-white/90 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            {isPlaying ? <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" /> : <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />}
          </button>

          <button
            onClick={() => seekRelative(-10)}
            className="p-1 sm:p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors relative group/btn shrink-0"
            title="Rewind 10s (←)"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="absolute text-[8px] font-bold top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none font-mono">10</span>
          </button>

          <button
            onClick={() => seekRelative(10)}
            className="p-1 sm:p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors relative group/btn shrink-0"
            title="Forward 10s (→)"
          >
            <RotateCw className="w-4 h-4" />
            <span className="absolute text-[8px] font-bold top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none font-mono">10</span>
          </button>

          <div className="flex items-center gap-1 sm:gap-2 group/vol shrink-0">
            <button
              onClick={toggleMute}
              className="p-1 sm:p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-rose-400" />
              ) : volume < 0.5 ? (
                <Volume1 className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : (
                <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </button>

            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={isMuted ? 0 : volume}
              onChange={(e) => handleVolumeChange(e.target.value)}
              className="hidden md:block w-14 xl:w-16 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer accent-white transition-all"
            />
          </div>

          <div className="text-[10px] sm:text-xs text-slate-300 font-mono font-medium tracking-tight pl-0.5 sm:pl-2 whitespace-nowrap shrink-0">
            <span className="text-white font-semibold">{formatTime(currentTime)}</span>
            <span className="hidden sm:inline text-slate-500 mx-1 sm:mx-1.5">/</span>
            <span className="hidden sm:inline">{formatTime(duration)}</span>
          </div>

          {/* Active Chapter Pill + Chapters Popover */}
          {effectiveShowChapterSegments && normalizedChapters.length > 0 ? (
            <div className="relative min-w-0 flex-initial">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowChaptersMenu((prev) => !prev);
                  setShowSettingsMenu(false);
                  setSettingsPanel('main');
                  resetControlsTimeout();
                }}
                className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-lg text-[11px] sm:text-xs font-medium transition-all w-full max-w-[160px] lg:max-w-[230px] min-w-0 cursor-pointer ${
                  showChaptersMenu
                    ? 'bg-white/20 text-white'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
                title={activeChapter ? activeChapter.title : 'ვიდეოს თავები'}
              >
                <span className="text-slate-500 hidden sm:inline shrink-0">•</span>
                <span className="truncate font-semibold min-w-0">
                  {activeChapter ? activeChapter.title : normalizedChapters[0].title}
                </span>
                <ChevronRight className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${showChaptersMenu ? '-rotate-90 text-[#8B5CF6]' : ''}`} />
              </button>

              {showChaptersMenu && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-12 left-0 bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-xl p-2 shadow-2xl w-[260px] sm:w-[310px] max-h-64 overflow-y-auto z-30 animate-in fade-in zoom-in-95"
                >
                  <div className="text-[10px] uppercase font-bold text-slate-400 px-2.5 py-1.5 tracking-wider border-b border-white/10 mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <ListVideo className="w-3.5 h-3.5 text-[#8B5CF6]" />
                      ვიდეოს თავები
                    </span>
                    <span className="text-[#8B5CF6]">{normalizedChapters.length}</span>
                  </div>
                  <div className="space-y-1">
                    {normalizedChapters.map((ch) => {
                      const isActive = activeChapter?.id === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSeekToChapterSeconds(ch.seconds)}
                          className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#8B5CF6]/20 text-white border border-[#8B5CF6]/40'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white border border-transparent'
                          }`}
                        >
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                              isActive ? 'bg-[#8B5CF6] text-slate-950' : 'bg-white/10 text-[#8B5CF6]'
                            }`}
                          >
                            {ch.timestamp}
                          </span>
                          <span className="truncate font-medium flex-1">{ch.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : effectiveShowChapterSegments && onGenerateChapters ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onGenerateChapters();
              }}
              disabled={generatingChapters}
              className="hidden sm:inline-flex items-center gap-1 p-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-slate-200 hover:text-white transition-all shrink-0 cursor-pointer disabled:opacity-50"
              title="AI თავების შექმნა ვიდეოს პროგრეს-ბარზე"
            >
              {generatingChapters ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B5CF6]" />
              ) : (
                <ListVideo className="w-3.5 h-3.5 text-[#8B5CF6]" />
              )}
            </button>
          ) : null}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 sm:gap-2 relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleAiHandRaise();
            }}
            className={`group/ai relative overflow-hidden px-2 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition-all duration-300 flex items-center gap-1.5 border cursor-pointer backdrop-blur-md ${
              showAiChat
                ? 'bg-gradient-to-r from-[#6C2BFF] via-[#8B5CF6] to-[#C084FC] text-white border-white/40 shadow-[0_0_24px_rgba(139,92,246,0.65)] scale-[1.02]'
                : 'bg-gradient-to-r from-[#0B0719]/90 via-[#1D1042]/85 to-[#2D146B]/85 hover:from-[#6C2BFF]/90 hover:to-[#A855F7]/90 text-white border-[#C084FC]/45 hover:border-white/50 shadow-[0_4px_18px_-4px_rgba(108,43,255,0.55)]'
            }`}
            title={hasAiAccess ? 'ხელის აწევა — ამ მონაკვეთის AI ახსნა' : 'AI ახსნა — ხელმისაწვდომია AI Pro პაკეტით'}
          >
            <span className="relative flex items-center justify-center">
              {hasAiAccess ? (
                <Sparkles className={`w-3.5 h-3.5 transition-transform duration-300 group-hover/ai:rotate-12 ${showAiChat ? 'text-white' : 'text-[#D8B4FE]'}`} />
              ) : (
                <Lock className={`w-3 h-3 ${showAiChat ? 'text-white' : 'text-amber-300'}`} />
              )}
            </span>
            <span className="hidden sm:inline tracking-wide">AI ახსნა</span>
            {hasAiAccess && !showAiChat && (
              <span className="hidden md:inline-block w-1.5 h-1.5 rounded-full bg-[#C084FC] animate-pulse" />
            )}
            {!hasAiAccess && (
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 font-extrabold border border-amber-400/35 leading-none">
                PRO
              </span>
            )}
          </button>

          {/* Unified Video Settings */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowSettingsMenu((prev) => {
                  const next = !prev;
                  if (next) setSettingsPanel('main');
                  return next;
                });
                setShowChaptersMenu(false);
                resetControlsTimeout();
              }}
              className={`p-1.5 sm:p-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center border cursor-pointer ${
                showSettingsMenu
                  ? 'bg-white text-[#0B0719] border-white'
                  : 'bg-white/10 hover:bg-white/20 text-white/90 hover:text-white border-white/10'
              }`}
              title="ვიდეოს პარამეტრები (ხარისხი, სიჩქარე, პროგრეს-ბარი)"
            >
              <Settings className={`w-4 h-4 transition-transform duration-200 ${showSettingsMenu ? 'rotate-45' : ''}`} />
            </button>

            {showSettingsMenu && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-12 right-0 bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-2xl p-2 shadow-2xl w-[250px] sm:w-[270px] z-30 animate-in fade-in zoom-in-95 font-poppins"
              >
                {settingsPanel === 'main' && (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase font-bold text-slate-400 px-2.5 py-1 tracking-wider border-b border-white/10 mb-1 flex items-center justify-between">
                      <span>ვიდეოს პარამეტრები</span>
                      <span className="text-[#8B5CF6] text-[9px]">{selectedQuality.toUpperCase()} • {playbackSpeed}x</span>
                    </div>

                    {hasAiAccess ? (
                      <button
                        type="button"
                        onClick={handleToggleChapterSegments}
                        className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <ListVideo className={`w-3.5 h-3.5 ${showChapterSegments ? 'text-[#8B5CF6]' : 'text-slate-400'}`} />
                          <span>თავებად დაყოფა</span>
                        </span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            showChapterSegments ? 'bg-[#8B5CF6]' : 'bg-white/20'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              showChapterSegments ? 'translate-x-4' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    ) : (
                      <div
                        className="w-full px-2.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/20 space-y-1"
                        title="ხელმისაწვდომია AI Pro გამომწერებისთვის"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-300 opacity-85 cursor-not-allowed">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span className="truncate">თავებად დაყოფა</span>
                            <span className="text-[9px] px-1 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30 leading-none shrink-0">
                              PRO
                            </span>
                          </span>
                          <span className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-white/10 opacity-50">
                            <span className="inline-block h-3.5 w-3.5 transform rounded-full bg-slate-300 translate-x-1" />
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-amber-200/90 leading-snug">
                          <span>მხოლოდ AI Pro გამომწერებისთვის</span>
                          {onRequireAiPro && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowSettingsMenu(false);
                                onRequireAiPro();
                              }}
                              className="text-[#8B5CF6] hover:underline font-bold shrink-0 cursor-pointer"
                            >
                              გააქტიურება →
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setSettingsPanel('quality')}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#8B5CF6]" />
                        <span>ხარისხი</span>
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-300 font-medium">
                        <span className="uppercase">{selectedQuality}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsPanel('speed')}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Tv className="w-3.5 h-3.5 text-[#8B5CF6]" />
                        <span>სიჩქარე</span>
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-300 font-medium">
                        <span>{playbackSpeed === 1 ? '1x (ჩვეულ.)' : `${playbackSpeed}x`}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                    </button>
                  </div>
                )}

                {settingsPanel === 'quality' && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setSettingsPanel('main')}
                      className="w-full px-2 py-1.5 mb-1 border-b border-white/10 flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#8B5CF6] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>ხარისხი</span>
                    </button>
                    <div className="space-y-0.5">
                      {qualityOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleQualitySelect(opt.id)}
                          className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-left transition-colors cursor-pointer ${
                            selectedQuality === opt.id
                              ? 'bg-[#8B5CF6]/20 text-[#8B5CF6]'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span>{opt.id}</span>
                              <span className={`text-[9px] px-1 py-0.2 rounded font-bold ${opt.badge === 'HD' ? 'bg-[#8B5CF6]/30 text-[#8B5CF6]' : 'bg-slate-700 text-slate-300'}`}>
                                {opt.badge}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 font-normal">{opt.desc}</div>
                          </div>
                          {selectedQuality === opt.id && <Check className="w-4 h-4 text-[#8B5CF6] shrink-0" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {settingsPanel === 'speed' && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setSettingsPanel('main')}
                      className="w-full px-2 py-1.5 mb-1 border-b border-white/10 flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#8B5CF6] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>დაკვრის სიჩქარე</span>
                    </button>
                    <div className="space-y-0.5">
                      {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleSpeedSelect(s)}
                          className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-between text-left transition-colors cursor-pointer ${
                            playbackSpeed === s
                              ? 'bg-[#8B5CF6]/20 text-[#8B5CF6]'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span>{s === 1 ? '1x (ჩვეულებრივი)' : `${s}x`}</span>
                          {playbackSpeed === s && <Check className="w-3.5 h-3.5 text-[#8B5CF6]" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            title="Fullscreen (F)"
          >
            {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default BunnyPlayerControlsBar;
