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
  GraduationCap,
  Handshake,
  Layers,
  Loader2,
  Mail,
  Phone,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { api } from '../services/api';

const PARTNER_CATEGORIES = [
  { id: 'all', label: 'ყველა პარტნიორი' },
  { id: 'fintech', label: 'ფინტექი და ბანკინგი' },
  { id: 'tech', label: 'ტექნოლოგიები & IT' },
  { id: 'telecom', label: 'ტელეკომი & ბიზნესი' },
  { id: 'academic', label: 'უნივერსიტეტები & კამპუსი' },
];

const PARTNERS_DATA = [
  {
    id: 'bog',
    name: 'საქართველოს ბანკი',
    englishName: 'Bank of Georgia',
    monogram: 'BOG',
    category: 'fintech',
    categoryLabel: 'ფინტექი და ბანკინგი',
    tier: 'სტრატეგიული პარტნიორი',
    since: '2023',
    accentFrom: '#FF6B00',
    accentTo: '#FF9E2C',
    badgeBg: 'bg-orange-50 text-orange-700 border-orange-200',
    summary:
      'ერთობლივი Data Science და FinTech პროფესიული ტრეკები, სტიპენდიების პროგრამა და ტოპ კურსდამთავრებულთა სწრაფი დასაქმება.',
    metrics: ['140+ დასაქმებული სტუდენტი', 'კორპორატიული აკადემია', 'Data & AI ტრეკი'],
    jointPrograms: ['Python & Data Engineering', 'FinTech პროდუქტების მართვა', 'კიბერუსაფრთხოება'],
    quote:
      'TOTC-ის კურსდამთავრებულები რეალური პორტფოლიოთი და პრაქტიკული გამოცდილებით გამოირჩევიან, რაც გუნდში ინტეგრაციას მნიშვნელოვნად აჩქარებს.',
    quoteAuthor: 'ტალანტების მოზიდვის და განვითარების დეპარტამენტი',
  },
  {
    id: 'tbc',
    name: 'TBC ბანკი',
    englishName: 'TBC Tech & Academy',
    monogram: 'TBC',
    category: 'fintech',
    categoryLabel: 'ფინტექი და ბანკინგი',
    tier: 'დასაქმების პარტნიორი',
    since: '2023',
    accentFrom: '#00AEEF',
    accentTo: '#2563EB',
    badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
    summary:
      'სტაჟირებისა და Junior-to-Middle გადამზადების პროგრამები .NET, React და პროდუქტული დიზაინის მიმართულებით.',
    metrics: ['180+ კურსდამთავრებული', 'Agile & UI/UX მენტორობა', 'B2B ლიცენზიები'],
    jointPrograms: ['C# & .NET Web API არქიტექტურა', 'Product UI/UX სისტემები', 'Cloud Foundations'],
    quote:
      'პრაქტიკული დავალებები და AI მენტორის მხარდაჭერა სტუდენტებს სწავლის პროცესშივე საწარმოო სტანდარტებზე ამზადებს.',
    quoteAuthor: 'TBC ტექნოლოგიური აკადემიის პარტნიორობა',
  },
  {
    id: 'epam',
    name: 'EPAM Systems',
    englishName: 'Global Engineering Partner',
    monogram: 'EPAM',
    category: 'tech',
    categoryLabel: 'ტექნოლოგიები & IT',
    tier: 'ტექნოლოგიური ალიანსი',
    since: '2024',
    accentFrom: '#1E293B',
    accentTo: '#4F46E5',
    badgeBg: 'bg-indigo-50 text-[#3525CD] border-indigo-200',
    summary:
      'საერთაშორისო ინჟინერიის სტანდარტებით შედგენილი სილაბუსები, კოდის რევიუ სესიები და გლობალურ პროექტებში სტაჟირება.',
    metrics: ['საერთაშორისო სტანდარტი', 'Senior Tech მენტორები', 'Capstone პროექტები'],
    jointPrograms: ['Full-Stack TypeScript & React', 'Cloud & DevOps ინჟინერია', 'QA ავტომატიზაცია'],
    quote:
      'TOTC-თან თანამშრომლობით ვაძლიერებთ ადგილობრივ საინჟინრო ეკოსისტემას და ვამზადებთ გლობალური ბაზრისთვის მზა დეველოპერებს.',
    quoteAuthor: 'EPAM Georgia Engineering Hub',
  },
  {
    id: 'silknet',
    name: 'სილქნეტი',
    englishName: 'Silknet Enterprise',
    monogram: 'SLK',
    category: 'telecom',
    categoryLabel: 'ტელეკომი & ბიზნესი',
    tier: 'კორპორატიული პარტნიორი',
    since: '2024',
    accentFrom: '#0D9488',
    accentTo: '#00C896',
    badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    summary:
      'თანამშრომელთა ციფრული ტრანსფორმაცია, ქსელური უსაფრთხოების და მონაცემთა ანალიტიკის უწყვეტი გადამზადება B2B პანელით.',
    metrics: ['450+ გადამზადებული თანამშრომელი', 'HR ანალიტიკა', 'ციფრული უნარები'],
    jointPrograms: ['SQL & BI ანალიტიკა', 'ქსელებისა და ინფრასტრუქტურის დაცვა', 'ლიდერობა ტექ-გუნდებში'],
    quote:
      'ერთიანი კორპორატიული პანელი საშუალებას გვაძლევს რეალურ დროში ვმართოთ გუნდების პროგრესი და სერტიფიცირება.',
    quoteAuthor: 'კორპორატიული განვითარების მიმართულება',
  },
  {
    id: 'tegeta',
    name: 'თეგეტა ჰოლდინგი',
    englishName: 'Tegeta Motors Group',
    monogram: 'TGT',
    category: 'telecom',
    categoryLabel: 'ტელეკომი & ბიზნესი',
    tier: 'კორპორატიული პარტნიორი',
    since: '2024',
    accentFrom: '#1D4ED8',
    accentTo: '#38BDF8',
    badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
    summary:
      'მენეჯმენტის, ERP სისტემებისა და B2B გაყიდვების გაძლიერებული კურსები ჰოლდინგის შვილობილი კომპანიებისთვის.',
    metrics: ['300+ აქტიური ლიცენზია', 'ERP & ბიზნეს ანალიტიკა', 'სერთიფიცირებული გუნდი'],
    jointPrograms: ['ბიზნეს პროცესების ოპტიმიზაცია', 'მონაცემებზე დაფუძნებული მენეჯმენტი', 'ციფრული მარკეტინგი'],
    quote:
      'თანამშრომლების გადამზადების სისწრაფე და პრაქტიკული ქეისები უშუალოდ აისახა ოპერაციულ ეფექტიანობაზე.',
    quoteAuthor: 'Tegeta Academy & HR Team',
  },
  {
    id: 'btu',
    name: 'BTU უნივერსიტეტი',
    englishName: 'Business & Technology University',
    monogram: 'BTU',
    category: 'academic',
    categoryLabel: 'უნივერსიტეტები & კამპუსი',
    tier: 'აკადემიური პარტნიორი',
    since: '2023',
    accentFrom: '#6D28D9',
    accentTo: '#EC4899',
    badgeBg: 'bg-purple-50 text-purple-700 border-purple-200',
    summary:
      'ერთობლივი სტუდენტური ჰაკათონები, ლექტორთა გამოცდილების გაზიარება და კარიერული ბუტკემპები ტექნოლოგიური ფაკულტეტისთვის.',
    metrics: ['1,200+ ჩართული სტუდენტი', 'ერთობლივი ჰაკათონები', 'კარიერული დღეები'],
    jointPrograms: ['AI & მანქანური სწავლება', 'სტარტაპ პროდუქტის შექმნა', 'პროფესიული პორტფოლიო'],
    quote:
      'ინდუსტრიაზე მორგებული პრაქტიკული მოდულები სტუდენტებს უნივერსიტეტიდანვე აძლევს რეალურ კარიერულ უპირატესობას.',
    quoteAuthor: 'აკადემიური პარტნიორობის ოფისი',
  },
  {
    id: 'kiu',
    name: 'KIU კამპუსი',
    englishName: 'Kutaisi International University',
    monogram: 'KIU',
    category: 'academic',
    categoryLabel: 'უნივერსიტეტები & კამპუსი',
    tier: 'აკადემიური პარტნიორი',
    since: '2025',
    accentFrom: '#0F172A',
    accentTo: '#0EA5E9',
    badgeBg: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    summary:
      'კვლევითი ვორქშოფები, ალგორითმული აზროვნების გაძლიერება და სტუდენტური ინოვაციების საგრანტო მხარდაჭერა.',
    metrics: ['სტემ ჰაკათონები', 'ალგორითმების ლაბი', 'საერთაშორისო მენტორები'],
    jointPrograms: ['მათემატიკა AI-სთვის', 'სისტემური არქიტექტურა', 'Data Visualization'],
    quote:
      'ძლიერი თეორიული ბაზის და TOTC-ის ინდუსტრიული პრაქტიკის სინთეზი საუკეთესო შედეგებს იძლევა.',
    quoteAuthor: 'კომპიუტერული მეცნიერებების მიმართულება',
  },
  {
    id: 'leavingstone',
    name: 'Leavingstone Tech',
    englishName: 'Creative & Digital Partner',
    monogram: 'LVS',
    category: 'tech',
    categoryLabel: 'ტექნოლოგიები & IT',
    tier: 'ინდუსტრიული პარტნიორი',
    since: '2024',
    accentFrom: '#E11D48',
    accentTo: '#F97316',
    badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
    summary:
      'ბრიფებზე დაფუძნებული რეალური დავალებები UI/UX დიზაინისა და ციფრული მარკეტინგის სტუდენტებისთვის.',
    metrics: ['რეალური კლიენტ-ბრიფები', 'პორტფოლიო რევიუ', 'კრეატიული მენტორობა'],
    jointPrograms: ['UI/UX დიზაინ სისტემები', 'Performance მარკეტინგი', 'ბრენდის ციფრული სტრატეგია'],
    quote:
      'სტუდენტების მიერ შესრულებული ნამუშევრები რეგულარულად ხვდება ჩვენი სტაჟირების ფინალისტებში.',
    quoteAuthor: 'დიზაინისა და ტექნოლოგიების გუნდი',
  },
  {
    id: 'liberty',
    name: 'ლიბერთი ბანკი',
    englishName: 'Liberty Digital Hub',
    monogram: 'LBT',
    category: 'fintech',
    categoryLabel: 'ფინტექი და ბანკინგი',
    tier: 'კორპორატიული პარტნიორი',
    since: '2025',
    accentFrom: '#047857',
    accentTo: '#34D399',
    badgeBg: 'bg-teal-50 text-teal-800 border-teal-200',
    summary:
      'ციფრული ბანკინგის გუნდების კვალიფიკაციის ამაღლება, QA ინჟინერიისა და Frontend განვითარების ინტენსიური მოდულები.',
    metrics: ['220+ სერტიფიკატი', 'QA & Frontend ტრეკი', 'გუნდური სწავლება'],
    jointPrograms: ['ტესტირების ავტომატიზაცია', 'თანამედროვე JavaScript & React', 'ფინანსური ანალიტიკა'],
    quote:
      'ინდივიდუალურად მორგებული კორპორატიული გეგმები გვეხმარება ტექნიკური გუნდის სწრაფ მასშტაბირებაში.',
    quoteAuthor: 'Liberty Digital Transformation',
  },
];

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
    colorClass: 'from-[#3525CD] to-[#4F46E5]',
    lightBg: 'bg-[#EEF2FF] text-[#3525CD]',
    ctaLabel: 'დასაქმების პარტნიორობა',
  },
  {
    id: 'academy',
    icon: Building2,
    badge: 'B2B Enterprise',
    title: 'კორპორატიული აკადემია',
    description:
      'აღჭურვეთ თქვენი თანამშრომლები TOTC-ის ერთიანი სასწავლო პლატფორმით, ინდივიდუალური ტრეკებითა და HR ანალიტიკით.',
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
    lightBg: 'bg-slate-100 text-[#131B2E]',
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
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [spotlightPartner, setSpotlightPartner] = useState(null);
  const [featuredIndex, setFeaturedIndex] = useState(0);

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

  const filteredPartners = useMemo(() => {
    if (selectedCategory === 'all') return PARTNERS_DATA;
    return PARTNERS_DATA.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  const categoryCounts = useMemo(() => {
    const counts = { all: PARTNERS_DATA.length };
    PARTNERS_DATA.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });
    return counts;
  }, []);

  const heroFeatured = PARTNERS_DATA[featuredIndex % PARTNERS_DATA.length];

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
    <div className="min-h-screen bg-[#FAF8FF] pt-24 pb-24">
      {/* 1. HERO SHOWCASE — Architectural Midnight Navy + Glowing Mesh */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4">
        <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0F172A] via-[#1B1F4B] to-[#0D2137] text-white p-7 sm:p-11 lg:p-14 shadow-[0_24px_70px_-15px_rgba(19,27,46,0.45)] border border-white/10">
          {/* Atmospheric Gradient Blobs */}
          <div className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full bg-[#4F46E5]/30 blur-3xl" />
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
                წამყვანი ბანკები, საერთაშორისო IT კომპანიები, ტელეკომი და უნივერსიტეტები TOTC-თან ერთად
                ზრდიან კვალიფიციურ სპეციალისტებს, აშენებენ კორპორატიულ აკადემიებს და ნერგავენ თანამედროვე სტანდარტებს.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToPartnershipForm('დასაქმების პარტნიორობა')}
                  className="px-7 py-3.5 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#6366F1] hover:from-[#4338CA] hover:to-[#4F46E5] text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-500/30 transition-all inline-flex items-center gap-2 cursor-pointer"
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
                    {PARTNERS_DATA.slice(0, 5).map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFeaturedIndex(idx)}
                        aria-label={item.name}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          featuredIndex % 5 === idx ? 'w-6 bg-[#6CF8BB]' : 'w-2 bg-white/30 hover:bg-white/50'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-black text-base tracking-tight shadow-lg shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${heroFeatured.accentFrom}, ${heroFeatured.accentTo})`,
                    }}
                  >
                    {heroFeatured.monogram}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-white truncate">{heroFeatured.name}</h3>
                    <p className="text-xs text-slate-300">
                      {heroFeatured.categoryLabel} • პარტნიორი {heroFeatured.since}-დან
                    </p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-3">
                  „{heroFeatured.quote}“
                </p>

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

                <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 truncate max-w-[210px]">
                    {heroFeatured.quoteAuthor}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSpotlightPartner(heroFeatured)}
                    className="text-xs font-bold text-[#6CF8BB] hover:text-white transition-colors inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>დეტალურად</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE PARTNER DIRECTORY */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[#3525CD]">
              <Globe2 className="w-3.5 h-3.5" />
              <span>პარტნიორი ორგანიზაციები</span>
            </span>
            <h2 className="font-poppins font-black text-2xl sm:text-3xl text-[#131B2E]">
              კომპანიები და უნივერსიტეტები, რომლებიც გვენდობიან
            </h2>
            <p className="text-sm text-[#464555] max-w-2xl">
              დააჭირეთ ნებისმიერ პარტნიორს ერთობლივი პროგრამების, დასაქმების შედეგებისა და თანამშრომლობის დეტალების სანახავად.
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-2xl border border-[#E2E8F0] shadow-xs">
            {PARTNER_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#3525CD] text-white shadow-sm'
                      : 'text-[#464555] hover:text-[#131B2E] hover:bg-[#F2F3FF]'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-[#EAEDFF] text-[#3525CD]'
                    }`}
                  >
                    {categoryCounts[cat.id] || 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Partner Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPartners.map((partner) => (
            <button
              key={partner.id}
              type="button"
              onClick={() => setSpotlightPartner(partner)}
              className="group text-left bg-white rounded-[26px] p-6 border border-[#E2E8F0] hover:border-[#4F46E5]/50 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between gap-5 cursor-pointer relative overflow-hidden"
            >
              {/* Top subtle gradient stripe */}
              <div
                className="absolute top-0 left-0 right-0 h-1 opacity-85 group-hover:opacity-100 transition-opacity"
                style={{
                  background: `linear-gradient(90deg, ${partner.accentFrom}, ${partner.accentTo})`,
                }}
              />

              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-black text-xs tracking-wider shadow-md shrink-0 group-hover:scale-105 transition-transform"
                      style={{
                        background: `linear-gradient(135deg, ${partner.accentFrom}, ${partner.accentTo})`,
                      }}
                    >
                      {partner.monogram}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-poppins font-extrabold text-base sm:text-lg text-[#131B2E] group-hover:text-[#3525CD] transition-colors truncate">
                        {partner.name}
                      </h3>
                      <p className="text-[11px] font-medium text-[#777587] truncate">
                        {partner.englishName}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full border text-[10px] font-extrabold whitespace-nowrap shrink-0 ${partner.badgeBg}`}
                  >
                    {partner.tier}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-[#464555] leading-relaxed">
                  {partner.summary}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {partner.metrics.map((metric) => (
                    <span
                      key={metric}
                      className="px-2.5 py-1 rounded-lg bg-[#FAF8FF] border border-[#E2E8F0] text-[11px] font-semibold text-[#131B2E]"
                    >
                      {metric}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#F1F5F9] flex items-center justify-between text-xs">
                <span className="font-semibold text-[#777587]">
                  {partner.categoryLabel} • {partner.since}-დან
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-[#3525CD] group-hover:translate-x-0.5 transition-transform">
                  <span>პროფილზე ნახვა</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. PARTNERSHIP MODELS (Bento Cards) */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-20">
        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2FF] text-[#3525CD] text-[11px] font-extrabold uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" />
            <span>თანამშრომლობის ფორმატები</span>
          </span>
          <h2 className="font-poppins font-black text-2xl sm:text-3xl text-[#131B2E]">
            აირჩიეთ თქვენს ორგანიზაციაზე მორგებული მოდელი
          </h2>
          <p className="text-sm text-[#464555]">
            იქნება ეს ტოპ დეველოპერების აყვანა, გუნდის გადამზადება თუ ერთობლივი აკადემიური პროგრამა — TOTC გთავაზობთ მოქნილ არქიტექტურას.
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
                    <span className="px-3 py-1 rounded-full bg-[#FAF8FF] border border-[#E2E8F0] text-[10px] font-extrabold uppercase tracking-wider text-[#464555]">
                      {model.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-poppins font-extrabold text-xl text-[#131B2E]">
                      {model.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#464555] mt-2 leading-relaxed">
                      {model.description}
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-2">
                    {model.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#131B2E]">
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
              <h2 className="font-poppins font-black text-2xl sm:text-3xl text-[#131B2E] mt-1">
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
                className="rounded-2xl bg-[#FAF8FF] border border-[#E2E8F0] p-5 space-y-3 hover:border-[#4F46E5]/40 transition-colors"
              >
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#3525CD] text-white text-xs font-black">
                  {item.step}
                </span>
                <h3 className="font-bold text-sm sm:text-base text-[#131B2E] leading-snug">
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
        <div className="rounded-[32px] bg-gradient-to-br from-[#EEF2FF] via-white to-[#ECFDF5] border border-[#C7D2FE]/70 p-6 sm:p-10 lg:p-12 shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Pitch */}
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#C7D2FE] text-[#3525CD] text-xs font-bold">
                <Handshake className="w-4 h-4" />
                <span>გახდი TOTC-ის პარტნიორი</span>
              </div>

              <h2 className="font-poppins font-black text-2xl sm:text-4xl text-[#131B2E] leading-tight">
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
                      <div className="w-8 h-8 rounded-xl bg-white border border-[#E2E8F0] text-[#3525CD] flex items-center justify-center shrink-0 shadow-2xs">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs sm:text-sm font-medium text-[#131B2E] pt-1">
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
                    <h3 className="text-xl sm:text-2xl font-black text-[#131B2E]">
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
                      className="px-6 py-2.5 rounded-full bg-[#F2F3FF] text-[#3525CD] font-bold text-xs hover:bg-[#E2E7FF] transition-colors cursor-pointer"
                    >
                      ახალი განაცხადის გაგზავნა
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePage('courses');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-6 py-2.5 rounded-full bg-[#3525CD] text-white font-bold text-xs hover:bg-[#4F46E5] transition-colors cursor-pointer"
                    >
                      კურსების ნახვა
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#131B2E]">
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
                              ? 'bg-[#3525CD] text-white border-[#3525CD] shadow-sm'
                              : 'bg-[#FAF8FF] text-[#464555] border-[#E2E8F0] hover:border-[#4F46E5]/50'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#131B2E]">
                        კომპანია / უნივერსიტეტი *
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={formData.companyName}
                          onChange={(e) => setFormData((p) => ({ ...p, companyName: e.target.value }))}
                          placeholder="მაგ: TBC Bank, BTU, EPAM..."
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#4F46E5] bg-[#FAF8FF] focus:bg-white text-sm text-[#131B2E] outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#131B2E]">
                        საკონტაქტო პირი *
                      </label>
                      <div className="relative">
                        <Users className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={formData.contactPerson}
                          onChange={(e) => setFormData((p) => ({ ...p, contactPerson: e.target.value }))}
                          placeholder="სახელი და გვარი"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#4F46E5] bg-[#FAF8FF] focus:bg-white text-sm text-[#131B2E] outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#131B2E]">
                        სამუშაო ელ-ფოსტა *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                          placeholder="name@company.ge"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#4F46E5] bg-[#FAF8FF] focus:bg-white text-sm text-[#131B2E] outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#131B2E]">
                        ტელეფონის ნომერი *
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          value={formData.phone}
                          onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="+995 5XX XX XX XX"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#4F46E5] bg-[#FAF8FF] focus:bg-white text-sm text-[#131B2E] outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#131B2E]">
                      თანამშრომლობის დეტალები / მიზანი (არასავალდებულო)
                    </label>
                    <textarea
                      rows={3}
                      value={formData.message}
                      onChange={(e) => setFormData((p) => ({ ...p, message: e.target.value }))}
                      placeholder="მაგ: გვაინტერესებს .NET და React კურსდამთავრებულთა სტაჟირება ან 30 თანამშრომლის გადამზადება..."
                      className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#4F46E5] bg-[#FAF8FF] focus:bg-white text-sm text-[#131B2E] outline-none transition-all resize-none"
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
                    className="w-full py-3.5 px-6 rounded-2xl bg-[#3525CD] hover:bg-[#4F46E5] text-white font-bold text-sm shadow-lg shadow-indigo-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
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

      {/* 6. PARTNER SPOTLIGHT DETAIL MODAL */}
      {spotlightPartner && (
        <div
          className="fixed inset-0 z-[90] bg-[#131B2E]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSpotlightPartner(null)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-[28px] border border-[#E2E8F0] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="p-6 text-white relative"
              style={{
                background: `linear-gradient(135deg, ${spotlightPartner.accentFrom}, ${spotlightPartner.accentTo})`,
              }}
            >
              <button
                type="button"
                onClick={() => setSpotlightPartner(null)}
                aria-label="დახურვა"
                className="absolute top-4 right-4 p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-4 pr-10">
                <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md border border-white/25 flex items-center justify-center font-black text-base tracking-wider shrink-0">
                  {spotlightPartner.monogram}
                </div>
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold uppercase tracking-wider mb-1">
                    {spotlightPartner.tier}
                  </span>
                  <h3 className="text-xl font-black">{spotlightPartner.name}</h3>
                  <p className="text-xs text-white/85">
                    {spotlightPartner.categoryLabel} • პარტნიორი {spotlightPartner.since}-დან
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-sm text-[#464555] leading-relaxed">
                {spotlightPartner.summary}
              </p>

              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#131B2E] flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#3525CD]" />
                  <span>ერთობლივი პროგრამები და მიმართულებები</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {spotlightPartner.jointPrograms.map((prog) => (
                    <span
                      key={prog}
                      className="px-3 py-1.5 rounded-xl bg-[#EEF2FF] text-[#3525CD] text-xs font-bold"
                    >
                      {prog}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF8FF] border border-[#E2E8F0] p-4 space-y-1.5">
                <p className="text-xs sm:text-sm italic text-[#131B2E] leading-relaxed">
                  „{spotlightPartner.quote}“
                </p>
                <p className="text-[11px] font-bold text-[#777587]">
                  — {spotlightPartner.quoteAuthor}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSpotlightPartner(null);
                    setActivePage('courses');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-5 py-2.5 rounded-full bg-[#F2F3FF] text-[#3525CD] hover:bg-[#E2E7FF] font-bold text-xs transition-colors cursor-pointer"
                >
                  შესაბამისი კურსების ნახვა
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpotlightPartner(null);
                    scrollToPartnershipForm('დასაქმების პარტნიორობა');
                  }}
                  className="px-5 py-2.5 rounded-full bg-[#3525CD] text-white hover:bg-[#4F46E5] font-bold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>მსგავსი პარტნიორობა</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
