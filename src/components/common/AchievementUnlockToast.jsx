import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, CheckCircle, Sparkles, Trophy, X, ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { getBadgeVisual, normalizeLevels } from '../student/StudentAchievementsSection';

const STORAGE_PREFIX = 'totc_seen_achievements_v1_';
const TOAST_AUTO_DISMISS_MS = 7000;
const MAX_VISIBLE_TOASTS = 3;
const PASSIVE_CHECK_THROTTLE_MS = 10000;

function getSeenStorageKey(userId) {
  return `${STORAGE_PREFIX}${userId}`;
}

function readSeenKeys(userId) {
  try {
    const raw = localStorage.getItem(getSeenStorageKey(userId));
    if (raw === null) return null; // Not initialized yet
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return null;
  }
}

function writeSeenKeys(userId, seenSet) {
  try {
    localStorage.setItem(getSeenStorageKey(userId), JSON.stringify(Array.from(seenSet)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function ToastCard({ toast, onDismiss, onNavigate }) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setTimeout(() => {
      onDismiss(toast.toastId);
    }, TOAST_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [paused, toast.toastId, onDismiss]);

  const isLevelDone = toast.kind === 'level';
  const visual = isLevelDone
    ? {
        icon: Trophy,
        activeBg: 'bg-amber-100 text-amber-700',
        ring: 'border-amber-200 bg-gradient-to-br from-amber-50/90 via-white to-white',
      }
    : getBadgeVisual(toast);
  const Icon = visual.icon || Award;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`pointer-events-auto relative overflow-hidden w-[calc(100vw-2rem)] max-w-[370px] rounded-2xl border p-4 shadow-[0_20px_50px_-14px_rgba(19,27,46,0.28)] backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-4 ${visual.ring}`}
    >
      {/* Top highlight bar */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#4F46E5] via-[#00C896] to-[#F59E0B]" />

      <div className="flex items-start gap-3">
        {/* Badge Icon with checkmark */}
        <div className="relative shrink-0 mt-0.5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shadow-2xs ${visual.activeBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#006C49] text-white border-2 border-white flex items-center justify-center shadow-xs">
            <CheckCircle className="w-3 h-3" />
          </span>
        </div>

        {/* Text content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#006C49]">
              <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
              <span>
                {isLevelDone
                  ? `დონე ${toast.levelNumber} დასრულდა!`
                  : `დონე ${toast.levelNumber} • მიღწევა შესრულდა!`}
              </span>
            </span>

            <button
              type="button"
              onClick={() => onDismiss(toast.toastId)}
              aria-label="შეტყობინების დახურვა"
              className="p-1 -mr-1 -mt-1 rounded-lg text-[#777587] hover:text-[#131B2E] hover:bg-slate-100/80 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-1 flex items-center gap-2 flex-wrap">
            <h4 className="text-sm font-extrabold text-[#131B2E] leading-snug">
              {toast.title}
            </h4>
            {toast.xpReward > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#3525CD] border border-[#C7D2FE]/70 text-[10px] font-extrabold shrink-0">
                +{toast.xpReward} XP
              </span>
            )}
          </div>

          {toast.description && (
            <p className="mt-0.5 text-xs text-[#464555] leading-snug line-clamp-2">
              {toast.description}
            </p>
          )}

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onNavigate(toast)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3525CD] hover:text-[#4F46E5] transition-colors cursor-pointer"
            >
              <span>მიღწევების ნახვა</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10px] font-semibold text-[#777587]">
              {paused ? 'დაპაუზებულია' : 'შესრულებულია ✓'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AchievementUnlockToast({ currentUser, activePage, onOpenAchievements }) {
  const userId = currentUser?.id || currentUser?.userId || null;
  const [toasts, setToasts] = useState([]);
  const inFlightRef = useRef(false);
  const pendingRecheckRef = useRef(false);
  const debounceTimerRef = useRef(null);
  const lastPassiveCheckAtRef = useRef(0);
  const sessionEnqueuedKeysRef = useRef(new Set());

  const dismissToast = useCallback((toastId) => {
    setToasts((prev) => prev.filter((item) => item.toastId !== toastId));
  }, []);

  const handleNavigate = useCallback(
    (toast) => {
      dismissToast(toast.toastId);
      try {
        if (toast.key && toast.kind !== 'level') {
          sessionStorage.setItem('totc_focus_badge_key', toast.key);
        }
        if (toast.levelNumber) {
          sessionStorage.setItem('totc_focus_level_number', String(toast.levelNumber));
        }
      } catch {
        // Ignore sessionStorage errors
      }
      if (typeof onOpenAchievements === 'function') {
        onOpenAchievements(toast);
      }
    },
    [dismissToast, onOpenAchievements]
  );

  const checkAchievements = useCallback(async () => {
    if (!userId || typeof api.learning?.getStudentWatchStats !== 'function') return;

    if (inFlightRef.current) {
      pendingRecheckRef.current = true;
      return;
    }

    inFlightRef.current = true;
    try {
      const stats = await api.learning.getStudentWatchStats();
      if (!stats) return;

      window.dispatchEvent(new CustomEvent('totc-achievements-updated', { detail: stats }));

      const levels = normalizeLevels(stats);
      const unlockedQuests = [];
      const completedLevels = [];

      levels.forEach((lvl) => {
        (lvl.quests || []).forEach((q) => {
          if (q.unlocked && q.key) {
            unlockedQuests.push({
              ...q,
              levelNumber: lvl.levelNumber,
              levelTitle: lvl.title,
              kind: 'quest',
            });
          }
        });
        if (lvl.isCompleted) {
          completedLevels.push({
            key: `__level_${lvl.levelNumber}_done`,
            title: `დონე ${lvl.levelNumber}: ${lvl.title}`,
            description: lvl.rewardEnabled && lvl.rewardTitle
              ? `ჯილდო გახსნილია: ${lvl.rewardTitle}`
              : 'ყველა დავალება წარმატებით შესრულდა!',
            xpReward: 0,
            levelNumber: lvl.levelNumber,
            levelTitle: lvl.title,
            kind: 'level',
          });
        }
      });

      const existingSeen = readSeenKeys(userId);
      if (existingSeen === null) {
        // Seed baseline on first load for this user/browser without spamming old achievements
        const baseline = new Set([
          ...unlockedQuests.map((q) => q.key),
          ...completedLevels.map((l) => l.key),
        ]);
        writeSeenKeys(userId, baseline);
        baseline.forEach((k) => sessionEnqueuedKeysRef.current.add(k));
        return;
      }

      const newlyUnlocked = [
        ...unlockedQuests.filter(
          (q) => !existingSeen.has(q.key) && !sessionEnqueuedKeysRef.current.has(q.key)
        ),
        ...completedLevels.filter(
          (l) => !existingSeen.has(l.key) && !sessionEnqueuedKeysRef.current.has(l.key)
        ),
      ];

      if (newlyUnlocked.length > 0) {
        const nextSeen = new Set(existingSeen);
        newlyUnlocked.forEach((item) => {
          nextSeen.add(item.key);
          sessionEnqueuedKeysRef.current.add(item.key);
        });
        writeSeenKeys(userId, nextSeen);

        const baseNow = Date.now();
        const newToastItems = newlyUnlocked.map((item, idx) => ({
          ...item,
          toastId: `${item.key}_${baseNow}_${idx}`,
        }));

        setToasts((prev) => [...prev, ...newToastItems].slice(-MAX_VISIBLE_TOASTS));
      }
    } catch {
      // Never surface background polling errors to the user
    } finally {
      inFlightRef.current = false;
      if (pendingRecheckRef.current) {
        pendingRecheckRef.current = false;
        setTimeout(() => {
          checkAchievements();
        }, 250);
      }
    }
  }, [userId]);

  useEffect(() => {
    setToasts([]);
    sessionEnqueuedKeysRef.current = new Set();
    if (!userId) return undefined;

    checkAchievements();

    const scheduleImmediateCheck = () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        checkAchievements();
      }, 320);
    };

    const handlePassiveCheck = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastPassiveCheckAtRef.current < PASSIVE_CHECK_THROTTLE_MS) return;
      lastPassiveCheckAtRef.current = now;
      scheduleImmediateCheck();
    };

    window.addEventListener('totc-achievement-check', scheduleImmediateCheck);
    window.addEventListener('totc-lesson-completed', scheduleImmediateCheck);
    window.addEventListener('totc-lesson-rating-updated', scheduleImmediateCheck);
    window.addEventListener('focus', handlePassiveCheck);
    document.addEventListener('visibilitychange', handlePassiveCheck);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      window.removeEventListener('totc-achievement-check', scheduleImmediateCheck);
      window.removeEventListener('totc-lesson-completed', scheduleImmediateCheck);
      window.removeEventListener('totc-lesson-rating-updated', scheduleImmediateCheck);
      window.removeEventListener('focus', handlePassiveCheck);
      document.removeEventListener('visibilitychange', handlePassiveCheck);
    };
  }, [userId, checkAchievements]);

  if (!userId || toasts.length === 0) return null;

  const bottomOffsetClass =
    activePage === 'course-detail' ? 'bottom-20 lg:bottom-5' : 'bottom-5';

  return (
    <div
      aria-label="მიღწევების შეტყობინებები"
      className={`fixed ${bottomOffsetClass} right-4 sm:right-5 z-[85] flex flex-col gap-3 items-end pointer-events-none`}
    >
      {toasts.map((toast) => (
        <ToastCard
          key={toast.toastId}
          toast={toast}
          onDismiss={dismissToast}
          onNavigate={handleNavigate}
        />
      ))}
    </div>
  );
}
