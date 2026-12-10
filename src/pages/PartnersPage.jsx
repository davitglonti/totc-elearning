import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  Cpu,
  Globe2,
  Handshake,
  Layers,
  Loader2,
  Mail,
  Phone,
  Rocket,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { api, resolveBackendUrl } from '../services/api';
import { defaultPartners, useSettings } from '../context/SettingsContext';

const PARTNERSHIP_MODELS = [
  {
    id: 'hiring',
    icon: Briefcase,
    badge: 'Talent Pipeline',
    title: 'დასაქმების პარტნიორობა',
    description:
      'მიიღეთ წვდომა ვერიფიცირებულ, პრაქტიკული პორტფოლიოთი და AI გამოცდებით შეფასებულ ტოპ კურსდამთავრებულებზე.',
    points: [
      'ტოპ 10% კურსდამთავრებულთა CV და პროექტების პორტფოლიო',
      'ერთობლივი ტექნიკური გასაუბრებები და სტაჟირების ნაკადები',
      '0₾ დასაქმების საკომისიო სტრატეგიული პარტნიორებისთვის',
    ],
    colorClass: 'from-[#6D28D9] to-[#7C3AED]',
    lightBg: 'bg-[#F4F4F6] text-[#6D28D9]',
    ctaLabel: 'დასაქმების პარტნიორობა',
  },
  {
    id: 'academy',
    icon: Building2,
    badge: 'B2B Enterprise',
    title: 'კორპორატიული აკადემია',
    description:
      'აღჭურვეთ თქვენი თანამშრომლები UnarAi-ს ერთიანი სასწავლო პლატფორმით, ინდივიდუალური ტრეკებითა და HR ანალიტიკით.',
    points: [
      'ცენტრალიზებული B2B მართვის პანელი და გუნდური ლიცენზიები',
      'თანამშრომელთა პროგრესის, ქვიზების და სერტიფიკატების რეპორტინგი',
      'კომპანიაზე მორგებული დახურული ვორქშოფები და მენტორები',
    ],
    colorClass: 'from-[#006C49] to-[#00C896]',
    lightBg: 'bg-emerald-50 text-[#006C49]',
    ctaLabel: 'კორპორატიული აკადემია',
  },
  {
    id: 'ecosystem',
    icon: Rocket,
    badge: 'Co-Creation',
    title: 'აკადემიური & ტექ ალიანსი',
    description:
      'შექმენით ერთობლივი სერტიფიცირებული კურსები, ბრენდირებული ჰაკათონები და სასტიპენდიო პროგრამები.',
    points: [
      'კომპანიის ბრენდირებული კურსები და ლაბორატორიული დავალებები',
      'ჰაკათონების, ვებინარებისა და მასტერკლასების თანაორგანიზება',
      'უნივერსიტეტებთან კრედიტებისა და კარიერული ცენტრის ინტეგრაცია',
    ],
    colorClass: 'from-[#0F172A] to-[#334155]',
    lightBg: 'bg-slate-100 text-[#0B0719]',
    ctaLabel: 'აკადემიური / ტექ ალიანსი',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'გაცნობა და საჭიროებების აუდიტი',
    desc: 'განვსაზღვრავთ თქვენი გუნდის ან რეკრუტინგის მიზნებს, ტექ-სტეკს და პრიორიტეტულ უნარებს.',
  },
  {
    step: '02',
    title: 'ინდივიდუალური პროგრამის დიზაინი',
    desc: 'ვარჩევთ არსებულ კურსებს ან ვქმნით კომპანიაზე მორგებულ სასწავლო ტრეკს და მენტორინგის ფორმატს.',
  },
  {
    step: '03',
    title: 'სწრაფი გაშვება 48 საათში',
    desc: 'გუნდი იღებს წვდომას პლატფორმაზე, კომპანია კი — ბრენდირებულ B2B მართვის პანელს.',
  },
  {
    step: '04',
    title: 'შედეგების გაზომვა და ტალანტები',
    desc: 'იღებთ რეგულარულ ანალიტიკას, სერტიფიკატებს და საუკეთესო სტუდენტების პროფილებს.',
  },
];

