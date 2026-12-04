import React, { useState, useEffect, useRef } from 'react';
import {
  User, Target, PlayCircle, Bell, ShieldCheck, Camera,
  Save, CheckCircle, AlertCircle, Globe, Lock, Loader2, ArrowLeft, Building2, X
} from 'lucide-react';
import { api, resolveBackendUrl } from '../services/api';

const TIMEZONE_OPTIONS = [
  { offset: 240, label: 'UTC+4 — თბილისი / ბაქო / დუბაი' },
  { offset: 180, label: 'UTC+3 — სტამბოლი / კიევი (ზაფხ.)' },
  { offset: 120, label: 'UTC+2 — ათენი / ბუქარესტი / კიევი' },
  { offset: 60, label: 'UTC+1 — ბერლინი / პარიზი / რომი' },
  { offset: 0, label: 'UTC+0 — ლონდონი / UTC' },
  { offset: -300, label: 'UTC-5 — ნიუ-იორკი (EST)' },
  { offset: -480, label: 'UTC-8 — ლოს-ანჯელესი (PST)' },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const GOAL_PRESETS_HOURS = [2, 5, 7, 10, 15];

const SETTINGS_TABS = [
  { id: 'goal', label: 'მიზანი & პლეერი', desc: 'კვირის საათები, სიჩქარე', icon: Target },
  { id: 'profile', label: 'პირადი პროფილი', desc: 'სახელი, ფოტო, ბიო', icon: User },
  { id: 'notifications', label: 'შეტყობინებები', desc: 'ელ-ფოსტა და შეხსენებები', icon: Bell },
  { id: 'security', label: 'უსაფრთხოება', desc: 'პაროლის შეცვლა', icon: ShieldCheck },
];

export default function UserSettingsPage({ currentUser, setActivePage, onUserUpdated }) {
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState(() => {
    const requested = sessionStorage.getItem('totc_settings_tab');
    if (requested) {
      sessionStorage.removeItem('totc_settings_tab');
      if (SETTINGS_TABS.some((t) => t.id === requested)) {
        return requested;
      }
    }
    return 'goal';
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [notice, setNotice] = useState(null);

  // Profile fields
  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatarUrl || '');
  const [headline, setHeadline] = useState(currentUser?.headline || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [education, setEducation] = useState(currentUser?.education || '');
  const [experience, setExperience] = useState(currentUser?.experience || '');
  const [website, setWebsite] = useState(currentUser?.website || '');

  // Learning goal & player settings
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(
    Math.max(0.5, Number(((currentUser?.weeklyGoalMinutes ?? 300) / 60).toFixed(1)))
  );
  const [timezoneOffsetMinutes, setTimezoneOffsetMinutes] = useState(
    currentUser?.timezoneOffsetMinutes ?? 240
  );
  const [defaultPlaybackSpeed, setDefaultPlaybackSpeed] = useState(
    currentUser?.defaultPlaybackSpeed ?? 1
  );
  const [autoPlayNextLesson, setAutoPlayNextLesson] = useState(
    Boolean(currentUser?.autoPlayNextLesson)
  );

  // Notification preferences
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(
    currentUser?.emailNotificationsEnabled ?? true
  );
  const [weeklyGoalReminderEnabled, setWeeklyGoalReminderEnabled] = useState(
    currentUser?.weeklyGoalReminderEnabled ?? true
  );
  const [courseUpdatesEnabled, setCourseUpdatesEnabled] = useState(
    currentUser?.courseUpdatesEnabled ?? true
  );

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const profile = await api.users.getProfile();
        if (!mounted || !profile) return;
        setFullName(profile.fullName || '');
        setEmail(profile.email || '');
        setAvatarUrl(profile.avatarUrl || '');
        setHeadline(profile.headline || '');
        setBio(profile.bio || '');
        setEducation(profile.education || '');
        setExperience(profile.experience || '');
        setWebsite(profile.website || '');
        setWeeklyGoalHours(
          Math.max(0.5, Number(((profile.weeklyGoalMinutes ?? 300) / 60).toFixed(1)))
        );
        setTimezoneOffsetMinutes(profile.timezoneOffsetMinutes ?? 240);
        setDefaultPlaybackSpeed(profile.defaultPlaybackSpeed ?? 1);
        setAutoPlayNextLesson(Boolean(profile.autoPlayNextLesson));
        setEmailNotificationsEnabled(profile.emailNotificationsEnabled ?? true);
        setWeeklyGoalReminderEnabled(profile.weeklyGoalReminderEnabled ?? true);
        setCourseUpdatesEnabled(profile.courseUpdatesEnabled ?? true);
      } catch (err) {
        if (mounted) {
          setNotice({ type: 'error', text: err?.message || 'პროფილის ჩატვირთვა ვერ მოხერხდა.' });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setNotice(null);
    try {
      const updated = await api.users.uploadAvatar(file);
      setAvatarUrl(updated?.avatarUrl || '');
      if (onUserUpdated && updated) onUserUpdated(updated);
      setNotice({ type: 'success', text: 'პროფილის ფოტო წარმატებით განახლდა.' });
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'ფოტოს ატვირთვა ვერ მოხერხდა.' });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);

    const parsedGoalMinutes = Math.round(
      Math.min(70, Math.max(0.5, Number(weeklyGoalHours) || 5)) * 60
    );

    try {
      const updated = await api.users.updateProfile({
        fullName: fullName.trim() || undefined,
        avatarUrl,
        headline,
        bio,
        education,
        experience,
        website,
        weeklyGoalMinutes: parsedGoalMinutes,
        timezoneOffsetMinutes: Number(timezoneOffsetMinutes),
        defaultPlaybackSpeed: Number(defaultPlaybackSpeed),
        autoPlayNextLesson: Boolean(autoPlayNextLesson),
        emailNotificationsEnabled: Boolean(emailNotificationsEnabled),
        weeklyGoalReminderEnabled: Boolean(weeklyGoalReminderEnabled),
        courseUpdatesEnabled: Boolean(courseUpdatesEnabled),
      });

      if (onUserUpdated && updated) onUserUpdated(updated);
      setNotice({
        type: 'success',
        text: 'ყველა პარამეტრი და კვირის სასწავლო მიზანი წარმატებით შეინახა!',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'პარამეტრების შენახვა ვერ მოხერხდა.' });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setNotice(null);

    if (!currentPassword || !newPassword) {
      setNotice({ type: 'error', text: 'გთხოვთ შეავსოთ მიმდინარე და ახალი პაროლის ველები.' });
      return;
    }
    if (newPassword.length < 6) {
      setNotice({ type: 'error', text: 'ახალი პაროლი უნდა შედგებოდეს მინიმუმ 6 სიმბოლოსგან.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ type: 'error', text: 'ახალი პაროლი და დადასტურება ერთმანეთს არ ემთხვევა.' });
      return;
    }

    setSavingPassword(true);
    try {
      const updated = await api.users.updateProfile({
        currentPassword,
        newPassword,
      });
      if (onUserUpdated && updated) onUserUpdated(updated);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ type: 'success', text: 'პაროლი წარმატებით შეიცვალა.' });
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'პაროლის შეცვლა ვერ მოხერხდა.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const dailyAvgMinutes = Math.round(((Number(weeklyGoalHours) || 5) * 60) / 7);
  const resolvedAvatar = avatarUrl ? resolveBackendUrl(avatarUrl) : '';

  return (
    <div className="min-h-screen bg-[#FAF8FF] pt-24 sm:pt-28 pb-16 px-4 sm:px-6 lg:px-10">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Clean Account Header Card */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E2E8F0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center font-bold text-xl overflow-hidden border border-[#E2E8F0] shrink-0">
              {resolvedAvatar ? (
                <img src={resolvedAvatar} alt={fullName} className="w-full h-full object-cover" />
              ) : (
                (fullName || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-poppins font-bold text-xl sm:text-2xl text-[#131B2E] truncate">
                  სეთინგები
                </h1>
                {currentUser?.hasActiveOrganizationAccess && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                    <Building2 className="w-3 h-3" />
                    {currentUser.activeOrganizationName || 'B2B'}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[#464555] truncate mt-0.5">
                {fullName || email} • მიზანი: <strong className="text-[#006C49]">{Number(weeklyGoalHours).toFixed(1)} სთ/კვირა</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActivePage('dashboard')}
            className="px-4 py-2.5 rounded-xl bg-[#F2F3FF] text-[#3525CD] hover:bg-[#E2E7FF] text-xs font-bold transition-colors flex items-center gap-2 self-start sm:self-auto shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>ჩემს სწავლაზე დაბრუნება</span>
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl p-12 border border-[#E2E8F0] flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-[#4F46E5] animate-spin" />
            <span className="text-xs text-[#464555]">იტვირთება პარამეტრები...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* In-page Settings Section Selector */}
            <aside className="lg:col-span-4 bg-white rounded-2xl p-2 sm:p-3 border border-[#E2E8F0] shadow-xs flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar">
              {SETTINGS_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setNotice(null);
                    }}
                    className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-left transition-all whitespace-nowrap lg:whitespace-normal shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#4F46E5] text-white shadow-sm'
                        : 'text-[#464555] hover:bg-[#F2F3FF] hover:text-[#131B2E]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : 'bg-[#F2F3FF] text-[#4F46E5]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold leading-tight">{tab.label}</p>
                      <p
                        className={`hidden lg:block text-[11px] mt-0.5 ${
                          isActive ? 'text-white/80' : 'text-[#777587]'
                        }`}
                      >
                        {tab.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </aside>

            {/* Active Settings Panel */}
            <div className="lg:col-span-8">
              {activeTab !== 'security' ? (
                <form onSubmit={handleSaveSettings} className="space-y-6">
                  {activeTab === 'goal' && (
                    <div className="space-y-6">
                      {/* Weekly Goal Card */}
                      <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-5">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
                          <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
                            <Target className="w-5 h-5" />
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-[#131B2E]">კვირის სასწავლო მიზანი</h2>
                            <p className="text-xs text-[#777587]">
                              დაშბორდის კვირის გრაფიკი ავტომატურად გადაითვლება არჩეული საათების მიხედვით.
                            </p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <label className="text-xs font-bold text-[#131B2E]">
                              მიზნობრივი დრო კვირაში:
                              <span className="ml-2 text-sm text-[#006C49] font-extrabold">
                                {Number(weeklyGoalHours).toFixed(1)} სთ
                              </span>
                              <span className="ml-2 text-[11px] font-medium text-[#777587]">
                                (~{dailyAvgMinutes} წთ დღეში)
                              </span>
                            </label>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {GOAL_PRESETS_HOURS.map((hrs) => (
                                <button
                                  key={hrs}
                                  type="button"
                                  onClick={() => setWeeklyGoalHours(hrs)}
                                  className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                                    Math.abs(Number(weeklyGoalHours) - hrs) < 0.05
                                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                                      : 'bg-[#F2F3FF] text-[#464555] border-[#E2E8F0] hover:bg-[#E2E7FF]'
                                  }`}
                                >
                                  {hrs} სთ
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-4">
                            <input
                              type="range"
                              min="0.5"
                              max="40"
                              step="0.5"
                              value={Math.min(40, Number(weeklyGoalHours) || 5)}
                              onChange={(e) => setWeeklyGoalHours(Number(e.target.value))}
                              className="flex-1 accent-[#4F46E5] cursor-pointer"
                            />
                            <div className="flex items-center gap-1.5 bg-[#F2F3FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                              <input
                                type="number"
                                min="0.5"
                                max="70"
                                step="0.5"
                                value={weeklyGoalHours}
                                onChange={(e) => setWeeklyGoalHours(e.target.value)}
                                className="w-16 bg-transparent text-sm font-bold text-[#131B2E] outline-none text-right"
                              />
                              <span className="text-xs text-[#464555] font-semibold">სთ</span>
                            </div>
                          </div>

                          <div className="pt-2">
                            <label className="block text-xs font-bold text-[#131B2E] mb-1.5 flex items-center gap-1.5">
                              <Globe className="w-3.5 h-3.5 text-[#4F46E5]" />
                              <span>დროის სარტყელი (დღეების ზუსტი განაწილებისთვის)</span>
                            </label>
                            <select
                              value={timezoneOffsetMinutes}
                              onChange={(e) => setTimezoneOffsetMinutes(Number(e.target.value))}
                              className="w-full sm:w-96 px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-xs sm:text-sm text-[#131B2E] font-medium outline-none focus:border-[#4F46E5]"
                            >
                              {TIMEZONE_OPTIONS.map((tz) => (
                                <option key={tz.offset} value={tz.offset}>
                                  {tz.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      {/* Video Player Preferences */}
                      <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-5">
                        <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#006C49] flex items-center justify-center">
                            <PlayCircle className="w-5 h-5" />
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-[#131B2E]">ვიდეო პლეერის პარამეტრები</h2>
                            <p className="text-xs text-[#777587]">
                              ნაგულისხმევი სიჩქარე და ლექციებს შორის ავტომატური გადასვლა.
                            </p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div>
                            <label className="block text-xs font-bold text-[#131B2E] mb-2">
                              ნაგულისხმევი დაკვრის სიჩქარე
                            </label>
                            <div className="flex flex-wrap gap-2">
                              {SPEED_OPTIONS.map((spd) => (
                                <button
                                  key={spd}
                                  type="button"
                                  onClick={() => setDefaultPlaybackSpeed(spd)}
                                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                    Math.abs(Number(defaultPlaybackSpeed) - spd) < 0.01
                                      ? 'bg-[#006C49] text-white border-[#006C49]'
                                      : 'bg-[#F2F3FF] text-[#464555] border-[#E2E8F0] hover:bg-[#E2E7FF]'
                                  }`}
                                >
                                  {spd}x
                                </button>
                              ))}
                            </div>
                          </div>

                          <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                            <div>
                              <p className="text-xs sm:text-sm font-bold text-[#131B2E]">
                                შემდეგ ლექციაზე ავტომატური გადასვლა
                              </p>
                              <p className="text-[11px] text-[#777587]">
                                ვიდეოს დასრულებისას ავტომატურად ჩაირთოს სილაბუსის მომდევნო გაკვეთილი.
                              </p>
                            </div>
                            <input
                              type="checkbox"
                              checked={autoPlayNextLesson}
                              onChange={(e) => setAutoPlayNextLesson(e.target.checked)}
                              className="w-5 h-5 accent-[#4F46E5] cursor-pointer shrink-0"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'profile' && (
                    <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-5">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#3525CD] flex items-center justify-center">
                          <User className="w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-[#131B2E]">პირადი პროფილი</h2>
                          <p className="text-xs text-[#777587]">
                            თქვენი სახელი გამოჩნდება სერტიფიკატებსა და კურსის დისკუსიებში.
                          </p>
                        </div>
                      </div>

                      {/* Avatar Upload */}
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center font-bold text-xl overflow-hidden border border-[#E2E8F0] shrink-0">
                          {resolvedAvatar ? (
                            <img src={resolvedAvatar} alt={fullName} className="w-full h-full object-cover" />
                          ) : (
                            (fullName || 'U').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,.gif"
                              onChange={handleAvatarUpload}
                              className="hidden"
                            />
                            <button
                              type="button"
                              disabled={uploadingAvatar}
                              onClick={() => fileInputRef.current?.click()}
                              className="px-3.5 py-2 rounded-xl bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#3525CD] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>{uploadingAvatar ? 'იტვირთება...' : 'ფოტოს შეცვლა'}</span>
                            </button>
                            {avatarUrl && (
                              <button
                                type="button"
                                onClick={() => setAvatarUrl('')}
                                className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                წაშლა
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-[#777587]">JPG, PNG, WEBP ან GIF • მაქს. 5 MB</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-[#131B2E] mb-1">სრული სახელი</label>
                          <input
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#131B2E] mb-1">ელ-ფოსტა</label>
                          <input
                            type="email"
                            value={email}
                            disabled
                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 border border-[#E2E8F0] text-sm text-[#777587] cursor-not-allowed"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#131B2E] mb-1">პროფესია / სათაური</label>
                          <input
                            type="text"
                            value={headline}
                            onChange={(e) => setHeadline(e.target.value)}
                            placeholder="მაგ: Frontend Developer"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#131B2E] mb-1">ვებსაიტი / პორტფოლიო</label>
                          <input
                            type="text"
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                            placeholder="https://..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#131B2E] mb-1">განათლება</label>
                          <input
                            type="text"
                            value={education}
                            onChange={(e) => setEducation(e.target.value)}
                            placeholder="მაგ: კომპიუტერული მეცნიერებები"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#131B2E] mb-1">გამოცდილება</label>
                          <input
                            type="text"
                            value={experience}
                            onChange={(e) => setExperience(e.target.value)}
                            placeholder="მაგ: 3+ წელი IT სფეროში"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#131B2E] mb-1">ჩემს შესახებ (Bio)</label>
                        <textarea
                          rows={3}
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="მოკლე ინფორმაცია თქვენი სასწავლო მიზნების შესახებ..."
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                        />
                      </div>
                    </div>
                  )}

                  {activeTab === 'notifications' && (
                    <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-4">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                          <Bell className="w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-[#131B2E]">შეტყობინებები</h2>
                          <p className="text-xs text-[#777587]">აირჩიეთ რა ტიპის შეხსენებები გსურთ მიიღოთ.</p>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {[
                          {
                            label: 'ელ-ფოსტის შეტყობინებები',
                            desc: 'მნიშვნელოვანი სისტემური და სასწავლო შეტყობინებები ელ-ფოსტაზე.',
                            checked: emailNotificationsEnabled,
                            onChange: setEmailNotificationsEnabled,
                          },
                          {
                            label: 'კვირის მიზნის შეხსენება',
                            desc: 'შეხსენება კვირის განმავლობაში მიზნობრივი საათების შესასრულებლად.',
                            checked: weeklyGoalReminderEnabled,
                            onChange: setWeeklyGoalReminderEnabled,
                          },
                          {
                            label: 'კურსებისა და ლექციების განახლებები',
                            desc: 'ახალი მასალების, ქვიზებისა და მენტორის პასუხების შესახებ შეტყობინებები.',
                            checked: courseUpdatesEnabled,
                            onChange: setCourseUpdatesEnabled,
                          },
                        ].map((item) => (
                          <label
                            key={item.label}
                            className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer"
                          >
                            <div>
                              <p className="text-xs sm:text-sm font-bold text-[#131B2E]">{item.label}</p>
                              <p className="text-[11px] text-[#777587]">{item.desc}</p>
                            </div>
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={(e) => item.onChange(e.target.checked)}
                              className="w-5 h-5 accent-[#4F46E5] cursor-pointer shrink-0"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-7 py-3 rounded-full bg-[#4F46E5] hover:bg-[#3525CD] text-white text-sm font-bold shadow-md flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      <span>{saving ? 'ინახება...' : 'ცვლილებების შენახვა'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleChangePassword}
                  className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-5"
                >
                  <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#131B2E]">უსაფრთხოება და პაროლი</h2>
                      <p className="text-xs text-[#777587]">
                        შეცვალეთ პაროლი ანგარიშის უსაფრთხოებისთვის (მინიმუმ 6 სიმბოლო).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[#131B2E] mb-1">მიმდინარე პაროლი</label>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#131B2E] mb-1">ახალი პაროლი</label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#131B2E] mb-1">გაიმეორეთ პაროლი</label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-sm text-[#131B2E] outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="px-6 py-2.5 rounded-full bg-[#131B2E] hover:bg-[#1e293b] text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Lock className="w-4 h-4" />
                      <span>{savingPassword ? 'იცვლება...' : 'პაროლის განახლება'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Right Floating Toast Notification */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)] p-4 rounded-2xl border shadow-2xl flex items-start gap-3 text-xs sm:text-sm font-semibold animate-in fade-in slide-in-from-bottom-4 duration-200 ${
            notice.type === 'success'
              ? 'bg-white border-emerald-200 text-emerald-900'
              : 'bg-white border-rose-200 text-rose-900'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              notice.type === 'success'
                ? 'bg-emerald-100 text-emerald-600'
                : 'bg-rose-100 text-rose-600'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
          </div>
          <span className="flex-1 leading-snug pt-0.5">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="დახურვა"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
