import React, { useState, useEffect } from 'react';
import {
  Layers, Plus, Search, Edit3, Trash2, Layout, ExternalLink, RotateCcw,
  Save, Home, Activity, Cloud, HelpCircle, School, Award, MessageSquare,
  Newspaper, Sparkles, Image, Globe, Tag, Mail, Phone, X,
  Percent, DollarSign, Calendar, Clock, ShieldCheck, Users, Crown, ShoppingCart,
  Code, Camera, Briefcase, TrendingUp, Terminal, Cpu, Database, Palette, Music, Video,
  BookOpen, PenTool, Upload, Loader2, Check, Gift, ArrowUp, ArrowDown
} from 'lucide-react';
import { api } from '../../../services/api';
import { defaultHomeContent, defaultAchievementRewards, useSettings } from '../../../context/SettingsContext';

export function AdminHomeCmsTab({
  homeCmsForm,
  savingHomeCms,
  cmsSection,
  setCmsSection,
  handleSaveHomeCms,
  handleResetHomeCms,
  updateNestedCms,
  updateDeepCms,
  updateArrayCms,
  updateBulletCms,
  setActivePage,
}) {
  const [uploadingStudioImg, setUploadingStudioImg] = useState(false);

  const updateAiStudioStyle = (field, val) => {
    const currentStyle = homeCmsForm.aiStudio?.style || defaultHomeContent.aiStudio.style;
    updateNestedCms('aiStudio', 'style', { ...currentStyle, [field]: val });
  };

  const handleUploadFeatureCustomImage = async (idx, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingStudioImg(true);
      const res = await api.uploads.uploadImage(file);
      const url = res?.url || res?.fileUrl || res;
      if (url) {
        const list = [...(homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features)];
        list[idx] = {
          ...list[idx],
          previewType: 'custom',
          customPreview: {
            ...(list[idx]?.customPreview || {}),
            imageUrl: url,
          },
        };
        updateNestedCms('aiStudio', 'features', list);
      }
    } catch (err) {
      console.warn('Feature custom image upload failed:', err);
    } finally {
      setUploadingStudioImg(false);
    }
  };

  const updateAiStudioPreview = (previewKey, field, val) => {
    const currentPreviews = homeCmsForm.aiStudio?.previews || defaultHomeContent.aiStudio.previews;
    const updatedPreviews = {
      ...currentPreviews,
      [previewKey]: {
        ...(currentPreviews[previewKey] || {}),
        [field]: val,
      },
    };
    updateNestedCms('aiStudio', 'previews', updatedPreviews);
  };

  const handleUploadAiStudioImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingStudioImg(true);
      const res = await api.uploads.uploadImage(file);
      const url = res?.url || res?.fileUrl || res;
      if (url) {
        updateAiStudioPreview('explain', 'imageUrl', url);
        updateAiStudioPreview('explain', 'mode', 'image');
      }
    } catch (err) {
      console.warn('Studio preview image upload failed:', err);
    } finally {
      setUploadingStudioImg(false);
    }
  };
  return (
    <div className="space-y-8">
      <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
        
        {/* Top Controls Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div>
            <h3 className="font-poppins font-bold text-xl text-totc-navy flex items-center gap-2">
              <Layout className="w-5 h-5 text-totc-teal" />
              <span>მთავარი გვერდის მართვა (Landing Page CMS)</span>
            </h3>
            <p className="text-xs text-totc-gray mt-1">
              მართეთ Landing Page-ის ყველა სექცია, სათაური, ტექსტი, ღილაკი, სტატისტიკა და ილუსტრაცია ერთ სივრცეში. ცვლილებები მომენტალურად აისახება საიტზე.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActivePage && setActivePage('home')}
              className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-totc-navy font-bold text-xs transition-all flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-totc-teal" />
              <span>მთავარი გვერდის ნახვა</span>
            </button>

            <button
              type="button"
              onClick={handleResetHomeCms}
              className="px-4 py-2.5 rounded-full bg-gray-100 hover:bg-rose-50 hover:text-rose-600 text-gray-600 font-bold text-xs transition-all flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>სტანდარტულზე დაბრუნება</span>
            </button>

            <button
              type="button"
              onClick={handleSaveHomeCms}
              disabled={savingHomeCms}
              className="px-6 py-2.5 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingHomeCms ? 'ინახება...' : 'შენახვა და გააქტიურება'}</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Pills for Active Home CMS Sections */}
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
          {[
            { id: 'hero', label: '1. Hero ბანერი', icon: Home },
            { id: 'learningPaths', label: '2. მიმართულებები', icon: Layers },
            { id: 'mentors', label: '3. ინსტრუქტორები', icon: Users },
            { id: 'testimonials', label: '4. შეფასებები', icon: MessageSquare },
            { id: 'faq', label: '5. FAQ კითხვები', icon: HelpCircle },
            { id: 'aiStudio', label: '6. AI სასწავლო სტუდია', icon: Sparkles },
          ].map(sec => {
            const SecIcon = sec.icon;
            const isCurrent = cmsSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setCmsSection(sec.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
                  isCurrent
                    ? 'bg-totc-teal text-white shadow-sm'
                    : 'bg-[#F4F4F6] text-totc-gray hover:text-totc-navy hover:bg-slate-100 border border-slate-200/60'
                }`}
              >
                <SecIcon className="w-3.5 h-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Content per Sub-section */}
        <form onSubmit={handleSaveHomeCms} className="space-y-6 pt-2">
          
          {/* 1. HERO SECTION */}
          {cmsSection === 'hero' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Home className="w-4 h-4 text-totc-teal" />
                  <span>Hero ბანერის პარამეტრები (მთავარი ეკრანი)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 1</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის 1-ლი ნაწილი (მუქი ლურჯი)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.titlePart1 || ''}
                    onChange={(e) => updateNestedCms('hero', 'titlePart1', e.target.value)}
                    placeholder="ონლაინ სწავლა"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                  <p className="text-[10px] text-totc-gray">გამოჩნდება მუქი ლურჯი შრიფტით.</p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის მე-2 ნაწილი (ნარინჯისფერი / ხაზგასმული)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.titlePart2 || ''}
                    onChange={(e) => updateNestedCms('hero', 'titlePart2', e.target.value)}
                    placeholder="ახლა ბევრად მარტივია"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                  <p className="text-[10px] text-totc-gray">გამოჩნდება ნარინჯისფერი აქცენტით.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">Hero ქვესათაური / სრული აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.hero?.description || ''}
                  onChange={(e) => updateNestedCms('hero', 'description', e.target.value)}
                  placeholder="UnarAi არის თანამედროვე საგანმანათლებლო პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">მთავარი ღილაკის ტექსტი (CTA 1)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.button1Text || ''}
                    onChange={(e) => updateNestedCms('hero', 'button1Text', e.target.value)}
                    placeholder="შეუერთდი უფასოდ"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">მეორე ღილაკის ტექსტი (ვიდეო/ინსტრუქცია CTA 2)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.button2Text || ''}
                    onChange={(e) => updateNestedCms('hero', 'button2Text', e.target.value)}
                    placeholder="ნახე როგორ მუშაობს"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">Hero სურათის ბმული (URL)</label>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <input
                    type="text"
                    value={homeCmsForm.hero?.imageUrl || ''}
                    onChange={(e) => updateNestedCms('hero', 'imageUrl', e.target.value)}
                    placeholder="/assets/hero_student_cards.png"
                    className="flex-1 w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                  <div className="w-16 h-12 rounded-lg bg-white border border-[#E2E8F0] overflow-hidden flex items-center justify-center shrink-0">
                    <img
                      src={homeCmsForm.hero?.imageUrl || '/assets/hero_student_cards.png'}
                      alt="Preview"
                      className="w-full h-full object-cover"
                      onError={(e) => { e.target.src = '/assets/hero_student_cards.png'; }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[10px] text-totc-gray">სწრაფი არჩევანი:</span>
                  <button
                    type="button"
                    onClick={() => updateNestedCms('hero', 'imageUrl', '/assets/hero_student_cards.png')}
                    className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[10px] font-bold text-totc-navy hover:bg-gray-100"
                  >
                    სტანდარტული UnarAi გრაფიკა
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. SUCCESS STATS SECTION */}
          {cmsSection === 'stats' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Activity className="w-4 h-4 text-totc-teal" />
                  <span>წარმატების სტატისტიკა (Success Stats)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 2</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.stats?.title || ''}
                    onChange={(e) => updateNestedCms('stats', 'title', e.target.value)}
                    placeholder="ჩვენი წარმატება"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის აღწერა</label>
                  <textarea
                    rows={2}
                    value={homeCmsForm.stats?.description || ''}
                    onChange={(e) => updateNestedCms('stats', 'description', e.target.value)}
                    placeholder="ათასობით სტუდენტმა უკვე გაიუმჯობესა კარიერა..."
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                </div>
              </div>

              <div className="space-y-4 pt-2 border-t border-[#E2E8F0]/60">
                <h5 className="font-poppins font-bold text-xs uppercase tracking-wider text-totc-navy">
                  5 სტატისტიკური ბლოკი (რიცხვი და წარწერა)
                </h5>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {(homeCmsForm.stats?.items || defaultHomeContent.stats.items).map((item, idx) => (
                    <div key={idx} className="bg-white p-4 rounded-xl border border-[#E2E8F0] space-y-3 shadow-xs">
                      <span className="text-[10px] font-bold text-totc-teal uppercase">ბლოკი #{idx + 1}</span>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">რიცხვი</label>
                        <input
                          type="text"
                          value={item.number || ''}
                          onChange={(e) => updateArrayCms('stats', 'items', idx, 'number', e.target.value)}
                          placeholder="15K+"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-black text-totc-navy focus:border-totc-teal outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">წარწერა</label>
                        <input
                          type="text"
                          value={item.label || ''}
                          onChange={(e) => updateArrayCms('stats', 'items', idx, 'label', e.target.value)}
                          placeholder="აქტიური სტუდენტი"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] font-medium text-totc-gray focus:border-totc-teal outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. CLOUD SOFTWARE SECTION */}
          {cmsSection === 'cloudSoftware' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-totc-teal" />
                  <span>ღრუბლოვანი სასწავლო პროგრამა (All-in-One Cloud Software)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 3</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის 1-ლი ნაწილი (მუქი ლურჯი)</label>
                  <input
                    type="text"
                    value={homeCmsForm.cloudSoftware?.titlePart1 || ''}
                    onChange={(e) => updateNestedCms('cloudSoftware', 'titlePart1', e.target.value)}
                    placeholder="ყველაფერი ერთ"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის მე-2 ნაწილი (ფირუზისფერი)</label>
                  <input
                    type="text"
                    value={homeCmsForm.cloudSoftware?.titlePart2 || ''}
                    onChange={(e) => updateNestedCms('cloudSoftware', 'titlePart2', e.target.value)}
                    placeholder="ღრუბლოვან პროგრამაში"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.cloudSoftware?.description || ''}
                  onChange={(e) => updateNestedCms('cloudSoftware', 'description', e.target.value)}
                  placeholder="UnarAi არის ერთიანი პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>

              <div className="space-y-4 pt-2 border-t border-[#E2E8F0]/60">
                <h5 className="font-poppins font-bold text-xs uppercase tracking-wider text-totc-navy">
                  3 ფუნქციური ბარათი (Features Grid)
                </h5>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(homeCmsForm.cloudSoftware?.cards || defaultHomeContent.cloudSoftware.cards || []).map((feat, idx) => (
                    <div key={idx} className="bg-white p-4 rounded-xl border border-[#E2E8F0] space-y-3 shadow-xs">
                      <span className="text-[10px] font-bold text-totc-teal uppercase">ბარათი #{idx + 1}</span>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">სათაური</label>
                        <input
                          type="text"
                          value={feat.title || ''}
                          onChange={(e) => updateArrayCms('cloudSoftware', 'cards', idx, 'title', e.target.value)}
                          placeholder="ბარათის სათაური"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">აღწერა</label>
                        <textarea
                          rows={3}
                          value={feat.desc || ''}
                          onChange={(e) => updateArrayCms('cloudSoftware', 'cards', idx, 'desc', e.target.value)}
                          placeholder="დეტალური აღწერა..."
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-gray focus:border-totc-teal outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ხატულის / სურათის URL</label>
                        <input
                          type="text"
                          value={feat.icon || ''}
                          onChange={(e) => updateArrayCms('cloudSoftware', 'cards', idx, 'icon', e.target.value)}
                          placeholder="/assets/all_in_one_billing.png"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] text-totc-navy focus:border-totc-teal outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. WHAT IS TOTC SECTION */}
          {cmsSection === 'whatIsTotc' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-totc-teal" />
                  <span>რა არის UnarAi? (What is UnarAi Section)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 4</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.whatIsTotc?.title || ''}
                  onChange={(e) => updateNestedCms('whatIsTotc', 'title', e.target.value)}
                  placeholder="რა არის UnarAi?"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის სრული აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.whatIsTotc?.description || ''}
                  onChange={(e) => updateNestedCms('whatIsTotc', 'description', e.target.value)}
                  placeholder="UnarAi არის ინოვაციური საგანმანათლებლო პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#E2E8F0]/60">
                {/* Instructor Card */}
                <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-totc-navy uppercase">1. ინსტრუქტორების ბარათი</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">ლექტორები</span>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ბარათის სათაური</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.instructorCard?.title || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'instructorCard', 'title', e.target.value)}
                      placeholder="ინსტრუქტორებისთვის"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ღილაკის ტექსტი</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.instructorCard?.buttonText || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'instructorCard', 'buttonText', e.target.value)}
                      placeholder="დაიწყე სწავლება დღესვე"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">სურათის URL</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.instructorCard?.image || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'instructorCard', 'image', e.target.value)}
                      placeholder="/assets/instructor_card.png"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                </div>

                {/* Student Card */}
                <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-totc-navy uppercase">2. სტუდენტების ბარათი</span>
                    <span className="px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 text-[10px] font-bold">სტუდენტები</span>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ბარათის სათაური</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.studentCard?.title || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'studentCard', 'title', e.target.value)}
                      placeholder="სტუდენტებისთვის"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ღილაკის ტექსტი</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.studentCard?.buttonText || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'studentCard', 'buttonText', e.target.value)}
                      placeholder="დაიწყე სწავლა ახლავე"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">სურათის URL</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.studentCard?.image || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'studentCard', 'image', e.target.value)}
                      placeholder="/assets/student_card.png"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 5. PHYSICAL CLASSROOM SECTION */}
          {cmsSection === 'classroom' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <School className="w-4 h-4 text-totc-teal" />
                  <span>ფიზიკური აუდიტორიის ფუნქციონალი (Classroom Feature)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 5</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის მთავარი სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.classroom?.title || ''}
                  onChange={(e) => updateNestedCms('classroom', 'title', e.target.value)}
                  placeholder="ყველაფერი, რაც ფიზიკურ აუდიტორიაშია შესაძლებელი, ხელმისაწვდომია UnarAi-ში"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სრული აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.classroom?.description || ''}
                  onChange={(e) => updateNestedCms('classroom', 'description', e.target.value)}
                  placeholder="UnarAi-ს სასწავლო მართვის სისტემა ეხმარება ტრადიციულ და ონლაინ სკოლებს..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">ღილაკის წარწერა (CTA)</label>
                  <input
                    type="text"
                    value={homeCmsForm.classroom?.buttonText || ''}
                    onChange={(e) => updateNestedCms('classroom', 'buttonText', e.target.value)}
                    placeholder="გაიგეთ მეტი"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">ილუსტრაციის / სურათის ბმული</label>
                  <input
                    type="text"
                    value={homeCmsForm.classroom?.image || ''}
                    onChange={(e) => updateNestedCms('classroom', 'image', e.target.value)}
                    placeholder="/assets/classroom_feature.png"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 6. FEATURES SECTION */}
          {cmsSection === 'features' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Award className="w-4 h-4 text-totc-teal" />
                  <span>შესაძლებლობები და უპირატესობები (Features Showcase)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 6</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.title || ''}
                    onChange={(e) => updateNestedCms('features', 'title', e.target.value)}
                    placeholder="ჩვენი შესაძლებლობები"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის ქვესათაური / აღწერა</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.description || ''}
                    onChange={(e) => updateNestedCms('features', 'description', e.target.value)}
                    placeholder="უნიკალური ფუნქციონალი, რომელიც სასწავლო პროცესს..."
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                </div>
              </div>

              {/* Feature 1 Details & Bullets */}
              <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                <span className="text-xs font-bold text-totc-teal uppercase">1. ინტერფეისის ფუნქციონალი & Bullet პუნქტები</span>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-totc-navy">პირველი ფუნქციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.feature1Title || ''}
                    onChange={(e) => updateNestedCms('features', 'feature1Title', e.target.value)}
                    placeholder="საკლასო ოთახზე მორგებული ინტერფეისი"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <label className="text-[11px] font-bold text-totc-navy">3 პუნქტი (Bullet Points):</label>
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-totc-gray shrink-0">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={homeCmsForm.features?.feature1Bullets?.[idx] || ''}
                        onChange={(e) => updateBulletCms('features', 'feature1Bullets', idx, e.target.value)}
                        placeholder={`პუნქტი ${idx + 1}`}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Feature 2 Details */}
              <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                <span className="text-xs font-bold text-totc-teal uppercase">2. სასწავლო ინსტრუმენტების ფუნქციონალი</span>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-totc-navy">მეორე ფუნქციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.feature2Title || ''}
                    onChange={(e) => updateNestedCms('features', 'feature2Title', e.target.value)}
                    placeholder="ინსტრუმენტები ლექტორებისა და სტუდენტებისთვის"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-totc-navy">დეტალური აღწერა</label>
                  <textarea
                    rows={3}
                    value={homeCmsForm.features?.feature2Description || ''}
                    onChange={(e) => updateNestedCms('features', 'feature2Description', e.target.value)}
                    placeholder="სისტემა გთავაზობთ სასწავლო ინსტრუმენტების დინამიურ ნაკრებს..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none leading-relaxed"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 7. TESTIMONIALS SECTION */}
          {cmsSection === 'testimonials' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-totc-teal" />
                  <span>შეფასებების სექცია (Testimonials)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 7</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">ბეიჯის წარწერა (მცირე სათაური)</label>
                  <input
                    type="text"
                    value={homeCmsForm.testimonials?.badge || ''}
                    onChange={(e) => updateNestedCms('testimonials', 'badge', e.target.value)}
                    placeholder="შეფასებები"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold uppercase tracking-wider"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">მთავარი სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.testimonials?.title || ''}
                    onChange={(e) => updateNestedCms('testimonials', 'title', e.target.value)}
                    placeholder="რას ამბობენ ჩვენზე?"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">ტექსტი / აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.testimonials?.description || ''}
                  onChange={(e) => updateNestedCms('testimonials', 'description', e.target.value)}
                  placeholder="UnarAi-ს უკვე 100,000-ზე მეტი დადებითი შეფასება აქვს მთელი მსოფლიოდან..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="space-y-2 max-w-sm">
                <label className="text-xs font-bold text-totc-navy">ღილაკის წარწერა (CTA)</label>
                <input
                  type="text"
                  value={homeCmsForm.testimonials?.buttonText || ''}
                  onChange={(e) => updateNestedCms('testimonials', 'buttonText', e.target.value)}
                  placeholder="დაწერეთ შეფასება"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-totc-navy">
                    კურსდამთავრებულთა შეფასებები ({(homeCmsForm.testimonials?.items || defaultHomeContent.testimonials.items).length} / 10)
                  </span>
                  <button
                    type="button"
                    disabled={(homeCmsForm.testimonials?.items || defaultHomeContent.testimonials.items).length >= 10}
                    onClick={() => {
                      const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                        ? homeCmsForm.testimonials.items
                        : defaultHomeContent.testimonials.items;
                      if (base.length >= 10) return;
                      updateNestedCms('testimonials', 'items', [
                        ...base,
                        {
                          name: 'ახალი სტუდენტი',
                          role: 'Developer @ Company',
                          initials: 'ას',
                          badge: 'ვერიფიცირებული',
                          quote: '„შეფასების ტექსტი...“',
                        },
                      ]);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-totc-teal text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>შეფასების დამატება</span>
                  </button>
                </div>

                {(homeCmsForm.testimonials?.items || defaultHomeContent.testimonials.items).map((rev, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-totc-navy">შეფასება #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? homeCmsForm.testimonials.items
                            : defaultHomeContent.testimonials.items;
                          updateNestedCms('testimonials', 'items', base.filter((_, i) => i !== idx));
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        placeholder="სახელი და გვარი"
                        value={rev.name || ''}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? [...homeCmsForm.testimonials.items]
                            : [...defaultHomeContent.testimonials.items];
                          const val = e.target.value;
                          const initials = val.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('');
                          base[idx] = { ...base[idx], name: val, initials: initials || base[idx].initials };
                          updateNestedCms('testimonials', 'items', base);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                      />
                      <input
                        type="text"
                        placeholder="პოზიცია / კომპანია"
                        value={rev.role || ''}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? [...homeCmsForm.testimonials.items]
                            : [...defaultHomeContent.testimonials.items];
                          base[idx] = { ...base[idx], role: e.target.value };
                          updateNestedCms('testimonials', 'items', base);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <input
                        type="text"
                        placeholder="ბეჯი (მაგ. ვერიფიცირებული)"
                        value={rev.badge || ''}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? [...homeCmsForm.testimonials.items]
                            : [...defaultHomeContent.testimonials.items];
                          base[idx] = { ...base[idx], badge: e.target.value };
                          updateNestedCms('testimonials', 'items', base);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="შეფასების ტექსტი"
                      value={rev.quote || ''}
                      onChange={(e) => {
                        const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                          ? [...homeCmsForm.testimonials.items]
                          : [...defaultHomeContent.testimonials.items];
                        base[idx] = { ...base[idx], quote: e.target.value };
                        updateNestedCms('testimonials', 'items', base);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs text-totc-gray"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. LATEST NEWS SECTION */}
          {cmsSection === 'news' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Newspaper className="w-4 h-4 text-totc-teal" />
                  <span>სიახლეების ბლოკი (Latest News & Resources)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 8</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.news?.title || ''}
                  onChange={(e) => updateNestedCms('news', 'title', e.target.value)}
                  placeholder="ბოლო სიახლეები და რესურსები"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">ქვესათაური / აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.news?.description || ''}
                  onChange={(e) => updateNestedCms('news', 'description', e.target.value)}
                  placeholder="გაეცანით UnarAi-ს განვითარებას და სიახლეებს საგანმანათლებლო ტექნოლოგიებში"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>
            </div>
          )}

          {/* 9. LEARNING PATHS / CATEGORIES SECTION */}
          {cmsSection === 'learningPaths' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Layers className="w-4 h-4 text-totc-teal" />
                  <span>სასწავლო მიმართულებები (4 ბარათი)</span>
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={homeCmsForm.learningPaths?.enabled !== false}
                    onChange={(e) => updateNestedCms('learningPaths', 'enabled', e.target.checked)}
                    className="accent-totc-teal"
                  />
                  <span>მთავარ გვერდზე ჩვენება</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ზედა ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.learningPaths?.badge ?? defaultHomeContent.learningPaths.badge}
                    onChange={(e) => updateNestedCms('learningPaths', 'badge', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ღილაკის ტექსტი</label>
                  <input
                    type="text"
                    value={homeCmsForm.learningPaths?.buttonText ?? defaultHomeContent.learningPaths.buttonText}
                    onChange={(e) => updateNestedCms('learningPaths', 'buttonText', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.learningPaths?.title ?? defaultHomeContent.learningPaths.title}
                  onChange={(e) => updateNestedCms('learningPaths', 'title', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.learningPaths?.subtitle ?? defaultHomeContent.learningPaths.subtitle}
                  onChange={(e) => updateNestedCms('learningPaths', 'subtitle', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy outline-none focus:border-totc-teal"
                />
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-totc-navy">ხელით მართული ბარათები (არასავალდებულო)</p>
                    <p className="text-[11px] text-totc-gray">
                      თუ ცარიელია, ავტომატურად აიღებს ბაზიდან 4 ყველაზე აქტიურ კატეგორიას. დამატების შემთხვევაში გამოჩნდება თქვენი ჩაწერილი ბარათები.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const prevCards = Array.isArray(homeCmsForm.learningPaths?.customCards)
                        ? homeCmsForm.learningPaths.customCards
                        : [];
                      if (prevCards.length >= 4) return;
                      updateNestedCms('learningPaths', 'customCards', [
                        ...prevCards,
                        {
                          id: `path-${Date.now()}`,
                          title: 'ახალი მიმართულება',
                          categoryQuery: 'Development',
                          subtitle: 'პრაქტიკული კურსები და სერტიფიკაცია',
                          tagsText: 'React, Cloud, AI',
                          colorKey: 'development',
                        },
                      ]);
                    }}
                    disabled={(homeCmsForm.learningPaths?.customCards?.length || 0) >= 4}
                    className="px-3.5 py-2 rounded-xl bg-totc-teal text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ბარათის დამატება ({homeCmsForm.learningPaths?.customCards?.length || 0}/4)</span>
                  </button>
                </div>

                {(homeCmsForm.learningPaths?.customCards || []).map((card, idx) => (
                  <div key={card.id || idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-totc-navy">ბარათი #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (homeCmsForm.learningPaths?.customCards || []).filter((_, i) => i !== idx);
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="სათაური (მაგ. პროგრამირება & IT)"
                        value={card.title || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], title: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                      />
                      <input
                        type="text"
                        placeholder="კატეგორიის ფილტრი (მაგ. Development)"
                        value={card.categoryQuery || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], categoryQuery: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <select
                        value={card.colorKey || 'development'}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], colorKey: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs bg-white"
                      >
                        <option value="development">იისფერი (Development)</option>
                        <option value="design">ვარდისფერი (Design)</option>
                        <option value="business">მწვანე (Business)</option>
                        <option value="marketing">ნარინჯისფერი (Marketing)</option>
                        <option value="photography">ცისფერი (Photo/Video)</option>
                        <option value="data">მეწამული (Data & AI)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="მოკლე აღწერა"
                        value={card.subtitle || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], subtitle: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <input
                        type="text"
                        placeholder="ტეგები მძიმით (მაგ. React, Node, Cloud)"
                        value={card.tagsText || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], tagsText: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. FEATURED MENTORS SECTION */}
          {cmsSection === 'mentors' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Users className="w-4 h-4 text-totc-teal" />
                  <span>ტოპ ინსტრუქტორების სექცია (Featured Mentors)</span>
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={homeCmsForm.mentors?.enabled !== false}
                    onChange={(e) => updateNestedCms('mentors', 'enabled', e.target.checked)}
                    className="accent-totc-teal"
                  />
                  <span>მთავარ გვერდზე ჩვენება</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ზედა ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.mentors?.badge ?? defaultHomeContent.mentors.badge}
                    onChange={(e) => updateNestedCms('mentors', 'badge', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ვერიფიკაციის ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.mentors?.verificationText ?? defaultHomeContent.mentors.verificationText}
                    onChange={(e) => updateNestedCms('mentors', 'verificationText', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.mentors?.title ?? defaultHomeContent.mentors.title}
                  onChange={(e) => updateNestedCms('mentors', 'title', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.mentors?.subtitle ?? defaultHomeContent.mentors.subtitle}
                  onChange={(e) => updateNestedCms('mentors', 'subtitle', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy outline-none focus:border-totc-teal"
                />
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateNestedCms('mentors', 'mode', 'auto')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        (homeCmsForm.mentors?.mode || 'auto') === 'auto'
                          ? 'bg-totc-teal text-white'
                          : 'bg-white text-totc-gray border border-[#E2E8F0]'
                      }`}
                    >
                      ავტომატური (კურსებიდან)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateNestedCms('mentors', 'mode', 'custom')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        homeCmsForm.mentors?.mode === 'custom'
                          ? 'bg-totc-teal text-white'
                          : 'bg-white text-totc-gray border border-[#E2E8F0]'
                      }`}
                    >
                      ხელით არჩეული სია
                    </button>
                  </div>

                  {homeCmsForm.mentors?.mode === 'custom' && (
                    <button
                      type="button"
                      onClick={() => {
                        const prev = Array.isArray(homeCmsForm.mentors?.customMentors)
                          ? homeCmsForm.mentors.customMentors
                          : [];
                        if (prev.length >= 4) return;
                        updateNestedCms('mentors', 'customMentors', [
                          ...prev,
                          {
                            id: `mentor-${Date.now()}`,
                            fullName: 'ახალი მენტორი',
                            headline: 'Senior Industry Expert',
                            avatarUrl: '',
                            coursesCount: 1,
                            studentsCount: 0,
                            averageRating: 5.0,
                          },
                        ]);
                      }}
                      disabled={(homeCmsForm.mentors?.customMentors?.length || 0) >= 4}
                      className="px-3.5 py-2 rounded-xl bg-totc-navy text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>მენტორის დამატება ({homeCmsForm.mentors?.customMentors?.length || 0}/4)</span>
                    </button>
                  )}
                </div>

                {homeCmsForm.mentors?.mode === 'custom' &&
                  (homeCmsForm.mentors?.customMentors || []).map((m, idx) => (
                    <div key={m.id || idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-totc-navy">მენტორი #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (homeCmsForm.mentors?.customMentors || []).filter((_, i) => i !== idx);
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="სახელი და გვარი (პროფილზე გადასასვლელად)"
                          value={m.fullName || ''}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], fullName: e.target.value };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="პოზიცია / სპეციალიზაცია"
                          value={m.headline || ''}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], headline: e.target.value };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          placeholder="ავატარის URL (არასავალდებულო)"
                          value={m.avatarUrl || ''}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], avatarUrl: e.target.value };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="კურსები"
                          value={m.coursesCount ?? 1}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], coursesCount: Number(e.target.value) };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          max="5"
                          placeholder="რეიტინგი"
                          value={m.averageRating ?? 5}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], averageRating: Number(e.target.value) };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 11. FAQ ACCORDION SECTION */}
          {cmsSection === 'faq' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-totc-teal" />
                  <span>ხშირი კითხვები (FAQ აკორდეონი)</span>
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={homeCmsForm.faq?.enabled !== false}
                    onChange={(e) => updateNestedCms('faq', 'enabled', e.target.checked)}
                    className="accent-totc-teal"
                  />
                  <span>მთავარ გვერდზე ჩვენება</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ზედა ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.faq?.badge ?? defaultHomeContent.faq.badge}
                    onChange={(e) => updateNestedCms('faq', 'badge', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">სათაურის ნაწილი 1</label>
                  <input
                    type="text"
                    value={homeCmsForm.faq?.title ?? defaultHomeContent.faq.title}
                    onChange={(e) => updateNestedCms('faq', 'title', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">გამოკვეთილი ნაწილი</label>
                  <input
                    type="text"
                    value={homeCmsForm.faq?.highlightTitle ?? defaultHomeContent.faq.highlightTitle}
                    onChange={(e) => updateNestedCms('faq', 'highlightTitle', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">ქვესათაური</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.faq?.subtitle ?? defaultHomeContent.faq.subtitle}
                  onChange={(e) => updateNestedCms('faq', 'subtitle', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs outline-none focus:border-totc-teal"
                />
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-totc-navy">
                    კითხვების სია ({(homeCmsForm.faq?.items || defaultHomeContent.faq.items).length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const prev = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                        ? homeCmsForm.faq.items
                        : defaultHomeContent.faq.items;
                      updateNestedCms('faq', 'items', [
                        ...prev,
                        {
                          id: `faq-${Date.now()}`,
                          category: 'სწავლა & სერტიფიკატი',
                          question: 'ახალი კითხვა?',
                          answer: 'პასუხის ტექსტი...',
                        },
                      ]);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-totc-teal text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>კითხვის დამატება</span>
                  </button>
                </div>

                {(homeCmsForm.faq?.items || defaultHomeContent.faq.items).map((item, idx) => (
                  <div key={item.id || idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={item.category || 'სწავლა & სერტიფიკატი'}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                            ? [...homeCmsForm.faq.items]
                            : [...defaultHomeContent.faq.items];
                          base[idx] = { ...base[idx], category: e.target.value };
                          updateNestedCms('faq', 'items', base);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold bg-[#FAFAFB]"
                      >
                        <option value="სწავლა & სერტიფიკატი">სწავლა & სერტიფიკატი</option>
                        <option value="ფასები & Pro">ფასები & Pro</option>
                        <option value="B2B გუნდები">B2B გუნდები</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                            ? homeCmsForm.faq.items
                            : defaultHomeContent.faq.items;
                          updateNestedCms('faq', 'items', base.filter((_, i) => i !== idx));
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                        title="კითხვის წაშლა"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      placeholder="კითხვა"
                      value={item.question || ''}
                      onChange={(e) => {
                        const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                          ? [...homeCmsForm.faq.items]
                          : [...defaultHomeContent.faq.items];
                        base[idx] = { ...base[idx], question: e.target.value };
                        updateNestedCms('faq', 'items', base);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy"
                    />

                    <textarea
                      rows={2}
                      placeholder="პასუხი"
                      value={item.answer || ''}
                      onChange={(e) => {
                        const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                          ? [...homeCmsForm.faq.items]
                          : [...defaultHomeContent.faq.items];
                        base[idx] = { ...base[idx], answer: e.target.value };
                        updateNestedCms('faq', 'items', base);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs text-totc-gray"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. AI STUDY STUDIO SECTION */}
          {cmsSection === 'aiStudio' && (
            <div className="p-6 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-totc-teal" />
                  <span>AI სასწავლო სტუდიის სექცია (მთავარი გვერდი)</span>
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={homeCmsForm.aiStudio?.enabled !== false}
                    onChange={(e) => updateNestedCms('aiStudio', 'enabled', e.target.checked)}
                    className="accent-totc-teal"
                  />
                  <span>მთავარ გვერდზე ჩვენება</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ზედა ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.aiStudio?.badge ?? defaultHomeContent.aiStudio.badge}
                    onChange={(e) => updateNestedCms('aiStudio', 'badge', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">მთავარი სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.aiStudio?.title ?? defaultHomeContent.aiStudio.title}
                    onChange={(e) => updateNestedCms('aiStudio', 'title', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">ქვესათაური / აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.aiStudio?.subtitle ?? defaultHomeContent.aiStudio.subtitle}
                  onChange={(e) => updateNestedCms('aiStudio', 'subtitle', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs outline-none focus:border-totc-teal"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">მთავარი ღილაკი (სტუმარი)</label>
                  <input
                    type="text"
                    value={homeCmsForm.aiStudio?.primaryButtonGuest ?? defaultHomeContent.aiStudio.primaryButtonGuest}
                    onChange={(e) => updateNestedCms('aiStudio', 'primaryButtonGuest', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">მთავარი ღილაკი (ავტორიზებული)</label>
                  <input
                    type="text"
                    value={homeCmsForm.aiStudio?.primaryButtonAuth ?? defaultHomeContent.aiStudio.primaryButtonAuth}
                    onChange={(e) => updateNestedCms('aiStudio', 'primaryButtonAuth', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">მეორადი ღილაკი</label>
                  <input
                    type="text"
                    value={homeCmsForm.aiStudio?.secondaryButton ?? defaultHomeContent.aiStudio.secondaryButton}
                    onChange={(e) => updateNestedCms('aiStudio', 'secondaryButton', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-4 p-4 rounded-xl bg-white border border-[#E2E8F0]">
                <h5 className="text-xs font-extrabold text-totc-navy uppercase tracking-wider">დიზაინი და სტილი</h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-gray">სექციის ფონი</label>
                    <select
                      value={homeCmsForm.aiStudio?.style?.sectionBg || 'white'}
                      onChange={(e) => updateAiStudioStyle('sectionBg', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-xs font-semibold"
                    >
                      <option value="white">თეთრი</option>
                      <option value="soft">რბილი ნაცრისფერი</option>
                      <option value="dark">მუქი (Dark Section)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-gray">სტუდიის ბარათის თემა</label>
                    <select
                      value={homeCmsForm.aiStudio?.style?.theme || 'obsidian'}
                      onChange={(e) => updateAiStudioStyle('theme', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-xs font-semibold"
                    >
                      <option value="obsidian">Obsidian Dark (ნაგულისხმევი)</option>
                      <option value="midnight">Midnight Navy</option>
                      <option value="royal">Royal Violet</option>
                      <option value="light">Light Studio (ნათელი)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-gray">აქცენტის ფერი</label>
                    <select
                      value={homeCmsForm.aiStudio?.style?.accent || 'violet'}
                      onChange={(e) => updateAiStudioStyle('accent', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-xs font-semibold"
                    >
                      <option value="violet">იისფერი (#6C2BFF)</option>
                      <option value="blue">ლურჯი</option>
                      <option value="emerald">მწვანე</option>
                      <option value="amber">ქარვისფერი</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-gray">განლაგება</label>
                    <select
                      value={homeCmsForm.aiStudio?.style?.layout || 'split-5-7'}
                      onChange={(e) => updateAiStudioStyle('layout', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-xs font-semibold"
                    >
                      <option value="split-5-7">სტანდარტული (მარცხნივ სია)</option>
                      <option value="split-6-6">თანაბარი (50 / 50)</option>
                      <option value="reversed">შებრუნებული (მარცხნივ ეკრანი)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-totc-navy">ინტერაქტიული ბლოკები / სლაიდები (დამატება, რიგითობა, წაშლა)</p>
                  <button
                    type="button"
                    onClick={() => {
                      const currentList = [...(homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features)];
                      const nextIdx = currentList.length + 1;
                      currentList.push({
                        id: `custom_${Date.now()}`,
                        icon: 'sparkles',
                        previewType: 'custom',
                        badge: 'ახალი ფუნქცია',
                        shortTitle: `ბლოკი ${nextIdx}`,
                        title: `ახალი AI შესაძლებლობა #${nextIdx}`,
                        description: 'მოკლე აღწერა თუ როგორ ეხმარება ეს ფუნქცია სტუდენტს სწავლის პროცესში.',
                        highlights: ['უპირატესობა 1', 'უპირატესობა 2'],
                        customPreview: {
                          badge: 'დემო ბლოკი',
                          title: `ახალი AI შესაძლებლობა #${nextIdx}`,
                          body: 'აქ შეგიძლიათ ჩაწეროთ სასურველი ტექსტი, კოდის ფრაგმენტი ან ატვირთოთ სურათი.',
                          imageUrl: '',
                          codeText: '',
                          note: 'UnarAi სასწავლო სტუდია',
                        },
                      });
                      updateNestedCms('aiStudio', 'features', currentList);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ ბლოკის დამატება</span>
                  </button>
                </div>

                {(homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features).map((feat, idx, arr) => {
                  const updateFeature = (field, val) => {
                    const currentList = [...(homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features)];
                    currentList[idx] = { ...currentList[idx], [field]: val };
                    updateNestedCms('aiStudio', 'features', currentList);
                  };
                  const updateCustomPreview = (field, val) => {
                    const currentList = [...(homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features)];
                    currentList[idx] = {
                      ...currentList[idx],
                      customPreview: {
                        ...(currentList[idx]?.customPreview || {}),
                        [field]: val,
                      },
                    };
                    updateNestedCms('aiStudio', 'features', currentList);
                  };
                  const updateHighlight = (hIdx, val) => {
                    const currentList = [...(homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features)];
                    const nextHighlights = [...(currentList[idx]?.highlights || ['', ''])];
                    nextHighlights[hIdx] = val;
                    currentList[idx] = { ...currentList[idx], highlights: nextHighlights };
                    updateNestedCms('aiStudio', 'features', currentList);
                  };
                  const moveFeature = (dir) => {
                    const targetIdx = idx + dir;
                    if (targetIdx < 0 || targetIdx >= arr.length) return;
                    const currentList = [...(homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features)];
                    const [moved] = currentList.splice(idx, 1);
                    currentList.splice(targetIdx, 0, moved);
                    updateNestedCms('aiStudio', 'features', currentList);
                  };
                  const pType = feat.previewType || (['explain', 'summary', 'project', 'exam'].includes(feat.id) ? feat.id : 'custom');

                  return (
                    <div key={feat.id || idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-totc-teal">
                          {String(idx + 1).padStart(2, '0')} • {feat.shortTitle || feat.title}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={feat.icon || feat.id || 'sparkles'}
                            onChange={(e) => updateFeature('icon', e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-[11px] font-semibold"
                            title="ხატულა"
                          >
                            <option value="sparkles">Sparkles (AI)</option>
                            <option value="file">File (კონსპექტი)</option>
                            <option value="folder">Folder (პროექტი)</option>
                            <option value="brain">Brain (ტესტი)</option>
                            <option value="code">Code (კოდი)</option>
                            <option value="video">Video (ვიდეო)</option>
                            <option value="lightbulb">Lightbulb (იდეა)</option>
                            <option value="award">Award (ჯილდო)</option>
                            <option value="shield">Shield (დაცვა)</option>
                            <option value="layers">Layers (მოდული)</option>
                          </select>

                          <select
                            value={pType}
                            onChange={(e) => updateFeature('previewType', e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-[11px] font-semibold"
                            title="მარჯვენა ეკრანის ტიპი"
                          >
                            <option value="explain">პრევიუ: ვიდეო + AI ახსნა</option>
                            <option value="summary">პრევიუ: თავები & კონსპექტი</option>
                            <option value="project">პრევიუ: პროექტი & მაგალითები</option>
                            <option value="exam">პრევიუ: ტესტი & ფლეშბარათი</option>
                            <option value="custom">საკუთარი პრევიუ (სურათი / კოდი / ბარათი)</option>
                          </select>

                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveFeature(-1)}
                            className="p-1.5 rounded-lg border border-[#E2E8F0] text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="ზემოთ აწევა"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => moveFeature(1)}
                            className="p-1.5 rounded-lg border border-[#E2E8F0] text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="ქვემოთ ჩაწევა"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          {arr.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const currentList = (homeCmsForm.aiStudio?.features || defaultHomeContent.aiStudio.features).filter((_, i) => i !== idx);
                                updateNestedCms('aiStudio', 'features', currentList);
                              }}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="ბლოკის წაშლა"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="ბეჯი (მაგ. მულტიმოდალური AI)"
                          value={feat.badge || ''}
                          onChange={(e) => updateFeature('badge', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="მოკლე სათაური (მობილური ტაბი)"
                          value={feat.shortTitle || ''}
                          onChange={(e) => updateFeature('shortTitle', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="სრული სათაური"
                          value={feat.title || ''}
                          onChange={(e) => updateFeature('title', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold"
                        />
                      </div>
                      <textarea
                        rows={2}
                        placeholder="აღწერა"
                        value={feat.description || ''}
                        onChange={(e) => updateFeature('description', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs text-totc-gray"
                      />
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="პუნქტი 1"
                          value={feat.highlights?.[0] || ''}
                          onChange={(e) => updateHighlight(0, e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="text"
                          placeholder="პუნქტი 2"
                          value={feat.highlights?.[1] || ''}
                          onChange={(e) => updateHighlight(1, e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>

                      {pType === 'custom' && (
                        <div className="mt-2 p-3.5 rounded-xl bg-slate-50 border border-[#E2E8F0] space-y-2.5">
                          <span className="text-[11px] font-extrabold text-totc-navy block">ამ ბლოკის საკუთარი პრევიუ (მარჯვენა ეკრანი)</span>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              placeholder="პრევიუს სათაური"
                              value={feat.customPreview?.title || ''}
                              onChange={(e) => updateCustomPreview('title', e.target.value)}
                              className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold"
                            />
                            <input
                              type="text"
                              placeholder="პრევიუს ბეჯი"
                              value={feat.customPreview?.badge || ''}
                              onChange={(e) => updateCustomPreview('badge', e.target.value)}
                              className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold"
                            />
                          </div>
                          <textarea
                            rows={2}
                            placeholder="პრევიუს მთავარი ტექსტი"
                            value={feat.customPreview?.body || ''}
                            onChange={(e) => updateCustomPreview('body', e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                          <textarea
                            rows={2}
                            placeholder="კოდის ფრაგმენტი (არასავალდებულო)"
                            value={feat.customPreview?.codeText || ''}
                            onChange={(e) => updateCustomPreview('codeText', e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-mono"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              placeholder="სურათის URL (არასავალდებულო)"
                              value={feat.customPreview?.imageUrl || ''}
                              onChange={(e) => updateCustomPreview('imageUrl', e.target.value)}
                              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                            />
                            <label className="px-3 py-2 rounded-lg bg-totc-navy text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingStudioImg ? 'იტვირთება...' : 'სურათის ატვირთვა'}</span>
                              <input type="file" accept="image/*" onChange={(e) => handleUploadFeatureCustomImage(idx, e)} className="hidden" />
                            </label>
                          </div>
                          <input
                            type="text"
                            placeholder="ქვედა მინიშნება (არასავალდებულო)"
                            value={feat.customPreview?.note || ''}
                            onChange={(e) => updateCustomPreview('note', e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">მარცხენა ქვედა წარწერა</label>
                  <input
                    type="text"
                    value={homeCmsForm.aiStudio?.footerLeft ?? defaultHomeContent.aiStudio.footerLeft}
                    onChange={(e) => updateNestedCms('aiStudio', 'footerLeft', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">მარჯვენა ქვედა წარწერა</label>
                  <input
                    type="text"
                    value={homeCmsForm.aiStudio?.footerRight ?? defaultHomeContent.aiStudio.footerRight}
                    onChange={(e) => updateNestedCms('aiStudio', 'footerRight', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              {/* Right-Side Interactive Previews Control */}
              {(() => {
                const previews = homeCmsForm.aiStudio?.previews || defaultHomeContent.aiStudio.previews;
                const explainP = previews.explain || defaultHomeContent.aiStudio.previews.explain;
                const summaryP = previews.summary || defaultHomeContent.aiStudio.previews.summary;
                const projectP = previews.project || defaultHomeContent.aiStudio.previews.project;
                const examP = previews.exam || defaultHomeContent.aiStudio.previews.exam;
                const chapters = summaryP.chapters || defaultHomeContent.aiStudio.previews.summary.chapters;
                const examples = projectP.examples || defaultHomeContent.aiStudio.previews.project.examples;

                return (
                  <div className="space-y-5 pt-4 border-t border-[#E2E8F0]">
                    <h5 className="text-sm font-extrabold text-totc-navy">მარჯვენა ეკრანის ინტერაქტიული პრევიუები</h5>

                    {/* Preview 1: Explain */}
                    <div className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-totc-teal">1. ვიდეო პლეერისა და AI ახსნის პრევიუ</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateAiStudioPreview('explain', 'mode', 'code')}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              (explainP.mode || 'code') === 'code' ? 'bg-totc-teal text-white' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            კოდის ბლოკი
                          </button>
                          <button
                            type="button"
                            onClick={() => updateAiStudioPreview('explain', 'mode', 'image')}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              explainP.mode === 'image' ? 'bg-totc-teal text-white' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            საკუთარი სურათი
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="მოდულის სათაური"
                          value={explainP.moduleTitle || ''}
                          onChange={(e) => updateAiStudioPreview('explain', 'moduleTitle', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="მიმდინარე დრო (მაგ. 14:28)"
                          value={explainP.currentTime || ''}
                          onChange={(e) => updateAiStudioPreview('explain', 'currentTime', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-mono"
                        />
                        <input
                          type="text"
                          placeholder="სრული დრო (მაგ. 38:10)"
                          value={explainP.totalTime || ''}
                          onChange={(e) => updateAiStudioPreview('explain', 'totalTime', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-mono"
                        />
                      </div>

                      {explainP.mode === 'image' ? (
                        <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-slate-50 border border-[#E2E8F0]">
                          <input
                            type="text"
                            placeholder="სურათის URL (/uploads/...)"
                            value={explainP.imageUrl || ''}
                            onChange={(e) => updateAiStudioPreview('explain', 'imageUrl', e.target.value)}
                            className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                          <label className="px-3 py-2 rounded-lg bg-totc-navy text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingStudioImg ? 'იტვირთება...' : 'სურათის ატვირთვა'}</span>
                            <input type="file" accept="image/*" onChange={handleUploadAiStudioImage} className="hidden" />
                          </label>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <input
                              type="text"
                              placeholder="ფაილის სახელი (მაგ. CacheMiddleware.cs)"
                              value={explainP.fileName || ''}
                              onChange={(e) => updateAiStudioPreview('explain', 'fileName', e.target.value)}
                              className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-mono"
                            />
                            <input
                              type="text"
                              placeholder="სტატუსი (მაგ. დაპაუზებულია · 14:28)"
                              value={explainP.pauseLabel || ''}
                              onChange={(e) => updateAiStudioPreview('explain', 'pauseLabel', e.target.value)}
                              className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                            />
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <input
                              type="text"
                              placeholder="კოდის ხაზი 01"
                              value={explainP.codeLine1 || ''}
                              onChange={(e) => updateAiStudioPreview('explain', 'codeLine1', e.target.value)}
                              className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-mono"
                            />
                            <input
                              type="text"
                              placeholder="კოდის ხაზი 02 (მონიშნული)"
                              value={explainP.codeLine2 || ''}
                              onChange={(e) => updateAiStudioPreview('explain', 'codeLine2', e.target.value)}
                              className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-mono"
                            />
                            <input
                              type="text"
                              placeholder="კოდის ხაზი 03"
                              value={explainP.codeLine3 || ''}
                              onChange={(e) => updateAiStudioPreview('explain', 'codeLine3', e.target.value)}
                              className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-mono"
                            />
                          </div>
                        </>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="პლეერის AI ღილაკი"
                          value={explainP.aiButtonLabel || ''}
                          onChange={(e) => updateAiStudioPreview('explain', 'aiButtonLabel', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="ქვედა ახსნის სათაური"
                          value={explainP.explanationTitle || ''}
                          onChange={(e) => updateAiStudioPreview('explain', 'explanationTitle', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="ქვედა ახსნის ბეჯი"
                          value={explainP.explanationBadge || ''}
                          onChange={(e) => updateAiStudioPreview('explain', 'explanationBadge', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        placeholder="AI ახსნის ტექსტი"
                        value={explainP.explanationText || ''}
                        onChange={(e) => updateAiStudioPreview('explain', 'explanationText', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>

                    {/* Preview 2: Chapters & Summary */}
                    <div className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-totc-teal">2. ლექციის თავები და კონსპექტი</span>
                        <button
                          type="button"
                          onClick={() => updateAiStudioPreview('summary', 'chapters', [...chapters, { time: '30:00', title: 'ახალი თავი', duration: '05:00', summary: 'მოკლე კონსპექტი' }])}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-totc-navy text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> თავის დამატება
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="სათაური"
                          value={summaryP.headerTitle || ''}
                          onChange={(e) => updateAiStudioPreview('summary', 'headerTitle', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="ძიების ტექსტი"
                          value={summaryP.searchLabel || ''}
                          onChange={(e) => updateAiStudioPreview('summary', 'searchLabel', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="text"
                          placeholder="კონსპექტის ლეიბლი"
                          value={summaryP.summaryLabel || ''}
                          onChange={(e) => updateAiStudioPreview('summary', 'summaryLabel', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>
                      {chapters.map((ch, cIdx) => (
                        <div key={cIdx} className="p-3 rounded-lg bg-slate-50 border border-[#E2E8F0] space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              placeholder="00:00"
                              value={ch.time || ''}
                              onChange={(e) => {
                                const next = [...chapters];
                                next[cIdx] = { ...next[cIdx], time: e.target.value };
                                updateAiStudioPreview('summary', 'chapters', next);
                              }}
                              className="w-20 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-mono"
                            />
                            <input
                              type="text"
                              placeholder="თავის სათაური"
                              value={ch.title || ''}
                              onChange={(e) => {
                                const next = [...chapters];
                                next[cIdx] = { ...next[cIdx], title: e.target.value };
                                updateAiStudioPreview('summary', 'chapters', next);
                              }}
                              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold"
                            />
                            <input
                              type="text"
                              placeholder="06:15"
                              value={ch.duration || ''}
                              onChange={(e) => {
                                const next = [...chapters];
                                next[cIdx] = { ...next[cIdx], duration: e.target.value };
                                updateAiStudioPreview('summary', 'chapters', next);
                              }}
                              className="w-20 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-mono"
                            />
                            {chapters.length > 1 && (
                              <button
                                type="button"
                                onClick={() => updateAiStudioPreview('summary', 'chapters', chapters.filter((_, i) => i !== cIdx))}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            placeholder="ამ თავის AI კონსპექტი"
                            value={ch.summary || ''}
                            onChange={(e) => {
                              const next = [...chapters];
                              next[cIdx] = { ...next[cIdx], summary: e.target.value };
                              updateAiStudioPreview('summary', 'chapters', next);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Preview 3: Project & Examples */}
                    <div className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-totc-teal">3. პერსონალური პროექტი და მაგალითები</span>
                        <button
                          type="button"
                          onClick={() => updateAiStudioPreview('project', 'examples', [...examples, { title: `მაგალითი ${examples.length + 1}`, prompt: '', answer: '' }])}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-totc-navy text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> მაგალითის დამატება
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="პროექტის ლეიბლი"
                          value={projectP.projectLabel || ''}
                          onChange={(e) => updateAiStudioPreview('project', 'projectLabel', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="text"
                          placeholder="ეტაპი (მაგ. ეტაპი 3 / 6)"
                          value={projectP.stageLabel || ''}
                          onChange={(e) => updateAiStudioPreview('project', 'stageLabel', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="მაგალითების სათაური"
                          value={projectP.examplesHeader || ''}
                          onChange={(e) => updateAiStudioPreview('project', 'examplesHeader', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="პროექტის დასახელება"
                        value={projectP.projectTitle || ''}
                        onChange={(e) => updateAiStudioPreview('project', 'projectTitle', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold"
                      />
                      <textarea
                        rows={2}
                        placeholder="გაკვეთილის დავალება"
                        value={projectP.projectTask || ''}
                        onChange={(e) => updateAiStudioPreview('project', 'projectTask', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      {examples.map((ex, eIdx) => (
                        <div key={eIdx} className="p-3 rounded-lg bg-slate-50 border border-[#E2E8F0] space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="მაგალითის სათაური"
                              value={ex.title || ''}
                              onChange={(e) => {
                                const next = [...examples];
                                next[eIdx] = { ...next[eIdx], title: e.target.value };
                                updateAiStudioPreview('project', 'examples', next);
                              }}
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold"
                            />
                            {examples.length > 1 && (
                              <button
                                type="button"
                                onClick={() => updateAiStudioPreview('project', 'examples', examples.filter((_, i) => i !== eIdx))}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            placeholder="კითხვა / პირობა"
                            value={ex.prompt || ''}
                            onChange={(e) => {
                              const next = [...examples];
                              next[eIdx] = { ...next[eIdx], prompt: e.target.value };
                              updateAiStudioPreview('project', 'examples', next);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                          <input
                            type="text"
                            placeholder="ამოხსნა"
                            value={ex.answer || ''}
                            onChange={(e) => {
                              const next = [...examples];
                              next[eIdx] = { ...next[eIdx], answer: e.target.value };
                              updateAiStudioPreview('project', 'examples', next);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Preview 4: Exam & Flashcard */}
                    <div className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                      <span className="text-xs font-extrabold text-totc-teal block">4. გამოცდა და ფლეშბარათი</span>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="ბარათის წინა ბეჯი"
                          value={examP.questionBadge || ''}
                          onChange={(e) => updateAiStudioPreview('exam', 'questionBadge', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="ბარათის უკანა ბეჯი"
                          value={examP.answerBadge || ''}
                          onChange={(e) => updateAiStudioPreview('exam', 'answerBadge', e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="ფლეშბარათის კითხვა"
                        value={examP.question || ''}
                        onChange={(e) => updateAiStudioPreview('exam', 'question', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold"
                      />
                      <input
                        type="text"
                        placeholder="თემის მინიშნება"
                        value={examP.topicHint || ''}
                        onChange={(e) => updateAiStudioPreview('exam', 'topicHint', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <input
                        type="text"
                        placeholder="სწორი პასუხის სათაური"
                        value={examP.answerTitle || ''}
                        onChange={(e) => updateAiStudioPreview('exam', 'answerTitle', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold"
                      />
                      <textarea
                        rows={2}
                        placeholder="სწორი პასუხის განმარტება"
                        value={examP.answerBody || ''}
                        onChange={(e) => updateAiStudioPreview('exam', 'answerBody', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        <div className="p-3 rounded-lg bg-slate-50 border border-[#E2E8F0] space-y-2">
                          <input
                            type="text"
                            placeholder="ქვედა ბარათი 1 ლეიბლი"
                            value={examP.card1Label || ''}
                            onChange={(e) => updateAiStudioPreview('exam', 'card1Label', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                          <input
                            type="text"
                            placeholder="ქვედა ბარათი 1 სათაური"
                            value={examP.card1Title || ''}
                            onChange={(e) => updateAiStudioPreview('exam', 'card1Title', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold"
                          />
                          <input
                            type="text"
                            placeholder="ქვედა ბარათი 1 აღწერა"
                            value={examP.card1Desc || ''}
                            onChange={(e) => updateAiStudioPreview('exam', 'card1Desc', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 border border-[#E2E8F0] space-y-2">
                          <input
                            type="text"
                            placeholder="ქვედა ბარათი 2 ლეიბლი"
                            value={examP.card2Label || ''}
                            onChange={(e) => updateAiStudioPreview('exam', 'card2Label', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                          <input
                            type="text"
                            placeholder="ქვედა ბარათი 2 სათაური"
                            value={examP.card2Title || ''}
                            onChange={(e) => updateAiStudioPreview('exam', 'card2Title', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold"
                          />
                          <input
                            type="text"
                            placeholder="ქვედა ბარათი 2 აღწერა"
                            value={examP.card2Desc || ''}
                            onChange={(e) => updateAiStudioPreview('exam', 'card2Desc', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Bottom Global Save Action */}
          <div className="pt-4 flex items-center justify-between border-t border-[#E2E8F0]">
            <div className="text-xs text-totc-gray font-medium">
              ცვლილებების შენახვის შემდეგ ახალი კონტენტი მყისიერად გააქტიურდება Landing Page-ზე.
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResetHomeCms}
                className="px-4 py-2.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition-all flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>საწყისზე დაბრუნება</span>
              </button>

              <button
                type="submit"
                disabled={savingHomeCms}
                className="px-8 py-3 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingHomeCms ? 'ინახება...' : 'მთავარი გვერდის შენახვა და გააქტიურება'}</span>
              </button>
            </div>
          </div>

        </form>
      </div>
    </div>
  );
}


export default AdminHomeCmsTab;
