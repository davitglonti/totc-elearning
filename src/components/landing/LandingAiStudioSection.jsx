import React, { useState } from 'react';
import {
  Sparkles,
  Play,
  Pause,
  FileText,
  Layers,
  Brain,
  CheckCircle2,
  ArrowRight,
  Clock,
  Search,
  RotateCw,
  FolderGit2,
  Lightbulb,
  Code,
  Video,
  Award,
  ShieldCheck,
} from 'lucide-react';
import { resolveBackendUrl } from '../../services/api';

const AI_FEATURES = [
  {
    id: 'explain',
    badge: 'მულტიმოდალური AI',
    title: '„AI ახსნა“ ვიდეოს ნებისმიერ წამზე',
    shortTitle: 'ვიდეოს AI ახსნა',
    description:
      'დააპაუზე ლექცია გაუგებარ მომენტზე — AI აანალიზებს ზუსტად იმ ეკრანის კადრს და წინა 90 წამის კონტექსტს, შემდეგ კი მარტივად გიხსნის დეტალურად.',
    highlights: ['კადრისა და ბოლო 90 წამის ანალიზი', 'კითხვა-პასუხი ქართულ ენაზე'],
    icon: Sparkles,
  },
  {
    id: 'summary',
    badge: 'ჭკვიანი ნავიგაცია',
    title: 'ავტომატური კონსპექტი, თავები და ძიება',
    shortTitle: 'კონსპექტი და თავები',
    description:
      'ყოველი ვიდეო ლექცია ავტომატურად იშლება მთავარ თემებად, კლიკებად თაიმსტემპებად და სრულ ტექსტად — საჭირო ადგილს წამებში იპოვი.',
    highlights: ['თავებად დაყოფილი ვიდეო პლეერი', 'სწრაფი ძიება მთელი კურსის მასშტაბით'],
    icon: FileText,
  },
  {
    id: 'project',
    badge: 'პრაქტიკული გამოცდილება',
    title: 'პერსონალური პროექტი და პრაქტიკული მაგალითები',
    shortTitle: 'პროექტი და მაგალითები',
    description:
      'აირჩიე შენთვის საინტერესო პროექტი და ყოველი ახალი გაკვეთილი ეტაპობრივად აგაწყობინებს მას — დამატებითი 5–6 მაგალითითა და ახსნით.',
    highlights: ['შენს იდეაზე მორგებული ეტაპები', 'პრაქტიკული ამოცანები პასუხებით'],
    icon: FolderGit2,
  },
  {
    id: 'exam',
    badge: 'ცოდნის გამყარება',
    title: 'სასერტიფიკაციო AI ტესტები და ფლეშბარათები',
    shortTitle: 'ტესტები და ფლეშბარათები',
    description:
      'საერთაშორისო სტანდარტის კონცეპტუალური გამოცდები და შენს შეცდომებზე ავტომატურად აწყობილი სმარტ ფლეშბარათები სუსტი თემების დასახვეწად.',
    highlights: ['სცენარზე დაფუძნებული საგამოცდო ბანკი', 'შეცდომებიდან შექმნილი ფლეშბარათები'],
    icon: Brain,
  },
];

const CHAPTER_DEMO = [
  { time: '00:00', title: 'ამოცანის დასმა და სისტემის სტრუქტურა', duration: '06:15' },
  { time: '06:15', title: 'მონაცემთა ნაკადი და მდგომარეობის მართვა', duration: '08:13' },
  { time: '14:28', title: 'ოპტიმიზაცია და რეალური ქეისის გარჩევა', duration: '11:40', active: true },
  { time: '26:08', title: 'შეჯამება და პრაქტიკული დავალება', duration: '05:22' },
];

