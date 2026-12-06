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
    icon: Code2,
    iconBg: 'bg-[#EEF2FF] text-[#3525CD]',
    accentBorder: 'hover:border-[#4F46E5]/50',
  },
  design: {
    kaTitle: 'UI/UX დიზაინი',
    subtitle: 'Figma, Design Systems და პროდუქტის ინტერფეისი',
    icon: Palette,
    iconBg: 'bg-[#FCE7F3] text-[#BE185D]',
    accentBorder: 'hover:border-pink-400/50',
  },
  business: {
    kaTitle: 'ბიზნესი & მართვა',
    subtitle: 'Agile, Scrum, სტრატეგია და ოპერაციები',
    icon: Briefcase,
    iconBg: 'bg-[#E6FBF3] text-[#006C49]',
    accentBorder: 'hover:border-emerald-400/50',
  },
  marketing: {
    kaTitle: 'ციფრული მარკეტინგი',
    subtitle: 'Meta, Google Ads, SEO და Growth ანალიტიკა',
    icon: Megaphone,
    iconBg: 'bg-[#FFF3E0] text-[#B45309]',
    accentBorder: 'hover:border-amber-400/50',
  },
  photography: {
    kaTitle: 'ფოტო & ვიდეო პროდაქშენი',
    subtitle: 'კომპოზიცია, მონტაჟი და ვიზუალური სთორითელინგი',
    icon: Camera,
    iconBg: 'bg-[#E0F2FE] text-[#0369A1]',
    accentBorder: 'hover:border-sky-400/50',
  },
  data: {
    kaTitle: 'მონაცემები & AI',
    subtitle: 'Python, ანალიტიკა და ხელოვნური ინტელექტი',
    icon: BarChart3,
    iconBg: 'bg-[#F3E8FF] text-[#7E22CE]',
    accentBorder: 'hover:border-purple-400/50',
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
    icon: Layers,
    iconBg: 'bg-[#EEF2FF] text-[#3525CD]',
    accentBorder: 'hover:border-[#4F46E5]/50',
  };
}

const FALLBACK_CATEGORIES = [
  { id: 'dev', name: 'Development', slug: 'development', coursesCount: 4 },
  { id: 'des', name: 'Design', slug: 'design', coursesCount: 1 },
  { id: 'biz', name: 'Business', slug: 'business', coursesCount: 0 },
  { id: 'mkt', name: 'Marketing', slug: 'marketing', coursesCount: 0 },
];

