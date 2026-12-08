import React, { useMemo } from 'react';
import {
  Play, Flame, Trophy, Target, Clock, BookOpen, Sparkles,
  FileText, Compass, Award, CheckCircle, ArrowRight, Bot, Star
} from 'lucide-react';

export const BADGE_VISUALS = {
  watch: {
    icon: Clock,
    activeBg: 'bg-sky-100 text-sky-700',
    ring: 'border-sky-200 bg-gradient-to-br from-sky-50/75 to-white',
  },
  lesson: {
    icon: BookOpen,
    activeBg: 'bg-blue-100 text-blue-700',
    ring: 'border-blue-200 bg-gradient-to-br from-blue-50/75 to-white',
  },
  course: {
    icon: Compass,
    activeBg: 'bg-cyan-100 text-cyan-700',
    ring: 'border-cyan-200 bg-gradient-to-br from-cyan-50/75 to-white',
  },
  streak: {
    icon: Flame,
    activeBg: 'bg-orange-100 text-orange-600',
    ring: 'border-orange-200 bg-gradient-to-br from-orange-50/75 to-white',
  },
  note: {
    icon: FileText,
    activeBg: 'bg-violet-100 text-violet-700',
    ring: 'border-violet-200 bg-gradient-to-br from-violet-50/75 to-white',
  },
  quiz: {
    icon: Sparkles,
    activeBg: 'bg-purple-100 text-purple-700',
    ring: 'border-purple-200 bg-gradient-to-br from-purple-50/75 to-white',
  },
  flash: {
    icon: Play,
    activeBg: 'bg-indigo-100 text-[#3525CD]',
    ring: 'border-indigo-200 bg-gradient-to-br from-indigo-50/75 to-white',
  },
  rate: {
    icon: Star,
    activeBg: 'bg-amber-100 text-amber-700',
    ring: 'border-amber-200 bg-gradient-to-br from-amber-50/75 to-white',
  },
  goal: {
    icon: Target,
    activeBg: 'bg-emerald-100 text-[#006C49]',
    ring: 'border-emerald-200 bg-gradient-to-br from-emerald-50/75 to-white',
  },
  ai: {
    icon: Bot,
    activeBg: 'bg-indigo-100 text-[#3525CD]',
    ring: 'border-indigo-200 bg-gradient-to-br from-indigo-50/75 to-white',
  },
  cert: {
    icon: Award,
    activeBg: 'bg-teal-100 text-totc-teal',
    ring: 'border-teal-200 bg-gradient-to-br from-teal-50/75 to-white',
  },
};

export function getBadgeVisual(badge) {
  const key = String(badge?.key || badge?.Key || '').toLowerCase();
  if (key.includes('watch')) return BADGE_VISUALS.watch;
  if (key.includes('lesson')) return BADGE_VISUALS.lesson;
  if (key.includes('course_done') || key.includes('cert')) return BADGE_VISUALS.cert;
  if (key.includes('course')) return BADGE_VISUALS.course;
  if (key.includes('streak') || key.includes('days')) return BADGE_VISUALS.streak;
  if (key.includes('note')) return BADGE_VISUALS.note;
  if (key.includes('quiz')) return BADGE_VISUALS.quiz;
  if (key.includes('flash')) return BADGE_VISUALS.flash;
  if (key.includes('rate')) return BADGE_VISUALS.rate;
  if (key.includes('week')) return BADGE_VISUALS.goal;
  if (key.includes('ai')) return BADGE_VISUALS.ai;
  const cat = String(badge?.category || badge?.Category || '').toLowerCase();
  if (cat === 'streak') return BADGE_VISUALS.streak;
  if (cat === 'goal') return BADGE_VISUALS.goal;
  if (cat === 'certificate') return BADGE_VISUALS.cert;
  return BADGE_VISUALS.flash;
}

export const ACHIEVEMENT_FILTER_TABS = [
  { id: 'all', label: 'ყველა' },
  { id: 'unlocked', label: 'შესრულებული' },
  { id: 'locked', label: 'დარჩენილი' },
  { id: 'streak', label: 'სტრიქი' },
  { id: 'mastery', label: 'ოსტატობა' },
  { id: 'certificate', label: 'სერტიფიკატი' },
];

export function normalizeQuest(b) {
  return {
    key: b.key ?? b.Key,
    title: b.title ?? b.Title,
    description: b.description ?? b.Description,
    category: b.category ?? b.Category ?? 'mastery',
    xpReward: Number(b.xpReward ?? b.XpReward ?? 30),
    actionKey: b.actionKey ?? b.ActionKey ?? 'continue-course',
    actionLabel: b.actionLabel ?? b.ActionLabel ?? 'გაგრძელება',
    unlocked: Boolean(b.unlocked ?? b.Unlocked),
    progressCurrent: Number(b.progressCurrent ?? b.ProgressCurrent ?? 0),
    progressTarget: Math.max(1, Number(b.progressTarget ?? b.ProgressTarget ?? 1)),
    progressPercent: Number(b.progressPercent ?? b.ProgressPercent ?? 0),
  };
}

