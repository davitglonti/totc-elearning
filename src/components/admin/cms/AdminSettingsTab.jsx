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

export function AdminSettingsTab({
  settingsForm,
  setSettingsForm,
  handleSaveSettings,
  savingSettings,
  mode = 'all',
}) {
  const showBranding = mode === 'all' || mode === 'branding';
  const showRevenue = mode === 'all' || mode === 'revenue';

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
        <div>
          <h3 className="font-poppins font-bold text-xl text-totc-navy flex items-center gap-2">
            {mode === 'revenue' ? (
              <>
                <Percent className="w-5 h-5 text-totc-teal" />
                <span>ფინანსური წესები და შემოსავლის გაყოფა (80/20)</span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>საიტის ბრენდინგი, ლოგო და კონტაქტი</span>
              </>
            )}
          </h3>
          <p className="text-xs text-totc-gray mt-1">
            {mode === 'revenue'
              ? 'მართეთ ინსტრუქტორთა ანაზღაურების პროცენტები, საერთო გამოწერის ფონდი (Subscription Pool), გატანის მინიმალური ზღვარი და Refund ბუფერი.'
              : 'მართეთ პლატფორმის ლოგო, საიტის დასახელება, მთავარი გვერდის სათაურები და საკონტაქტო მონაცემები. ცვლილებები მომენტალურად აისახება საიტზე.'}
          </p>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-8">
          {showBranding && (
          <>
          {/* 1. Logo Branding Section */}
          <div className="p-5 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-4">
            <h4 className="font-poppins font-bold text-sm text-totc-navy flex items-center gap-2">
              <Image className="w-4 h-4 text-totc-teal" />
              <span>პლატფორმის ლოგო (Logo Management)</span>
            </h4>

            <div className="flex flex-col sm:flex-row items-center gap-6">
              {/* Live Preview */}
              <div className="w-48 h-20 rounded-2xl bg-white border-2 border-dashed border-[#E2E8F0] p-2 flex items-center justify-center shadow-inner shrink-0">
                {settingsForm.logoUrl ? (
                  <img
                    src={settingsForm.logoUrl}
                    alt="Logo Preview"
                    className="max-h-full max-w-full object-contain"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                ) : (
                  <div className="flex items-center gap-2 text-totc-gray text-xs">
                    <div className="w-8 h-8 rounded-lg bg-totc-teal flex items-center justify-center text-white font-black text-xs">
                      {(settingsForm.siteName || 'T').charAt(0)}
                    </div>
                    <span className="font-bold text-totc-navy">{settingsForm.siteName || 'TOTC'}</span>
                  </div>
                )}
              </div>

              {/* Logo URL Input */}
              <div className="flex-1 space-y-2 w-full">
                <label className="text-xs font-bold text-totc-navy">ლოგოს სურათის ბმული (Image URL)</label>
                <input
                  type="url"
                  placeholder="https://example.com/logo.png ან SVG ბმული"
                  value={settingsForm.logoUrl}
                  onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
                <p className="text-[11px] text-totc-gray">
                  მიუთითეთ პირდაპირი ბმული გამჭვირვალე PNG ან SVG ლოგოზე. თუ ველი ცარიელია, გამოიყენება სტანდარტული TOTC ემბლემა.
                </p>
                
                {/* Presets */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[10px] font-semibold text-totc-gray">სწრაფი ნიმუშები:</span>
                  <button
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, logoUrl: '' })}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-bold text-totc-navy hover:bg-gray-100"
                  >
                    სტანდარტული ემბლემა
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, logoUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80' })}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-bold text-indigo-600 hover:bg-indigo-50"
                  >
                    Modern Geometric
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Brand & Platform Identity */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-totc-teal" />
                <span>საიტის დასახელება (Brand / Site Name)</span>
              </label>
              <input
                type="text"
                required
                value={settingsForm.siteName}
                onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                placeholder="მაგ: TOTC E-Learning"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
              />
              <p className="text-[10px] text-totc-gray">ჩნდება ნავბარში, ფუტერში და ბრაუზერის სათაურში.</p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-totc-teal" />
                <span>ფუტერის ქვესათაური / აღწერა</span>
              </label>
              <input
                type="text"
                value={settingsForm.footerText}
                onChange={(e) => setSettingsForm({ ...settingsForm, footerText: e.target.value })}
                placeholder="მაგ: ვირტუალური საკლასო ოთახი და ონლაინ განათლების სისტემა"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
              />
            </div>
          </div>

          {/* 3. Hero Headlines */}
          <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
            <h4 className="font-poppins font-bold text-sm text-totc-navy">მთავარი გვერდის სათაურები</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">მთავარი სარეკლამო სათაური (Hero Title)</label>
                <input
                  type="text"
                  value={settingsForm.heroTitle}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroTitle: e.target.value })}
                  placeholder="მაგ: ისწავლეთ ონლაინ შეუზღუდავად"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">ქვესათაური / აღწერა (Hero Subtitle)</label>
                <input
                  type="text"
                  value={settingsForm.heroSubtitle}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })}
                  placeholder="მაგ: თანამედროვე საგანმანათლებლო პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>
            </div>
          </div>

          {/* 4. Support Contacts */}
          <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
            <h4 className="font-poppins font-bold text-sm text-totc-navy">საკონტაქტო ინფორმაცია</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-totc-teal" />
                  <span>მხარდაჭერის ელ-ფოსტა</span>
                </label>
                <input
                  type="email"
                  value={settingsForm.contactEmail}
                  onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                  placeholder="support@totc.edu.ge"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-totc-teal" />
                  <span>მხარდაჭერის ტელეფონი</span>
                </label>
                <input
                  type="text"
                  value={settingsForm.contactPhone}
                  onChange={(e) => setSettingsForm({ ...settingsForm, contactPhone: e.target.value })}
                  placeholder="+995 32 200 00 00"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>
            </div>
          </div>
          </>
          )}

          {showRevenue && (
          /* 5. Revenue Sharing & Financial Policy Controls */
          <div className={`space-y-6 ${showBranding ? 'pt-4 border-t border-[#E2E8F0]' : ''}`}>
            {showBranding && (
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Percent className="w-4 h-4 text-totc-teal" />
                  <span>ფინანსური წესები და შემოსავლის გაყოფა (Revenue Share)</span>
                </h4>
                <p className="text-xs text-totc-gray mt-0.5">
                  მართეთ ინსტრუქტორთა ანაზღაურების პროცენტები, გაყოფის წესები და გატანის პირობები.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-100">
                ადმინისტრაციული კონტროლი
              </span>
            </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Option A: Instructor Referral (ლექტორის მოყვანილი) */}
              <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-150 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>როცა ლექტორმა მოიყვანა სტუდენტი (რეფერალი)</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-900">
                    {settingsForm.instructorReferralShare || 80} / {100 - (settingsForm.instructorReferralShare || 80)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">ინსტრუქტორის წილი (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={settingsForm.instructorReferralShare ?? 80}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, parseInt(e.target.value) || 0));
                        setSettingsForm({
                          ...settingsForm,
                          instructorReferralShare: val,
                          platformReferralShare: 100 - val
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs font-black text-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">პლატფორმის წილი (%)</label>
                    <input
                      type="number"
                      disabled
                      value={100 - (settingsForm.instructorReferralShare ?? 80)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-gray-100 text-xs font-bold text-gray-500 cursor-not-allowed"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მოქმედებს, როცა სტუდენტი ყიდულობს კურსს ინსტრუქტორის პირადი რეფერალური ბმულით.
                </p>
              </div>

              {/* Option B: Organic Platform Discovery (პლატფორმაზე ნაპოვნი) */}
              <div className="p-5 rounded-2xl bg-blue-50/50 border border-blue-150 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-600" />
                    <span>როცა სტუდენტმა პლატფორმაზე ნახა (ორგანული)</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-200/70 text-blue-900">
                    {settingsForm.instructorOrganicShare || 60} / {100 - (settingsForm.instructorOrganicShare || 60)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">ინსტრუქტორის წილი (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={settingsForm.instructorOrganicShare ?? 60}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, parseInt(e.target.value) || 0));
                        setSettingsForm({
                          ...settingsForm,
                          instructorOrganicShare: val,
                          platformOrganicShare: 100 - val
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-black text-blue-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">პლატფორმის წილი (%)</label>
                    <input
                      type="number"
                      disabled
                      value={100 - (settingsForm.instructorOrganicShare ?? 60)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-gray-100 text-xs font-bold text-gray-500 cursor-not-allowed"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მოქმედებს, როცა სტუდენტი პოულობს კურსს TOTC-ის კატალოგიდან, რეკლამიდან ან ძიებიდან (ნაგულისხმევი 60/40).
                </p>
              </div>

              {/* Option C: Subscription Pool Share */}
              <div className="p-5 rounded-2xl bg-indigo-50/50 border border-indigo-150 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-800 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-indigo-600" />
                    <span>საერთო გამოწერის ფონდის წილი (Subscription Pool)</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-200/70 text-indigo-900">
                    {settingsForm.subscriptionPoolShare || 80}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">საინსტრუქტორო ფონდი (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={settingsForm.subscriptionPoolShare ?? 80}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, parseInt(e.target.value) || 0));
                        setSettingsForm({
                          ...settingsForm,
                          subscriptionPoolShare: val,
                          platformSubscriptionShare: 100 - val
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-black text-indigo-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">პლატფორმის საკომისიო (%)</label>
                    <input
                      type="number"
                      disabled
                      value={100 - (settingsForm.subscriptionPoolShare ?? 80)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-gray-100 text-xs font-bold text-gray-500 cursor-not-allowed"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მთლიანი გამოწერებიდან რა წილი განაწილდება ინსტრუქტორებზე Watch-Time პროპორციით.
                </p>
              </div>

              {/* Option D: Payout Parameters */}
              <div className="p-5 rounded-2xl bg-amber-50/50 border border-amber-150 space-y-3">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-amber-600" />
                  <span>გატანის ზღვარი და განრიგი</span>
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-1">მინ. ზღვარი (₾)</label>
                    <input
                      type="number"
                      min="1"
                      value={settingsForm.minimumPayoutThreshold ?? 50}
                      onChange={(e) => setSettingsForm({ ...settingsForm, minimumPayoutThreshold: Number(e.target.value) || 50 })}
                      className="w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold text-amber-800"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-1">ჩარიცხვის დღეები</label>
                    <input
                      type="text"
                      value={settingsForm.payoutScheduleDays || '5-10'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, payoutScheduleDays: e.target.value })}
                      placeholder="5-10"
                      className="w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold text-amber-800 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-1">Refund ბუფერი (დღე)</label>
                    <input
                      type="number"
                      min="0"
                      value={settingsForm.refundBufferDays ?? 14}
                      onChange={(e) => setSettingsForm({ ...settingsForm, refundBufferDays: Number(e.target.value) || 14 })}
                      className="w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold text-amber-800 text-center"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მინიმალური თანხა გატანისთვის, ყოველთვიური ჩარიცხვის ფანჯარა და თანხის დაბრუნების ბუფერი.
                </p>
              </div>

            </div>
          </div>
          )}

          {/* Submit Button */}
          <div className="pt-4 flex items-center justify-end border-t border-[#E2E8F0]">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-8 py-3 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'ინახება...' : 'პარამეტრების შენახვა და გააქტიურება'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


export default AdminSettingsTab;