export default function PartnersPage({ setActivePage, currentUser }) {
  const { settings } = useSettings();
  const [featuredIndex, setFeaturedIndex] = useState(0);

  const activePartners = useMemo(() => {
    const source = Array.isArray(settings?.partners) ? settings.partners : defaultPartners;
    return source.filter((p) => p && p.isActive !== false);
  }, [settings?.partners]);

  const featuredPartners = useMemo(() => {
    const f = activePartners.filter((p) => p.featured);
    return f.length > 0 ? f : activePartners.slice(0, 5);
  }, [activePartners]);

  const formSectionRef = useRef(null);
  const [formData, setFormData] = useState({
    companyName: '',
    contactPerson: currentUser?.fullName || '',
    email: currentUser?.email || '',
    phone: '',
    partnershipType: 'დასაქმების პარტნიორობა',
    teamSize: '20-50',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState('');

  const heroFeatured =
    featuredPartners.length > 0
      ? featuredPartners[featuredIndex % featuredPartners.length]
      : defaultPartners[0];

  const scrollToPartnershipForm = (presetType) => {
    if (presetType) {
      setFormData((prev) => ({ ...prev, partnershipType: presetType }));
    }
    setSubmitted(false);
    setFormError('');
    if (formSectionRef.current) {
      formSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.companyName.trim()) {
      setFormError('გთხოვთ მიუთითოთ კომპანიის ან ორგანიზაციის დასახელება.');
      return;
    }
    if (!formData.contactPerson.trim()) {
      setFormError('გთხოვთ მიუთითოთ საკონტაქტო პირის სახელი და გვარი.');
      return;
    }
    if (!formData.email.trim()) {
      setFormError('გთხოვთ მიუთითოთ სამუშაო ელ-ფოსტა.');
      return;
    }
    if (!formData.phone.trim()) {
      setFormError('გთხოვთ მიუთითოთ ტელეფონის ნომერი.');
      return;
    }

    setSubmitting(true);
    try {
      await api.corporateInquiries.submit({
        companyName: formData.companyName.trim(),
        contactPerson: formData.contactPerson.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        teamSize: formData.teamSize,
        interests: `პარტნიორობა: ${formData.partnershipType}`,
        message: formData.message.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setFormError(err?.message || 'განაცხადის გაგზავნა ვერ მოხერხდა. გთხოვთ სცადოთ მოგვიანებით.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] pt-24 pb-24">
      {/* 1. HERO SHOWCASE — Architectural Midnight Navy + Glowing Mesh */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4">
        <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0F172A] via-[#1B1F4B] to-[#0D2137] text-white p-7 sm:p-11 lg:p-14 shadow-[0_24px_70px_-15px_rgba(19,27,46,0.45)] border border-white/10">
          {/* Atmospheric Gradient Blobs */}
          <div className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full bg-[#7C3AED]/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 -left-20 w-96 h-96 rounded-full bg-[#00C896]/20 blur-3xl" />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.8) 1px, transparent 0)',
              backgroundSize: '28px 28px',
            }}
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] font-bold uppercase tracking-widest text-[#6CF8BB]">
                <Handshake className="w-3.5 h-3.5" />
                <span>სტრატეგიული ეკოსისტემა • 85+ ორგანიზაცია</span>
              </div>

              <h1 className="font-poppins font-black text-3xl sm:text-4xl lg:text-5xl leading-[1.15] tracking-tight">
                ერთად ვქმნით{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#A5B4FC] via-[#6CF8BB] to-[#38BDF8]">
                  ტექნოლოგიურ და ბიზნეს ტალანტს
                </span>{' '}
                საქართველოში
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                წამყვანი ბანკები, საერთაშორისო IT კომპანიები, ტელეკომი და უნივერსიტეტები UnarAi-სთან ერთად
                ზრდიან კვალიფიციურ სპეციალისტებს, აშენებენ კორპორატიულ აკადემიებს და ნერგავენ თანამედროვე სტანდარტებს.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToPartnershipForm('დასაქმების პარტნიორობა')}
                  className="px-7 py-3.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6366F1] hover:from-[#4338CA] hover:to-[#7C3AED] text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-500/30 transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>პარტნიორობის დაწყება</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('corporate-inquiry');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-xs sm:text-sm backdrop-blur-md transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-[#6CF8BB]" />
                  <span>კორპორატიული B2B პაკეტი</span>
                </button>
              </div>

              {/* Quick Trust Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-white/10">
                {[
                  { value: '85+', label: 'პარტნიორი კომპანია', color: 'text-[#6CF8BB]' },
                  { value: '94%', label: 'დასაქმების მაჩვენებელი', color: 'text-white' },
                  { value: '3,400+', label: 'სერტიფიცირებული კადრი', color: 'text-[#A5B4FC]' },
                  { value: '48 სთ', label: 'B2B ინტეგრაციის დრო', color: 'text-[#38BDF8]' },
                ].map((stat) => (
                  <div key={stat.label} className="space-y-0.5">
                    <p className={`text-xl sm:text-2xl font-black ${stat.color}`}>{stat.value}</p>
                    <p className="text-[11px] text-slate-400 font-medium">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Interactive Spotlight Preview Card */}
            <div className="lg:col-span-5">
              <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-6 shadow-2xl space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6CF8BB]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>გამორჩეული პარტნიორი</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {featuredPartners.slice(0, 5).map((item, idx) => (
                      <button
                        key={item.id || idx}
                        type="button"
                        onClick={() => setFeaturedIndex(idx)}
                        aria-label={item.name}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          featuredIndex % Math.max(1, Math.min(5, featuredPartners.length)) === idx
                            ? 'w-6 bg-[#6CF8BB]'
                            : 'w-2 bg-white/30 hover:bg-white/50'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {heroFeatured.logoUrl ? (
                    <img
                      src={resolveBackendUrl(heroFeatured.logoUrl)}
                      alt={heroFeatured.name}
                      className="w-14 h-14 rounded-2xl object-contain bg-white p-1.5 shadow-lg shrink-0"
                    />
                  ) : (
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-black text-base tracking-tight shadow-lg shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${heroFeatured.accentFrom || '#6D28D9'}, ${heroFeatured.accentTo || '#6366F1'})`,
                      }}
                    >
                      {heroFeatured.monogram || heroFeatured.name?.slice(0, 3).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-white truncate">{heroFeatured.name}</h3>
                    <p className="text-xs text-slate-300">
                      {heroFeatured.categoryLabel || 'პარტნიორი კომპანია'} • პარტნიორი {heroFeatured.since || '2024'}-დან
                    </p>
                  </div>
                </div>

                {heroFeatured.quote && (
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-3">
                    „{heroFeatured.quote}“
                  </p>
                )}

                {Array.isArray(heroFeatured.metrics) && heroFeatured.metrics.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {heroFeatured.metrics.map((m) => (
                      <span
                        key={m}
                        className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-[11px] font-semibold text-white"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                )}

                {heroFeatured.quoteAuthor && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">
                      {heroFeatured.quoteAuthor}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PARTNER DIRECTORY */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-16">
        <div className="mb-8 space-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[#6D28D9]">
            <Globe2 className="w-3.5 h-3.5" />
            <span>პარტნიორი ორგანიზაციები</span>
          </span>
          <h2 className="font-poppins font-black text-2xl sm:text-3xl text-[#0B0719]">
            კომპანიები და უნივერსიტეტები, რომლებიც გვენდობიან
          </h2>
          <p className="text-sm text-[#464555] max-w-2xl">
            ქვეყნის წამყვანი ფინანსური, ტექნოლოგიური და აკადემიური ორგანიზაციები, რომლებიც UnarAi-სთან თანამშრომლობენ.
          </p>
        </div>

        {/* Partner Grid — Clean Logo & Company Name Showcase */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {activePartners.map((partner, idx) => (
            <div
              key={partner.id || `${partner.name}_${idx}`}
              className="group bg-white rounded-[24px] p-6 border border-[#E2E8F0] hover:border-[#7C3AED]/50 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex items-center gap-4 text-left relative overflow-hidden"
            >
              {/* Top subtle gradient stripe */}
              <div
                className="absolute top-0 left-0 right-0 h-1 opacity-85 group-hover:opacity-100 transition-opacity"
                style={{
                  background: `linear-gradient(90deg, ${partner.accentFrom || '#6D28D9'}, ${partner.accentTo || '#6366F1'})`,
                }}
              />

              {partner.logoUrl ? (
                <img
                  src={resolveBackendUrl(partner.logoUrl)}
                  alt={partner.name}
                  className="w-14 h-14 rounded-2xl object-contain bg-white border border-[#E2E8F0] p-1.5 shadow-sm shrink-0 group-hover:scale-105 transition-transform"
                />
              ) : (
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-black text-sm tracking-wider shadow-md shrink-0 group-hover:scale-105 transition-transform"
                  style={{
                    background: `linear-gradient(135deg, ${partner.accentFrom || '#6D28D9'}, ${partner.accentTo || '#6366F1'})`,
                  }}
                >
                  {partner.monogram || partner.name?.slice(0, 3).toUpperCase()}
                </div>
              )}

              <h3 className="font-poppins font-extrabold text-base sm:text-lg text-[#0B0719] group-hover:text-[#6D28D9] transition-colors leading-snug">
                {partner.name}
              </h3>
            </div>
          ))}
        </div>
      </section>

      {/* 3. PARTNERSHIP MODELS (Bento Cards) */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-20">
        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-[11px] font-extrabold uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" />
            <span>თანამშრომლობის ფორმატები</span>
          </span>
          <h2 className="font-poppins font-black text-2xl sm:text-3xl text-[#0B0719]">
            აირჩიეთ თქვენს ორგანიზაციაზე მორგებული მოდელი
          </h2>
          <p className="text-sm text-[#464555]">
            იქნება ეს ტოპ დეველოპერების აყვანა, გუნდის გადამზადება თუ ერთობლივი აკადემიური პროგრამა — UnarAi გთავაზობთ მოქნილ არქიტექტურას.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {PARTNERSHIP_MODELS.map((model) => {
            const Icon = model.icon;
            return (
              <div
                key={model.id}
                className="bg-white rounded-[28px] p-7 border border-[#E2E8F0] shadow-xs hover:shadow-xl transition-all flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${model.lightBg}`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#FAFAFB] border border-[#E2E8F0] text-[10px] font-extrabold uppercase tracking-wider text-[#464555]">
                      {model.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-poppins font-extrabold text-xl text-[#0B0719]">
                      {model.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#464555] mt-2 leading-relaxed">
                      {model.description}
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-2">
                    {model.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#0B0719]">
                        <CheckCircle2 className="w-4 h-4 text-[#00C896] shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToPartnershipForm(model.ctaLabel)}
                  className={`w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r ${model.colorClass} text-white font-bold text-xs sm:text-sm shadow-md hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer`}
                >
                  <span>ამ ფორმატით დაწყება</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. HOW IT WORKS — 4-Step Editorial Timeline */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-20">
        <div className="bg-white rounded-[32px] border border-[#E2E8F0] p-7 sm:p-10 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#006C49]">
                ინტეგრაციის პროცესი
              </span>
              <h2 className="font-poppins font-black text-2xl sm:text-3xl text-[#0B0719] mt-1">
                როგორ იწყება პარტნიორობა 4 ნაბიჯში
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#006C49]">
              <ShieldCheck className="w-4 h-4" />
              <span>ISO 9001 &amp; ვერიფიცირებული სერტიფიცირება</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl bg-[#FAFAFB] border border-[#E2E8F0] p-5 space-y-3 hover:border-[#7C3AED]/40 transition-colors"
              >
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#6D28D9] text-white text-xs font-black">
                  {item.step}
                </span>
                <h3 className="font-bold text-sm sm:text-base text-[#0B0719] leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs text-[#464555] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. PARTNERSHIP APPLICATION FORM (Wired to backend corporateInquiries) */}
      <section ref={formSectionRef} className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-20">
        <div className="rounded-[32px] bg-gradient-to-br from-[#F4F4F6] via-white to-[#ECFDF5] border border-[#E4E4E7]/70 p-6 sm:p-10 lg:p-12 shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Pitch */}
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E4E4E7] text-[#6D28D9] text-xs font-bold">
                <Handshake className="w-4 h-4" />
                <span>გახდი UnarAi-ს პარტნიორი</span>
              </div>

              <h2 className="font-poppins font-black text-2xl sm:text-4xl text-[#0B0719] leading-tight">
                დატოვეთ განაცხადი და დავგეგმოთ თანამშრომლობა
              </h2>

              <p className="text-sm text-[#464555] leading-relaxed">
                ჩვენი პარტნიორობისა და B2B განვითარების გუნდი 24 საათში დაგიკავშირდებათ ინდივიდუალური შეთავაზებითა და დემო პრეზენტაციით.
              </p>

              <div className="space-y-3 pt-2">
                {[
                  { icon: Users, text: 'წვდომა ტოპ კურსდამთავრებულთა ბაზაზე და HR პორტფოლიოებზე' },
                  { icon: BarChart3, text: 'B2B Seats, პროგრესის რეპორტები და ROI ანალიტიკა' },
                  { icon: Award, text: 'ერთობლივი ბრენდირებული სერტიფიკატები და ჰაკათონები' },
                  { icon: Cpu, text: 'პრაქტიკული ლექციები AI მენტორის და ფლეშბარათების მხარდაჭერით' },
                ].map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <div key={feature.text} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-white border border-[#E2E8F0] text-[#6D28D9] flex items-center justify-center shrink-0 shadow-2xs">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs sm:text-sm font-medium text-[#0B0719] pt-1">
                        {feature.text}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Interactive Form */}
            <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-[#E2E8F0] shadow-lg">
              {submitted ? (
                <div className="py-10 text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl sm:text-2xl font-black text-[#0B0719]">
                      პარტნიორობის განაცხადი მიღებულია!
                    </h3>
                    <p className="text-sm text-[#464555] max-w-md mx-auto">
                      კომპანია <strong>„{formData.companyName}“</strong>-ის განაცხადი წარმატებით დაფიქსირდა.
                      ჩვენი მენეჯერი დაგიკავშირდებათ 24 საათში ({formData.email}).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setFormData((prev) => ({
                          ...prev,
                          companyName: '',
                          phone: '',
                          message: '',
                        }));
                      }}
                      className="px-6 py-2.5 rounded-full bg-[#F4F4F6] text-[#6D28D9] font-bold text-xs hover:bg-[#E4E4E9] transition-colors cursor-pointer"
                    >
                      ახალი განაცხადის გაგზავნა
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePage('courses');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-6 py-2.5 rounded-full bg-[#6D28D9] text-white font-bold text-xs hover:bg-[#7C3AED] transition-colors cursor-pointer"
                    >
                      კურსების ნახვა
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#0B0719]">
                      თანამშრომლობის ფორმატი
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        'დასაქმების პარტნიორობა',
                        'კორპორატიული აკადემია',
                        'აკადემიური / ტექ ალიანსი',
                      ].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, partnershipType: opt }))}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            formData.partnershipType === opt
                              ? 'bg-[#6D28D9] text-white border-[#6D28D9] shadow-sm'
                              : 'bg-[#FAFAFB] text-[#464555] border-[#E2E8F0] hover:border-[#7C3AED]/50'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0B0719]">
                        კომპანია / უნივერსიტეტი *
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={formData.companyName}
                          onChange={(e) => setFormData((p) => ({ ...p, companyName: e.target.value }))}
                          placeholder="მაგ: TBC Bank, BTU, EPAM..."
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#7C3AED] bg-[#FAFAFB] focus:bg-white text-sm text-[#0B0719] outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0B0719]">
                        საკონტაქტო პირი *
                      </label>
                      <div className="relative">
                        <Users className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={formData.contactPerson}
                          onChange={(e) => setFormData((p) => ({ ...p, contactPerson: e.target.value }))}
                          placeholder="სახელი და გვარი"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#7C3AED] bg-[#FAFAFB] focus:bg-white text-sm text-[#0B0719] outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0B0719]">
                        სამუშაო ელ-ფოსტა *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                          placeholder="name@company.ge"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#7C3AED] bg-[#FAFAFB] focus:bg-white text-sm text-[#0B0719] outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0B0719]">
                        ტელეფონის ნომერი *
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          value={formData.phone}
                          onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="+995 5XX XX XX XX"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#7C3AED] bg-[#FAFAFB] focus:bg-white text-sm text-[#0B0719] outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#0B0719]">
                      თანამშრომლობის დეტალები / მიზანი (არასავალდებულო)
                    </label>
                    <textarea
                      rows={3}
                      value={formData.message}
                      onChange={(e) => setFormData((p) => ({ ...p, message: e.target.value }))}
                      placeholder="მაგ: გვაინტერესებს .NET და React კურსდამთავრებულთა სტაჟირება ან 30 თანამშრომლის გადამზადება..."
                      className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#7C3AED] bg-[#FAFAFB] focus:bg-white text-sm text-[#0B0719] outline-none transition-all resize-none"
                    />
                  </div>

                  {formError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 px-6 rounded-2xl bg-[#6D28D9] hover:bg-[#7C3AED] text-white font-bold text-sm shadow-lg shadow-indigo-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>იგზავნება...</span>
                      </>
                    ) : (
                      <>
                        <span>პარტნიორობის განაცხადის გაგზავნა</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
