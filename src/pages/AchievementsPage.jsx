import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft, ArrowRight, Trophy, Flame, Star, CheckCircle,
  Lock, Share2, CheckCheck, Award, Calendar, Sparkles, Loader2, Gift, Bot
} from 'lucide-react';
import { api } from '../services/api';
import {
  getBadgeVisual,
  ACHIEVEMENT_FILTER_TABS,
  normalizeLevels,
} from '../components/student/StudentAchievementsSection';

export default function AchievementsPage({ currentUser, setActivePage, onSelectCourseToPlay }) {
  const [watchStats, setWatchStats] = useState(null);
  const [courses, setCourses] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLevelNumber, setSelectedLevelNumber] = useState(() => {
    try {
      const raw = sessionStorage.getItem('totc_focus_level_number');
      if (raw) {
        sessionStorage.removeItem('totc_focus_level_number');
        const num = Number(raw);
        if (Number.isFinite(num) && num > 0) return num;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [filterTab, setFilterTab] = useState('all');
  const [copiedBadgeKey, setCopiedBadgeKey] = useState(null);
  const [focusedBadgeKey, setFocusedBadgeKey] = useState(() => {
    try {
      const k = sessionStorage.getItem('totc_focus_badge_key');
      if (k) sessionStorage.removeItem('totc_focus_badge_key');
      return k || null;
    } catch {
      return null;
    }
  });

  const loadData = async () => {
    try {
      const [statsRes, coursesRes, certsRes] = await Promise.all([
        typeof api.learning?.getStudentWatchStats === 'function'
          ? api.learning.getStudentWatchStats().catch(() => null)
          : null,
        api.enrollments.getMyCourses().catch(() => []),
        api.certificates.getMyCertificates().catch(() => []),
      ]);
      if (statsRes) setWatchStats(statsRes);
      if (Array.isArray(coursesRes)) setCourses(coursesRes);
      if (Array.isArray(certsRes)) setCertificates(certsRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleRefresh = () => loadData();
    const handleLiveStats = (e) => {
      if (e?.detail) setWatchStats(e.detail);
    };
    const handleFocusRequest = () => {
      try {
        const k = sessionStorage.getItem('totc_focus_badge_key');
        if (k) {
          sessionStorage.removeItem('totc_focus_badge_key');
          setFocusedBadgeKey(k);
        }
        const lvl = sessionStorage.getItem('totc_focus_level_number');
        if (lvl) {
          sessionStorage.removeItem('totc_focus_level_number');
          const num = Number(lvl);
          if (Number.isFinite(num) && num > 0) setSelectedLevelNumber(num);
        }
      } catch {}
    };
    window.addEventListener('totc-lesson-completed', handleRefresh);
    window.addEventListener('totc-achievements-updated', handleLiveStats);
    window.addEventListener('totc-achievements-focus-changed', handleFocusRequest);
    window.addEventListener('focus', handleRefresh);
    return () => {
      window.removeEventListener('totc-lesson-completed', handleRefresh);
      window.removeEventListener('totc-achievements-updated', handleLiveStats);
      window.removeEventListener('totc-achievements-focus-changed', handleFocusRequest);
      window.removeEventListener('focus', handleRefresh);
    };
  }, []);

  const totalCompletedLessons = courses.reduce((acc, c) => acc + (c.completedLessonsCount || 0), 0);

  const levels = useMemo(
    () => normalizeLevels(watchStats, totalCompletedLessons),
    [watchStats, totalCompletedLessons]
  );

  const activeUserLevelNumber = Number(watchStats?.levelNumber ?? watchStats?.LevelNumber ?? 1);
  const viewedLevel =
    levels.find((l) => l.levelNumber === (selectedLevelNumber ?? activeUserLevelNumber)) ||
    levels[0];

  const totalXp = Number(watchStats?.totalXp ?? watchStats?.TotalXp ?? 0);
  const currentStreak = Number(watchStats?.currentStreakDays ?? watchStats?.CurrentStreakDays ?? 0);
  const longestStreak = Number(watchStats?.longestStreakDays ?? watchStats?.LongestStreakDays ?? 0);
  const activeStudyDays = Number(watchStats?.activeStudyDaysCount ?? watchStats?.ActiveStudyDaysCount ?? 0);
  const bonusAiDailyLimit = Number(watchStats?.bonusAiDailyLimit ?? watchStats?.BonusAiDailyLimit ?? 0);

  const totalUnlockedAllLevels = levels.reduce((acc, l) => acc + l.completedQuestsCount, 0);
  const totalQuestsAllLevels = levels.reduce((acc, l) => acc + l.totalQuestsCount, 0);

  const levelQuests = viewedLevel?.quests || [];
  const filteredQuests = useMemo(() => {
    if (filterTab === 'unlocked') return levelQuests.filter((b) => b.unlocked);
    if (filterTab === 'locked') return levelQuests.filter((b) => !b.unlocked);
    if (filterTab === 'streak') return levelQuests.filter((b) => b.category === 'streak' || b.category === 'goal');
    if (filterTab === 'mastery') return levelQuests.filter((b) => b.category === 'mastery' || b.category === 'onboarding');
    if (filterTab === 'certificate') return levelQuests.filter((b) => b.category === 'certificate');
    return levelQuests;
  }, [levelQuests, filterTab]);

  const handleShareBadge = (badge) => {
    const referralCode =
      currentUser?.referralCode ||
      (currentUser?.id ? String(currentUser.id).replace(/-/g, '').slice(0, 8).toUpperCase() : '');
    const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://unario.ge';
    const shareUrl = referralCode ? `${originUrl}/ref/${referralCode}` : originUrl;
    const shareText = `🏆 Unario აკადემიაში შევასრულე დონე ${viewedLevel.levelNumber}-ის მიზანი «${badge.title}» (+${badge.xpReward} XP)! შემოუერთდით სწავლას: ${shareUrl}`;

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    setCopiedBadgeKey(badge.key);
    setTimeout(() => {
      setCopiedBadgeKey((prev) => (prev === badge.key ? null : prev));
    }, 2400);
  };

  const handleBadgeAction = (actionKey) => {
    if (actionKey === 'continue-course') {
      const topStat = Array.isArray(watchStats?.courseStats) ? watchStats.courseStats[0] : null;
      const targetCourse = topStat
        ? {
            ...(courses.find((c) => String(c.courseId || c.id) === String(topStat.courseId)) || {}),
            id: topStat.courseId,
            courseId: topStat.courseId,
            title: topStat.courseTitle,
            ...(topStat.lastWatchedLessonId ? { targetLessonId: topStat.lastWatchedLessonId } : {}),
            ...(topStat.lastWatchedPositionSeconds > 0 ? { targetSeconds: topStat.lastWatchedPositionSeconds } : {}),
          }
        : courses.find((c) => (c.progressPercentage || 0) < 100) || courses[0] || null;

      if (targetCourse && onSelectCourseToPlay) {
        onSelectCourseToPlay(targetCourse);
        return;
      }
      if (targetCourse) {
        setActivePage('course-player', targetCourse);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setActivePage('courses');
    } else if (actionKey === 'settings-goal') {
      sessionStorage.setItem('totc_settings_tab', 'goal');
      setActivePage('settings');
    } else if (actionKey === 'certificates') {
      if (certificates[0]) {
        setActivePage('certificate-detail', certificates[0]);
      } else {
        setActivePage('dashboard');
      }
    } else {
      setActivePage('courses');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] pt-24 sm:pt-28 pb-16 px-4 sm:px-6 lg:px-10">
      <div className="max-w-[1320px] mx-auto space-y-8">
        {/* Top Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setActivePage('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#E2E8F0] hover:border-[#7C3AED] text-xs sm:text-sm font-bold text-[#0B0719] hover:text-[#6D28D9] shadow-2xs transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>ჩემს სწავლაზე დაბრუნება</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {bonusAiDailyLimit > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-[#006C49] text-xs font-extrabold">
                <Bot className="w-4 h-4 shrink-0" />
                <span>აქტიური AI ბონუსი: +{bonusAiDailyLimit} მოთხოვნა/დღეში</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => handleBadgeAction('continue-course')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#6D28D9] hover:bg-[#7C3AED] text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>სწავლის გაგრძელება</span>
            </button>
          </div>
        </div>

        {/* Hero XP & Active Level Banner */}
        <div className="bg-gradient-to-br from-[#0F172A] via-totc-navy to-[#6D28D9] rounded-[28px] p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-white/10">
          <div className="absolute -top-20 -right-20 w-72 h-72 bg-totc-teal/20 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-bold">
                  <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                  <span>
                    დონე {activeUserLevelNumber} • {levels.find((l) => l.levelNumber === activeUserLevelNumber)?.title || 'დამწყები მკვლევარი'}
                  </span>
                </span>
                {currentStreak > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-400/20 border border-orange-300/35 text-amber-200 text-xs font-bold">
                    <Flame className="w-3.5 h-3.5 fill-orange-300 text-orange-300" />
                    <span>{currentStreak}-დღიანი სტრიქი</span>
                  </span>
                )}
              </div>

              <h1 className="font-poppins font-bold text-2xl sm:text-4xl leading-tight">
                ჩემი მიღწევები &amp; დონეები
              </h1>
              <p className="text-sm sm:text-base text-white/80 max-w-2xl">
                დაიწყეთ პირველი დონიდან, შეასრულეთ თითოეული დონის 10–15 დავალება და გახსენით შემდეგი საფეხური და ჯილდოები.
              </p>

              <div className="space-y-2 pt-1 max-w-xl">
                {(() => {
                  const activeLvl = levels.find((l) => l.levelNumber === activeUserLevelNumber) || levels[0];
                  return (
                    <>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-white/85">
                          მიმდინარე დონე {activeLvl.levelNumber}-ის პროგრესი
                        </span>
                        <span className="text-[#6FFBBE]">
                          {activeLvl.completedQuestsCount} / {activeLvl.totalQuestsCount} დავალება ({activeLvl.progressPercent}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-white/15 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#00C896] to-amber-300 rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(4, Math.min(100, activeLvl.progressPercent))}%` }}
                        />
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* 4 Live Summary Stat Tiles */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4">
                <div className="flex items-center gap-2 text-xs text-white/75 font-semibold">
                  <Trophy className="w-4 h-4 text-amber-300" />
                  <span>ჯამური XP</span>
                </div>
                <p className="text-2xl font-extrabold mt-1">
                  {totalXp.toLocaleString('ka-GE')} <span className="text-sm font-semibold text-white/65">XP</span>
                </p>
              </div>

              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4">
                <div className="flex items-center gap-2 text-xs text-white/75 font-semibold">
                  <CheckCircle className="w-4 h-4 text-[#6FFBBE]" />
                  <span>დავალებები</span>
                </div>
                <p className="text-2xl font-extrabold mt-1">
                  {totalUnlockedAllLevels} <span className="text-sm font-semibold text-white/65">/ {totalQuestsAllLevels}</span>
                </p>
              </div>

              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4">
                <div className="flex items-center gap-2 text-xs text-white/75 font-semibold">
                  <Flame className="w-4 h-4 text-orange-300" />
                  <span>სტრიქი / რეკორდი</span>
                </div>
                <p className="text-2xl font-extrabold mt-1">
                  {currentStreak} <span className="text-sm font-semibold text-white/65">/ {longestStreak} დღე</span>
                </p>
              </div>

              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4">
                <div className="flex items-center gap-2 text-xs text-white/75 font-semibold">
                  <Calendar className="w-4 h-4 text-sky-300" />
                  <span>აქტიური დღე</span>
                </div>
                <p className="text-2xl font-extrabold mt-1">
                  {activeStudyDays} <span className="text-sm font-semibold text-white/65">სულ</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sequential 5-Level Selector Roadmap */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E2E8F0] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0B0719]">დონეების გზამკვლევი (დონე 1 → დონე 5)</h2>
              <p className="text-xs text-[#777587]">
                დააჭირეთ დონეს მისი 10–15 დავალებისა და ჯილდოს სანახავად. შემდეგი დონე იხსნება წინა დონის სრულად დასრულების შემდეგ.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-xs font-extrabold">
              აქტიური: დონე {activeUserLevelNumber}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {levels.map((lvl) => {
              const isSelected = viewedLevel?.levelNumber === lvl.levelNumber;
              return (
                <button
                  key={lvl.levelNumber}
                  type="button"
                  onClick={() => {
                    setSelectedLevelNumber(lvl.levelNumber);
                    setFilterTab('all');
                  }}
                  className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[#F4F4F6] border-[#6D28D9] ring-2 ring-[#6D28D9]/20 shadow-sm'
                      : lvl.isCompleted
                      ? 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-300'
                      : lvl.isUnlocked
                      ? 'bg-white border-[#E4E4E7] hover:border-[#6D28D9]'
                      : 'bg-[#FAFAFB] border-[#E2E8F0] opacity-75 hover:opacity-95'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                        lvl.isCompleted
                          ? 'bg-[#006C49] text-white'
                          : lvl.isUnlocked
                          ? 'bg-[#6D28D9] text-white'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      დონე {lvl.levelNumber}
                    </span>

                    {lvl.isCompleted ? (
                      <CheckCircle className="w-4 h-4 text-[#006C49] shrink-0" />
                    ) : !lvl.isUnlocked ? (
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    ) : (
                      <span className="text-[11px] font-extrabold text-[#6D28D9]">
                        {lvl.completedQuestsCount}/{lvl.totalQuestsCount}
                      </span>
                    )}
                  </div>

                  <div>
                    <p className="text-xs sm:text-[13px] font-bold text-[#0B0719] leading-snug">{lvl.title}</p>
                    <p className="text-[10px] text-[#777587] mt-0.5">{lvl.totalQuestsCount} დავალება</p>
                  </div>

                  <div className="w-full h-1.5 bg-white/80 border border-black/5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        lvl.isCompleted ? 'bg-[#006C49]' : 'bg-[#7C3AED]'
                      }`}
                      style={{ width: `${lvl.isUnlocked ? Math.max(4, lvl.progressPercent) : 0}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Level Reward Card + Lock Notice */}
        {viewedLevel && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className={`lg:col-span-8 rounded-2xl p-5 border flex flex-col justify-between gap-3 ${
              viewedLevel.isCompleted
                ? 'bg-emerald-50/80 border-emerald-200'
                : viewedLevel.isUnlocked
                ? 'bg-white border-[#E4E4E7]'
                : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                    viewedLevel.isCompleted
                      ? 'bg-[#006C49] text-white'
                      : viewedLevel.isUnlocked
                      ? 'bg-[#6D28D9] text-white'
                      : 'bg-slate-300 text-slate-700'
                  }`}>
                    დონე {viewedLevel.levelNumber}
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-[#0B0719]">{viewedLevel.title}</h2>
                </div>
                <span className="text-xs font-extrabold text-[#6D28D9]">
                  {viewedLevel.completedQuestsCount} / {viewedLevel.totalQuestsCount} შესრულებული ({viewedLevel.progressPercent}%)
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[#464555]">{viewedLevel.subtitle}</p>

              {!viewedLevel.isUnlocked && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>
                    ეს დონე დაბლოკილია — გასახსნელად დაასრულეთ <strong>დონე {viewedLevel.levelNumber - 1}</strong>-ის ყველა დავალება.
                  </span>
                </div>
              )}
            </div>

            {/* Level Completion Reward Box (Admin-Configurable) */}
            <div className={`lg:col-span-4 rounded-2xl p-5 border flex flex-col justify-between gap-3 ${
              viewedLevel.isCompleted && viewedLevel.rewardEnabled && viewedLevel.rewardType !== 'open'
                ? 'bg-gradient-to-br from-amber-50 via-white to-emerald-50 border-amber-300 shadow-xs'
                : 'bg-gradient-to-br from-[#F4F4F6] to-white border-[#E4E4E7]'
            }`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#6D28D9]/10 text-[#6D28D9] flex items-center justify-center shrink-0">
                    <Gift className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#6D28D9] block">
                      დონე {viewedLevel.levelNumber}-ის ჯილდო
                    </span>
                    <h3 className="text-sm font-bold text-[#0B0719] leading-snug">
                      {viewedLevel.rewardEnabled || viewedLevel.rewardType !== 'open'
                        ? viewedLevel.rewardTitle
                        : 'ჯილდო მალე დაემატება'}
                    </h3>
                  </div>
                </div>

                {viewedLevel.isCompleted && viewedLevel.rewardEnabled && viewedLevel.rewardType !== 'open' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#006C49] text-white text-[10px] font-bold shrink-0">
                    გააქტიურებული ✓
                  </span>
                )}
              </div>

              <p className="text-xs text-[#464555] leading-relaxed">
                {viewedLevel.rewardDescription || 'დონის დახურვის წამახალისებელი ჯილდო მალე გამოცხადდება.'}
              </p>
            </div>
          </div>
        )}

        {/* Filter Bar + Selected Level's 10–15 Quests Grid */}
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl p-4 border border-[#E2E8F0] shadow-xs">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0B0719]">
                დონე {viewedLevel?.levelNumber}-ის დავალებები ({filteredQuests.length})
              </h2>
              <p className="text-xs text-[#777587]">
                თითოეული შესრულებული დავალება გიმატებთ XP-ს და გიახლოებთ შემდეგ დონესთან
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {ACHIEVEMENT_FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-[#6D28D9] text-white shadow-xs'
                      : 'bg-[#FAFAFB] text-[#464555] border border-[#E2E8F0] hover:border-[#7C3AED]/40'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 flex items-center justify-center gap-3 text-sm text-[#464555]">
              <Loader2 className="w-5 h-5 animate-spin text-[#6D28D9]" />
              <span>მიღწევები იტვირთება...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredQuests.map((badge) => {
                const visual = getBadgeVisual(badge);
                const BadgeIcon = visual.icon;
                const isFocused = focusedBadgeKey === badge.key;
                const isCopied = copiedBadgeKey === badge.key;
                const levelLocked = !viewedLevel?.isUnlocked;

                return (
                  <div
                    key={badge.key}
                    className={`rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                      badge.unlocked
                        ? `${visual.ring} shadow-xs ${isFocused ? 'ring-2 ring-[#6D28D9]' : ''}`
                        : levelLocked
                        ? 'bg-slate-50/80 border-[#E2E8F0] opacity-75'
                        : `bg-white border-[#E2E8F0] ${isFocused ? 'ring-2 ring-[#7C3AED]' : ''}`
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                            badge.unlocked ? visual.activeBg : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          <BadgeIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm sm:text-base font-bold text-[#0B0719] leading-snug">
                              {badge.title}
                            </h3>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[10px] font-extrabold text-[#6D28D9]">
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

                    {badge.unlocked ? (
                      <div className="pt-3 border-t border-black/5 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-[#006C49] uppercase tracking-wider">
                          შესრულებულია ✓
                        </span>
                        <button
                          type="button"
                          onClick={() => handleShareBadge(badge)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isCopied
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-[#E2E8F0] text-[#0B0719] hover:border-[#6D28D9] hover:text-[#6D28D9]'
                          }`}
                        >
                          {isCopied ? <CheckCheck className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'დაკოპირდა' : 'გაზიარება'}</span>
                        </button>
                      </div>
                    ) : levelLocked ? (
                      <div className="pt-3 border-t border-[#E2E8F0] text-[11px] font-semibold text-[#777587] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>იხსნება დონე {viewedLevel.levelNumber}-ზე გადასვლისას</span>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-3 border-t border-[#E2E8F0]">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#464555]">
                            <span>პროგრესი ({badge.progressPercent}%)</span>
                            <span>
                              {badge.progressCurrent} / {badge.progressTarget}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#7C3AED] rounded-full transition-all"
                              style={{ width: `${Math.min(100, Math.max(0, badge.progressPercent))}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleBadgeAction(badge.actionKey)}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#F4F4F6] hover:bg-[#6D28D9] text-[#6D28D9] hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>{badge.actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredQuests.length === 0 && (
                <div className="sm:col-span-2 lg:col-span-3 bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center text-sm text-[#777587] font-medium">
                  ამ ფილტრში დავალებები ჯერ არ არის.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
