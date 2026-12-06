import React, { useMemo } from 'react';
import {
  Play, Flame, Trophy, Target, Clock, BookOpen, Sparkles,
  FileText, Compass, Award, CheckCircle, ArrowRight
} from 'lucide-react';

export const BADGE_VISUALS = {
  first_step: {
    icon: Play,
    activeBg: 'bg-indigo-100 text-[#3525CD]',
    ring: 'border-indigo-200 bg-gradient-to-br from-indigo-50/75 to-white',
  },
  streak_3: {
    icon: Flame,
    activeBg: 'bg-orange-100 text-orange-600',
    ring: 'border-orange-200 bg-gradient-to-br from-orange-50/75 to-white',
  },
  streak_7: {
    icon: Trophy,
    activeBg: 'bg-amber-100 text-amber-700',
    ring: 'border-amber-200 bg-gradient-to-br from-amber-50/75 to-white',
  },
  weekly_goal: {
    icon: Target,
    activeBg: 'bg-emerald-100 text-[#006C49]',
    ring: 'border-emerald-200 bg-gradient-to-br from-emerald-50/75 to-white',
  },
  watch_hours_5: {
    icon: Clock,
    activeBg: 'bg-sky-100 text-sky-700',
    ring: 'border-sky-200 bg-gradient-to-br from-sky-50/75 to-white',
  },
  lessons_10: {
    icon: BookOpen,
    activeBg: 'bg-blue-100 text-blue-700',
    ring: 'border-blue-200 bg-gradient-to-br from-blue-50/75 to-white',
  },
  quiz_master: {
    icon: Sparkles,
    activeBg: 'bg-purple-100 text-purple-700',
    ring: 'border-purple-200 bg-gradient-to-br from-purple-50/75 to-white',
  },
  note_taker: {
    icon: FileText,
    activeBg: 'bg-violet-100 text-violet-700',
    ring: 'border-violet-200 bg-gradient-to-br from-violet-50/75 to-white',
  },
  multi_explorer: {
    icon: Compass,
    activeBg: 'bg-cyan-100 text-cyan-700',
    ring: 'border-cyan-200 bg-gradient-to-br from-cyan-50/75 to-white',
  },
  certified_pro: {
    icon: Award,
    activeBg: 'bg-teal-100 text-totc-teal',
    ring: 'border-teal-200 bg-gradient-to-br from-teal-50/75 to-white',
  },
};

export const ACHIEVEMENT_FILTER_TABS = [
  { id: 'all', label: 'ყველა' },
  { id: 'unlocked', label: 'გახსნილი' },
  { id: 'locked', label: 'დარჩენილი' },
  { id: 'streak', label: 'სტრიქი' },
  { id: 'mastery', label: 'ოსტატობა' },
  { id: 'certificate', label: 'სერტიფიკატი' },
];

export const LEVEL_TIERS = [
  { level: 1, minXp: 0, title: 'დამწყები მკვლევარი' },
  { level: 2, minXp: 200, title: 'აქტიური სტუდენტი' },
  { level: 3, minXp: 500, title: 'პრაქტიკოსი' },
  { level: 4, minXp: 1000, title: 'პროფესიონალი' },
  { level: 5, minXp: 2000, title: 'სენიორ სპეციალისტი' },
  { level: 6, minXp: 4000, title: 'TOTC ექსპერტი' },
];