export function normalizeLevels(watchStats, totalCompletedLessons = 0) {
  const rawLevels = watchStats?.levels ?? watchStats?.Levels;
  if (Array.isArray(rawLevels) && rawLevels.length > 0) {
    return rawLevels.map((lvl) => {
      const quests = Array.isArray(lvl.quests ?? lvl.Quests)
        ? (lvl.quests ?? lvl.Quests).map(normalizeQuest)
        : [];
      return {
        levelNumber: Number(lvl.levelNumber ?? lvl.LevelNumber ?? 1),
        title: lvl.title ?? lvl.Title ?? 'დამწყები მკვლევარი',
        subtitle: lvl.subtitle ?? lvl.Subtitle ?? '',
        isUnlocked: Boolean(lvl.isUnlocked ?? lvl.IsUnlocked),
        isCompleted: Boolean(lvl.isCompleted ?? lvl.IsCompleted),
        completedQuestsCount: Number(lvl.completedQuestsCount ?? lvl.CompletedQuestsCount ?? 0),
        totalQuestsCount: Number(lvl.totalQuestsCount ?? lvl.TotalQuestsCount ?? quests.length),
        progressPercent: Number(lvl.progressPercent ?? lvl.ProgressPercent ?? 0),
        rewardEnabled: Boolean(lvl.rewardEnabled ?? lvl.RewardEnabled),
        rewardType: lvl.rewardType ?? lvl.RewardType ?? 'open',
        rewardTitle: lvl.rewardTitle ?? lvl.RewardTitle ?? 'ჯილდო მალე დაემატება',
        rewardDescription: lvl.rewardDescription ?? lvl.RewardDescription ?? '',
        rewardValue: Number(lvl.rewardValue ?? lvl.RewardValue ?? 0),
        quests,
      };
    });
  }

  return [
    {
      levelNumber: 1,
      title: 'დამწყები მკვლევარი',
      subtitle: '10 საბაზისო დავალება პლატფორმაზე პირველი ნაბიჯებისთვის',
      isUnlocked: true,
      isCompleted: false,
      completedQuestsCount: totalCompletedLessons >= 1 ? 1 : 0,
      totalQuestsCount: 10,
      progressPercent: totalCompletedLessons >= 1 ? 10 : 0,
      rewardEnabled: false,
      rewardType: 'open',
      rewardTitle: 'ჯილდო მალე დაემატება',
      rewardDescription: 'დონე 1-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს',
      rewardValue: 0,
      quests: [
        {
          key: 'l1_lesson_1',
          title: 'პირველი ლექცია',
          description: 'დაასრულეთ პირველი ლექცია',
          category: 'mastery',
          xpReward: 40,
          actionKey: 'continue-course',
          actionLabel: 'ლექციის გახსნა',
          unlocked: totalCompletedLessons >= 1,
          progressCurrent: totalCompletedLessons >= 1 ? 1 : 0,
          progressTarget: 1,
          progressPercent: totalCompletedLessons >= 1 ? 100 : 0,
        },
      ],
    },
  ];
}

export function getEarnedBadgesAcrossLevels(watchStats, totalCompletedLessons = 0) {
  const levels = normalizeLevels(watchStats, totalCompletedLessons);
  const earned = [];
  let totalQuests = 0;

  levels.forEach((lvl) => {
    const quests = Array.isArray(lvl.quests) ? lvl.quests : [];
    totalQuests += lvl.totalQuestsCount || quests.length;
    quests.forEach((q) => {
      if (q.unlocked) {
        earned.push({ ...q, levelNumber: lvl.levelNumber, levelTitle: lvl.title });
      }
    });
  });

  const levelNumber = Number(watchStats?.levelNumber ?? watchStats?.LevelNumber ?? 1);
  const totalXp = Number(watchStats?.totalXp ?? watchStats?.TotalXp ?? 0);
  return { earned, totalQuests, levelNumber, totalXp, levels };
}

