import React, { useState, useEffect } from 'react';
import {
  Layers, Plus, Search, Edit3, Trash2, Layout, ExternalLink, RotateCcw,
  Save, Home, Activity, Cloud, HelpCircle, School, Award, MessageSquare,
  Newspaper, Sparkles, Image, Globe, Tag, Mail, Phone, X,
  Percent, DollarSign, Calendar, Clock, ShieldCheck, Users, Crown, ShoppingCart,
  Code, Camera, Briefcase, TrendingUp, Terminal, Cpu, Database, Palette, Music, Video,
  BookOpen, PenTool, Upload, Loader2, Check, Gift
} from 'lucide-react';
import { api } from '../../../services/api';
import { defaultHomeContent, defaultAchievementRewards, useSettings } from '../../../context/SettingsContext';

export function AdminAchievementRewardsTab({ setActivePage }) {
  const { settings, updateAchievementRewards } = useSettings();
  const [rewardsForm, setRewardsForm] = useState(() => settings?.achievementRewards || defaultAchievementRewards);
  const [savingRewards, setSavingRewards] = useState(false);
  const [rewardsNotice, setRewardsNotice] = useState(null);

  useEffect(() => {
    if (Array.isArray(settings?.achievementRewards) && settings.achievementRewards.length > 0) {
      setRewardsForm(settings.achievementRewards);
    }
  }, [settings?.achievementRewards]);

  const handleSaveRewards = async (e) => {
    if (e) e.preventDefault();
    setSavingRewards(true);
    setRewardsNotice(null);
    try {
      await updateAchievementRewards(rewardsForm);
      setRewardsNotice({ type: 'success', text: 'დონეების ჯილდოები წარმატებით შეინახა და გააქტიურდა.' });
    } catch (err) {
      setRewardsNotice({ type: 'error', text: err?.message || 'შენახვა ვერ მოხერხდა.' });
    } finally {
      setSavingRewards(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveRewards} className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div>
            <h3 className="font-poppins font-bold text-xl text-totc-navy flex items-center gap-2">
              <Gift className="w-5 h-5 text-totc-teal" />
              <span>მიღწევების დონეების ჯილდოები (დონე 1 → დონე 5)</span>
            </h3>
            <p className="text-xs text-totc-gray mt-1">
              მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი ჯილდო: დატოვეთ ღიად („ჯილდო მალე დაემატება“), გაზარდეთ AI Pro დღიური ლიმიტი ავტომატურად, ან მიუთითეთ სპეციალური ბონუსი.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {setActivePage && (
              <button
                type="button"
                onClick={() => setActivePage('achievements')}
                className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-totc-navy font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-totc-teal" />
                <span>მიღწევების გვერდის ნახვა</span>
              </button>
            )}
            <button
              type="submit"
              disabled={savingRewards}
              className="px-6 py-2.5 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
            </button>
          </div>
        </div>

        {rewardsNotice && (
          <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
            rewardsNotice.type === 'success'
              ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}>
            {rewardsNotice.text}
          </div>
        )}

        <div className="space-y-4">
          {rewardsForm.map((lvl, idx) => (
            <div key={lvl.levelNumber} className="p-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-lg bg-[#6D28D9] text-white text-xs font-extrabold">
                    დონე {lvl.levelNumber}
                  </span>
                  <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3.5 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={Boolean(lvl.rewardEnabled)}
                    onChange={(e) => {
                      const next = [...rewardsForm];
                      next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                      setRewardsForm(next);
                    }}
                    className="accent-totc-teal"
                  />
                  <span>ჯილდო გააქტიურებულია</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                  <select
                    value={lvl.rewardType || 'open'}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      const next = [...rewardsForm];
                      const defaultsByType = {
                        open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                        ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                        custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                      };
                      const d = defaultsByType[nextType] || defaultsByType.open;
                      next[idx] = {
                        ...next[idx],
                        rewardType: nextType,
                        rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                        rewardTitle: d.title,
                        rewardDescription: d.desc,
                        rewardValue: d.val,
                      };
                      setRewardsForm(next);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold bg-white"
                  >
                    <option value="open">ღია / მალე დაემატება</option>
                    <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                    <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                  <input
                    type="text"
                    value={lvl.rewardTitle || ''}
                    onChange={(e) => {
                      const next = [...rewardsForm];
                      next[idx] = { ...next[idx], rewardTitle: e.target.value };
                      setRewardsForm(next);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-totc-navy">
                    {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={lvl.rewardValue ?? 0}
                    onChange={(e) => {
                      const next = [...rewardsForm];
                      next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                      setRewardsForm(next);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                <input
                  type="text"
                  value={lvl.rewardDescription || ''}
                  onChange={(e) => {
                    const next = [...rewardsForm];
                    next[idx] = { ...next[idx], rewardDescription: e.target.value };
                    setRewardsForm(next);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs"
                />
              </div>
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}


export default AdminAchievementRewardsTab;