export function LandingCategoriesSection({ categories = [], onSelectCategory, onViewAll }) {
  const items = categories && categories.length > 0 ? categories : FALLBACK_CATEGORIES;

  return (
    <section className="w-full py-14 lg:py-20 bg-[#FAF8FF]" id="learning-paths">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] text-[#3525CD] font-bold uppercase tracking-widest">
              სასწავლო მიმართულებები
            </span>
            <h2 className="text-2xl sm:text-4xl font-semibold text-[#131B2E] mt-1">
              აირჩიე შენი პროფესიული ბილიკი
            </h2>
            <p className="text-sm sm:text-base text-[#464555] mt-1.5 max-w-2xl">
              თითოეული მიმართულება გაერთიანებულია პრაქტიკულ მოდულებად — დამწყებიდან სენიორ დონემდე.
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-2 self-start md:self-auto px-4 py-2.5 rounded-xl bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#3525CD] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>ყველა მიმართულება</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.slice(0, 8).map((cat) => {
            const visual = getCategoryVisual(cat);
            const Icon = visual.icon;
            const iconImgUrl = cat.iconUrl ? resolveBackendUrl(cat.iconUrl) : null;
            const count = Number(cat.coursesCount || 0);

            return (
              <button
                key={cat.id || cat.name}
                type="button"
                onClick={() => onSelectCategory?.(cat.name)}
                className={`group text-left bg-white p-6 rounded-2xl border border-[#E2E8F0] ${visual.accentBorder} shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between gap-5 cursor-pointer`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={`w-12 h-12 rounded-2xl ${visual.iconBg} flex items-center justify-center shrink-0 overflow-hidden group-hover:scale-105 transition-transform`}>
                    {iconImgUrl ? (
                      <img src={iconImgUrl} alt={cat.name} className="w-7 h-7 object-contain" />
                    ) : (
                      <Icon className="w-6 h-6" />
                    )}
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#FAF8FF] border border-[#E2E8F0] text-[11px] font-bold text-[#464555] shrink-0">
                    {count > 0 ? `${count} კურსი` : 'მალე'}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#131B2E] group-hover:text-[#3525CD] transition-colors">
                      {visual.kaTitle}
                    </h3>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#3525CD] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-xs text-[#777587] mt-1 leading-relaxed">
                    {cat.name !== visual.kaTitle ? `${cat.name} • ` : ''}{visual.subtitle}
                  </p>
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

export function LandingMentorsSection({ mentors = [], onSelectMentor }) {
  const list = mentors && mentors.length > 0 ? mentors.slice(0, 4) : FALLBACK_MENTORS;

  return (
    <section className="w-full py-16 lg:py-24 bg-white border-y border-[#E2E8F0]/70" id="mentors">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] text-[#006C49] font-bold uppercase tracking-widest">
              პრაქტიკოსი ექსპერტები
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-[#131B2E] mt-1">
              გაიცანი TOTC-ის ტოპ ინსტრუქტორები
            </h2>
            <p className="text-sm sm:text-base text-[#464555] mt-2 max-w-2xl">
              ისწავლე სპეციალისტებისგან, რომლებიც ყოველდღიურად ქმნიან რეალურ პროდუქტებს წამყვან ტექ-კომპანიებში.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FAF8FF] border border-[#E2E8F0] text-xs font-bold text-[#131B2E] self-start md:self-auto">
            <ShieldCheck className="w-4 h-4 text-[#006C49]" />
            <span>ყველა ლექტორი გადის ავტორიზაციას</span>
          </div>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${list.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-6`}>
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
                className="group bg-[#FAF8FF] hover:bg-white rounded-3xl p-6 border border-[#E2E8F0] hover:border-[#4F46E5]/40 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between gap-6 cursor-pointer"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#3525CD] to-[#4F46E5] text-white flex items-center justify-center font-bold text-lg overflow-hidden shadow-md shrink-0 ring-2 ring-white">
                      {avatar ? (
                        <img src={avatar} alt={mentor.fullName} className="w-full h-full object-cover" />
                      ) : (
                        <span>{initials}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{ratingVal}</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-[#131B2E] group-hover:text-[#3525CD] transition-colors">
                        {mentor.fullName}
                      </h3>
                    </div>
                    <p className="text-xs text-[#464555] font-medium mt-1 line-clamp-2">
                      {mentor.headline || mentor.specialty || 'ინდუსტრიის პრაქტიკოსი მენტორი'}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#464555]">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <BookOpen className="w-3.5 h-3.5 text-[#3525CD]" />
                      {mentor.coursesCount || 1} კურსი
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Users className="w-3.5 h-3.5 text-[#006C49]" />
                      {mentor.studentsCount || 0} სტუდენტი
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-[#3525CD] group-hover:translate-x-0.5 transition-transform">
                    პროფილი
                    <ArrowUpRight className="w-3.5 h-3.5" />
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
    question: 'რა განსხვავებაა ერთჯერად კურსსა და TOTC PRO გამოწერას შორის?',
    answer:
      'ერთჯერადი შეძენისას კონკრეტულ კურსზე გეძლევათ მუდმივი წვდომა. ხოლო TOTC PRO (და PRO + AI) გამოწერით იხსნება კატალოგის ყველა პრემიუმ კურსი, მასტერკლასი და ყოველთვიურად დამატებული ახალი გაკვეთილები ერთ ფასად.',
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

export function LandingFaqSection({ onNavigateCourses, onNavigateMembership }) {
  const [openId, setOpenId] = useState(FAQ_ITEMS[0].id);
  const [selectedCategory, setSelectedCategory] = useState('ყველა');

  const categories = ['ყველა', 'სწავლა & სერტიფიკატი', 'ფასები & Pro', 'B2B გუნდები'];
  const filteredFaq = FAQ_ITEMS.filter(
    (item) => selectedCategory === 'ყველა' || item.category === selectedCategory
  );

  return (
    <section className="w-full py-16 lg:py-24 bg-[#FAF8FF]" id="faq">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left Sticky Summary Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2FF] text-[#3525CD] text-[11px] font-bold uppercase tracking-widest">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>ხშირი კითხვები</span>
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-[#131B2E] leading-tight">
              გაქვთ შეკითხვა? <span className="text-[#3525CD]">პასუხები აქვეა</span>
            </h2>
            <p className="text-sm sm:text-base text-[#464555] leading-relaxed">
              შევაგროვეთ ყველაზე გავრცელებული კითხვები სწავლის პროცესზე, სერტიფიკატებზე, გამოწერაზე და კორპორატიულ პაკეტებზე.
            </p>
          </div>

          <div className="bg-gradient-to-br from-[#131B2E] via-[#1E2746] to-[#3525CD] rounded-3xl p-6 sm:p-7 text-white shadow-xl space-y-4">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[#6FFBBE] text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>დაიწყე დღესვე</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold leading-snug">
              მზად ხარ სასურველი კურსის ან PRO წვდომის ასარჩევად?
            </h3>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={onNavigateCourses}
                className="px-4 py-2.5 rounded-xl bg-white text-[#131B2E] hover:bg-[#6FFBBE] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>კურსების ნახვა</span>
              </button>
              <button
                type="button"
                onClick={onNavigateMembership}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>ტარიფები & PRO</span>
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
                  const first = FAQ_ITEMS.find((i) => cat === 'ყველა' || i.category === cat);
                  if (first) setOpenId(first.id);
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#3525CD] text-white shadow-sm'
                    : 'bg-white text-[#464555] border border-[#E2E8F0] hover:bg-[#F2F3FF]'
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
                      ? 'bg-white border-[#4F46E5]/40 shadow-md'
                      : 'bg-white/80 border-[#E2E8F0] hover:border-[#4F46E5]/25'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#3525CD]">
                        {item.category}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-[#131B2E]">
                        {item.question}
                      </h3>
                    </div>
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                        isOpen
                          ? 'bg-[#3525CD] text-white rotate-180'
                          : 'bg-[#F2F3FF] text-[#3525CD]'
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
