import React, { useState } from 'react';
import {
  Code2, Palette, BarChart3, Megaphone, Camera, Briefcase, Layers,
  ArrowUpRight, Star, Users, BookOpen, ShieldCheck, HelpCircle,
  ChevronDown, Sparkles, Compass
} from 'lucide-react';
import { resolveBackendUrl } from '../../services/api';

const CATEGORY_META = {
  development: {
    kaTitle: 'პროგრამირება & IT',
    subtitle: 'Web, Backend, Cloud და სისტემური არქიტექტურა',
    tags: ['React & Node', 'C# / .NET', 'Cloud'],
    icon: Code2,
    gradient: 'from-[#0B0719] to-[#272042]',
    softBg: 'from-zinc-50 via-white to-white',
    pillClass: 'bg-zinc-100 text-[#0B0719] border-zinc-200',
    shadowGlow: 'shadow-zinc-900/15',
  },
  design: {
    kaTitle: 'UI/UX დიზაინი',
    subtitle: 'Figma, Design Systems და პროდუქტის ინტერფეისი',
    tags: ['Figma', 'Design Systems', 'UX Research'],
    icon: Palette,
    gradient: 'from-[#EC4899] to-[#BE185D]',
    softBg: 'from-[#FDF2F8] via-white to-white',
    pillClass: 'bg-[#FDF2F8] text-[#BE185D] border-[#FBCFE8]',
    shadowGlow: 'shadow-pink-500/20',
  },
  business: {
    kaTitle: 'ბიზნესი & მართვა',
    subtitle: 'Agile, Scrum, სტრატეგია და ოპერაციები',
    tags: ['Agile & Scrum', 'Product', 'ლიდერობა'],
    icon: Briefcase,
    gradient: 'from-[#059669] to-[#006C49]',
    softBg: 'from-[#ECFDF5] via-white to-white',
    pillClass: 'bg-[#ECFDF5] text-[#006C49] border-[#A7F3D0]',
    shadowGlow: 'shadow-emerald-500/20',
  },
  marketing: {
    kaTitle: 'ციფრული მარკეტინგი',
    subtitle: 'Meta, Google Ads, SEO და Growth ანალიტიკა',
    tags: ['Meta & Google', 'SEO', 'Analytics'],
    icon: Megaphone,
    gradient: 'from-[#F59E0B] to-[#D97706]',
    softBg: 'from-[#FFFBEB] via-white to-white',
    pillClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    shadowGlow: 'shadow-amber-500/20',
  },
  photography: {
    kaTitle: 'ფოტო & ვიდეო პროდაქშენი',
    subtitle: 'კომპოზიცია, მონტაჟი და ვიზუალური სთორითელინგი',
    tags: ['ფოტოგრაფია', 'მონტაჟი', 'Visual'],
    icon: Camera,
    gradient: 'from-[#0284C7] to-[#0369A1]',
    softBg: 'from-[#F0F9FF] via-white to-white',
    pillClass: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]',
    shadowGlow: 'shadow-sky-500/20',
  },
  data: {
    kaTitle: 'მონაცემები & AI',
    subtitle: 'Python, ანალიტიკა და ხელოვნური ინტელექტი',
    tags: ['Python', 'AI / LLM', 'Data'],
    icon: BarChart3,
    gradient: 'from-[#9333EA] to-[#7E22CE]',
    softBg: 'from-[#FAF5FF] via-white to-white',
    pillClass: 'bg-[#FAF5FF] text-[#7E22CE] border-[#E9D5FF]',
    shadowGlow: 'shadow-purple-500/20',
  },
};

function getCategoryVisual(cat) {
  const key = String(cat?.slug || cat?.name || '').toLowerCase();
  for (const [k, meta] of Object.entries(CATEGORY_META)) {
    if (key.includes(k)) return meta;
  }
  return {
    kaTitle: cat?.name || 'მიმართულება',
    subtitle: 'პრაქტიკული კურსები და სერტიფიკაცია ინდუსტრიის ექსპერტებთან',
    tags: ['პრაქტიკული', 'სერტიფიკატი'],
    icon: Layers,
    gradient: 'from-[#7C3AED] to-[#6D28D9]',
    softBg: 'from-[#F4F4F6] via-white to-white',
    pillClass: 'bg-[#F4F4F6] text-[#6D28D9] border-[#E4E4E7]',
    shadowGlow: 'shadow-indigo-500/20',
  };
}