export function LandingAiStudioSection({ isLoggedIn, cmsConfig, onPrimaryAction, onExploreCourses }) {
  const [activeId, setActiveId] = useState('explain');
  const [activeChapterIdx, setActiveChapterIdx] = useState(2);
  const [flippedCard, setFlippedCard] = useState(false);
  const [selectedExampleIdx, setSelectedExampleIdx] = useState(0);

  if (cmsConfig?.enabled === false) {
    return null;
  }

  const iconById = {
    explain: Sparkles,
    summary: FileText,
    project: FolderGit2,
    exam: Brain,
    sparkles: Sparkles,
    file: FileText,
    folder: FolderGit2,
    brain: Brain,
    code: Code,
    video: Video,
    lightbulb: Lightbulb,
    award: Award,
    shield: ShieldCheck,
    layers: Layers,
  };

  const resolvedFeatures = Array.isArray(cmsConfig?.features) && cmsConfig.features.length > 0
    ? cmsConfig.features.map((feat, idx) => {
        const fallback = AI_FEATURES[idx] || AI_FEATURES[0];
        const iconKey = feat.icon || feat.id || fallback.id;
        return {
          ...fallback,
          ...feat,
          id: feat.id || `feature_${idx + 1}`,
          previewType: feat.previewType || (['explain', 'summary', 'project', 'exam'].includes(feat.id) ? feat.id : 'custom'),
          highlights: Array.isArray(feat.highlights) ? feat.highlights.filter(Boolean) : fallback.highlights,
          icon: iconById[iconKey] || fallback.icon,
        };
      })
    : AI_FEATURES.map((f) => ({ ...f, previewType: f.id }));

  const activeFeature = resolvedFeatures.find((f) => f.id === activeId) || resolvedFeatures[0];
  const activePreviewType = activeFeature?.previewType || 'explain';
  const sectionBadge = cmsConfig?.badge || 'UnarAi — AI სასწავლო სტუდია';
  const sectionTitle = cmsConfig?.title || 'ხელოვნური ინტელექტი, რომელიც ყოველ ლექციაზე გვერდით გყავს';
  const sectionSubtitle =
    cmsConfig?.subtitle ||
    'უბრალო ვიდეო ჩანაწერების ნაცვლად, თითოეულ კურსს მოჰყვება ჩაშენებული AI სტუდია — მომენტალური ახსნით, კონსპექტებით, პერსონალური პროექტითა და სასერტიფიკაციო ტესტებით.';
  const primaryBtnText = isLoggedIn
    ? (cmsConfig?.primaryButtonAuth || 'ჩემს სწავლაზე გადასვლა')
    : (cmsConfig?.primaryButtonGuest || 'სცადე AI სტუდია უფასოდ');
  const secondaryBtnText = cmsConfig?.secondaryButton || 'კურსების ნახვა';
  const footerLeft = cmsConfig?.footerLeft || 'ჩაშენებულია პირდაპირ ვიდეო პლეერში';
  const footerRight = cmsConfig?.footerRight || '24/7 ხელმისაწვდომი';

  const styleCfg = cmsConfig?.style || {};
  const cardTheme = styleCfg.theme || 'obsidian';
  const accentKey = styleCfg.accent || 'violet';
  const sectionBgKey = styleCfg.sectionBg || 'white';
  const layoutKey = styleCfg.layout || 'split-5-7';

  const accentMap = {
    violet: { bg: 'bg-[#6C2BFF]', text: 'text-[#6C2BFF]', softText: 'text-violet-300', border: 'border-[#6C2BFF]' },
    blue: { bg: 'bg-blue-600', text: 'text-blue-500', softText: 'text-blue-300', border: 'border-blue-500' },
    emerald: { bg: 'bg-emerald-600', text: 'text-emerald-500', softText: 'text-emerald-300', border: 'border-emerald-500' },
    amber: { bg: 'bg-amber-600', text: 'text-amber-500', softText: 'text-amber-300', border: 'border-amber-500' },
  };
  const accent = accentMap[accentKey] || accentMap.violet;

  const sectionBgClass =
    sectionBgKey === 'dark'
      ? 'bg-[#070512] text-white border-y border-white/10'
      : sectionBgKey === 'soft'
      ? 'bg-[#FAFAFB] text-[#0B0719] border-y border-zinc-200/70'
      : 'bg-white text-[#0B0719] border-y border-zinc-200/70';

  const isLightSection = sectionBgKey !== 'dark';
  const isLightCard = cardTheme === 'light';

  const cardShellClass =
    cardTheme === 'light'
      ? 'bg-white text-[#0B0719] border border-zinc-200 shadow-xl'
      : cardTheme === 'midnight'
      ? 'bg-[#0F172A] text-white border border-slate-800 shadow-2xl'
      : cardTheme === 'royal'
      ? 'bg-[#160B30] text-white border border-violet-900/60 shadow-2xl'
      : 'bg-[#0B0719] text-white border border-zinc-800 shadow-2xl';

  const rightPanelBgClass =
    cardTheme === 'light'
      ? 'bg-gradient-to-br from-slate-900 via-[#120E24] to-[#0B0719] text-white'
      : cardTheme === 'midnight'
      ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-[#090E1A]'
      : cardTheme === 'royal'
      ? 'bg-gradient-to-br from-[#211147] via-[#170B33] to-[#0E0720]'
      : 'bg-gradient-to-br from-[#120E24] via-[#0E0B1D] to-[#0B0719]';

  const leftColSpan = layoutKey === 'split-6-6' ? 'lg:col-span-6' : 'lg:col-span-5';
  const rightColSpan = layoutKey === 'split-6-6' ? 'lg:col-span-6' : 'lg:col-span-7';
  const isReversed = layoutKey === 'reversed';

  const explainCfg = cmsConfig?.previews?.explain || {};
  const summaryCfg = cmsConfig?.previews?.summary || {};
  const projectCfg = cmsConfig?.previews?.project || {};
  const examCfg = cmsConfig?.previews?.exam || {};

  const examplesDemo = [
    {
      title: 'მაგალითი 1: API მოთხოვნის ქეშირება',
      prompt: 'როგორ შევამციროთ სერვერზე განმეორებითი მოთხოვნები მომხმარებლის პროფილის ჩატვირთვისას?',
      answer: 'გამოიყენეთ TTL-ზე დაფუძნებული ქეში და ინვალიდაცია მხოლოდ პროფილის განახლების მომენტში — დაყოვნება მცირდება ~70%-ით.',
    },
    {
      title: 'მაგალითი 2: კომპონენტის რენდერის ოპტიმიზაცია',
      prompt: 'როდის იწვევს დიდი სიის ფილტრაცია ინტერფეისის შენელებას და როგორ მოვაგვაროთ?',
      answer: 'მემოიზაციით და debounce-ით ძიების ველზე, რათა ყოველ სიმბოლოზე მთელი სია ხელახლა არ გადაითვალოს.',
    },
  ];

  const chaptersDemo = Array.isArray(summaryCfg.chapters) && summaryCfg.chapters.length > 0
    ? summaryCfg.chapters
    : CHAPTER_DEMO.map((c, idx) => ({
        ...c,
        summary: [
          'განხილულია სისტემის მოთხოვნები, მოდულების დაყოფა და კომპონენტებს შორის კავშირი.',
          'ნაჩვენებია, როგორ მოძრაობს მონაცემი API-დან ინტერფეისამდე ზედმეტი დუბლირების გარეშე.',
          'დეტალურად ირჩევა რეალური წარმადობის პრობლემა, ბაზის ინდექსირება და პასუხის დროის 3x დაჩქარება.',
          'მთავარი დასკვნები, ჩამოსატვირთი ჩექლისტი და მომდევნო ნაბიჯის პრაქტიკული დავალება.',
        ][idx],
      }));

  const examplesList = Array.isArray(projectCfg.examples) && projectCfg.examples.length > 0
    ? projectCfg.examples
    : examplesDemo;
  const safeExampleIdx = Math.min(selectedExampleIdx, examplesList.length - 1);
  const safeChapterIdx = Math.min(activeChapterIdx, chaptersDemo.length - 1);

  return (
    <section
      id="ai-studio"
      className={`w-full py-16 lg:py-24 transition-colors ${sectionBgClass}`}
    >
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-10 lg:gap-12">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider shadow-2xs border ${
              isLightSection
                ? 'bg-white border-zinc-200 text-[#0B0719]'
                : 'bg-white/10 border-white/15 text-white'
            }`}>
              <Sparkles className={`w-3.5 h-3.5 ${isLightSection ? accent.text : accent.softText}`} />
              <span>{sectionBadge}</span>
            </div>
            <h2 className={`text-3xl sm:text-4xl font-bold tracking-tight leading-[1.2] ${
              isLightSection ? 'text-[#0B0719]' : 'text-white'
            }`}>
              {sectionTitle}
            </h2>
            <p className={`text-base leading-relaxed ${
              isLightSection ? 'text-[#464555]' : 'text-zinc-300'
            }`}>
              {sectionSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onPrimaryAction}
              className={`px-6 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 shadow-sm cursor-pointer ${
                isLightSection
                  ? 'bg-[#0B0719] hover:bg-zinc-800 text-white'
                  : 'bg-white hover:bg-zinc-200 text-[#0B0719]'
              }`}
            >
              <span>{primaryBtnText}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onExploreCourses}
              className={`px-5 py-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                isLightSection
                  ? 'bg-white hover:bg-zinc-100 text-[#0B0719] border-zinc-200'
                  : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
              }`}
            >
              {secondaryBtnText}
            </button>
          </div>
        </div>

        {/* Main Interactive Studio Card */}
        <div className={`rounded-[28px] overflow-hidden ${cardShellClass}`}>
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Feature Tabs Column */}
            <div className={`${leftColSpan} ${isReversed ? 'lg:order-2 lg:border-l' : 'lg:border-r'} p-5 sm:p-7 lg:p-8 border-b lg:border-b-0 ${
              isLightCard ? 'border-zinc-200' : 'border-white/10'
            } flex flex-col justify-between gap-4`}>
              {/* Mobile horizontal compact tab strip */}
              <div className="flex lg:hidden gap-2 overflow-x-auto no-scrollbar pb-1">
                {resolvedFeatures.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.id === activeFeature?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? isLightCard
                            ? `${accent.bg} text-white`
                            : 'bg-white text-[#0B0719]'
                          : isLightCard
                            ? 'bg-zinc-100 text-zinc-700 border border-zinc-200 hover:bg-zinc-200'
                            : 'bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${isActive ? (isLightCard ? 'text-white' : accent.text) : 'text-zinc-400'}`} />
                      <span>{item.shortTitle}</span>
                    </button>
                  );
                })}
              </div>

              {/* Mobile active description */}
              <div className="lg:hidden space-y-2 pt-1">
                <span className={`text-[11px] font-semibold uppercase tracking-wider ${isLightCard ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  {activeFeature.badge}
                </span>
                <h3 className={`text-lg font-bold leading-snug ${isLightCard ? 'text-[#0B0719]' : 'text-white'}`}>
                  {activeFeature.title}
                </h3>
                <p className={`text-xs leading-relaxed ${isLightCard ? 'text-zinc-600' : 'text-zinc-300'}`}>
                  {activeFeature.description}
                </p>
              </div>

              {/* Desktop full stacked interactive list */}
              <div className="hidden lg:flex flex-col gap-2.5">
                {resolvedFeatures.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = item.id === activeFeature?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      className={`w-full text-left p-4 rounded-2xl transition-all border cursor-pointer ${
                        isActive
                          ? isLightCard
                            ? 'bg-zinc-50 border-zinc-300 shadow-sm'
                            : 'bg-white/[0.08] border-white/20 shadow-lg'
                          : isLightCard
                            ? 'bg-transparent border-transparent hover:bg-zinc-50 hover:border-zinc-200'
                            : 'bg-transparent border-transparent hover:bg-white/[0.04] hover:border-white/10'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            isActive
                              ? `${accent.bg} text-white`
                              : isLightCard
                                ? 'bg-zinc-100 text-zinc-500'
                                : 'bg-white/[0.06] text-zinc-400'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-bold uppercase tracking-wider ${isLightCard ? 'text-zinc-500' : 'text-zinc-400'}`}>
                              {String(idx + 1).padStart(2, '0')} · {item.badge}
                            </span>
                          </div>
                          <h3 className={`text-sm font-bold leading-snug ${
                            isActive
                              ? (isLightCard ? 'text-[#0B0719]' : 'text-white')
                              : (isLightCard ? 'text-zinc-700' : 'text-zinc-200')
                          }`}>
                            {item.title}
                          </h3>
                          {isActive && (
                            <div className="pt-1 space-y-2.5">
                              <p className={`text-xs leading-relaxed ${isLightCard ? 'text-zinc-600' : 'text-zinc-300'}`}>
                                {item.description}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {item.highlights.map((h) => (
                                  <span
                                    key={h}
                                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                                      isLightCard
                                        ? 'text-zinc-700 bg-white border-zinc-200'
                                        : 'text-zinc-200 bg-white/[0.06] border-white/10'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                                    {h}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Footer micro note */}
              <div className={`hidden lg:flex items-center justify-between pt-4 border-t text-[11px] ${
                isLightCard ? 'border-zinc-200 text-zinc-500' : 'border-white/10 text-zinc-400'
              }`}>
                <span>{footerLeft}</span>
                <span className="text-emerald-500 font-semibold">{footerRight}</span>
              </div>
            </div>

            {/* Right Column: Live Interactive Preview Panel */}
            <div className={`${rightColSpan} ${isReversed ? 'lg:order-1' : ''} p-5 sm:p-7 lg:p-9 ${rightPanelBgClass} flex flex-col justify-center`}>
              {/* PREVIEW 1: Video Pause & AI Explain */}
              {activePreviewType === 'explain' && (
                <div className="space-y-4">
                  {/* Mock Video Player Frame */}
                  <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#09090F] shadow-xl">
                    {/* Video Screen Area */}
                    <div className="relative aspect-[16/9] bg-gradient-to-br from-zinc-900 via-[#151226] to-zinc-950 p-4 sm:p-6 flex flex-col justify-between">
                      {/* Top row inside player: Module title + UnarAi watermark */}
                      <div className="flex items-center justify-between gap-2 relative z-10">
                        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-[11px] font-medium text-zinc-200">
                          <Layers className="w-3 h-3 text-zinc-400" />
                          {explainCfg.moduleTitle || 'მოდული 3: არქიტექტურა და Async ნაკადი'}
                        </span>
                        <img
                          src="/assets/unarai-video-bug.png"
                          alt="UnarAi"
                          className="h-5 sm:h-6 w-auto opacity-85"
                        />
                      </div>

                      {/* Simulated slide / code visual or custom uploaded screenshot */}
                      {explainCfg.mode === 'image' && explainCfg.imageUrl ? (
                        <div className="my-auto mx-auto w-full max-w-md rounded-xl overflow-hidden border border-white/15 bg-black/40 shadow-lg">
                          <img
                            src={resolveBackendUrl(explainCfg.imageUrl)}
                            alt={explainCfg.moduleTitle || 'AI Studio Preview'}
                            className="w-full max-h-44 sm:max-h-52 object-cover"
                          />
                        </div>
                      ) : (
                        <div className="my-auto mx-auto w-full max-w-md rounded-xl bg-black/45 border border-white/10 p-3.5 sm:p-4 font-mono text-[11px] sm:text-xs text-zinc-200 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] text-zinc-400 pb-1.5 border-b border-white/10">
                            <span>{explainCfg.fileName || 'CacheMiddleware.cs'}</span>
                            <span className="text-emerald-400">{explainCfg.pauseLabel || 'დაპაუზებულია · 14:28'}</span>
                          </div>
                          <div className="text-zinc-300 truncate">
                            <span className="text-zinc-500">01</span>{' '}
                            {explainCfg.codeLine1 || 'var cached = await cache.GetAsync(key);'}
                          </div>
                          <div className="text-zinc-300 bg-white/[0.06] -mx-2 px-2 py-0.5 rounded border-l-2 border-[#6C2BFF] truncate">
                            <span className="text-zinc-500">02</span>{' '}
                            {explainCfg.codeLine2 || 'if (cached != null) return cached;'}
                          </div>
                          <div className="text-zinc-400 truncate">
                            <span className="text-zinc-500">03</span>{' '}
                            {explainCfg.codeLine3 || 'var fresh = await next();'}
                          </div>
                        </div>
                      )}

                      {/* Bottom Player Bar */}
                      <div className="space-y-2 relative z-10">
                        <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                          <div className="w-[38%] h-full bg-white rounded-full" />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 text-xs text-zinc-300">
                            <span className="w-7 h-7 rounded-full bg-white text-[#0B0719] flex items-center justify-center">
                              <Pause className="w-3.5 h-3.5 fill-current" />
                            </span>
                            <span className="font-mono text-[11px]">
                              {explainCfg.currentTime || '14:28'} / {explainCfg.totalTime || '38:10'}
                            </span>
                          </div>

                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#16122B] border border-violet-400/40 text-white text-[11px] font-bold shadow-md">
                            <Sparkles className="w-3.5 h-3.5 text-violet-300" />
                            <span>{explainCfg.aiButtonLabel || 'AI ახსნა'}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* AI Instant Explanation Card */}
                  <div className="rounded-2xl bg-white/[0.05] border border-white/12 p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <Sparkles className="w-4 h-4 text-violet-300" />
                        <span>{explainCfg.explanationTitle || 'AI ახსნა · 14:28 მომენტი'}</span>
                      </div>
                      <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 px-2.5 py-0.5 rounded-full">
                        {explainCfg.explanationBadge || 'კადრი + ბოლო 90 წმ'}
                      </span>
                    </div>
                    <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
                      {explainCfg.explanationText ||
                        'ამ მომენტში ვამოწმებთ, ინახება თუ არა პასუხი ქეშში — თუ cached უკვე არსებობს, სერვერი ბაზას საერთოდ აღარ ეკითხება და შედეგს მყისიერად აბრუნებს.'}
                    </p>
                  </div>
                </div>
              )}

              {/* PREVIEW 2: Auto Summary, Chapters & Course Search */}
              {activePreviewType === 'summary' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-white/[0.04] border border-white/12 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-violet-300" />
                        <span className="text-sm font-bold text-white">
                          {summaryCfg.headerTitle || 'ლექციის თავები (დააკლიკე გადასასვლელად)'}
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-300">
                        <Search className="w-3.5 h-3.5 text-zinc-400" />
                        <span>{summaryCfg.searchLabel || 'ძიება: „ოპტიმიზაცია“'}</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {chaptersDemo.map((ch, idx) => {
                        const isSelected = idx === safeChapterIdx;
                        return (
                          <button
                            key={`${ch.time}-${idx}`}
                            type="button"
                            onClick={() => setActiveChapterIdx(idx)}
                            className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-white/[0.09] border-white/25 text-white'
                                : 'bg-white/[0.02] border-white/5 text-zinc-300 hover:bg-white/[0.05]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold shrink-0 ${
                                  isSelected ? 'bg-[#6C2BFF] text-white' : 'bg-white/10 text-zinc-300'
                                }`}
                              >
                                {ch.time}
                              </span>
                              <span className="text-xs sm:text-sm font-medium truncate">{ch.title}</span>
                            </div>
                            <span className="text-[11px] text-zinc-400 font-mono shrink-0">{ch.duration}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-xl bg-black/35 border border-white/10 p-3.5 space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        {summaryCfg.summaryLabel || 'AI კონსპექტი · არჩეული მონაკვეთი'}
                      </span>
                      <p className="text-xs text-zinc-200 leading-relaxed">
                        {chaptersDemo[safeChapterIdx]?.summary || ''}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* PREVIEW 3: Personal Project & Practical Examples */}
              {activePreviewType === 'project' && (
                <div className="space-y-4">
                  {/* Personal Project Card */}
                  <div className="rounded-2xl bg-white/[0.05] border border-white/12 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FolderGit2 className="w-4 h-4 text-violet-300" />
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                          {projectCfg.projectLabel || 'შენი პერსონალური კურსის პროექტი'}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 px-2.5 py-0.5 rounded-full">
                        {projectCfg.stageLabel || 'ეტაპი 3 / 6'}
                      </span>
                    </div>
                    <h4 className="text-base sm:text-lg font-bold text-white">
                      {projectCfg.projectTitle || 'პირადი ფინანსებისა და ბიუჯეტის სმარტ პლატფორმა'}
                    </h4>
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="w-1/2 h-full bg-emerald-400 rounded-full" />
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {projectCfg.projectTask || 'ამ გაკვეთილის დავალება: დაამატე ტრანზაქციების ფილტრაცია კატეგორიების მიხედვით და შეინახე მომხმარებლის თვიური ლიმიტები.'}
                    </p>
                  </div>

                  {/* Interactive Practical Examples Toggle */}
                  <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <Lightbulb className="w-4 h-4 text-amber-300" />
                        <span>{projectCfg.examplesHeader || 'AI პრაქტიკული მაგალითები პასუხებით'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {examplesList.map((ex, i) => (
                          <button
                            key={`${ex.title}-${i}`}
                            type="button"
                            onClick={() => setSelectedExampleIdx(i)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                              safeExampleIdx === i
                                ? 'bg-white text-[#0B0719]'
                                : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                            }`}
                          >
                            #{i + 1}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-white">
                        {examplesList[safeExampleIdx]?.title}
                      </p>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {examplesList[safeExampleIdx]?.prompt}
                      </p>
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/20 p-3 text-xs text-emerald-100 leading-relaxed">
                        <strong className="text-emerald-300">ამოხსნა: </strong>
                        {examplesList[safeExampleIdx]?.answer}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PREVIEW 4: Certification Exams & Interactive Smart Flashcard */}
              {activePreviewType === 'exam' && (
                <div className="space-y-4">
                  {/* Clickable Flip Flashcard */}
                  <button
                    type="button"
                    onClick={() => setFlippedCard((prev) => !prev)}
                    className="w-full text-left rounded-2xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/15 p-5 sm:p-6 transition-all cursor-pointer space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-violet-300">
                        {flippedCard
                          ? (examCfg.answerBadge || 'სწორი პასუხი და ახსნა')
                          : (examCfg.questionBadge || 'ინტერაქტიული AI ფლეშბარათი')}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-300 bg-white/10 px-2.5 py-1 rounded-full">
                        <RotateCw className="w-3 h-3" />
                        <span>{flippedCard ? 'კითხვის ნახვა' : 'დააკლიკე ამოსაბრუნებლად'}</span>
                      </span>
                    </div>

                    {!flippedCard ? (
                      <div className="space-y-2 py-2">
                        <h4 className="text-base sm:text-lg font-bold text-white leading-snug">
                          {examCfg.question || 'მაღალი დატვირთვის API-ში რომელი მექანიზმი იცავს სერვერს ერთი IP-დან ჭარბი მოთხოვნებისგან?'}
                        </h4>
                        <p className="text-xs text-zinc-400">
                          {examCfg.topicHint || 'შექმნილია შენი წინა საგამოცდო შეცდომის საფუძველზე · თემა: API Security'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 py-2">
                        <h4 className="text-base sm:text-lg font-bold text-emerald-300 leading-snug">
                          {examCfg.answerTitle || 'Rate Limiting (მოთხოვნების სიხშირის შეზღუდვა)'}
                        </h4>
                        <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
                          {examCfg.answerBody || 'Rate Limiting განსაზღვრავს კონკრეტულ დროში დაშვებულ მაქსიმალურ მოთხოვნებს და ლიმიტის გადაჭარბებისას აბრუნებს 429 Too Many Requests სტატუსს.'}
                        </p>
                      </div>
                    )}
                  </button>

                  {/* Mini Exam Quality Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1">
                      <span className="text-[11px] font-semibold text-zinc-400">
                        {examCfg.card1Label || 'საგამოცდო სტანდარტი'}
                      </span>
                      <p className="text-sm font-bold text-white">
                        {examCfg.card1Title || '25-კითხვიანი სასერტიფიკაციო ბანკი'}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {examCfg.card1Desc || 'ყოველ მცდელობაზე უნიკალური კონცეპტუალური კითხვები'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1">
                      <span className="text-[11px] font-semibold text-zinc-400">
                        {examCfg.card2Label || 'პერსონალური ანალიტიკა'}
                      </span>
                      <p className="text-sm font-bold text-white">
                        {examCfg.card2Title || 'სუსტი თემების ავტომატური აღმოჩენა'}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {examCfg.card2Desc || 'შეცდომები ავტომატურად იქცევა სავარჯიშო ბარათებად'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* PREVIEW 5: Custom Admin Slide / Preview */}
              {activePreviewType === 'custom' && (() => {
                const cp = activeFeature?.customPreview || {};
                const CustomIcon = activeFeature.icon || Sparkles;
                return (
                  <div className="space-y-4">
                    {cp.imageUrl && (
                      <div className="rounded-2xl overflow-hidden border border-white/15 bg-black/40 shadow-xl">
                        <img
                          src={resolveBackendUrl(cp.imageUrl)}
                          alt={cp.title || activeFeature.title}
                          className="w-full max-h-72 object-cover"
                        />
                      </div>
                    )}

                    {cp.codeText && (
                      <pre className="rounded-2xl bg-black/50 border border-white/12 p-4 sm:p-5 font-mono text-xs text-zinc-200 overflow-x-auto leading-relaxed">
                        {cp.codeText}
                      </pre>
                    )}

                    <div className="rounded-2xl bg-white/[0.05] border border-white/12 p-5 sm:p-6 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                          <CustomIcon className={`w-4 h-4 ${accent.softText}`} />
                          <span>{cp.title || activeFeature.title}</span>
                        </div>
                        {(cp.badge || activeFeature.badge) && (
                          <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 px-2.5 py-0.5 rounded-full">
                            {cp.badge || activeFeature.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
                        {cp.body || activeFeature.description}
                      </p>
                      {cp.note && (
                        <div className="pt-2 border-t border-white/10 text-[11px] text-zinc-400">
                          {cp.note}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default LandingAiStudioSection;
