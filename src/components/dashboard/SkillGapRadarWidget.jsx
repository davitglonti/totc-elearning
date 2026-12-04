import React, { useState, useEffect, useCallback } from 'react';
import {
  Target, RefreshCw, Play, CheckCircle2, AlertTriangle, Sparkles, Loader2
} from 'lucide-react';
import { api } from '../../services/api';

function MiniRadarSvg({ topics }) {
  const displayTopics = (topics || []).slice(0, 6);
  if (displayTopics.length < 3) return null;

  const width = 250;
  const height = 210;
  const cx = width / 2;
  const cy = height / 2;
  const maxR = 62;
  const count = displayTopics.length;

  const getPoint = (idx, ratio) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const rings = [0.33, 0.66, 1.0];
  const dataPoints = displayTopics.map((t, idx) => getPoint(idx, Math.max(0.12, (t.masteryPercentage || 0) / 100)));
  const polygonStr = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="flex items-center justify-center">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-56 h-48 sm:w-60 sm:h-52">
        {rings.map((r) => {
          const ringPts = displayTopics.map((_, idx) => {
            const p = getPoint(idx, r);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={r}
              points={ringPts}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="1"
            />
          );
        })}

        {displayTopics.map((_, idx) => {
          const end = getPoint(idx, 1);
          return (
            <line
              key={idx}
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke="#E2E8F0"
              strokeWidth="1"
            />
          );
        })}

        <polygon
          points={polygonStr}
          fill="rgba(79, 70, 229, 0.18)"
          stroke="#4F46E5"
          strokeWidth="2"
        />

        {dataPoints.map((p, idx) => {
          const pct = displayTopics[idx].masteryPercentage || 0;
          const color = pct >= 80 ? '#10B981' : pct >= 55 ? '#F59E0B' : '#EF4444';
          const labelPt = getPoint(idx, 1.24);
          const shortTitle = (displayTopics[idx].topicName || '').slice(0, 12);
          return (
            <g key={idx}>
              <circle cx={p.x} cy={p.y} r="4" fill={color} stroke="#FFFFFF" strokeWidth="1.5" />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-[#464555] text-[8.5px] font-semibold"
              >
                {shortTitle}{displayTopics[idx].topicName?.length > 12 ? '…' : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function SkillGapRadarWidget({ onJumpToLesson, setActivePage, refreshTrigger = 0 }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadRadar = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.ai.getSkillGapRadar(null, force);
      setData(res || null);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRadar(false);
  }, [loadRadar, refreshTrigger]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex items-center justify-center min-h-[260px]">
        <div className="flex items-center gap-2 text-xs text-[#777587] font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
          <span>ანალიზდება სუსტი წერტილების რუკა...</span>
        </div>
      </div>
    );
  }

  const topics = data?.topics || [];
  const weakTopics = data?.weakTopics || [];
  const strongTopics = data?.strongTopics || [];
  const overall = data?.overallMasteryPercentage || 0;

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-xs flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] border border-[#10B981]/25 text-[#006C49] flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#131B2E] truncate">
              AI სუსტი წერტილების რუკა
            </h3>
            <p className="text-[11px] text-[#777587]">
              თემების ათვისება ქვიზებიდან და პირდაპირი წამის ლინკები
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
            overall >= 80
              ? 'bg-[#ECFDF5] text-[#006C49]'
              : overall >= 55
                ? 'bg-amber-50 text-amber-800'
                : 'bg-[#EEF2FF] text-[#3525CD]'
          }`}>
            {overall}% ათვისება
          </span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadRadar(true)}
            className="p-1.5 rounded-xl bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#3525CD] transition-colors cursor-pointer disabled:opacity-50"
            title="რუკის განახლება"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* AI Coaching Summary */}
      {data?.aiSummary && (
        <div className="p-3 rounded-xl bg-[#F2F3FF] border border-[#4F46E5]/15 flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
          <p className="text-xs text-[#131B2E] leading-relaxed">
            {data.aiSummary}
          </p>
        </div>
      )}

      {topics.length === 0 ? (
        <div className="flex-1 rounded-2xl bg-[#FAF8FF] border border-[#E2E8F0] p-5 text-center flex flex-col items-center justify-center gap-2">
          <Target className="w-7 h-7 text-[#777587]" />
          <p className="text-xs text-[#464555] max-w-xs">
            გაიარეთ პირველი ქვიზი ან ლექცია და აქ გამოჩნდება თემების სიძლიერის რუკა.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Radar Chart (when >=3 topics) + Topic Mastery Bars */}
          <div className={`grid grid-cols-1 ${topics.length >= 3 ? 'sm:grid-cols-12' : ''} gap-4 items-center`}>
            {topics.length >= 3 && (
              <div className="sm:col-span-5">
                <MiniRadarSvg topics={topics} />
              </div>
            )}

            <div className={`${topics.length >= 3 ? 'sm:col-span-7' : ''} space-y-2.5`}>
              {topics.slice(0, 5).map((topic) => {
                const barColor =
                  topic.masteryPercentage >= 80
                    ? 'bg-[#10B981]'
                    : topic.masteryPercentage >= 55
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                const textColor =
                  topic.masteryPercentage >= 80
                    ? 'text-[#006C49]'
                    : topic.masteryPercentage >= 55
                      ? 'text-amber-700'
                      : 'text-rose-700';

                return (
                  <div key={topic.lessonId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#131B2E] truncate">{topic.topicName}</span>
                      <span className={`font-bold shrink-0 ${textColor}`}>{topic.masteryPercentage}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#E2E7FF] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${Math.max(6, topic.masteryPercentage)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Actionable Weak Topics with Direct Timestamp Jump */}
          {weakTopics.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>გასაძლიერებელი თემები — პირდაპირი გადასვლა</span>
              </p>
              <div className="space-y-2">
                {weakTopics.slice(0, 3).map((topic) => (
                  <div
                    key={topic.lessonId}
                    className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#131B2E] truncate">
                        {topic.topicName} ({topic.masteryPercentage}%)
                      </p>
                      <p className="text-[11px] text-[#464555] line-clamp-1">{topic.advice}</p>
                    </div>
                    {onJumpToLesson && (
                      <button
                        type="button"
                        onClick={() => onJumpToLesson(
                          topic.courseId,
                          topic.courseTitle,
                          topic.lessonId,
                          topic.timestampSeconds || 0
                        )}
                        className="px-3 py-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#3525CD] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-white" />
                        <span>ნახე {topic.timestampLabel}-ზე</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Strong Topics Pills */}
          {strongTopics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-[#006C49] inline-flex items-center gap-1 mr-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>ძლიერი:</span>
              </span>
              {strongTopics.slice(0, 3).map((t) => (
                <span
                  key={t.lessonId}
                  className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#10B981]/30 text-[#006C49] text-[10px] font-bold truncate max-w-[180px]"
                >
                  {t.topicName} • {t.masteryPercentage}%
                </span>
              ))}
            </div>
          )}

          {!data?.hasAiAccess && setActivePage && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
              <span className="text-[11px] text-[#464555]">
                AI პერსონალური რჩევები და სრული ანალიზი AI Pro-ში
              </span>
              <button
                type="button"
                onClick={() => {
                  setActivePage('membership');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-[11px] font-extrabold text-[#4F46E5] hover:underline shrink-0 cursor-pointer"
              >
                გააქტიურება →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default SkillGapRadarWidget;
