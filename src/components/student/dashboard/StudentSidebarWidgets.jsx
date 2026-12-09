import React from 'react';
import {
  Flame, Settings, ShieldCheck, Gift, Copy, CheckCheck
} from 'lucide-react';
import StudentAchievementsSection from '../StudentAchievementsSection';
import { formatWatchedTime } from '../../../utils/formatters';

const DEFAULT_WEEK_LABELS = ['ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ', 'კვი'];

export function StudentSidebarWidgets({
  watchStats,
  currentUser,
  totalCompletedLessons,
  certificatesCount,
  continueCourse,
  onStartLearning,
  onOpenAchievementsPage,
  setActivePage,
  copiedRefCode,
  setCopiedRefCode,
  copiedRefLink,
  setCopiedRefLink,
}) {
  const currentStreak = Number(watchStats?.currentStreakDays ?? watchStats?.CurrentStreakDays ?? 0);
  const longestStreak = Number(watchStats?.longestStreakDays ?? watchStats?.LongestStreakDays ?? 0);
  const studiedToday = Boolean(watchStats?.studiedToday ?? watchStats?.StudiedToday);
  const activeStudyDays = Number(watchStats?.activeStudyDaysCount ?? watchStats?.ActiveStudyDaysCount ?? 0);

  const defaultDays = DEFAULT_WEEK_LABELS.map((label, idx) => ({
    dayLabel: label,
    dayOfWeekIndex: idx,
    watchedSeconds: 0,
    date: '',
    isToday: false,
  }));
  const rawWeekDays = watchStats?.weeklyBreakdown ?? watchStats?.WeeklyBreakdown;
  const days = Array.isArray(rawWeekDays) && rawWeekDays.length === 7 ? rawWeekDays : defaultDays;

  const goalMinutes = Number(
    watchStats?.weeklyGoalMinutes ??
    watchStats?.WeeklyGoalMinutes ??
    currentUser?.weeklyGoalMinutes ??
    300
  );
  const goalHours = Math.max(0.5, goalMinutes / 60);
  const weeklySec = Number(watchStats?.weeklyWatchSeconds ?? watchStats?.WeeklyWatchSeconds ?? 0);
  const goalSec = Math.max(1, goalMinutes * 60);
  const pct = Number(
    watchStats?.weeklyProgressPercent ??
    watchStats?.WeeklyProgressPercent ??
    Math.min(100, Math.round((weeklySec / goalSec) * 100))
  );
  const remainingSec = Math.max(
    0,
    Number(watchStats?.weeklyRemainingSeconds ?? watchStats?.WeeklyRemainingSeconds ?? (goalSec - weeklySec))
  );
  const dailyTargetSec = goalSec / 7;
  const maxDaySec = Math.max(...days.map((d) => Number(d.watchedSeconds ?? d.WatchedSeconds ?? 0)), 0);
  const scaleDenom = Math.max(dailyTargetSec, maxDaySec, 60);

  const referralCode = (
    currentUser?.referralCode ||
    (currentUser?.id ? String(currentUser.id).replace(/-/g, '').slice(0, 8).toUpperCase() : 'UNARIO01')
  );
  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://unario.ge';
  const referralLink = `${originUrl}/ref/${referralCode}`;
  const successfulRefs = Number(currentUser?.successfulReferralsCount || 0);

  return (
    <div className="lg:col-span-4 space-y-6">
      {/* Daily Study Streak Card */}
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4 relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-orange-400/10 blur-2xl pointer-events-none" />

        <div className="flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
              currentStreak > 0
                ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white'
                : 'bg-[#F4F4F6] text-[#7C3AED]'
            }`}>
              <Flame className={`w-5 h-5 ${currentStreak > 0 ? 'fill-white/90' : ''}`} />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#777587] block">
                სწავლის სტრიქი
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-extrabold text-[#0B0719]">
                  {currentStreak} დღე
                </span>
                {longestStreak > 0 && (
                  <span className="text-[11px] font-semibold text-[#777587]">
                    • რეკორდი {longestStreak}
                  </span>
                )}
              </div>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-[10px] font-bold whitespace-nowrap">
            {activeStudyDays} დღე სულ
          </span>
        </div>

        {/* 7-Day Activity Dots (Mon–Sun) */}
        <div className="grid grid-cols-7 gap-1.5 relative z-10">
          {days.map((d, idx) => {
            const sec = Number(d.watchedSeconds ?? d.WatchedSeconds ?? 0);
            const label = d.dayLabel ?? d.DayLabel ?? DEFAULT_WEEK_LABELS[idx];
            const isToday = Boolean(d.isToday ?? d.IsToday);
            const active = sec > 0;
            return (
              <div
                key={label + idx}
                title={`${label}: ${formatWatchedTime(sec)}`}
                className="flex flex-col items-center gap-1"
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all border ${
                    active
                      ? 'bg-gradient-to-br from-amber-400 to-orange-500 border-orange-400 text-white shadow-xs'
                      : isToday
                      ? 'bg-amber-50 border-dashed border-amber-400 text-amber-600'
                      : 'bg-[#FAFAFB] border-[#E2E8F0] text-[#94A3B8]'
                  }`}
                >
                  {active ? (
                    <Flame className="w-4 h-4 fill-white" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-50" />
                  )}
                </div>
                <span className={`text-[10px] font-semibold ${isToday ? 'text-orange-600 font-bold' : 'text-[#464555]'}`}>
                  {label}
                </span>
              </div>
            );
          })}
        </div>

        <div className={`px-3 py-2 rounded-xl text-[11px] font-semibold relative z-10 ${
          studiedToday
            ? 'bg-emerald-50 text-[#006C49] border border-emerald-200/80'
            : currentStreak > 0
            ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
            : 'bg-[#F4F4F6] text-[#464555] border border-[#E2E8F0]'
        }`}>
          {studiedToday
            ? '✅ დღევანდელი სწავლა ჩათვლილია — განაგრძე ამ ტემპში!'
            : currentStreak > 0
            ? '⏳ ისწავლე დღესაც, რომ სტრიქი არ გაწყდეს!'
            : '🚀 ნახე ლექცია დღეს და დაიწყე სწავლის სტრიქი!'}
        </div>
      </div>

      {/* Weekly Study Goal Chart */}
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-[#0B0719]">კვირის მიზანი</span>
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem('totc_settings_tab', 'goal');
                setActivePage('settings');
              }}
              title="კვირის მიზნის შეცვლა სეთინგებში"
              className="p-1 rounded-lg bg-[#F4F4F6] text-[#7C3AED] hover:bg-[#E4E4E9] transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-xs font-semibold text-[#006C49] whitespace-nowrap">
            {formatWatchedTime(weeklySec)} / {goalHours.toFixed(1)} სთ
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
          {days.map((d, idx) => {
            const sec = Number(d.watchedSeconds ?? d.WatchedSeconds ?? 0);
            const label = d.dayLabel ?? d.DayLabel ?? DEFAULT_WEEK_LABELS[idx];
            const isToday = Boolean(d.isToday ?? d.IsToday);
            const barHeight = sec > 0
              ? Math.min(100, Math.max(14, Math.round((sec / scaleDenom) * 100)))
              : 6;
            const metDailyGoal = sec >= dailyTargetSec;

            return (
              <div
                key={label + idx}
                title={`${label}${d.date ? ` (${d.date})` : ''}: ${formatWatchedTime(sec)}`}
                className="flex flex-col items-center gap-1.5 h-full justify-end"
              >
                <div
                  className={`w-full rounded-t-lg transition-all duration-300 ${
                    sec === 0
                      ? 'bg-[#E4E4E9]'
                      : metDailyGoal || isToday
                      ? 'bg-[#006C49]'
                      : 'bg-[#7C3AED]/85'
                  }`}
                  style={{ height: `${barHeight}%` }}
                />
                <span
                  className={`text-[10px] font-medium ${
                    isToday ? 'text-[#006C49] font-bold' : 'text-[#464555]'
                  }`}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#E2E8F0]">
          <span className="text-[#464555]">{pct}% მიღწეულია</span>
          <span className="font-semibold text-[#7C3AED]">
            {remainingSec === 0
              ? 'მიზანი შესრულებულია! 🎉'
              : `დარჩენილია ${formatWatchedTime(remainingSec)}`}
          </span>
        </div>
      </div>

      {/* Gamification Achievements & XP Preview */}
      <StudentAchievementsSection
        watchStats={watchStats}
        totalCompletedLessons={totalCompletedLessons}
        certificatesCount={certificatesCount}
        onOpenAchievementsPage={onOpenAchievementsPage}
      />

      {/* Live Q&A Card */}
      <div className="bg-[#0B0719] rounded-2xl p-5 text-white border border-white/10 shadow-sm space-y-3">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-white">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Live Q&amp;A
          </span>
          <span className="text-zinc-400">ხუთშაბათი 20:00</span>
        </div>
        <h4 className="font-bold text-base leading-snug">
          პირდაპირი ეთერი და პორტფოლიოს განხილვა მენტორთან
        </h4>
        <p className="text-xs text-zinc-300 leading-relaxed">
          დასვით შეკითხვები რეალურ დროში და მიიღეთ პრაქტიკული რჩევები ლექტორებისგან.
        </p>
        <button
          type="button"
          onClick={() => continueCourse && onStartLearning(continueCourse)}
          className="w-full py-2.5 rounded-xl bg-white text-[#0B0719] hover:bg-[#F4F4F6] text-xs font-bold transition-colors cursor-pointer"
        >
          შეხვედრაზე გადასვლა
        </button>
      </div>

      {/* Corporate License or Pro Card */}
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0B0719]">
          <ShieldCheck className="w-4 h-4 text-[#006C49]" />
          <span>
            {currentUser?.hasActiveOrganizationAccess
              ? 'კორპორაციული ლიცენზია'
              : 'B2B გუნდური პორტალი'}
          </span>
        </div>
        <p className="text-xs text-[#464555] leading-relaxed">
          {currentUser?.hasActiveOrganizationAccess
            ? `თქვენ სარგებლობთ ${currentUser.activeOrganizationName || 'კორპორატიული'} პაკეტით — შეუზღუდავი წვდომა ყველა პრემიუმ კურსზე.`
            : 'მიიღეთ კორპორატიული ლიცენზიები თქვენი გუნდისთვის, მართეთ პროგრესი და სერტიფიკატები ერთ სივრცეში.'}
        </p>
        <button
          type="button"
          onClick={() => setActivePage(currentUser?.isOrgAdmin ? 'company-dashboard' : 'corporate-inquiry')}
          className="text-xs font-bold text-[#0B0719] hover:text-[#6C2BFF] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
        >
          <span>{currentUser?.isOrgAdmin ? 'B2B გუნდის პროგრესის დაფა →' : 'B2B პორტალის ნახვა →'}</span>
        </button>
      </div>

      {/* Referral Invite Widget */}
      <div className="bg-[#F4F4F6] rounded-2xl p-5 border border-[#E2E8F0] space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white border border-[#E4E4E7] text-[#0B0719] flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-sm text-[#0B0719]">მოიწვიე კოლეგა ან მეგობარი</h4>
          </div>
          {successfulRefs > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#006C49] text-[10px] font-bold whitespace-nowrap">
              +{successfulRefs} თვე AI
            </span>
          )}
        </div>

        <p className="text-xs text-[#464555] leading-relaxed">
          გაუზიარე რეფერალური კოდი ან ბმული — თუ მოწვეული მეგობარი <strong className="text-[#0B0719]">Pro პაკეტს</strong> შეიძენს, ორივე მიიღებთ <strong className="text-[#006C49]">1-თვიან უფასო AI გამოწერას</strong>.
        </p>

        {currentUser?.hasPendingReferralBonus && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-[#006C49] font-semibold space-y-1.5">
            <p>🎁 მოწვევის ბონუსი აქტიურია: Pro პაკეტის შეძენისას მიიღებთ 1-თვიან უფასო AI გამოწერას!</p>
            <button
              type="button"
              onClick={() => setActivePage('membership')}
              className="text-[#0B0719] font-bold hover:underline cursor-pointer"
            >
              Pro პაკეტის ნახვა →
            </button>
          </div>
        )}

        <div className="space-y-1">
          <span className="text-[11px] font-bold text-[#464555] uppercase tracking-wider block">
            თქვენი რეფერალური კოდი
          </span>
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-[#E2E8F0]">
            <input
              type="text"
              readOnly
              value={referralCode}
              aria-label="რეფერალური კოდი"
              className="flex-1 min-w-0 bg-transparent px-2.5 text-sm font-bold tracking-widest text-[#0B0719] font-mono outline-none select-all"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(referralCode);
                setCopiedRefCode(true);
                setTimeout(() => setCopiedRefCode(false), 2000);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#F4F4F6] hover:bg-[#0B0719] text-[#0B0719] hover:text-white text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="რეფერალური კოდის კოპირება"
            >
              {copiedRefCode ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedRefCode ? 'დაკოპირდა' : 'კოდი'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-bold text-[#464555] uppercase tracking-wider block">
            რეფერალური ბმული
          </span>
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-[#E2E8F0]">
            <input
              type="text"
              readOnly
              value={referralLink}
              aria-label="რეფერალური ბმული"
              className="flex-1 min-w-0 bg-transparent px-2 text-xs text-[#464555] font-mono outline-none select-all"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(referralLink);
                setCopiedRefLink(true);
                setTimeout(() => setCopiedRefLink(false), 2000);
              }}
              className="p-2 rounded-lg bg-[#0B0719] text-white hover:bg-[#6C2BFF] transition-colors shrink-0 cursor-pointer"
              title="ბმულის კოპირება"
            >
              {copiedRefLink ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StudentSidebarWidgets;