export function normalizeAchievements(watchStats, totalCompletedLessons = 0, certificatesCount = 0) {
  const raw = watchStats?.achievements ?? watchStats?.Achievements;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.map((b) => ({
      key: b.key ?? b.Key,
      title: b.title ?? b.Title,
      description: b.description ?? b.Description,
      category: b.category ?? b.Category ?? 'mastery',
      xpReward: Number(b.xpReward ?? b.XpReward ?? 50),
      actionKey: b.actionKey ?? b.ActionKey ?? 'continue-course',
      actionLabel: b.actionLabel ?? b.ActionLabel ?? 'გაგრძელება',
      unlocked: Boolean(b.unlocked ?? b.Unlocked),
      progressCurrent: Number(b.progressCurrent ?? b.ProgressCurrent ?? 0),
      progressTarget: Math.max(1, Number(b.progressTarget ?? b.ProgressTarget ?? 1)),
      progressPercent: Number(b.progressPercent ?? b.ProgressPercent ?? 0),
    }));
  }

  return [
    {
      key: 'first_step',
      title: 'პირველი ნაბიჯი',
      description: 'დაიწყეთ სწავლა ან დაასრულეთ პირველი ლექცია',
      category: 'onboarding',
      xpReward: 50,
      actionKey: 'continue-course',
      actionLabel: 'ლექციის გახსნა',
      unlocked: totalCompletedLessons >= 1,
      progressCurrent: totalCompletedLessons >= 1 ? 1 : 0,
      progressTarget: 1,
      progressPercent: totalCompletedLessons >= 1 ? 100 : 0,
    },
    {
      key: 'streak_3',
      title: '3-დღიანი სტრიქი',
      description: 'ისწავლეთ ზედიზედ მინიმუმ 3 დღე',
      category: 'streak',
      xpReward: 75,
      actionKey: 'continue-course',
      actionLabel: 'სწავლის გაგრძელება',
      unlocked: false,
      progressCurrent: 0,
      progressTarget: 3,
      progressPercent: 0,
    },
    {
      key: 'weekly_goal',
      title: 'კვირის მიზანი',
      description: 'შეასრულეთ მიმდინარე კვირის სასწავლო მიზანი',
      category: 'goal',
      xpReward: 100,
      actionKey: 'settings-goal',
      actionLabel: 'მიზნის ნახვა',
      unlocked: false,
      progressCurrent: 0,
      progressTarget: 100,
      progressPercent: 0,
    },
    {
      key: 'certified_pro',
      title: 'სერტიფიცირებული',
      description: 'მოიპოვეთ პირველი ოფიციალური სერტიფიკატი',
      category: 'certificate',
      xpReward: 200,
      actionKey: 'certificates',
      actionLabel: 'სერტიფიკატები',
      unlocked: certificatesCount >= 1,
      progressCurrent: certificatesCount >= 1 ? 1 : 0,
      progressTarget: 1,
      progressPercent: certificatesCount >= 1 ? 100 : 0,
    },
  ];
}

