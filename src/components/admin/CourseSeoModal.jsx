import React, { useState, useEffect } from 'react';
import { Globe, Search, Sparkles, X, Check, AlertCircle, RotateCcw, EyeOff } from 'lucide-react';
import { adminApi } from '../../services/api/adminApi';
import { slugify } from '../../utils/appRouting';
import { stripTextForMeta } from '../../utils/formatters';

export function CourseSeoModal({ course, onClose, onSaved, setActionMessage }) {
  const [slug, setSlug] = useState(course?.slug || '');
  const [seoTitle, setSeoTitle] = useState(course?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(course?.seoDescription || '');
  const [seoKeywords, setSeoKeywords] = useState(course?.seoKeywords || '');
  const [seoNoIndex, setSeoNoIndex] = useState(Boolean(course?.seoNoIndex));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSlug(course?.slug || '');
    setSeoTitle(course?.seoTitle || '');
    setSeoDescription(course?.seoDescription || '');
    setSeoKeywords(course?.seoKeywords || '');
    setSeoNoIndex(Boolean(course?.seoNoIndex));
    setError('');
  }, [course]);

  if (!course) return null;

  const autoSlug = slugify(course.title, course.id);
  const previewSlug = (slug.trim() || autoSlug);
  const previewTitle = (seoTitle.trim() || `${course.title} | TOTC Pro`);
  const fallbackDesc =
    stripTextForMeta(course.description, 160) ||
    `${course.title} — პრაქტიკული ონლაინ კურსი ვიდეო ლექციებით, AI მენტორით და სერტიფიკატით TOTC Pro-ზე.`;
  const previewDescription = seoDescription.trim() || fallbackDesc;
  const originHost = typeof window !== 'undefined' ? window.location.origin : 'https://totc.ge';

  const handleResetToAuto = () => {
    setSlug('');
    setSeoTitle('');
    setSeoDescription('');
    setSeoKeywords('');
    setSeoNoIndex(false);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const updated = await adminApi.updateCourseSeo(course.id, {
        slug: slug.trim() || null,
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        seoKeywords: seoKeywords.trim() || null,
        seoNoIndex: Boolean(seoNoIndex),
      });
      if (setActionMessage) {
        setActionMessage({
          type: 'success',
          text: `✓ კურსის „${course.title}“ SEO პარამეტრები შენახულია!`,
        });
      }
      if (onSaved) {
        await onSaved(updated);
      }
      onClose();
    } catch (err) {
      setError(err?.message || 'SEO პარამეტრების შენახვა ვერ მოხერხდა.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-[28px] max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-[#E2E8F0] max-h-[92vh] overflow-y-auto space-y-5 relative my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] border border-[#4F46E5]/20 flex items-center justify-center text-[#4F46E5] shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] uppercase tracking-wider mb-1">
                <Sparkles className="w-3 h-3" />
                <span>მხოლოდ ადმინის SEO კონტროლი</span>
              </div>
              <h3 className="font-poppins font-black text-lg text-totc-navy truncate">
                {course.title}
              </h3>
              <p className="text-[11px] text-totc-gray">
                ცარიელად დატოვებული ველები ავტომატურად აიღება კურსის სათაურიდან და აღწერიდან.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Google Search Live Preview */}
        <div className="p-4 rounded-2xl bg-[#FAF8FF] border border-[#E2E8F0] space-y-1.5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Search className="w-3 h-3 text-[#4F46E5]" />
              <span>Google ძებნის Live Preview</span>
            </span>
            {seoNoIndex && (
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold inline-flex items-center gap-1">
                <EyeOff className="w-3 h-3" />
                <span>noindex — დამალულია Google-ისგან</span>
              </span>
            )}
          </div>
          <p className="text-[11px] text-emerald-700 font-mono truncate">
            {originHost}/courses/{previewSlug}
          </p>
          <p className="text-base font-bold text-[#1a0dab] leading-snug line-clamp-1">
            {previewTitle}
          </p>
          <p className="text-xs text-[#4d5156] leading-relaxed line-clamp-2">
            {previewDescription}
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Custom URL Slug */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-totc-navy">
                URL Slug <span className="text-totc-gray font-normal">(არასავალდებულო)</span>
              </label>
              <button
                type="button"
                onClick={() => setSlug(autoSlug)}
                className="text-[11px] font-bold text-[#4F46E5] hover:underline cursor-pointer"
              >
                სათაურიდან გენერაცია
              </button>
            </div>
            <div className="flex items-center rounded-xl border border-[#E2E8F0] bg-[#F2F3FF]/50 overflow-hidden focus-within:border-[#4F46E5]">
              <span className="px-3 py-2.5 text-[11px] font-mono text-slate-500 bg-slate-100 border-r border-[#E2E8F0] shrink-0">
                /courses/
              </span>
              <input
                type="text"
                maxLength={220}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder={autoSlug}
                className="w-full px-3 py-2.5 bg-white text-xs font-mono text-totc-navy focus:outline-none"
              />
            </div>
          </div>

          {/* SEO Title */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-totc-navy">
                Meta Title <span className="text-totc-gray font-normal">(Google სათაური)</span>
              </label>
              <span className={`text-[10px] font-bold ${seoTitle.length > 65 ? 'text-amber-600' : 'text-slate-400'}`}>
                {seoTitle.length} / 60 რეკ.
              </span>
            </div>
            <input
              type="text"
              maxLength={160}
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              placeholder={`${course.title} | TOTC Pro`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          {/* SEO Description */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-totc-navy">
                Meta Description <span className="text-totc-gray font-normal">(Google აღწერა)</span>
              </label>
              <span className={`text-[10px] font-bold ${seoDescription.length > 160 ? 'text-amber-600' : 'text-slate-400'}`}>
                {seoDescription.length} / 160 რეკ.
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={320}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              placeholder={fallbackDesc}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          {/* SEO Keywords */}
          <div>
            <label className="block text-xs font-bold text-totc-navy mb-1.5">
              Meta Keywords <span className="text-totc-gray font-normal">(მძიმით გამოყოფილი)</span>
            </label>
            <input
              type="text"
              maxLength={300}
              value={seoKeywords}
              onChange={(e) => setSeoKeywords(e.target.value)}
              placeholder="მაგ: React კურსი, ვებ დეველოპმენტი, ონლაინ სწავლა"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          {/* NoIndex Toggle */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]">
            <div className="pr-3">
              <p className="text-xs font-bold text-totc-navy">ინდექსაციის დაბლოკვა (noindex)</p>
              <p className="text-[11px] text-totc-gray">
                ჩართვის შემთხვევაში კურსი აღარ გამოჩნდება Google-ში და ამოიღება <code className="font-mono">/sitemap.xml</code>-იდან.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={seoNoIndex}
              onClick={() => setSeoNoIndex(!seoNoIndex)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${
                seoNoIndex ? 'bg-rose-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                  seoNoIndex ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={handleResetToAuto}
              className="px-3.5 py-2 rounded-full text-xs font-bold text-slate-600 hover:text-totc-navy hover:bg-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ავტომატურზე დაბრუნება</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2.5 rounded-full text-xs font-bold text-totc-gray hover:text-totc-navy hover:bg-gray-100 transition-colors cursor-pointer"
              >
                გაუქმება
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-full text-xs font-bold bg-[#4F46E5] hover:bg-[#3525CD] text-white shadow-md transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'ინახება...' : 'SEO-ს შენახვა'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CourseSeoModal;