const FALLBACK_CATEGORIES = [
  { id: 'dev', name: 'Development', slug: 'development', coursesCount: 4 },
  { id: 'des', name: 'Design', slug: 'design', coursesCount: 1 },
  { id: 'biz', name: 'Business', slug: 'business', coursesCount: 0 },
  { id: 'mkt', name: 'Marketing', slug: 'marketing', coursesCount: 0 },
];

export function LandingCategoriesSection({ categories = [], cmsConfig = null, onSelectCategory, onViewAll }) {
  if (cmsConfig?.enabled === false) return null;

  const customCards = Array.isArray(cmsConfig?.customCards) && cmsConfig.customCards.length > 0
    ? cmsConfig.customCards
    : null;

  const source = categories && categories.length > 0 ? categories : FALLBACK_CATEGORIES;
  // Prioritize categories with active courses first and limit to 4 balanced cards
  const autoItems = [...source]
    .sort((a, b) => Number(b.coursesCount || 0) - Number(a.coursesCount || 0))
    .slice(0, 4);

  const items = customCards
    ? customCards.slice(0, 4).map((c) => {
        const matchedCat = source.find(
          (sc) => String(sc.name || '').toLowerCase() === String(c.categoryQuery || '').toLowerCase()
        );
        return {
          id: c.id || c.title,
          name: c.categoryQuery || c.title,
          slug: c.colorKey || c.categoryQuery || 'development',
          customTitle: c.title,
          customSubtitle: c.subtitle,
          customTags: typeof c.tagsText === 'string' && c.tagsText.trim()
            ? c.tagsText.split(',').map((t) => t.trim()).filter(Boolean)
            : null,
          coursesCount: matchedCat ? matchedCat.coursesCount : (c.coursesCount ?? 0),
        };
      })
    : autoItems;

  return (
    <section className="w-full py-14 lg:py-20 bg-[#FAFAFB]" id="learning-paths">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] text-zinc-500 font-bold uppercase tracking-widest">
              {cmsConfig?.badge || 'სასწავლო მიმართულებები'}
            </span>
            <h2 className="text-2xl sm:text-4xl font-semibold text-[#0B0719] mt-1">
              {cmsConfig?.title || 'აირჩიე შენი პროფესიული ბილიკი'}
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 mt-1.5 max-w-2xl">
              {cmsConfig?.subtitle || 'თითოეული მიმართულება გაერთიანებულია პრაქტიკულ მოდულებად — დამწყებიდან სენიორ დონემდე.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-2 self-start md:self-auto px-4 py-2.5 rounded-xl bg-white border border-zinc-200 hover:border-[#0B0719] hover:bg-zinc-50 text-[#0B0719] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>{cmsConfig?.buttonText || 'ყველა მიმართულება'}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex md:grid md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar -mx-6 px-6 md:mx-0 md:px-0 pb-2 md:pb-0">
          {items.map((cat, idx) => {
            const visual = getCategoryVisual(cat);
            const Icon = visual.icon;
            const count = Number(cat.coursesCount || 0);
            const trackNumber = String(idx + 1).padStart(2, '0');
            const displayTitle = cat.customTitle || visual.kaTitle;
            const displaySubtitle = cat.customSubtitle || visual.subtitle;
            const displayTags = cat.customTags || visual.tags || [];

            return (
              <button
                key={cat.id || cat.name}
                type="button"
                onClick={() => onSelectCategory?.(cat.name)}
                className={`w-[82vw] max-w-[310px] shrink-0 snap-center md:w-auto md:max-w-none group relative overflow-hidden text-left bg-gradient-to-br ${visual.softBg} p-6 sm:p-7 rounded-3xl border border-[#E2E8F0] hover:border-[#7C3AED]/35 shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between gap-6 cursor-pointer`}
              >
                {/* Decorative top accent line & subtle background index */}
                <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${visual.gradient} opacity-80 group-hover:opacity-100 transition-opacity`} />
                <span className="pointer-events-none select-none absolute top-4 right-5 font-poppins font-black text-4xl text-[#0B0719]/[0.04] group-hover:text-[#6D28D9]/[0.08] transition-colors">
                  {trackNumber}
                </span>

                <div className="relative z-10 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className={`w-13 h-13 rounded-2xl bg-gradient-to-br ${visual.gradient} text-white flex items-center justify-center shadow-lg ${visual.shadowGlow} group-hover:scale-105 group-hover:rotate-3 transition-all duration-300 shrink-0`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className={`px-3 py-1 rounded-full border text-[11px] font-bold shrink-0 ${
                      count > 0
                        ? visual.pillClass
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}>
                      {count > 0 ? `${count} კურსი` : 'მალე'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[#0B0719] group-hover:text-[#6D28D9] transition-colors">
                      {displayTitle}
                    </h3>
                    <p className="text-xs text-[#464555] mt-1.5 leading-relaxed">
                      {displaySubtitle}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {displayTags.map((t) => (
                      <span
                        key={t}
                        className="px-2.5 py-0.5 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-semibold text-[#464555]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="relative z-10 pt-4 border-t border-zinc-200/80 flex items-center justify-between text-xs font-bold text-[#0B0719]">
                  <span>კურსების ნახვა</span>
                  <div className="w-7 h-7 rounded-full bg-white border border-zinc-200 group-hover:bg-[#0B0719] group-hover:text-white group-hover:border-[#0B0719] flex items-center justify-center transition-all">
                    <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const FALLBACK_MENTORS = [
  {
    id: 'Lina Wilson',
    fullName: 'Lina Wilson',
    headline: 'Cloud Architect & DevOps Lead',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
    coursesCount: 3,
    studentsCount: 420,
    averageRating: 4.9,
    specialty: 'Cloud & Architecture',
  },
  {
    id: 'Marcus Chen',
    fullName: 'Marcus Chen',
    headline: 'Senior Full-Stack Engineer',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
    coursesCount: 4,
    studentsCount: 680,
    averageRating: 4.8,
    specialty: 'Web Development',
  },
  {
    id: 'Sophia Martinez',
    fullName: 'Sophia Martinez',
    headline: 'Lead Product Designer & UX Strategist',
    avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&auto=format&fit=crop&q=80',
    coursesCount: 2,
    studentsCount: 310,
    averageRating: 4.95,
    specialty: 'UI/UX Design',
  },
];

export function LandingMentorsSection({ mentors = [], cmsConfig = null, onSelectMentor }) {
  if (cmsConfig?.enabled === false) return null;

  const useCustom = cmsConfig?.mode === 'custom' && Array.isArray(cmsConfig?.customMentors) && cmsConfig.customMentors.length > 0;
  const list = useCustom
    ? cmsConfig.customMentors.slice(0, 4)
    : mentors && mentors.length > 0
      ? mentors.slice(0, 4)
      : FALLBACK_MENTORS;

  return (
    <section className="w-full py-16 lg:py-24 bg-white border-y border-[#E2E8F0]/70" id="mentors">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] text-[#006C49] font-bold uppercase tracking-widest">
              {cmsConfig?.badge || 'პრაქტიკოსი ექსპერტები'}
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B0719] mt-1">
              {cmsConfig?.title || 'გაიცანი Unario-ს ტოპ ინსტრუქტორები'}
            </h2>
            <p className="text-sm sm:text-base text-[#464555] mt-2 max-w-2xl">
              {cmsConfig?.subtitle || 'ისწავლე სპეციალისტებისგან, რომლებიც ყოველდღიურად ქმნიან რეალურ პროდუქტებს წამყვან ტექ-კომპანიებში.'}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FAFAFB] border border-[#E2E8F0] text-xs font-bold text-[#0B0719] self-start md:self-auto">
            <ShieldCheck className="w-4 h-4 text-[#006C49]" />
            <span>{cmsConfig?.verificationText || 'ყველა ლექტორი გადის ავტორიზაციას'}</span>
          </div>
        </div>

        <div className={`flex md:grid md:grid-cols-2 ${list.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar -mx-6 px-6 md:mx-0 md:px-0 pb-2 md:pb-0`}>
          {list.map((mentor) => {
            const avatar = mentor.avatarUrl && !mentor.avatarUrl.includes('testimonial_avatar')
              ? resolveBackendUrl(mentor.avatarUrl)
              : null;
            const initials = (mentor.fullName || 'M')
              .split(' ')
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w.charAt(0).toUpperCase())
              .join('');
            const ratingVal = Number(mentor.averageRating || 5).toFixed(1);

            return (
              <div
                key={mentor.id || mentor.fullName}
                onClick={() => onSelectMentor?.(mentor)}
                className="w-[85vw] max-w-[330px] shrink-0 snap-center md:w-auto md:max-w-none group bg-[#FAFAFB] hover:bg-white rounded-3xl p-5 sm:p-6 border border-[#E2E8F0] hover:border-[#7C3AED]/40 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between gap-6 cursor-pointer"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#7C3AED] text-white flex items-center justify-center font-bold text-lg overflow-hidden shadow-md shrink-0 ring-2 ring-white">
                      {avatar ? (
                        <img src={avatar} alt={mentor.fullName} className="w-full h-full object-cover" />
                      ) : (
                        <span>{initials}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 shrink-0">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{ratingVal}</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-[#0B0719] group-hover:text-[#6D28D9] transition-colors">
                        {mentor.fullName}
                      </h3>
                    </div>
                    <p className="text-xs text-[#464555] font-medium mt-1 line-clamp-2">
                      {mentor.headline || mentor.specialty || 'ინდუსტრიის პრაქტიკოსი მენტორი'}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-[11px] sm:text-xs text-[#464555]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">
                      <BookOpen className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                      <span>{mentor.coursesCount || 1} კურსი</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">
                      <Users className="w-3.5 h-3.5 text-[#006C49] shrink-0" />
                      <span>{mentor.studentsCount || 0} სტუდ.</span>
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9] group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                    <span>პროფილი</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const FAQ_ITEMS = [
  {
    id: 'cert',
    category: 'სწავლა & სერტიფიკატი',
    question: 'როგორ გაიცემა სერტიფიკატი კურსის დასრულების შემდეგ?',
    answer:
      'ვიდეო ლექციების სრულად გავლისა და ფინალური ტესტის წარმატებით ჩაბარებისთანავე სერტიფიკატი ავტომატურად გენერირდება თქვენს კაბინეტში. მას აქვს უნიკალური ID კოდი და პირდაპირი ღილაკი LinkedIn პროფილში დასამატებლად.',
  },
  {
    id: 'pro-vs-single',
    category: 'ფასები & Pro',
    question: 'რა განსხვავებაა ერთჯერად კურსსა და Unario PRO გამოწერას შორის?',
    answer:
      'ერთჯერადი შეძენისას კონკრეტულ კურსზე გეძლევათ მუდმივი წვდომა. ხოლო Unario PRO (და PRO + AI) გამოწერით იხსნება კატალოგის ყველა პრემიუმ კურსი, მასტერკლასი და ყოველთვიურად დამატებული ახალი გაკვეთილები ერთ ფასად.',
  },
  {
    id: 'ai-mentor',
    category: 'სწავლა & სერტიფიკატი',
    question: 'როგორ მუშაობს AI ხელის აწევა და პერსონალური ფლეშქარდები?',
    answer:
      'ვიდეოს ყურებისას ნებისმიერ წამზე შეგიძლიათ დააჭიროთ „AI ახსნას“ და მიიღოთ კონკრეტული მონაკვეთის მყისიერი განმარტება. გამოცდაზე დაშვებული შეცდომები კი ავტომატურად იქცევა სავარჯიშო ფლეშქარდებად სუსტი თემების გამოსასწორებლად.',
  },
  {
    id: 'cancel-refund',
    category: 'ფასები & Pro',
    question: 'შემიძლია გამოწერის გაუქმება ან თანხის დაბრუნება?',
    answer:
      'დიახ — გამოწერის გაუქმება შეგიძლიათ ნებისმიერ დროს პარამეტრებიდან ზედმეტი პროცედურების გარეშე. ინდივიდუალურ კურსებზე მოქმედებს პლატფორმის გამჭვირვალე დაბრუნების პოლიტიკა.',
  },
  {
    id: 'b2b',
    category: 'B2B გუნდები',
    question: 'როგორ ერთვებიან კომპანიები B2B კორპორატიულ პროგრამაში?',
    answer:
      'კომპანია არჩევს თანამშრომლების ადგილების (Seats) რაოდენობას, იღებს HR კომპანიის პანელს წევრების მოსაწვევად და ინვოისების სამართავად. თანამშრომლები შემოდიან ელ-ფოსტის ბმულით და იღებენ მყისიერ წვდომას კურსებზე.',
  },
  {
    id: 'devices',
    category: 'სწავლა & სერტიფიკატი',
    question: 'რამდენ მოწყობილობაზე შემიძლია ანგარიშის გამოყენება?',
    answer:
      'ერთ ანგარიშზე შეგიძლიათ მიაბათ მაქსიმუმ 4 მოწყობილობა (მაგ. სახლის კომპიუტერი, ლეპტოპი, ტელეფონი) და მართოთ ისინი პარამეტრებიდან. საავტორო უფლებების დასაცავად ვიდეოს ყურება ერთდროულად შესაძლებელია 1 მოწყობილობაზე.',
  },
];

export function LandingFaqSection({ cmsConfig = null, onNavigateCourses, onNavigateMembership }) {
  if (cmsConfig?.enabled === false) return null;

  const faqItems = Array.isArray(cmsConfig?.items) && cmsConfig.items.length > 0
    ? cmsConfig.items
    : FAQ_ITEMS;

  const [openId, setOpenId] = useState(faqItems[0]?.id || null);
  const [selectedCategory, setSelectedCategory] = useState('ყველა');

  const categories = ['ყველა', ...Array.from(new Set(faqItems.map((i) => i.category).filter(Boolean)))];
  const filteredFaq = faqItems.filter(
    (item) => selectedCategory === 'ყველა' || item.category === selectedCategory
  );

  return (
    <section className="w-full py-16 lg:py-24 bg-[#FAFAFB]" id="faq">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left Sticky Summary Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-[11px] font-bold uppercase tracking-widest">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{cmsConfig?.badge || 'ხშირი კითხვები'}</span>
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B0719] leading-tight">
              {cmsConfig?.title || 'გაქვთ შეკითხვა?'}{' '}
              <span className="text-[#6D28D9]">{cmsConfig?.highlightTitle || 'პასუხები აქვეა'}</span>
            </h2>
            <p className="text-sm sm:text-base text-[#464555] leading-relaxed">
              {cmsConfig?.subtitle || 'შევაგროვეთ ყველაზე გავრცელებული კითხვები სწავლის პროცესზე, სერტიფიკატებზე, გამოწერაზე და კორპორატიულ პაკეტებზე.'}
            </p>
          </div>

          <div className="bg-[#0B0719] border border-white/10 rounded-3xl p-6 sm:p-7 text-white shadow-xl space-y-4 relative overflow-hidden">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[#6FFBBE] text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{cmsConfig?.ctaBadge || 'დაიწყე დღესვე'}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold leading-snug">
              {cmsConfig?.ctaTitle || 'მზად ხარ სასურველი კურსის ან PRO წვდომის ასარჩევად?'}
            </h3>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={onNavigateCourses}
                className="px-4 py-2.5 rounded-xl bg-white text-[#0B0719] hover:bg-[#6FFBBE] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{cmsConfig?.ctaPrimaryText || 'კურსების ნახვა'}</span>
              </button>
              <button
                type="button"
                onClick={onNavigateMembership}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{cmsConfig?.ctaSecondaryText || 'ტარიფები & PRO'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Interactive Accordion */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  const first = faqItems.find((i) => cat === 'ყველა' || i.category === cat);
                  if (first) setOpenId(first.id);
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#0B0719] text-white shadow-sm'
                    : 'bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredFaq.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                    isOpen
                      ? 'bg-white border-[#7C3AED]/40 shadow-md'
                      : 'bg-white/80 border-[#E2E8F0] hover:border-[#7C3AED]/25'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        {item.category}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-[#0B0719]">
                        {item.question}
                      </h3>
                    </div>
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                        isOpen
                          ? 'bg-[#0B0719] text-white rotate-180'
                          : 'bg-zinc-100 text-[#0B0719]'
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 pt-0 text-xs sm:text-sm text-[#464555] leading-relaxed border-t border-[#E2E8F0]/60">
                      <p className="pt-3.5">{item.answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