export default function StudentAchievementsSection({
  watchStats,
  totalCompletedLessons = 0,
  certificatesCount = 0,
  onOpenAchievementsPage,
}) {
  const badgeList = useMemo(
    () => normalizeAchievements(watchStats, totalCompletedLessons, certificatesCount),
    [watchStats, totalCompletedLessons, certificatesCount]
  );

  const unlockedCount = badgeList.filter((b) => b.unlocked).length;
  const totalXp = Number(watchStats?.totalXp ?? watchStats?.TotalXp ?? 0);
  const levelNumber = Number(watchStats?.levelNumber ?? watchStats?.LevelNumber ?? 1);
  const levelTitle = watchStats?.levelTitle ?? watchStats?.LevelTitle ?? 'დამწყები მკვლევარი';
  const nextLevelXp = Number(watchStats?.nextLevelXp ?? watchStats?.NextLevelXp ?? 200);
  const levelProgressPercent = Number(watchStats?.levelProgressPercent ?? watchStats?.LevelProgressPercent ?? 0);

  const sidebarBadges = useMemo(() => {
    const unlocked = badgeList.filter((b) => b.unlocked);
    const locked = badgeList
      .filter((b) => !b.unlocked)
      .sort((a, b) => b.progressPercent - a.progressPercent);
    return [...unlocked.slice(0, 2), ...locked].slice(0, 4);
  }, [badgeList]);

  return (
    <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="text-sm font-bold text-[#131B2E]">მიღწევები &amp; XP</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
            {unlockedCount} / {badgeList.length}
          </span>
        </div>

        <div className="rounded-xl bg-gradient-to-r from-[#EEF2FF] via-[#F5F3FF] to-[#FAF8FF] border border-[#C7D2FE]/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-[#3525CD] text-white text-[10px] font-extrabold shrink-0">
                LVL {levelNumber}
              </span>
              <span className="text-xs font-bold text-[#131B2E] truncate">{levelTitle}</span>
            </div>
            <span className="text-xs font-extrabold text-[#3525CD] shrink-0">
              {totalXp.toLocaleString('ka-GE')} XP
            </span>
          </div>
          <div className="space-y-1">
            <div className="w-full h-1.5 bg-white rounded-full overflow-hidden border border-[#C7D2FE]/60">
              <div
                className="h-full bg-gradient-to-r from-[#4F46E5] to-[#00C896] rounded-full transition-all duration-500"
                style={{ width: `${Math.max(4, Math.min(100, levelProgressPercent))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-[#464555] font-medium">
              <span>შემდეგ დონემდე</span>
              <span className="font-bold text-[#3525CD]">
                {totalXp >= nextLevelXp && levelNumber >= 6
                  ? 'მაქსიმალური დონე ⭐'
                  : `${Math.max(0, nextLevelXp - totalXp).toLocaleString('ka-GE')} XP`}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {sidebarBadges.map((badge) => {
          const visual = BADGE_VISUALS[badge.key] || BADGE_VISUALS.first_step;
          const BadgeIcon = visual.icon;
          return (
            <button
              key={badge.key}
              type="button"
              onClick={() => onOpenAchievementsPage && onOpenAchievementsPage(badge.key)}
              title={`${badge.title} — ${badge.description}`}
              className={`text-left rounded-xl p-3 border transition-all flex flex-col justify-between gap-2 cursor-pointer group ${
                badge.unlocked
                  ? `${visual.ring} shadow-2xs hover:shadow-sm`
                  : 'border-[#E2E8F0] bg-[#FAF8FF]/80 hover:border-[#4F46E5]/40 hover:bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    badge.unlocked ? visual.activeBg : 'bg-slate-200/70 text-slate-400 group-hover:text-[#4F46E5]'
                  }`}
                >
                  <BadgeIcon className="w-4 h-4" />
                </div>
                {badge.unlocked ? (
                  <span className="w-5 h-5 rounded-full bg-[#006C49] text-white flex items-center justify-center shrink-0">
                    <CheckCircle className="w-3 h-3" />
                  </span>
                ) : (
                  <span className="text-[9px] font-bold text-[#4F46E5] bg-[#EEF2FF] px-1.5 py-0.5 rounded">
                    +{badge.xpReward} XP
                  </span>
                )}
              </div>

              <div>
                <p className={`text-xs font-bold leading-snug ${badge.unlocked ? 'text-[#131B2E]' : 'text-[#464555]'}`}>
                  {badge.title}
                </p>
                <p className="text-[10px] text-[#777587] mt-0.5 line-clamp-2 leading-snug">
                  {badge.description}
                </p>
              </div>

              {!badge.unlocked ? (
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[9px] font-bold text-[#777587]">
                    <span>{badge.progressPercent}%</span>
                    <span>
                      {badge.progressCurrent}/{badge.progressTarget}
                    </span>
                  </div>
                  <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#4F46E5] rounded-full transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, badge.progressPercent))}%` }}
                    />
                  </div>
                </div>
              ) : (
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#006C49] flex items-center justify-between">
                  <span>მიღწეულია ✓</span>
                  <span className="text-[#3525CD]">+{badge.xpReward} XP</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onOpenAchievementsPage && onOpenAchievementsPage(null)}
        className="w-full py-2.5 px-3 rounded-xl bg-[#F2F3FF] hover:bg-[#4F46E5] text-[#3525CD] hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <span>მიღწევების გვერდზე გადასვლა ({badgeList.length})</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
