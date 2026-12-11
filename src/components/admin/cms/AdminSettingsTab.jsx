import React, { useState, useEffect } from 'react';
import {
  Layers, Plus, Search, Edit3, Trash2, Layout, ExternalLink, RotateCcw,
  Save, Home, Activity, Cloud, HelpCircle, School, Award, MessageSquare,
  Newspaper, Sparkles, Image, Globe, Tag, Mail, Phone, X,
  Percent, DollarSign, Calendar, Clock, ShieldCheck, Users, Crown, ShoppingCart,
  Code, Camera, Briefcase, TrendingUp, Terminal, Cpu, Database, Palette, Music, Video,
  BookOpen, PenTool, Upload, Loader2, Check, Gift
} from 'lucide-react';
import { api, resolveBackendUrl } from '../../../services/api';
import { adminApi } from '../../../services/api/adminApi';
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
  const [uploadingField, setUploadingField] = useState('');
  const [uploadError, setUploadError] = useState('');

  const handleAssetUpload = async (field, file) => {
    if (!file) return;
    setUploadingField(field);
    setUploadError('');
    try {
      const res = await adminApi.uploadAsset(file);
      if (res?.url) {
        setSettingsForm((prev) => ({ ...prev, [field]: res.url }));
      }
    } catch (err) {
      setUploadError(err.message || 'ფაილის ატვირთვა ვერ მოხერხდა.');
    } finally {
      setUploadingField('');
    }
  };

  const brandingAssets = [
    {
      field: 'logoUrl',
      label: 'ძირითადი ლოგო (Light ფონი — ნავბარი / პლეერი)',
      fallbackSrc: '/assets/unarai-logo-light.png',
      darkPreview: false,
      hint: 'გამჭვირვალე PNG, WebP ან ბმული (ცარიელი = სტანდარტული UnarAi ლოგო).',
      accept: '.png,.jpg,.jpeg,.webp,.gif',
    },
    {
      field: 'darkLogoUrl',
      label: 'მუქი ფონის ლოგო (Dark — ფუტერი / ავტორიზაცია)',
      fallbackSrc: '/assets/unarai-logo-dark.png',
      darkPreview: true,
      hint: 'თეთრი ტექსტით ლოგო მუქი სექციებისთვის.',
      accept: '.png,.jpg,.jpeg,.webp,.gif',
    },
    {
      field: 'faviconUrl',
      label: 'ფავიკონი (ბრაუზერის ტაბის აიქონი)',
      fallbackSrc: '/favicon.png',
      darkPreview: false,
      hint: 'რეკომენდებულია კვადრატული 64x64 / 128x128 PNG ან ICO.',
      accept: '.png,.ico,.webp,.jpg,.jpeg',
    },
    {
      field: 'videoWatermarkUrl',
      label: 'ვიდეოს Watermark ლოგო (ზედა მარჯვენა კუთხე)',
      fallbackSrc: '/assets/unarai-video-bug.png',
      darkPreview: true,
      hint: 'კომპაქტური ემბლემა ყველა ვიდეო ლექციის კუთხისთვის.',
      accept: '.png,.webp',
    },
  ];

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
          {/* 1. Logo, Dark Logo, Favicon & Watermark Management */}
          <div className="p-5 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-poppins font-bold text-sm text-totc-navy flex items-center gap-2">
                <Image className="w-4 h-4 text-[#6C2BFF]" />
                <span>პლატფორმის ლოგოები, ფავიკონი და ვიდეო Watermark</span>
              </h4>
              <span className="text-[11px] text-zinc-500">შეგიძლიათ ატვირთოთ ფაილი ან ჩასვათ URL</span>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {uploadError}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {brandingAssets.map((asset) => {
                const rawVal = settingsForm[asset.field] || '';
                const previewSrc = rawVal ? resolveBackendUrl(rawVal) : asset.fallbackSrc;
                const isUploading = uploadingField === asset.field;
                return (
                  <div
                    key={asset.field}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="flex items-start gap-4">
                      <div
                        className={`w-28 h-16 rounded-xl border border-dashed border-zinc-300 p-2 flex items-center justify-center shrink-0 ${
                          asset.darkPreview ? 'bg-[#0B0719]' : 'bg-[#FAFAFB]'
                        }`}
                      >
                        <img
                          src={previewSrc}
                          alt={asset.label}
                          className="max-h-full max-w-full object-contain"
                          onError={(e) => { e.currentTarget.src = asset.fallbackSrc; }}
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-xs font-bold text-[#0B0719] leading-snug">{asset.label}</p>
                        <p className="text-[11px] text-zinc-500 leading-relaxed">{asset.hint}</p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        placeholder="https://... ან /uploads/..."
                        value={rawVal}
                        onChange={(e) => setSettingsForm({ ...settingsForm, [asset.field]: e.target.value })}
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs text-[#0B0719]"
                      />
                      <label className="px-3 py-2 rounded-xl bg-[#0B0719] hover:bg-zinc-800 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                        {isUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{isUploading ? 'იტვირთება...' : 'ატვირთვა'}</span>
                        <input
                          type="file"
                          accept={asset.accept}
                          className="hidden"
                          disabled={isUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleAssetUpload(asset.field, f);
                          }}
                        />
                      </label>
                      {rawVal && (
                        <button
                          type="button"
                          onClick={() => setSettingsForm({ ...settingsForm, [asset.field]: '' })}
                          className="px-2.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-[11px] font-semibold cursor-pointer shrink-0"
                          title="სტანდარტულზე დაბრუნება"
                        >
                          განულება
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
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
                placeholder="მაგ: UnarAi"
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
                  placeholder="support@unarai.ge"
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

            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-poppins font-bold text-xs text-totc-navy">სოციალური ქსელების ბმულები (Footer)</h5>
                <span className="text-[11px] text-totc-gray">ცარიელი ველი ფუტერში არ გამოჩნდება</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { key: 'facebook', label: 'Facebook URL', placeholder: 'https://facebook.com/...' },
                  { key: 'instagram', label: 'Instagram URL', placeholder: 'https://instagram.com/...' },
                  { key: 'linkedin', label: 'LinkedIn URL', placeholder: 'https://linkedin.com/company/...' },
                  { key: 'youtube', label: 'YouTube URL', placeholder: 'https://youtube.com/@...' },
                  { key: 'discord', label: 'Discord URL', placeholder: 'https://discord.gg/...' },
                ].map((item) => (
                  <div key={item.key} className="space-y-1.5">
                    <label className="text-[11px] font-bold text-totc-navy">{item.label}</label>
                    <input
                      type="url"
                      value={settingsForm.socialLinks?.[item.key] ?? ''}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          socialLinks: {
                            ...(settingsForm.socialLinks || {}),
                            [item.key]: e.target.value,
                          },
                        })
                      }
                      placeholder={item.placeholder}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                    />
                  </div>
                ))}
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
                  მოქმედებს, როცა სტუდენტი პოულობს კურსს UnarAi-ს კატალოგიდან, რეკლამიდან ან ძიებიდან (ნაგულისხმევი 60/40).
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
