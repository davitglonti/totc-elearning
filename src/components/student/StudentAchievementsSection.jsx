import React, { useState, useEffect, useMemo } from 'react';
import {
  Play, Flame, Trophy, Target, Clock, BookOpen, Sparkles,
  FileText, Compass, Award, CheckCircle, Lock, ArrowRight,
  Share2, CheckCheck, X, Star
} from 'lucide-react';

const BADGE_VISUALS = {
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

const FILTER_TABS = [
  { id: 'all', label: 'ყველა' },
  { id: 'unlocked', label: 'გახსნილი' },
  { id: 'locked', label: 'დარჩენილი' },
  { id: 'streak', label: 'სტრიქი' },
  { id: 'mastery', label: 'ოსტატობა' },
  { id: 'certificate', label: 'სერტიფიკატი' },
];

export default function StudentAchievementsSection({
  watchStats,
  currentUser,
  totalCompletedLessons = 0,
  certificatesCount = 0,
  onTriggerAction,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [filterTab, setFilterTab] = useState('all');
  const [copiedBadgeKey, setCopiedBadgeKey] = useState(null);
  const [focusedBadgeKey, setFocusedBadgeKey] = useState(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const badgeList = useMemo(() => {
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
  }, [watchStats, totalCompletedLessons, certificatesCount]);

  const unlockedCount = badgeList.filter((b) => b.unlocked).length;
  const totalXp = Number(watchStats?.totalXp ?? watchStats?.TotalXp ?? 0);
  const levelNumber = Number(watchStats?.levelNumber ?? watchStats?.LevelNumber ?? 1);
  const levelTitle = watchStats?.levelTitle ?? watchStats?.LevelTitle ?? 'დამწყები მკვლევარი';
  const nextLevelXp = Number(watchStats?.nextLevelXp ?? watchStats?.NextLevelXp ?? 200);
  const levelProgressPercent = Number(watchStats?.levelProgressPercent ?? watchStats?.LevelProgressPercent ?? 0);
  const currentStreak = Number(watchStats?.currentStreakDays ?? watchStats?.CurrentStreakDays ?? 0);

  // Pick top 4 cards for the compact sidebar: unlocked first, then highest progress locked
  const sidebarBadges = useMemo(() => {
    const unlocked = badgeList.filter((b) => b.unlocked);
    const locked = badgeList
      .filter((b) => !b.unlocked)
      .sort((a, b) => b.progressPercent - a.progressPercent);
    return [...unlocked.slice(0, 2), ...locked].slice(0, 4);
  }, [badgeList]);

  const filteredModalBadges = useMemo(() => {
    if (filterTab === 'unlocked') return badgeList.filter((b) => b.unlocked);
    if (filterTab === 'locked') return badgeList.filter((b) => !b.unlocked);
    if (filterTab === 'streak') return badgeList.filter((b) => b.category === 'streak' || b.category === 'goal');
    if (filterTab === 'mastery') return badgeList.filter((b) => b.category === 'mastery' || b.category === 'onboarding');
    if (filterTab === 'certificate') return badgeList.filter((b) => b.category === 'certificate');
    return badgeList;
  }, [badgeList, filterTab]);

  const handleShareBadge = (badge) => {
    const referralCode =
      currentUser?.referralCode ||
      (currentUser?.id ? String(currentUser.id).replace(/-/g, '').slice(0, 8).toUpperCase() : '');
    const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://totc.ge';
    const shareUrl = referralCode ? `${originUrl}/ref/${referralCode}` : originUrl;
    const shareText = `🏆 TOTC აკადემიაში გავხსენი მიღწევა «${badge.title}» (+${badge.xpReward} XP) — ჩემი დონე: ${levelTitle} (${totalXp} XP). შემოუერთდით სწავლას: ${shareUrl}`;

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    setCopiedBadgeKey(badge.key);
    setTimeout(() => {
      setCopiedBadgeKey((prev) => (prev === badge.key ? null : prev));
    }, 2400);
  };

  const handleBadgeAction = (actionKey) => {
    setModalOpen(false);
    if (typeof onTriggerAction === 'function') {
      onTriggerAction(actionKey);
    }
  };

  return (
    <>
      {/* Compact Sidebar Card */}
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4">
        {/* Header + Level/XP Strip */}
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

        {/* Top 4 Actionable Badges */}
        <div className="grid grid-cols-2 gap-2.5">
          {sidebarBadges.map((badge) => {
            const visual = BADGE_VISUALS[badge.key] || BADGE_VISUALS.first_step;
            const BadgeIcon = visual.icon;
            return (
              <button
                key={badge.key}
                type="button"
                onClick={() => {
                  setFocusedBadgeKey(badge.key);
                  setFilterTab('all');
                  setModalOpen(true);
                }}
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

        {/* Open Full Achievements Modal Button */}
        <button
          type="button"
          onClick={() => {
            setFocusedBadgeKey(null);
            setFilterTab('all');
            setModalOpen(true);
          }}
          className="w-full py-2.5 px-3 rounded-xl bg-[#F2F3FF] hover:bg-[#4F46E5] text-[#3525CD] hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>ყველა მიღწევის ნახვა ({badgeList.length})</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Full Interactive Achievements & XP Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#131B2E]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-3xl max-h-[88vh] overflow-hidden shadow-2xl border border-[#E2E8F0] flex flex-col animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top XP & Rank Hero */}
            <div className="bg-gradient-to-r from-[#0F172A] via-totc-navy to-[#3525CD] p-5 sm:p-6 text-white relative overflow-hidden shrink-0">
              <div className="relative z-10 flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold">
                      <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                      <span>დონე {levelNumber} • {levelTitle}</span>
                    </span>
                    {currentStreak > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-400/20 border border-orange-300/35 text-amber-200 text-[11px] font-bold">
                        <Flame className="w-3 h-3 fill-orange-300 text-orange-300" />
                        <span>{currentStreak}-დღიანი სტრიქი</span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold leading-snug">
                    მიღწევების კოლექცია &amp; პროგრესი
                  </h3>
                  <p className="text-xs sm:text-sm text-white/80">
                    გახსნილია <strong className="text-white">{unlockedCount} / {badgeList.length}</strong> მიღწევა • დაგროვილია{' '}
                    <strong className="text-[#6FFBBE]">{totalXp.toLocaleString('ka-GE')} XP</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="დახურვა"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="relative z-10 mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-white/80 font-semibold">
                  <span>LVL {levelNumber} პროგრესი</span>
                  <span className="text-[#6FFBBE]">{levelProgressPercent}%</span>
                </div>
                <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#00C896] to-amber-300 rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(4, Math.min(100, levelProgressPercent))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Category Filter Strip */}
            <div className="px-5 sm:px-6 py-3 border-b border-[#E2E8F0] bg-[#FAF8FF] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-[#3525CD] text-white shadow-xs'
                      : 'bg-white text-[#464555] border border-[#E2E8F0] hover:border-[#4F46E5]/40'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Badges Grid */}
            <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredModalBadges.map((badge) => {
                const visual = BADGE_VISUALS[badge.key] || BADGE_VISUALS.first_step;
                const BadgeIcon = visual.icon;
                const isFocused = focusedBadgeKey === badge.key;
                const isCopied = copiedBadgeKey === badge.key;

                return (
                  <div
                    key={badge.key}
                    className={`rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3.5 ${
                      badge.unlocked
                        ? `${visual.ring} ${isFocused ? 'ring-2 ring-[#3525CD]' : ''}`
                        : `border-[#E2E8F0] bg-[#FAF8FF] ${isFocused ? 'ring-2 ring-[#4F46E5]' : ''}`
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            badge.unlocked ? visual.activeBg : 'bg-slate-200/80 text-slate-500'
                          }`}
                        >
                          <BadgeIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-sm font-bold text-[#131B2E] leading-snug">
                              {badge.title}
                            </h4>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[10px] font-extrabold text-[#3525CD]">
                              +{badge.xpReward} XP
                            </span>
                          </div>
                          <p className="text-xs text-[#464555] mt-1 leading-relaxed">
                            {badge.description}
                          </p>
                        </div>
                      </div>

                      {badge.unlocked ? (
                        <span className="w-6 h-6 rounded-full bg-[#006C49] text-white flex items-center justify-center shrink-0">
                          <CheckCircle className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                      )}
                    </div>

                    {/* Footer: Progress + Action or Share */}
                    {badge.unlocked ? (
                      <div className="pt-2.5 border-t border-black/5 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-[#006C49] uppercase tracking-wider">
                          მიღწეულია ✓
                        </span>
                        <button
                          type="button"
                          onClick={() => handleShareBadge(badge)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isCopied
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-[#E2E8F0] text-[#131B2E] hover:border-[#3525CD] hover:text-[#3525CD]'
                          }`}
                        >
                          {isCopied ? <CheckCheck className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'დაკოპირდა გასაზიარებლად' : 'გაზიარება'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5 pt-2.5 border-t border-[#E2E8F0]">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#464555]">
                            <span>პროგრესი ({badge.progressPercent}%)</span>
                            <span>
                              {badge.progressCurrent} / {badge.progressTarget}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#4F46E5] rounded-full transition-all"
                              style={{ width: `${Math.min(100, Math.max(0, badge.progressPercent))}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleBadgeAction(badge.actionKey)}
                          className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#3525CD] border border-[#C7D2FE] text-[#3525CD] hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>{badge.actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredModalBadges.length === 0 && (
                <div className="sm:col-span-2 py-10 text-center text-sm text-[#777587] font-medium">
                  ამ კატეგორიაში მიღწევები ჯერ არ არის.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
