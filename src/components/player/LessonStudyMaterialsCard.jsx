import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Lightbulb,
  Loader2,
  Palette,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { isGuidValue } from '../../hooks/useLessonRatingsLive';

const DOMAIN_META = {
  programming: {
    label: 'პროგრამირება & კოდის მაგალითები',
    icon: Code2,
    badgeClass: 'bg-indigo-50 text-[#3525CD] border-indigo-200',
  },
  design: {
    label: 'დიზაინის ქეისები & პრაქტიკა',
    icon: Palette,
    badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  },
  business: {
    label: 'ბიზნეს-ქეისები & შაბლონები',
    icon: Briefcase,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  general: {
    label: 'პრაქტიკული მაგალითები & მასალები',
    icon: BookOpen,
    badgeClass: 'bg-emerald-50 text-[#006C49] border-emerald-200',
  },
};

export default function LessonStudyMaterialsCard({ lessonId, initialMaterials = null }) {
  const [materials, setMaterials] = useState(initialMaterials);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);

  useEffect(() => {
    setMaterials(initialMaterials || null);
    setError('');
    setCopiedIdx(null);
  }, [lessonId, initialMaterials]);

  const handleLoad = async () => {
    if (!isGuidValue(lessonId) || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.ai.getLessonStudyMaterials(lessonId, false);
      setMaterials(res || null);
    } catch (err) {
      setError(err?.message || 'დამატებითი მასალების ჩატვირთვა ვერ მოხერხდა.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = (code, idx) => {
    if (!code) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedIdx(idx);
    setTimeout(() => {
      setCopiedIdx((prev) => (prev === idx ? null : prev));
    }, 2000);
  };

  const domainKey = materials?.domainType && DOMAIN_META[materials.domainType] ? materials.domainType : 'general';
  const domainMeta = DOMAIN_META[domainKey];
  const DomainIcon = domainMeta.icon;

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h5 className="font-bold text-sm text-[#131B2E] flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{materials?.title || 'დამატებითი მასალები & პრაქტიკული მაგალითები'}</span>
            </h5>
            {materials && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${domainMeta.badgeClass}`}
              >
                <DomainIcon className="w-3 h-3" />
                <span>{domainMeta.label}</span>
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#464555]">
            კურსის თემაზე მორგებული პრაქტიკული მაგალითები, ხშირი შეცდომები და საკვანძო ტერმინები (ქეშირებულია ყველასთვის).
          </p>
        </div>

        {!materials && (
          <button
            type="button"
            onClick={handleLoad}
            disabled={loading || !isGuidValue(lessonId)}
            className="px-4 py-2 rounded-full bg-gradient-to-r from-[#006C49] to-[#00A878] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-sm"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{loading ? 'მზადდება მაგალითები...' : 'მაგალითების ნახვა'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {materials && (
        <div className="space-y-4 pt-3 border-t border-[#E2E8F0]">
          {/* 1. Adaptive Practical Examples */}
          {Array.isArray(materials.examples) && materials.examples.length > 0 && (
            <div className="space-y-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#3525CD]">
                პრაქტიკული მაგალითები
              </p>

              <div className="space-y-3">
                {materials.examples.map((ex, idx) => {
                  const hasCode = Boolean(ex.codeSnippet);
                  const hasComparison = Boolean(ex.badExample || ex.goodExample);
                  const hasSteps = Array.isArray(ex.steps) && ex.steps.length > 0;

                  return (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[#FAF8FF] border border-[#E2E8F0] p-4 space-y-3"
                    >
                      <div className="space-y-1">
                        <h6 className="font-bold text-xs sm:text-sm text-[#131B2E]">
                          {idx + 1}. {ex.title}
                        </h6>
                        {ex.summary && (
                          <p className="text-xs text-[#464555] leading-relaxed">{ex.summary}</p>
                        )}
                      </div>

                      {/* Programming Code Block */}
                      {hasCode && (
                        <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0F172A]">
                          <div className="px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                              {ex.codeLanguage || 'code'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(ex.codeSnippet, idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white transition-colors cursor-pointer"
                            >
                              {copiedIdx === idx ? (
                                <>
                                  <Check className="w-3 h-3 text-[#6CF8BB]" />
                                  <span className="text-[#6CF8BB]">დაკოპირდა</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>კოპირება</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="p-3.5 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
                            <code>{ex.codeSnippet}</code>
                          </pre>
                        </div>
                      )}

                      {/* Design / Business / General Before -> After Comparison */}
                      {hasComparison && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {ex.badExample && (
                            <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-1">
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                                <XCircle className="w-3.5 h-3.5" />
                                <span>არასწორი მიდგომა</span>
                              </span>
                              <p className="text-xs text-[#131B2E] leading-relaxed">{ex.badExample}</p>
                            </div>
                          )}
                          {ex.goodExample && (
                            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#006C49]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>სწორი გადაწყვეტა</span>
                              </span>
                              <p className="text-xs text-[#131B2E] leading-relaxed">{ex.goodExample}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Step-by-Step Case / Template Recipe */}
                      {hasSteps && (
                        <ol className="space-y-1.5 pt-1">
                          {ex.steps.map((step, sIdx) => (
                            <li
                              key={sIdx}
                              className="text-xs text-[#131B2E] flex items-start gap-2 leading-relaxed"
                            >
                              <span className="w-5 h-5 rounded-md bg-[#EEF2FF] text-[#3525CD] font-extrabold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                                {sIdx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Common Pitfalls */}
          {Array.isArray(materials.commonPitfalls) && materials.commonPitfalls.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>ხშირი შეცდომები და როგორ ავირიდოთ თავიდან</span>
              </p>
              <div className="space-y-2">
                {materials.commonPitfalls.map((p, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-white/90 border border-amber-200/60 space-y-1"
                  >
                    <p className="text-xs font-bold text-rose-700">• {p.mistake}</p>
                    {p.fix && (
                      <p className="text-xs text-[#006C49] leading-relaxed">
                        <strong>გამოსწორება:</strong> {p.fix}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Key Terms & Official Search Hints (No hallucinated broken URLs) */}
          {Array.isArray(materials.keyTerms) && materials.keyTerms.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#464555] flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[#3525CD]" />
                <span>გასაღრმავებელი ტერმინები და თემები</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {materials.keyTerms.map((t, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#F2F3FF]/80 border border-[#E2E8F0] space-y-1"
                  >
                    <p className="text-xs font-extrabold text-[#3525CD]">{t.term}</p>
                    <p className="text-xs text-[#131B2E] leading-relaxed">{t.explanation}</p>
                    {t.searchHint && (
                      <p className="text-[10px] font-mono text-[#777587] pt-0.5">
                        ძიება: {t.searchHint}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