export function EarnedBadgesShowcaseBar({
  watchStats,
  totalCompletedLessons = 0,
  onOpenAchievementsPage,
}) {
  const { earned, totalQuests, levelNumber, totalXp } = useMemo(
    () => getEarnedBadgesAcrossLevels(watchStats, totalCompletedLessons),
    [watchStats, totalCompletedLessons]
  );

  const visibleEarned = earned.slice(0, 10);
  const hiddenCount = Math.max(0, earned.length - visibleEarned.length);

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-xs mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-center gap-3 shrink-0">
        <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-500 shrink-0">
          <Trophy className="w-5 h-5" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs sm:text-sm font-extrabold text-[#131B2E]">
              მოპოვებული ბეჯები ({earned.length}/{totalQuests})
            </h4>
            <span className="px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#3525CD] text-[10px] font-extrabold border border-[#C7D2FE]/70">
              LVL {levelNumber} • {totalXp.toLocaleString('ka-GE')} XP
            </span>
          </div>
          <p className="text-[11px] text-[#777587] mt-0.5">
            {earned.length > 0
              ? 'დააჭირეთ ნებისმიერ ბეჯს დეტალებისა და გაზიარებისთვის'
              : 'დაასრულეთ პირველი ლექცია ან ქვიზი პირველი ბეჯის მოსაპოვებლად'}
          </p>
        </div>
      </div>

      {visibleEarned.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          {visibleEarned.map((badge) => {
            const visual = getBadgeVisual(badge);
            const BadgeIcon = visual.icon;
            return (
              <button
                key={badge.key}
                type="button"
                onClick={() => onOpenAchievementsPage && onOpenAchievementsPage(badge.key)}
                title={`დონე ${badge.levelNumber}: ${badge.title} (+${badge.xpReward} XP) — ${badge.description}`}
                className={`group inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl border transition-all cursor-pointer hover:shadow-sm ${visual.ring}`}
              >
                <span className={`relative w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${visual.activeBg}`}>
                  <BadgeIcon className="w-3.5 h-3.5" />
                  <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#006C49] text-white flex items-center justify-center ring-2 ring-white">
                    <CheckCircle className="w-2.5 h-2.5" />
                  </span>
                </span>
                <span className="text-left min-w-0">
                  <span className="block text-[11px] font-bold text-[#131B2E] group-hover:text-[#3525CD] max-w-[130px] truncate">
                    {badge.title}
                  </span>
                  <span className="block text-[9px] font-bold text-[#006C49]">
                    დონე {badge.levelNumber} • +{badge.xpReward} XP
                  </span>
                </span>
              </button>
            );
          })}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenAchievementsPage && onOpenAchievementsPage(null)}
              className="px-3 py-2 rounded-xl bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#3525CD] text-[11px] font-extrabold border border-[#C7D2FE] cursor-pointer transition-colors"
            >
              +{hiddenCount} სხვა ბეჯი
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenAchievementsPage && onOpenAchievementsPage(null)}
            className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-[#464555] text-[11px] font-bold border border-[#E2E8F0] inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>ყველა</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onOpenAchievementsPage && onOpenAchievementsPage(null)}
          className="px-4 py-2 rounded-xl bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#3525CD] text-xs font-bold inline-flex items-center gap-1.5 self-start lg:self-center cursor-pointer transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>ბეჯების დათვალიერება</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export default function StudentAchievementsSection({
  watchStats,
  totalCompletedLessons = 0,
  onOpenAchievementsPage,
}) {
  const levels = useMemo(
    () => normalizeLevels(watchStats, totalCompletedLessons),
    [watchStats, totalCompletedLessons]
  );

  const levelNumber = Number(watchStats?.levelNumber ?? watchStats?.LevelNumber ?? 1);
  const currentLevel = levels.find((l) => l.levelNumber === levelNumber) || levels[0];
  const questList = currentLevel?.quests || [];
  const unlockedCount = currentLevel?.completedQuestsCount ?? questList.filter((b) => b.unlocked).length;
  const totalQuestsInLevel = currentLevel?.totalQuestsCount ?? questList.length;
  const levelProgressPercent = currentLevel?.progressPercent ?? 0;
  const totalXp = Number(watchStats?.totalXp ?? watchStats?.TotalXp ?? 0);

  const sidebarBadges = useMemo(() => {
    const unlocked = questList.filter((b) => b.unlocked);
    const locked = questList
      .filter((b) => !b.unlocked)
      .sort((a, b) => b.progressPercent - a.progressPercent);
    return [...unlocked.slice(0, 2), ...locked].slice(0, 4);
  }, [questList]);

  return (
    <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="text-sm font-bold text-[#131B2E]">მიღწევები &amp; დონე {levelNumber}</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
            {unlockedCount} / {totalQuestsInLevel}
          </span>
        </div>

        <div className="rounded-xl bg-gradient-to-r from-[#EEF2FF] via-[#F5F3FF] to-[#FAF8FF] border border-[#C7D2FE]/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-[#3525CD] text-white text-[10px] font-extrabold shrink-0">
                LVL {levelNumber}
              </span>
              <span className="text-xs font-bold text-[#131B2E] truncate">
                {currentLevel?.title || 'დამწყები მკვლევარი'}
              </span>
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
              <span>დონე {levelNumber}-ის პროგრესი</span>
              <span className="font-bold text-[#3525CD]">{levelProgressPercent}%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {sidebarBadges.map((badge) => {
          const visual = getBadgeVisual(badge);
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
                  <span>შესრულებულია ✓</span>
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
        <span>დონეებისა და ჯილდოების ნახვა</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
