import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Hand, Sparkles, Send, X, Loader2, Clock, RotateCw, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';

const isGuid = (val) =>
  typeof val === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

const QUICK_FOLLOWUPS = [
  'უფრო მარტივად ამიხსენი',
  'პრაქტიკული მაგალითი მომეცი',
];

/**
 * Compact overlay AI mentor chat docked inside the video player ("Hand Raise" trigger).
 * Explains the exact paused video segment via timestamp-note and supports live follow-ups.
 */
export function PlayerAiHandRaiseChat({
  isOpen,
  onClose,
  courseId,
  lessonId,
  lessonTitle,
  timestampSeconds = 0,
  onRefreshTimestamp,
  formatTime,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [size, setSize] = useState({ width: 390, height: 390 });
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);
  const lastExplainedKeyRef = useRef('');
  const endRef = useRef(null);
  const cardRef = useRef(null);
  const interactionRef = useRef(null);

  const timeLabel = formatTime ? formatTime(timestampSeconds) : '00:00';

  const explainSegment = useCallback(async (targetSeconds, force = false) => {
    const cleanSeconds = Math.max(0, Math.floor(targetSeconds || 0));
    const explainKey = `${lessonId}:${cleanSeconds}`;
    if (!force && lastExplainedKeyRef.current === explainKey) return;

    if (!api.auth.getToken()) {
      setError('ამ მონაკვეთის AI ასახსნელად გთხოვთ გაიაროთ ავტორიზაცია.');
      return;
    }

    if (!isGuid(lessonId)) {
      setError('AI მონაკვეთის ახსნა ხელმისაწვდომია შენახულ გაკვეთილებზე.');
      return;
    }

    lastExplainedKeyRef.current = explainKey;
    setError('');
    const formatted = formatTime ? formatTime(cleanSeconds) : `${cleanSeconds}s`;

    setMessages((prev) => [
      ...prev,
      { role: 'user', text: `✋ ამიხსენი ვიდეოს ${formatted} მონაკვეთი`, timestampLabel: formatted },
    ]);
    setLoading(true);

    try {
      const res = await api.ai.generateTimestampNote(lessonId, cleanSeconds);
      const replyText = (res?.reply || '').trim();
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: replyText || 'ამ მონაკვეთზე დამატებითი განმარტება ვერ მოიძებნა.',
          timestampLabel: formatted,
        },
      ]);
    } catch (err) {
      setError(err?.message || 'AI ასისტენტთან დაკავშირება ვერ მოხერხდა.');
    } finally {
      setLoading(false);
    }
  }, [lessonId, formatTime]);

  useEffect(() => {
    setMessages([]);
    setInput('');
    setError('');
    lastExplainedKeyRef.current = '';
  }, [lessonId]);

  useEffect(() => {
    const handlePointerMove = (e) => {
      const state = interactionRef.current;
      if (!state) return;

      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      const parentRect = cardRef.current?.parentElement?.getBoundingClientRect();
      const maxW = parentRect ? Math.max(320, parentRect.width - 32) : 680;
      const maxH = parentRect ? Math.max(260, parentRect.height - 110) : 620;

      if (state.mode === 'move') {
        const minX = parentRect ? -(parentRect.width - state.startWidth - 28) : -400;
        const maxX = 16;
        const minY = parentRect ? -(parentRect.height - state.startHeight - 108) : -380;
        const maxY = 64;
        setOffset({
          x: Math.min(maxX, Math.max(minX, state.origOffsetX + dx)),
          y: Math.min(maxY, Math.max(minY, state.origOffsetY + dy)),
        });
        return;
      }

      let nextWidth = state.origWidth;
      let nextHeight = state.origHeight;
      if (state.mode === 'top' || state.mode === 'top-left') {
        nextHeight = Math.min(maxH, Math.max(240, state.origHeight - dy));
      }
      if (state.mode === 'left' || state.mode === 'top-left') {
        nextWidth = Math.min(maxW, Math.max(300, state.origWidth - dx));
      }
      setSize({ width: nextWidth, height: nextHeight });
    };

    const handlePointerUp = () => {
      if (!interactionRef.current) return;
      interactionRef.current = null;
      setIsInteracting(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const startInteraction = (mode, e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const rect = cardRef.current?.getBoundingClientRect();
    interactionRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origWidth: size.width,
      origHeight: size.height,
      origOffsetX: offset.x,
      origOffsetY: offset.y,
      startWidth: rect?.width || size.width,
      startHeight: rect?.height || size.height,
    };
    setIsInteracting(true);
  };

  useEffect(() => {
    if (isOpen) {
      explainSegment(timestampSeconds, false);
    }
  }, [isOpen, timestampSeconds, explainSegment]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading, isOpen]);

  const handleSendFollowup = async (presetText) => {
    const clean = (presetText ?? input).trim();
    if (!clean || loading) return;

    if (!api.auth.getToken()) {
      setError('კითხვის დასასმელად გთხოვთ გაიაროთ ავტორიზაცია.');
      return;
    }

    setError('');
    if (presetText === undefined) setInput('');
    const historySnapshot = messages
      .filter((m) => m.role === 'user' || m.role === 'model')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setLoading(true);

    try {
      const contextualMessage = `[ვიდეოს დროის მონაკვეთი ${timeLabel}${lessonTitle ? ` — „${lessonTitle}“` : ''}] ${clean}`;
      const res = await api.ai.chat(
        isGuid(courseId) ? courseId : null,
        isGuid(lessonId) ? lessonId : null,
        contextualMessage,
        historySnapshot
      );
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: (res?.reply || '').trim() || 'პასუხი ვერ მოიძებნა.' },
      ]);
    } catch (err) {
      setError(err?.message || 'AI პასუხის მიღება ვერ მოხერხდა.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      ref={cardRef}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onMouseMove={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      className={`absolute bottom-24 right-4 sm:right-6 z-30 flex flex-col rounded-2xl bg-[#131B2E]/95 backdrop-blur-xl border border-white/15 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] text-white overflow-hidden select-text ${
        isInteracting ? 'ring-2 ring-[#00CBB8]/60' : 'animate-in fade-in slide-in-from-bottom-3 duration-200'
      }`}
      style={{
        width: `min(${Math.round(size.width)}px, calc(100% - 2rem))`,
        height: `min(${Math.round(size.height)}px, calc(100% - 6.75rem))`,
        transform: `translate3d(${Math.round(offset.x)}px, ${Math.round(offset.y)}px, 0)`,
        userSelect: 'text',
        WebkitUserSelect: 'text',
      }}
    >
      {/* Top Elastic Resize Handle (Pull upward to expand vertically) */}
      <div
        onPointerDown={(e) => startInteraction('top', e)}
        title="გაწიეთ ზევით/ქვევით სიმაღლის შესაცვლელად"
        className="h-2.5 w-full cursor-ns-resize flex items-center justify-center bg-white/[0.03] hover:bg-[#00CBB8]/25 transition-colors shrink-0 group/topres"
      >
        <span className="w-10 h-1 rounded-full bg-white/25 group-hover/topres:bg-[#00CBB8] transition-colors" />
      </div>

      {/* Left Edge & Top-Left Corner Elastic Resize Handles */}
      <div
        onPointerDown={(e) => startInteraction('left', e)}
        title="გაწიეთ მარცხნივ სიგანის შესაცვლელად"
        className="absolute top-3 bottom-3 left-0 w-2 cursor-ew-resize hover:bg-[#00CBB8]/35 transition-colors z-10"
      />
      <div
        onPointerDown={(e) => startInteraction('top-left', e)}
        title="გაწიეთ დიაგონალზე ზომის შესაცვლელად"
        className="absolute top-0 left-0 w-3.5 h-3.5 cursor-nwse-resize z-20"
      />

      {/* Draggable Header (Drag to move window up or anywhere inside player) */}
      <div
        onPointerDown={(e) => {
          if (e.target.closest('button')) return;
          startInteraction('move', e);
        }}
        title="გადააადგილეთ მაუსით ზევით ან გვერდით"
        className="px-4 py-2.5 bg-gradient-to-r from-[#4F46E5]/30 via-[#1E293B]/90 to-[#131B2E] border-b border-white/10 flex items-center justify-between gap-2 shrink-0 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#4F46E5] flex items-center justify-center shrink-0 shadow-sm">
            <Hand className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-white truncate">AI ასისტენტი</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#00CBB8]/20 text-[#00CBB8] border border-[#00CBB8]/30 text-[10px] font-mono font-bold">
                <Clock className="w-2.5 h-2.5" />
                {timeLabel}
              </span>
            </div>
            <p className="text-[10px] text-slate-300 truncate">
              {lessonTitle || 'მიმდინარე მონაკვეთის განმარტება'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              const nextSec = onRefreshTimestamp ? onRefreshTimestamp() : timestampSeconds;
              explainSegment(nextSec, true);
            }}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
            title="ახლანდელი მონაკვეთის თავიდან ახსნა"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="დახურვა"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 min-h-[120px] overflow-y-auto p-3.5 space-y-2.5 text-xs">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-[#4F46E5] text-white rounded-br-sm'
                  : 'bg-white/10 border border-white/10 text-slate-100 rounded-bl-sm'
              }`}
            >
              {msg.role === 'model' && (
                <div className="flex items-center gap-1 text-[10px] font-bold text-[#00CBB8] mb-1">
                  <Sparkles className="w-3 h-3" />
                  <span>AI განმარტება{msg.timestampLabel ? ` (${msg.timestampLabel})` : ''}</span>
                </div>
              )}
              {msg.text}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/10 border border-white/10 text-slate-200">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00CBB8]" />
              <span>AI ხსნის {timeLabel} მონაკვეთს...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Quick follow-up chips + input */}
      <div className="px-3.5 pb-3 pt-2 border-t border-white/10 bg-black/30 space-y-2 shrink-0">
        {messages.length > 0 && !loading && (
          <div className="flex flex-wrap gap-1.5">
            {QUICK_FOLLOWUPS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSendFollowup(q)}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-[#4F46E5]/50 border border-white/10 text-[10px] font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendFollowup();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="დასვით დამატებითი კითხვა ამ მონაკვეთზე..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/10 border border-white/15 focus:border-[#00CBB8] outline-none text-xs text-white placeholder-slate-400"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="p-2 rounded-xl bg-[#4F46E5] hover:bg-[#3525CD] disabled:opacity-40 text-white transition-colors shrink-0 cursor-pointer"
            title="გაგზავნა"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}

export default PlayerAiHandRaiseChat;
