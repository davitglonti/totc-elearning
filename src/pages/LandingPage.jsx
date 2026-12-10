import React, { useState, useEffect, useRef } from 'react';
import {
  Search, ArrowRight, GraduationCap, Briefcase, ShieldCheck, Star,
  Play, Award, Users, Headphones, CheckCircle, Calendar, Download,
  Check, X, ChevronDown, ChevronLeft, ChevronRight, BookOpen, Sparkles, LayoutDashboard,
  Rocket, Shuffle, TrendingUp, Compass
} from 'lucide-react';
import { api, resolveBackendUrl } from '../services/api';
import { useSettings, defaultMembershipContent, defaultHomeContent, getProPlanPricing } from '../context/SettingsContext';
import {
  LandingCategoriesSection,
  LandingMentorsSection,
  LandingFaqSection,
} from '../components/landing/LandingShowcaseSections';
import { LandingAiStudioSection } from '../components/landing/LandingAiStudioSection';

export default function LandingPage({
  currentUser,
  openAuthModal,
  openVideoModal,
  openAssessmentModal,
  setActivePage,
}) {
  const effectiveUser = currentUser || api.auth.getCurrentUser();
  const isLoggedIn = Boolean(effectiveUser);
  const userRole = effectiveUser?.role || 'Guest';
  const isInstructor = userRole === 'Instructor';
  const isAdmin = userRole === 'Admin';
  const hasPro = Boolean(effectiveUser?.isSubscribed);
  const hasB2B = Boolean(effectiveUser?.hasActiveOrganizationAccess);
  const isPremiumStudent = isLoggedIn && userRole === 'Student' && (hasPro || hasB2B);
  const showSalesSections = !isPremiumStudent && !isInstructor && !isAdmin;
  const showPricingSection = !isPremiumStudent && !isInstructor && !isAdmin;
  const { settings } = useSettings();
  const proPricing = getProPlanPricing(settings);
  const membershipContent = settings?.membershipContent || defaultMembershipContent;
  const cmsPlans = (membershipContent.plans && membershipContent.plans.length > 0
    ? membershipContent.plans
    : defaultMembershipContent.plans
  ).filter((p) => p.isEnabled !== false);

  const [activeCategory, setActiveCategory] = useState('ყველა');
  const [billingCycle, setBillingCycle] = useState('annual'); // 'monthly' | 'annual'
  const [emailInput, setEmailInput] = useState('');
  const [liveCourses, setLiveCourses] = useState([]);
  const [liveCategories, setLiveCategories] = useState([]);
  const [featuredMentors, setFeaturedMentors] = useState([]);
  const [myCourses, setMyCourses] = useState([]);
  const [selectedIntentKey, setSelectedIntentKey] = useState(null);
  const pricingSliderRef = useRef(null);
  const testimonialsSliderRef = useRef(null);
  const intentPanelRef = useRef(null);
  const [activeTestimonialIdx, setActiveTestimonialIdx] = useState(0);

  const testimonialItems = (
    Array.isArray(settings?.homeContent?.testimonials?.items) &&
    settings.homeContent.testimonials.items.length > 0
      ? settings.homeContent.testimonials.items
      : defaultHomeContent.testimonials.items
  ).slice(0, 10);

  const scrollTestimonials = (direction) => {
    const slider = testimonialsSliderRef.current;
    if (!slider) return;
    const firstCard = slider.firstElementChild;
    const step = firstCard ? firstCard.getBoundingClientRect().width + 20 : slider.clientWidth * 0.85;
    if (direction === 'prev' && slider.scrollLeft <= 10) {
      slider.scrollTo({ left: slider.scrollWidth, behavior: 'smooth' });
    } else if (direction === 'next' && slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 10) {
      slider.scrollTo({ left: 0, behavior: 'smooth' });
    } else {
      slider.scrollBy({ left: direction === 'next' ? step : -step, behavior: 'smooth' });
    }
  };

  const scrollToTestimonialIndex = (idx) => {
    const slider = testimonialsSliderRef.current;
    if (!slider) return;
    const card = slider.children[idx];
    if (card) {
      slider.scrollTo({ left: card.offsetLeft, behavior: 'smooth' });
      setActiveTestimonialIdx(idx);
    }
  };

  useEffect(() => {
    if (!showPricingSection) return;
    const slider = pricingSliderRef.current;
    if (!slider || typeof window === 'undefined' || window.innerWidth >= 1024) return;

    const proIndex = cmsPlans.findIndex(
      (p) => p.isPopular || String(p.planId || p.id || '').toLowerCase().includes('pro')
    );
    const targetIdx = proIndex >= 0 ? proIndex : Math.min(1, cmsPlans.length - 1);
    const targetCard = slider.children[targetIdx];
    if (targetCard) {
      const left = Math.max(0, targetCard.offsetLeft - (slider.clientWidth - targetCard.clientWidth) / 2);
      slider.scrollTo({ left, behavior: 'auto' });
    }
  }, [showPricingSection, cmsPlans.length]);

  const modernThumbnails = [
    'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80',
  ];

  const getCleanThumb = (url, idx) => {
    if (!url || url.includes('explore_row_')) return modernThumbnails[idx % modernThumbnails.length];
    return resolveBackendUrl(url);
  };

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.courses.getAll({ pageSize: 24 }).catch(() => null),
      api.categories.getAll().catch(() => []),
    ]).then(async ([coursesRes, categoriesRes]) => {
      if (!mounted) return;
      if (Array.isArray(categoriesRes) && categoriesRes.length > 0) {
        setLiveCategories(categoriesRes);
      }

      const rawList = Array.isArray(coursesRes) ? coursesRes : coursesRes?.items;
      const published = Array.isArray(rawList)
        ? rawList.filter((c) => c.isPublished !== false)
        : [];
      if (published.length > 0) {
        setLiveCourses(published.slice(0, 24));

        // Aggregate unique instructors from published courses and enrich with public profile metadata
        const map = new Map();
        for (const c of published) {
          const key = c.instructorId || c.instructorName;
          if (!key) continue;
          const prev = map.get(key) || {
            id: c.instructorId || c.instructorName,
            fullName: c.instructorName || 'ინსტრუქტორი',
            avatarUrl: c.instructorAvatar || null,
            specialty: c.categoryName || 'პრაქტიკული განათლება',
            coursesCount: 0,
            studentsCount: 0,
            ratingSum: 0,
            ratingItems: 0,
          };
          prev.coursesCount += 1;
          prev.studentsCount += Number(c.studentsCount || 0);
          prev.ratingSum += Number(c.averageRating || 5);
          prev.ratingItems += 1;
          if (!prev.avatarUrl && c.instructorAvatar) prev.avatarUrl = c.instructorAvatar;
          map.set(key, prev);
        }

        const baseMentors = Array.from(map.values())
          .sort((a, b) => b.studentsCount - a.studentsCount || b.coursesCount - a.coursesCount)
          .slice(0, 4)
          .map((m) => ({
            ...m,
            averageRating: m.ratingItems > 0 ? m.ratingSum / m.ratingItems : 5,
          }));

        setFeaturedMentors(baseMentors);

        // Best-effort enrich headline & total metrics from public instructor profile endpoint
        const enriched = await Promise.all(
          baseMentors.map(async (m) => {
            try {
              const prof = await api.users.getInstructorProfile(m.id || m.fullName);
              if (prof && prof.fullName) {
                return {
                  id: prof.id || m.id,
                  fullName: prof.fullName,
                  headline: prof.headline || m.specialty,
                  avatarUrl: prof.avatarUrl || m.avatarUrl,
                  coursesCount: prof.coursesCount ?? m.coursesCount,
                  studentsCount: prof.studentsCount ?? m.studentsCount,
                  averageRating: prof.averageRating || m.averageRating,
                  specialty: m.specialty,
                };
              }
            } catch {
              // ignore profile enrichment errors
            }
            return m;
          })
        );
        if (mounted) {
          setFeaturedMentors(enriched);
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn || userRole !== 'Student') {
      setMyCourses([]);
      return;
    }
    let mounted = true;
    api.enrollments
      .getMyCourses()
      .then((list) => {
        if (mounted && Array.isArray(list)) {
          setMyCourses(list);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isLoggedIn, userRole]);

  const continueCourse =
    myCourses.find((c) => !c.isCompleted && (c.progressPercentage || 0) < 100) ||
    myCourses[0] ||
    null;

  const handleOpenCourses = (searchQuery = '') => {
    const clean = typeof searchQuery === 'string' ? searchQuery.trim() : '';
    try {
      sessionStorage.removeItem('totc_courses_initial_filter');
      if (clean) sessionStorage.setItem('totc_courses_initial_search', clean);
      else sessionStorage.removeItem('totc_courses_initial_search');
    } catch {}
    window.dispatchEvent(new CustomEvent('totc-courses-search', { detail: { search: clean } }));
    setActivePage('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleIntentGoal = (preset) => {
    try {
      sessionStorage.removeItem('totc_courses_initial_search');
      sessionStorage.setItem('totc_courses_initial_filter', JSON.stringify(preset || {}));
    } catch {}
    setActivePage('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const intentGoals = [
    {
      key: 'career-start',
      label: 'კარიერის დაწყება',
      icon: Rocket,
      badge: 'დამწყებთათვის • ნულიდან',
      title: 'პირველი ნაბიჯები ახალ პროფესიაში',
      description: 'ნულიდან აგებული პრაქტიკული კურსები, მენტორის უკუკავშირი და სერტიფიკატი პირველი სამსახურისთვის.',
      ctaLabel: 'ყველა დამწყები კურსი',
      secondaryLabel: 'პროფესიული ბილიკები',
      secondaryScrollTo: 'learning-paths',
      preset: { level: 'Beginner' },
    },
    {
      key: 'career-switch',
      label: 'პროფესიის შეცვლა',
      icon: Shuffle,
      badge: 'ბესტსელერები • პორტფოლიო',
      title: 'სრული გარდაქმნა და დასაქმებისთვის მომზადება',
      description: 'ყველაზე მოთხოვნადი პროგრამები რეალური პროექტებით, რათა სწრაფად გადახვიდე ახალ სფეროში.',
      ctaLabel: 'ყველა ბესტსელერის ნახვა',
      secondaryLabel: 'პროფესიული ბილიკები',
      secondaryScrollTo: 'learning-paths',
      preset: { popularOnly: true },
    },
    {
      key: 'upskill',
      label: 'კვალიფიკაციის ამაღლება',
      icon: TrendingUp,
      badge: 'Intermediate & Pro',
      title: 'გააღრმავე პრაქტიკული ცოდნა და უნარები',
      description: 'საშუალო და მაღალი დონის კურსები თანამედროვე არქიტექტურაში, ანალიტიკასა და მენეჯმენტში.',
      ctaLabel: 'კვალიფიკაციის კურსები',
      secondaryLabel: showPricingSection ? 'UnarAi Pro გამოწერა' : 'კურსების კატალოგი',
      secondaryPage: showPricingSection ? 'membership' : 'courses',
      preset: { level: 'Intermediate' },
    },
    {
      key: 'discover',
      label: 'ახალი თემების აღმოჩენა',
      icon: Compass,
      badge: 'ტრენდული • ყველა სფერო',
      title: 'აღმოაჩინე ახალი მიმართულებები და ტექნოლოგიები',
      description: 'შეარჩიე საინტერესო კურსი AI-ის, დიზაინის, მარკეტინგისა და ბიზნესის მიმართულებით.',
      ctaLabel: 'სრული კატალოგის გახსნა',
      secondaryLabel: 'პოპულარული კურსები',
      secondaryScrollTo: 'courses',
      preset: {},
    },
  ];

  const getRecommendedCoursesForIntent = (goalKey) => {
    const pool = liveCourses.length > 0 ? liveCourses : fallbackCourses;
    const scoreOf = (c) => (Number(c.studentsCount || 0) * 2) + (Number(c.averageRating || 4.8) * 10);

    if (goalKey === 'career-start') {
      const matched = pool.filter((c) => {
        const lvl = String(c.level || '').toLowerCase();
        return lvl.includes('beginner') || lvl.includes('დამწყები') || lvl.includes('ყველა') || Number(c.price || 0) === 0;
      });
      const rest = pool.filter((c) => !matched.includes(c));
      return [...matched, ...rest].slice(0, 3);
    }

    if (goalKey === 'career-switch') {
      return [...pool]
        .sort((a, b) => scoreOf(b) - scoreOf(a))
        .slice(0, 3);
    }

    if (goalKey === 'upskill') {
      const matched = pool.filter((c) => {
        const lvl = String(c.level || '').toLowerCase();
        return lvl.includes('intermediate') || lvl.includes('advanced') || lvl.includes('საშუალო') || lvl.includes('პრაქტიკული');
      });
      const rest = pool.filter((c) => !matched.includes(c));
      return [...matched, ...rest].slice(0, 3);
    }

    // 'discover' — prefer distinct categories so the user sees breadth
    const picked = [];
    const seenCategories = new Set();
    for (const c of pool) {
      const cat = String(c.categoryName || c.category || '').toLowerCase();
      if (!seenCategories.has(cat)) {
        seenCategories.add(cat);
        picked.push(c);
      }
      if (picked.length === 3) break;
    }
    if (picked.length < 3) {
      for (const c of pool) {
        if (!picked.includes(c)) picked.push(c);
        if (picked.length === 3) break;
      }
    }
    return picked;
  };

  const activeIntentGoal = intentGoals.find((g) => g.key === selectedIntentKey) || null;
  const intentCourses = activeIntentGoal ? getRecommendedCoursesForIntent(activeIntentGoal.key) : [];

  const handleToggleIntentGoal = (goalKey) => {
    setSelectedIntentKey((prev) => {
      const next = prev === goalKey ? null : goalKey;
      if (next) {
        requestAnimationFrame(() => {
          intentPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      return next;
    });
  };

  const handleOpenCourse = (course) => {
    if (course?.id) {
      setActivePage('course-detail', course);
    } else {
      setActivePage('courses');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const fallbackCourses = [
    {
      id: null,
      title: 'პროდუქტის UI/UX დიზაინი და დიზაინ სისტემები',
      description: 'შეისწავლეთ მომხმარებლის კვლევა, Wireframing, Figma-ს კომპონენტები, Auto-layout და შექმენით 3 რეალური პროექტი.',
      categoryName: 'დიზაინი',
      badge: 'ბესტსელერი',
      tag: 'Figma & Design Systems',
      level: 'დამწყები → PRO',
      duration: '42 საათი (24 ლექცია)',
      rating: '4.9 (1.4k)',
      instructorName: 'გიორგი ივანიძე',
      instructorRole: 'Lead Product Designer @ Silknet',
      price: 189,
      thumbnailUrl: 'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: null,
      title: 'Full-Stack დეველოპმენტი: React, Next.js & Node.js',
      description: 'სრულყოფილი ვებ აპლიკაციების აწყობა, API არქიტექტურა, PostgreSQL მონაცემთა ბაზები და AWS Cloud Deployment.',
      categoryName: 'ტექნოლოგიები',
      badge: 'ახალი კურსი',
      tag: 'Full-Stack',
      level: 'საშუალო დონე',
      duration: '56 საათი (32 ლექცია)',
      rating: '4.95 (890)',
      instructorName: 'დავით მაისურაძე',
      instructorRole: 'Senior Tech Lead @ EPAM',
      price: 249,
      thumbnailUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: null,
      title: 'Python მონაცემთა ანალიზისთვის და AI ინტეგრაცია',
      description: 'Pandas, NumPy, მონაცემთა ვიზუალიზაცია Tableau-ში და LLM API-ების გამოყენება ბიზნეს ამოცანებში.',
      categoryName: 'ტექნოლოგიები',
      badge: 'B2B რეკომენდებული',
      tag: 'AI & Analytics',
      level: 'ყველა დონე',
      duration: '38 საათი (20 ლექცია)',
      rating: '4.88 (620)',
      instructorName: 'თამარ გაჩეჩილაძე',
      instructorRole: 'Data Scientist @ TBC Bank',
      price: 210,
      thumbnailUrl: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: null,
      title: 'IT პროექტების მართვა & Agile / Scrum პრაქტიკა',
      description: 'Jira, Confluence, სპრინტების დაგეგმვა, რისკების მართვა და გუნდური კომუნიკაციის საერთაშორისო სტანდარტები.',
      categoryName: 'ბიზნესი',
      badge: 'Agile / Scrum',
      tag: 'Management',
      level: 'დამწყები → PRO',
      duration: '30 საათი (16 ლექცია)',
      rating: '4.92 (510)',
      instructorName: 'ალექსანდრე ლორთქიფანიძე',
      instructorRole: 'Agile Coach & PMP Certified',
      price: 199,
      thumbnailUrl: 'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: null,
      title: 'ციფრული მარკეტინგის სრული კურსი: Meta, Google Ads & SEO',
      description: 'რეკლამების მართვა, გაყიდვების ძაბრები (Funnels), GA4 ანალიტიკა და კონვერტაციის ოპტიმიზაცია.',
      categoryName: 'მარკეტინგი',
      badge: 'Growth',
      tag: 'Marketing',
      level: 'პრაქტიკული',
      duration: '28 საათი (18 ლექცია)',
      rating: '4.85 (940)',
      instructorName: 'ნათია წიკლაური',
      instructorRole: 'Head of Growth @ Leavingstone',
      price: 179,
      thumbnailUrl: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80',
    },
  ];

  const displayedCourses = (liveCourses.length > 0 ? liveCourses : fallbackCourses).filter((c) => {
    if (activeCategory === 'ყველა') return true;
    const cat = (c.categoryName || c.category || '').toLowerCase();
    return cat.includes(activeCategory.toLowerCase());
  });

  return (
    <div className="w-full pt-20 bg-[#FAFAFB] text-[#0B0719]">
      {/* SECTION 1: HERO SECTION (1-to-1 Stitch) */}
      <section className="relative w-full pt-10 pb-20 lg:pt-16 lg:pb-24 overflow-hidden bg-gradient-to-b from-[#FAFAFB] via-[#F4F4F6] to-[#FAFAFB]">
        <div className="absolute -top-32 -left-20 w-96 h-96 rounded-full bg-[#6D28D9]/5 blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 right-0 w-[500px] h-[500px] rounded-full bg-[#006C49]/5 blur-3xl pointer-events-none" />

        <div className="max-w-[1640px] mx-auto px-6 lg:px-12 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Content Column */}
            <div className="lg:col-span-6 flex flex-col gap-6">
              <button
                type="button"
                onClick={() => scrollToSection('ai-studio')}
                className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-white border border-zinc-200 hover:border-zinc-300 text-[#0B0719] text-[11px] font-semibold tracking-wide shadow-2xs transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#6C2BFF] shrink-0" />
                <span>
                  {isLoggedIn
                    ? hasB2B
                      ? `${effectiveUser.activeOrganizationName || 'B2B'} — კორპორატიული პრემიუმ წვდომა და AI სტუდია`
                      : hasPro
                      ? 'UnarAi Pro წვდომა აქტიურია — კურსები და AI მენტორი შეზღუდვების გარეშე'
                      : isInstructor
                      ? 'ლექტორის რეჟიმი — შექმენით და მართეთ კურსები AI ინსტრუმენტებით'
                      : isAdmin
                      ? 'ადმინისტრატორის რეჟიმი'
                      : `გამარჯობა, ${(effectiveUser.fullName || '').split(' ')[0] || 'სტუდენტო'} — სცადე AI სასწავლო სტუდია`
                    : 'პერსონალური AI მენტორი ყოველ ვიდეო ლექციაზე →'}
                </span>
              </button>

              <h1 className="text-3xl sm:text-5xl font-bold text-[#0B0719] leading-[1.2] tracking-tight">
                დაეუფლე მოთხოვნად{' '}
                <span className="text-[#6D28D9] underline decoration-[#7C3AED] decoration-wavy decoration-2">
                  პროფესიებს
                </span>{' '}
                პრაქტიკოსი მენტორებისგან
              </h1>

              <p className="text-base sm:text-lg text-[#464555] max-w-2xl leading-relaxed">
                ქართულენოვანი ონლაინ აკადემია B2C სტუდენტებისა და B2B კორპორატიული გუნდებისთვის — პრაქტიკული ვიდეო კურსები, ჩაშენებული AI სასწავლო სტუდია და ვერიფიცირებული სერტიფიკატები.
              </p>

              {/* Category Quick Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-[#777587] uppercase tracking-wider mr-1">
                  პოპულარული მიმართულებები:
                </span>
                {['Full-Stack', 'UI/UX', 'Data Science', 'პროექტების მართვა', 'მარკეტინგი'].map(
                  (chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleOpenCourses(chip)}
                      className="px-3.5 py-1.5 rounded-full bg-[#EEEEF2] hover:bg-[#E4E4E9] text-[#6D28D9] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {chip}
                    </button>
                  )
                )}
              </div>

              {/* CTA Buttons adapted by auth & subscription tier */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                {!isLoggedIn ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openAuthModal('register')}
                      className="px-8 py-3.5 rounded-lg bg-[#6D28D9] text-white text-[13px] font-semibold hover:bg-[#7C3AED] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>დაიწყე სწავლა უფასოდ</span>
                      <GraduationCap className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePage('corporate-inquiry')}
                      className="px-6 py-3.5 rounded-lg bg-[#F4F4F6] hover:bg-[#EEEEF2] text-[#0B0719] text-[13px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Briefcase className="w-4 h-4 text-[#6D28D9]" />
                      <span>კორპორატიული შეთავაზება (B2B)</span>
                    </button>
                  </>
                ) : isInstructor ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePage('instructor-dashboard')}
                      className="px-8 py-3.5 rounded-lg bg-[#6D28D9] text-white text-[13px] font-semibold hover:bg-[#7C3AED] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      <span>ლექტორის სტუდია</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenCourses}
                      className="px-6 py-3.5 rounded-lg bg-[#F4F4F6] hover:bg-[#EEEEF2] text-[#0B0719] text-[13px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-[#6D28D9]" />
                      <span>კურსების კატალოგი</span>
                    </button>
                  </>
                ) : isAdmin ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePage('admin-dashboard')}
                      className="px-8 py-3.5 rounded-lg bg-[#6D28D9] text-white text-[13px] font-semibold hover:bg-[#7C3AED] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      <span>ადმინისტრირების პანელი</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenCourses}
                      className="px-6 py-3.5 rounded-lg bg-[#F4F4F6] hover:bg-[#EEEEF2] text-[#0B0719] text-[13px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-[#6D28D9]" />
                      <span>კურსების კატალოგი</span>
                    </button>
                  </>
                ) : isPremiumStudent ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePage('dashboard')}
                      className="px-8 py-3.5 rounded-lg bg-[#6D28D9] text-white text-[13px] font-semibold hover:bg-[#7C3AED] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>ჩემს სწავლაზე გადასვლა</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenCourses}
                      className="px-6 py-3.5 rounded-lg bg-[#F4F4F6] hover:bg-[#EEEEF2] text-[#0B0719] text-[13px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <GraduationCap className="w-4 h-4 text-[#6D28D9]" />
                      <span>ყველა კურსის ნახვა</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePage('dashboard')}
                      className="px-8 py-3.5 rounded-lg bg-[#6D28D9] text-white text-[13px] font-semibold hover:bg-[#7C3AED] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>ჩემი სწავლა</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePage('membership')}
                      className="px-6 py-3.5 rounded-lg bg-[#F4F4F6] hover:bg-[#EEEEF2] text-[#6D28D9] text-[13px] font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Pro პაკეტზე გადასვლა</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Right Visual Showcase or Continue Learning Card for Students */}
            <div className="lg:col-span-6 relative">
              {isLoggedIn && userRole === 'Student' && continueCourse ? (
                <div className="bg-white rounded-3xl p-6 sm:p-7 shadow-xl border border-[#E2E8F0] space-y-5 max-w-2xl mx-auto">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-xs font-bold">
                      <Play className="w-3.5 h-3.5 fill-[#6D28D9]" />
                      <span>განაგრძე სწავლა</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActivePage('dashboard')}
                      className="text-xs font-bold text-[#464555] hover:text-[#6D28D9] transition-colors cursor-pointer"
                    >
                      ყველა ჩემი კურსი ({myCourses.length}) →
                    </button>
                  </div>

                  <div className="relative rounded-2xl overflow-hidden aspect-[16/9] bg-[#EEEEF2] border border-[#E2E8F0]">
                    <img
                      src={getCleanThumb(continueCourse.thumbnailUrl, 0)}
                      alt={continueCourse.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0719]/85 via-[#0B0719]/20 to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 text-white space-y-1.5">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#006C49] text-white text-[10px] font-bold">
                        {continueCourse.progressPercentage >= 100
                          ? 'დასრულებულია'
                          : `${Math.round(continueCourse.progressPercentage || 0)}% გავლილია`}
                      </span>
                      <h3 className="text-base sm:text-lg font-bold leading-snug line-clamp-2">
                        {continueCourse.title}
                      </h3>
                      <p className="text-xs text-white/80">{continueCourse.instructorName || 'UnarAi მენტორი'}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="w-full h-2 rounded-full bg-[#EEEEF2] overflow-hidden">
                      <div
                        className="h-full bg-[#006C49] rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(4, Math.round(continueCourse.progressPercentage || 0)))}%` }}
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActivePage('course-player', continueCourse);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>ლექციის გაგრძელება</span>
                      </button>

                      {myCourses.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {myCourses.slice(1, 3).map((c) => (
                            <button
                              key={c.id || c.courseId}
                              type="button"
                              onClick={() => {
                                setActivePage('course-player', c);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#0B0719] text-[11px] font-semibold max-w-[170px] truncate transition-colors cursor-pointer"
                              title={c.title}
                            >
                              {c.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
              <div className="relative w-full aspect-[4/3] max-w-2xl mx-auto">
                <div className="absolute inset-0 rounded-2xl overflow-hidden shadow-xl bg-[#EEEEF2]">
                  <img
                    src="/assets/hero_student_cards.png"
                    alt="UnarAi ინტერაქტიული კლასრუმი"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0719]/85 via-transparent to-transparent" />
                  <div className="absolute bottom-6 left-6 right-6 text-white">
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#006C49] text-white font-semibold">
                      ლაივ მასტერკლასი
                    </span>
                    <p className="text-lg font-semibold mt-2">UX არქიტექტურა &amp; AI სისტემები</p>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex -space-x-2">
                        <div className="w-6 h-6 rounded-full bg-[#6D28D9] flex items-center justify-center text-[10px] text-white font-bold">
                          ნბ
                        </div>
                        <div className="w-6 h-6 rounded-full bg-[#006C49] flex items-center justify-center text-[10px] text-white font-bold">
                          გქ
                        </div>
                        <div className="w-6 h-6 rounded-full bg-[#885500] flex items-center justify-center text-[10px] text-[#FFD4A4] font-bold">
                          +42
                        </div>
                      </div>
                      <span className="text-xs text-[#E4E4E7]">ამ წამს ესწრება 328 სტუდენტი</span>
                    </div>
                  </div>
                </div>

                {/* Floating Micro Card 1 */}
                <div className="hidden sm:flex absolute -top-5 -left-5 bg-white/95 backdrop-blur-md p-4 rounded-xl shadow-lg items-center gap-3 border border-[#E2E8F0]">
                  <div className="w-10 h-10 rounded-lg bg-[#6CF8BB] flex items-center justify-center text-[#00714D]">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-[#777587]">საერთაშორისო სერტიფიკატი</div>
                    <div className="text-sm text-[#0B0719] font-bold">ISO 9001 / LinkedIn</div>
                  </div>
                </div>

                {/* Floating Micro Card 2: Interactive AI Mentor Highlight */}
                <button
                  type="button"
                  onClick={() => scrollToSection('ai-studio')}
                  className="hidden sm:flex absolute -bottom-5 -right-5 bg-white/95 hover:bg-white backdrop-blur-md p-4 rounded-xl shadow-lg items-center gap-3.5 border border-[#E2E8F0] transition-all cursor-pointer text-left"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#0B0719] flex items-center justify-center text-violet-300 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[13px] text-[#0B0719] font-bold">AI მენტორი 24/7</span>
                    <span className="text-xs text-[#464555]">ვიდეოს ნებისმიერ წამზე ახსნა</span>
                  </div>
                </button>
              </div>
              )}
            </div>
          </div>

          {/* Goal Intent Bar (Interactive quick discovery + inline personalized preview) */}
          <div className="mt-12 flex flex-col gap-4">
            <div className="bg-[#F4F4F6]/90 border border-[#E2E8F0] rounded-2xl p-4 sm:px-6 sm:py-5 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="flex flex-col">
                <span className="text-sm sm:text-base font-bold text-[#0B0719] whitespace-nowrap">
                  რა მიზნით ეწვიეთ UnarAi-ს დღეს?
                </span>
                <span className="text-[11px] text-[#464555] font-medium mt-0.5">
                  აირჩიე მიზანი და იხილე შენზე მორგებული კურსები
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
                {intentGoals.map((item) => {
                  const Icon = item.icon;
                  const isActive = selectedIntentKey === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-expanded={isActive}
                      onClick={() => handleToggleIntentGoal(item.key)}
                      className={`rounded-xl p-2 pr-3 flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer group border ${
                        isActive
                          ? 'bg-[#6D28D9] border-[#6D28D9] text-white shadow-md shadow-[#6D28D9]/20 -translate-y-0.5'
                          : 'bg-white hover:border-[#7C3AED] hover:shadow-md border-[#E2E8F0] text-[#0B0719]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-[#F4F4F6] group-hover:bg-[#6C2BFF] text-[#0B0719] group-hover:text-white'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span
                          className={`text-xs sm:text-[13px] font-bold leading-snug ${
                            isActive ? 'text-white' : 'text-[#0B0719]'
                          }`}
                        >
                          {item.label}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isActive
                            ? 'rotate-180 text-white/90'
                            : 'text-[#777587] group-hover:text-[#6D28D9]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Expanded Personalized Recommendation Drawer */}
            {activeIntentGoal && (
              <div
                ref={intentPanelRef}
                className="bg-white border border-[#E4E4E7] rounded-2xl p-5 sm:p-7 shadow-lg shadow-[#6D28D9]/5 animate-in fade-in slide-in-from-top-2 duration-200"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-[#F4F4F6] text-[#6D28D9] flex items-center justify-center shrink-0 mt-0.5">
                      {React.createElement(activeIntentGoal.icon, { className: 'w-5 h-5' })}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-[10px] font-bold uppercase tracking-wider">
                          {activeIntentGoal.badge}
                        </span>
                        <span className="text-[11px] font-semibold text-[#006C49]">
                          • {intentCourses.length} შერჩეული რეკომენდაცია
                        </span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold text-[#0B0719] mt-1">
                        {activeIntentGoal.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#464555] mt-0.5">
                        {activeIntentGoal.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeIntentGoal.secondaryScrollTo) {
                          scrollToSection(activeIntentGoal.secondaryScrollTo);
                        } else if (activeIntentGoal.secondaryPage) {
                          setActivePage(activeIntentGoal.secondaryPage);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] hover:bg-[#EEEEF2] text-[#6D28D9] text-xs font-bold transition-colors cursor-pointer"
                    >
                      {activeIntentGoal.secondaryLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleIntentGoal(activeIntentGoal.preset)}
                      className="px-4 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#7C3AED] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <span>{activeIntentGoal.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIntentKey(null)}
                      aria-label="დახურვა"
                      className="w-9 h-9 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-[#777587] hover:text-[#0B0719] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Recommended Course Mini-Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5">
                  {intentCourses.map((course, idx) => (
                    <button
                      key={course.id || `${activeIntentGoal.key}-${idx}`}
                      type="button"
                      onClick={() => handleOpenCourse(course)}
                      className="group w-full text-left rounded-xl border border-[#E2E8F0] hover:border-[#7C3AED] bg-[#FAFAFB] hover:bg-white p-3.5 flex gap-3.5 items-center transition-all cursor-pointer hover:shadow-md"
                    >
                      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg overflow-hidden bg-[#EEEEF2] shrink-0 relative">
                        <img
                          src={getCleanThumb(course.thumbnailUrl, idx)}
                          alt={course.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="px-2 py-0.5 rounded bg-[#F4F4F6] text-[#6D28D9] font-bold truncate">
                            {course.categoryName || course.level || 'კურსი'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#0B0719] shrink-0">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            {course.rating || (course.averageRating ? Number(course.averageRating).toFixed(1) : '4.9')}
                          </span>
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-[#0B0719] group-hover:text-[#6D28D9] transition-colors line-clamp-2 leading-snug">
                          {course.title}
                        </h4>
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                          <span className="font-bold text-[#006C49]">
                            {Number(course.price || 0) === 0 ? 'უფასო' : `${course.price} ₾`}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#6D28D9] group-hover:translate-x-0.5 transition-transform">
                            <span>ნახვა</span>
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Trust Metrics & Corporate Partner Marquee */}
          <div className="mt-10 pt-8 bg-white/85 backdrop-blur rounded-2xl p-8 shadow-sm border border-[#E2E8F0]">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 divide-x-0 md:divide-x divide-[#C7C4D8]/30 text-center">
              <div className="flex flex-col items-center">
                <span className="text-3xl font-bold text-[#0B0719]">45,000+</span>
                <span className="text-sm text-[#52525B] mt-1">აქტიური სტუდენტი</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-3xl font-bold text-[#0B0719]">120+</span>
                <span className="text-sm text-[#52525B] mt-1">აკრედიტებული კურსი</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-3xl font-bold text-[#006C49]">94%</span>
                <span className="text-sm text-[#464555] mt-1">დასაქმების მაჩვენებელი</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-3xl font-bold text-[#0B0719]">85+</span>
                <span className="text-sm text-[#464555] mt-1">პარტნიორი კომპანია</span>
              </div>
            </div>
            <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-col md:flex-row items-center justify-between gap-6">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#777587] whitespace-nowrap">
                ენდობიან წამყვანი ორგანიზაციები:
              </span>
              <div className="flex flex-wrap items-center justify-center gap-8 md:gap-12 opacity-75">
                {['საქართველოს ბანკი', 'TBC BANK', 'SILKNET', 'EPAM Systems', 'TEGETA MOTORS'].map((brand) => (
                  <span key={brand} className="text-base sm:text-lg font-bold tracking-tight text-[#0B0719]">
                    {brand}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 1.5: LEARNING PATHS / CATEGORIES */}
      <LandingCategoriesSection
        categories={liveCategories}
        cmsConfig={settings?.homeContent?.learningPaths}
        onSelectCategory={(categoryName) => handleIntentGoal({ category: categoryName })}
        onViewAll={() => handleOpenCourses()}
      />

      {/* SECTION 2: POPULAR COURSES GRID */}
      <section className="w-full py-16 lg:py-24 bg-[#FAFAFB]" id="courses">
        <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <span className="text-[11px] text-[#6D28D9] uppercase font-bold tracking-widest">
                პრაქტიკული განათლება
              </span>
              <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B0719] mt-1">
                პოპულარული კურსები &amp; სერტიფიკატები
              </h2>
              <p className="text-base text-[#464555] mt-2 max-w-xl">
                ისწავლე ინდუსტრიის ტოპ ექსპერტებთან ერთად. ყველა კურსი მოიცავს პორტფოლიო პროექტებსა და ინდივიდუალურ მენტორინგს.
              </p>
            </div>

            <div className="w-full md:w-auto max-w-full flex items-center gap-1.5 p-1.5 bg-[#EEEEF2] rounded-xl overflow-x-auto no-scrollbar">
              {['ყველა', 'ტექნოლოგიები', 'დიზაინი', 'ბიზნესი', 'მარკეტინგი'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-4 py-2 rounded-lg text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeCategory === cat
                      ? 'bg-white text-[#6D28D9] shadow-sm'
                      : 'text-[#464555] hover:text-[#0B0719]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Course Cards Bento Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(displayedCourses.length > 0 ? displayedCourses : fallbackCourses).slice(0, 5).map((course, idx) => (
              <div
                key={course.id || idx}
                className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col group border border-[#E2E8F0]"
              >
                <div className="relative h-48 w-full overflow-hidden bg-[#EEEEF2]">
                  <img
                    src={getCleanThumb(course.thumbnailUrl, idx)}
                    alt={course.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3 flex gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#006C49] text-white text-[11px] font-semibold shadow-sm">
                      {course.badge || course.categoryName || 'პოპულარული'}
                    </span>
                  </div>
                  <div className="absolute bottom-3 right-3 bg-white/90 px-2 py-1 rounded text-[#0B0719] text-[11px] flex items-center gap-1 font-semibold">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    <span>{course.rating || '4.9'}</span>
                  </div>
                </div>

                <div className="p-6 flex flex-col flex-1 justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-[#EEEEF2] text-[#464555] font-semibold">
                        {course.level || 'ყველა დონე'}
                      </span>
                      <span className="text-[#777587]">• {course.duration || 'პრაქტიკული კურსი'}</span>
                    </div>
                    <h3 className="text-lg font-bold text-[#0B0719] group-hover:text-[#6D28D9] transition-colors line-clamp-2">
                      {course.title}
                    </h3>
                    <p className="text-sm text-[#464555] mt-2 line-clamp-2">{course.description}</p>
                  </div>

                  <div>
                    <div className="flex items-center gap-3 pt-3">
                      <div className="w-9 h-9 rounded-full bg-[#F1F0F5] text-[#6D28D9] flex items-center justify-center font-bold text-xs shrink-0">
                        {(course.instructorName || 'UnarAi').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[13px] text-[#0B0719] font-semibold truncate">
                          {course.instructorName || 'UnarAi მენტორი'}
                        </span>
                        <span className="text-[11px] text-[#777587] truncate">
                          {course.instructorRole || 'Senior Instructor'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex items-center justify-between">
                      <div>
                        <span className="text-[11px] text-[#006C49] font-semibold block">გამოწერით უფასო</span>
                        <span className="text-lg font-bold text-[#0B0719]">
                          {Number(course.price || 0) === 0 ? 'უფასო' : `${course.price} ₾`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenCourse(course)}
                        className="px-4 py-2 rounded-lg bg-[#F4F4F6] hover:bg-[#6D28D9] hover:text-white text-[#6D28D9] text-[13px] font-semibold transition-colors cursor-pointer"
                      >
                        დეტალურად
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Course 6: UNARAI UNLIMITED PASS Promo Card */}
            <div className="bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#3323CC] rounded-2xl p-6 text-white flex flex-col justify-between shadow-md relative overflow-hidden">
              <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-[#006C49]/20 rounded-full blur-2xl" />
              <div className="relative z-10">
                <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] text-white font-semibold">
                  UNARAI UNLIMITED PASS
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold mt-4 leading-tight">
                  მიიღე წვდომა ყველა 120+ კურსზე ერთი გამოწერით
                </h3>
                <p className="text-sm text-white/80 mt-3 leading-relaxed">
                  პრემიუმ მასალები, ახალი ყოველთვიური მასტერკლასები, სერტიფიკატები და AI სასწავლო სტუდია შეუზღუდავად.
                </p>
              </div>
              <div className="mt-8 flex flex-col gap-3 relative z-10">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold">{proPricing.formattedStarting}</span>
                  <span className="text-sm text-white/75">/ თვეში</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage('membership')}
                  className="w-full py-3.5 rounded-lg bg-white text-[#6D28D9] text-[13px] font-bold text-center hover:bg-[#6FFBBE] hover:text-[#002113] transition-colors shadow-md cursor-pointer"
                >
                  გამოიწერე UnarAi PRO
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-center mt-2">
            <button
              type="button"
              onClick={handleOpenCourses}
              className="px-8 py-3.5 rounded-lg bg-[#E4E4E9] hover:bg-[#E4E4E7] text-[#6D28D9] text-[13px] font-semibold transition-colors flex items-center gap-2 cursor-pointer"
            >
              <span>კატალოგის სრულად ნახვა (120+ კურსი)</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 2.5: INTERACTIVE AI STUDY STUDIO SHOWCASE */}
      <LandingAiStudioSection
        isLoggedIn={isLoggedIn}
        onPrimaryAction={() => {
          if (isLoggedIn) {
            setActivePage(isInstructor ? 'instructor-dashboard' : isAdmin ? 'admin-dashboard' : 'dashboard');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            openAuthModal('register');
          }
        }}
        onExploreCourses={() => handleOpenCourses('')}
      />

      {/* SECTION 3: PLATFORM ADVANTAGES / ECOSYSTEM */}
      <section className="w-full py-16 lg:py-24 bg-[#F4F4F6]">
        <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-12">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-[11px] text-[#6D28D9] uppercase font-bold tracking-widest">
              ტექნოლოგიური უპირატესობა
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B0719] mt-1">
              რატომ ირჩევენ UnarAi-ს ეკოსისტემას?
            </h2>
            <p className="text-base text-[#464555] mt-2">
              ჩვენ შევქმენით უწყვეტი, მაღალტექნოლოგიური სასწავლო გარემო, სადაც ყოველი წუთი მიმართულია რეალური შედეგისკენ.
            </p>
          </div>

          <div className="flex md:grid md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar -mx-6 px-6 md:mx-0 md:px-0 pb-2 md:pb-0">
            <div className="w-[82vw] max-w-[310px] shrink-0 snap-center md:w-auto md:max-w-none bg-white p-6 sm:p-8 rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col gap-4 border border-[#E2E8F0]">
              <div className="w-14 h-14 rounded-xl bg-[#F1F0F5] flex items-center justify-center text-[#0B0719]">
                <Play className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-semibold text-[#0B0719]">
                HD კლასრუმი &amp; AI სტუდია
              </h3>
              <p className="text-sm text-[#464555] leading-relaxed">
                სწრაფი HD ვიდეო ფლეიერი, თავებად დაყოფილი ლექციები, ავტომატური კონსპექტები და პერსონალური AI ახსნა ერთ ფანჯარაში.
              </p>
            </div>

            <div className="w-[82vw] max-w-[310px] shrink-0 snap-center md:w-auto md:max-w-none bg-white p-6 sm:p-8 rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col gap-4 border border-[#E2E8F0]">
              <div className="w-14 h-14 rounded-xl bg-[#6CF8BB] flex items-center justify-center text-[#00714D]">
                <Award className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-semibold text-[#0B0719]">ვერიფიცირებული სერტიფიკაცია</h3>
              <p className="text-sm text-[#464555] leading-relaxed">
                თითოეული სერტიფიკატი შეიცავს უნიკალურ ID კოდსა და QR ლინკს LinkedIn პროფილში გასაზიარებლად.
              </p>
            </div>

            <div className="w-[82vw] max-w-[310px] shrink-0 snap-center md:w-auto md:max-w-none bg-white p-6 sm:p-8 rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col gap-4 border border-[#E2E8F0]">
              <div className="w-14 h-14 rounded-xl bg-[#E4E4E7] flex items-center justify-center text-[#0B0719]">
                <Users className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-semibold text-[#0B0719]">B2B Seats &amp; გუნდის მართვა</h3>
              <p className="text-sm text-[#464555] leading-relaxed">
                კომპანიის ადმინ პანელი თანამშრომლებზე ლიცენზიების გასანაწილებლად და პროგრესის რეპორტებისთვის.
              </p>
            </div>

            <div className="w-[82vw] max-w-[310px] shrink-0 snap-center md:w-auto md:max-w-none bg-white p-6 sm:p-8 rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col gap-4 border border-[#E2E8F0]">
              <div className="w-14 h-14 rounded-xl bg-[#FFDDB8] flex items-center justify-center text-[#653E00]">
                <Headphones className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-semibold text-[#0B0719]">1-on-1 მენტორინგი &amp; Q&amp;A</h3>
              <p className="text-sm text-[#464555] leading-relaxed">
                დაუსვი შეკითხვა ლექტორს ან AI სასწავლო სტუდიას პირდაპირ ვიდეო ლექციის ფანჯრიდან.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3.5: FEATURED MENTORS / TOP INSTRUCTORS */}
      <LandingMentorsSection
        mentors={featuredMentors}
        cmsConfig={settings?.homeContent?.mentors}
        onSelectMentor={(mentor) => {
          setActivePage('instructor-profile', mentor);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* SECTION 4: B2B CORPORATE BANNER (Shown to Guests & Free B2C Users) */}
      {showSalesSections && (
      <section className="w-full py-16 lg:py-24 bg-[#FAFAFB] relative overflow-hidden" id="b2b">
        <div className="max-w-[1640px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="bg-[#283044] text-[#EEF0FF] rounded-3xl p-5 sm:p-8 lg:p-14 shadow-xl relative overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-[#6D28D9]/25 rounded-full blur-3xl pointer-events-none" />
            <div className="lg:col-span-7 flex flex-col gap-5 sm:gap-6 relative z-10 min-w-0">
              <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded bg-white/10 backdrop-blur text-[10px] sm:text-[11px] font-semibold text-[#6FFBBE]">
                <Briefcase className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>კორპორატიული გადაწყვეტილება გუნდებისთვის</span>
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#EEF0FF] leading-snug sm:leading-tight break-words">
                გაზარდე შენი გუნდის პროდუქტიულობა UnarAi Business-ით
              </h2>
              <p className="text-sm sm:text-base text-[#E4E4E7] leading-relaxed">
                მიეცი შენს თანამშრომლებს წვდომა ქვეყნის საუკეთესო სასწავლო რესურსებზე. მოამზადე გუნდი ახალი ტექნოლოგიური გამოწვევებისთვის ცენტრალიზებული მართვის სისტემით.
              </p>
              <div className="flex flex-col gap-3 pt-1">
                {[
                  'მოქნილი ადგილების (Seats) მართვა და გუნდის წევრებს შორის როტაცია',
                  'დეტალური HR ანალიტიკა, დასწრების რეპორტები და პროგრესის მონიტორინგი',
                  'უნაღდო ანგარიშსწორება ინვოისით და კომპანიაზე მორგებული სასწავლო გეგმა',
                ].map((line) => (
                  <div key={line} className="flex items-center gap-3 text-sm text-[#EEF0FF]">
                    <CheckCircle className="w-5 h-5 text-[#6FFBBE] shrink-0" />
                    <span>{line}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-3">
                <button
                  type="button"
                  onClick={() => setActivePage('corporate-inquiry')}
                  className="px-7 py-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[13px] font-semibold transition-colors shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <span>მოითხოვე დემო / კონსულტაცია</span>
                  <Calendar className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActivePage('membership')}
                  className="px-6 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#EEF0FF] text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  B2B ტარიფების ნახვა
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 relative z-10">
              <div className="bg-white text-[#0B0719] rounded-2xl p-6 shadow-2xl flex flex-col gap-5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#6D28D9] text-white flex items-center justify-center font-bold text-xs">
                        B2B
                      </div>
                      <span className="text-base font-bold">გუნდური სწავლება • ჯგუფი #4</span>
                    </div>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#6CF8BB] text-[#00714D] font-semibold">
                      18/20 აქტიური ადგილი
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] text-[#464555] mb-1">
                        <span>UI/UX დიზაინის ტრეკი</span>
                        <span className="font-bold text-[#6D28D9]">82%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#EEEEF2] overflow-hidden">
                        <div className="h-full bg-[#6D28D9] rounded-full w-[82%]" />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-[#464555] mb-1">
                        <span>Backend და ქლაუდ არქიტექტურა</span>
                        <span className="font-bold text-[#006C49]">64%</span>
                      </div>
                    <div className="w-full h-2 rounded-full bg-[#EEEEF2] overflow-hidden">
                      <div className="h-full bg-[#006C49] rounded-full w-[64%]" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-[#777587]">ტოპ აქტიური წევრები:</span>
                  <div className="flex -space-x-2">
                    <div className="w-8 h-8 rounded-full bg-[#F1F0F5] text-[#6D28D9] font-bold text-xs flex items-center justify-center ring-2 ring-white">
                      სქ
                    </div>
                    <div className="w-8 h-8 rounded-full bg-[#6FFBBE] text-[#006C49] font-bold text-xs flex items-center justify-center ring-2 ring-white">
                      ლბ
                    </div>
                    <div className="w-8 h-8 rounded-full bg-[#FFDDB8] text-[#684000] font-bold text-xs flex items-center justify-center ring-2 ring-white">
                      ნმ
                    </div>
                    <div className="w-8 h-8 rounded-full bg-[#E4E4E9] text-[#0B0719] font-bold text-xs flex items-center justify-center ring-2 ring-white">
                      +15
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActivePage('corporate-inquiry')}
                  className="w-full py-2.5 rounded-lg bg-[#EEEEF2] hover:bg-[#E4E4E9] text-[#0B0719] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>HR ანგარიშგების ნიმუში (PDF / XLSX)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* SECTION 5: STUDENT TESTIMONIALS */}
      <section className="w-full py-16 lg:py-24 bg-[#FAFAFB]">
        <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <span className="text-[11px] text-[#006C49] font-bold uppercase tracking-widest">
                {settings?.homeContent?.testimonials?.badge || 'ისტორიები & წარმატება'}
              </span>
              <h2 className="text-2xl sm:text-4xl font-semibold text-[#0B0719] mt-1 break-words">
                {settings?.homeContent?.testimonials?.title || 'რას ამბობენ UnarAi-ს კურსდამთავრებულები'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center justify-between md:justify-end gap-4">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <div className="flex items-center text-amber-400">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="w-5 h-5 fill-amber-400" />
                  ))}
                </div>
                <span className="text-base sm:text-lg font-bold text-[#0B0719] whitespace-nowrap">4.92 / 5.0</span>
                <span className="text-xs sm:text-sm text-[#777587] whitespace-nowrap">(6,800+ შეფასება)</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="წინა შეფასება"
                  onClick={() => scrollTestimonials('prev')}
                  className="w-10 h-10 rounded-full bg-white hover:bg-[#6D28D9] text-[#0B0719] hover:text-white border border-[#E2E8F0] hover:border-[#6D28D9] shadow-xs flex items-center justify-center transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="text-xs font-bold text-[#464555] min-w-[44px] text-center tabular-nums">
                  {activeTestimonialIdx + 1} / {testimonialItems.length}
                </span>
                <button
                  type="button"
                  aria-label="შემდეგი შეფასება"
                  onClick={() => scrollTestimonials('next')}
                  className="w-10 h-10 rounded-full bg-white hover:bg-[#6D28D9] text-[#0B0719] hover:text-white border border-[#E2E8F0] hover:border-[#6D28D9] shadow-xs flex items-center justify-center transition-all cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={testimonialsSliderRef}
            onScroll={() => {
              const slider = testimonialsSliderRef.current;
              if (!slider) return;
              const firstCard = slider.firstElementChild;
              const step = firstCard ? firstCard.getBoundingClientRect().width + 20 : 320;
              const idx = Math.min(
                testimonialItems.length - 1,
                Math.max(0, Math.round(slider.scrollLeft / step))
              );
              setActiveTestimonialIdx(idx);
            }}
            className="flex gap-4 md:gap-6 overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth -mx-6 px-6 md:mx-0 md:px-0 pb-2"
          >
            {testimonialItems.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="w-[85vw] max-w-[340px] md:w-[calc((100%-3rem)/3)] md:max-w-none shrink-0 snap-start bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-[#E2E8F0] flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex text-amber-400 gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} className="w-4 h-4 fill-amber-400" />
                      ))}
                    </div>
                    <span className="text-[11px] px-2.5 py-0.5 rounded bg-[#6CF8BB] text-[#00714D] font-semibold whitespace-nowrap">
                      {item.badge || 'ვერიფიცირებული'}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base text-[#0B0719] leading-relaxed">{item.quote}</p>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <div className="w-11 h-11 rounded-full bg-[#F1F0F5] text-[#6D28D9] flex items-center justify-center font-bold text-sm shrink-0">
                    {item.initials || (item.name || 'S').slice(0, 2)}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] text-[#0B0719] font-semibold truncate">{item.name}</span>
                    <span className="text-xs text-[#777587] truncate">{item.role}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Dot Navigation */}
          <div className="flex items-center justify-center gap-2">
            {testimonialItems.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`შეფასება ${idx + 1}`}
                onClick={() => scrollToTestimonialIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  activeTestimonialIdx === idx
                    ? 'w-7 bg-[#6D28D9]'
                    : 'w-2 bg-[#CBD5E1] hover:bg-[#94A3B8]'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: SUBSCRIPTION & PRICING TEASER (Hidden for Pro, B2B, Instructor & Admin users) */}
      {showPricingSection && (
      <section className="w-full py-16 lg:py-24 bg-[#F4F4F6]" id="pricing">
        <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-12">
          <div className="text-center max-w-xl mx-auto flex flex-col items-center">
            <span className="text-[11px] text-[#6D28D9] uppercase font-bold tracking-widest">
              გამჭვირვალე ტარიფები
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B0719] mt-1">
              აირჩიე შენზე მორგებული გეგმა
            </h2>
            <p className="text-base text-[#464555] mt-2">
              არანაირი ფარული გადასახადი. გააუქმე გამოწერა ნებისმიერ დროს ერთი კლიკით.
            </p>

            <div className="mt-6 inline-flex items-center gap-2 p-1.5 bg-white rounded-full shadow-sm border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-5 py-2 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                  billingCycle === 'monthly' ? 'bg-[#6D28D9] text-white shadow-sm' : 'text-[#464555]'
                }`}
              >
                თვიური
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-5 py-2 rounded-full text-[13px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  billingCycle === 'annual' ? 'bg-[#6D28D9] text-white shadow-sm' : 'text-[#464555]'
                }`}
              >
                <span>წლიური</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#006C49] text-white font-bold">
                  დაზოგე 25%
                </span>
              </button>
            </div>
          </div>

          <div
            ref={pricingSliderRef}
            className="flex lg:grid lg:grid-cols-3 gap-5 lg:gap-8 items-stretch overflow-x-auto lg:overflow-visible snap-x snap-mandatory no-scrollbar -mx-6 px-6 lg:mx-0 lg:px-0 pt-5 pb-3 lg:pt-0 lg:pb-0"
          >
            {cmsPlans.map((plan, idx) => {
              const isFree =
                plan.planId === 'Free' ||
                (Number(plan.monthlyPrice) === 0 && Number(plan.annualMonthlyPrice) === 0);
              const isCorporate =
                plan.planId === 'Enterprise' ||
                plan.id === 'enterprise' ||
                plan.isCorporate ||
                plan.planId?.toLowerCase?.() === 'enterprise';
              const curr = plan.currency || '₾';
              const priceLabel = isCorporate
                ? 'ინდივიდუალური'
                : isFree
                ? `0 ${curr}`
                : `${billingCycle === 'annual' ? (plan.annualMonthlyPrice ?? plan.monthlyPrice) : plan.monthlyPrice} ${curr}`;
              const periodLabel = isCorporate
                ? 'გუნდური შეთავაზება'
                : isFree
                ? plan.periodText || '/ სამუდამოდ უფასო'
                : `/ თვეში (${billingCycle === 'annual' ? 'წლიური გადახდით' : 'თვიური'})`;
              const isPopular = Boolean(plan.isPopular);

              return (
                <div
                  key={plan.id || plan.planId || idx}
                  className={`w-[84vw] max-w-[340px] shrink-0 snap-center lg:w-auto lg:max-w-none bg-white rounded-3xl p-6 sm:p-8 flex flex-col justify-between relative ${
                    isPopular
                      ? 'shadow-xl ring-2 ring-[#6D28D9]'
                      : 'shadow-sm border border-[#E2E8F0]'
                  }`}
                >
                  {isPopular && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-[#6D28D9] text-white text-[11px] font-bold shadow-md uppercase tracking-wider">
                      {plan.badgeText || 'ყველაზე პოპულარული'}
                    </div>
                  )}

                  <div>
                    <div className="flex justify-between items-center gap-2">
                      <h3 className={`text-xl font-bold ${isPopular ? 'text-[#6D28D9]' : 'text-[#0B0719]'}`}>
                        {plan.name}
                      </h3>
                      <span
                        className={`text-[11px] px-2.5 py-1 rounded font-bold ${
                          isCorporate
                            ? 'bg-[#283044] text-[#EEF0FF]'
                            : isPopular
                            ? 'bg-[#F1F0F5] text-[#6D28D9]'
                            : 'bg-[#EEEEF2] text-[#464555]'
                        }`}
                      >
                        {plan.tag || (isCorporate ? 'გუნდური' : isPopular ? 'სრული წვდომა' : 'დამწყებთათვის')}
                      </span>
                    </div>
                    <p className="text-sm text-[#464555] mt-2">{plan.description}</p>
                    <div className="mt-6 flex items-baseline gap-1.5 flex-wrap">
                      <span className={`text-3xl font-bold ${isPopular ? 'text-[#6D28D9]' : 'text-[#0B0719]'}`}>
                        {priceLabel}
                      </span>
                      <span className="text-xs text-[#777587]">{periodLabel}</span>
                    </div>
                    <div className="flex flex-col gap-3 mt-8 text-sm">
                      {(plan.features || []).map((f, fIdx) => (
                        <div key={fIdx} className="flex items-center gap-3 text-[#0B0719]">
                          {isPopular ? (
                            <CheckCircle className="w-4 h-4 text-[#006C49] shrink-0" />
                          ) : (
                            <Check className="w-4 h-4 text-[#6D28D9] shrink-0" />
                          )}
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isLoggedIn && isFree ? (
                    <div className="w-full mt-8 py-3.5 rounded-lg text-[13px] font-bold text-center bg-emerald-50 text-[#006C49] border border-emerald-200">
                      ✓ თქვენი მიმდინარე პაკეტი
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (isCorporate) setActivePage('corporate-inquiry');
                        else if (isFree) openAuthModal('register');
                        else setActivePage('membership');
                      }}
                      className={`w-full mt-8 py-3.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                        isPopular
                          ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-md'
                          : 'bg-[#F4F4F6] hover:bg-[#EEEEF2] text-[#0B0719]'
                      }`}
                    >
                      {plan.buttonText ||
                        (isCorporate
                          ? 'მოითხოვე შეთავაზება გუნდისთვის'
                          : isFree
                          ? 'უფასოდ დარეგისტრირება'
                          : 'პაკეტების არჩევა')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* SECTION 6.5: FAQ ACCORDION */}
      <LandingFaqSection
        cmsConfig={settings?.homeContent?.faq}
        onNavigateCourses={() => handleOpenCourses()}
        onNavigateMembership={() => {
          setActivePage('membership');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* SECTION 7: FINAL CTA BANNER (Personalized by Auth & Subscription Tier) */}
      <section className="w-full py-16 lg:py-24 bg-[#FAFAFB]">
        <div className="max-w-[1640px] mx-auto px-6 lg:px-12">
          {!isLoggedIn ? (
            <div className="bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#6D28D9] text-white rounded-3xl p-10 lg:p-16 shadow-xl relative overflow-hidden text-center flex flex-col items-center gap-6">
              <span className="px-3.5 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] text-[#6FFBBE] uppercase tracking-wider font-semibold">
                კარიერული წინსვლა იწყება აქ
              </span>
              <h2 className="text-3xl sm:text-5xl font-bold text-white max-w-3xl leading-tight">
                მზად ხარ დაიწყო შენი კარიერული ტრანსფორმაცია?
              </h2>
              <p className="text-base sm:text-lg text-[#DAD7FF] max-w-2xl">
                შემოუერთდი 45,000+ სტუდენტსა და პროფესიონალს. გაიარე რეგისტრაცია 30 წამში და მიიღე წვდომა უფასო შესავალ გაკვეთილებზე.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  openAuthModal('register');
                }}
                className="w-full max-w-md bg-white rounded-xl p-1.5 shadow-lg flex flex-col sm:flex-row items-center gap-2 mt-2"
              >
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="შეიყვანე ელ-ფოსტის მისამართი..."
                  className="w-full px-4 py-3 bg-transparent border-0 outline-none text-sm text-[#0B0719] placeholder:text-[#777587]"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#006C49] text-white text-[13px] font-semibold hover:bg-[#4EDEA3] hover:text-[#002113] whitespace-nowrap transition-colors shadow-sm cursor-pointer"
                >
                  რეგისტრაცია
                </button>
              </form>
              <span className="text-xs text-[#DAD7FF]/80">
                ✓ უფასო 7-დღიანი წვდომა • საბანკო ბარათი არ არის საჭირო
              </span>
            </div>
          ) : (
            <div className="bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#6D28D9] text-white rounded-3xl p-10 lg:p-16 shadow-xl relative overflow-hidden text-center flex flex-col items-center gap-6">
              <span className="px-3.5 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] text-[#6FFBBE] uppercase tracking-wider font-semibold">
                {isInstructor
                  ? '🎓 ლექტორის სამუშაო სივრცე'
                  : isAdmin
                  ? '🛡 ადმინისტრატორის პანელი'
                  : hasB2B
                  ? `🏢 ${effectiveUser.activeOrganizationName || 'B2B'} • კორპორატიული წვდომა`
                  : hasPro
                  ? '👑 UnarAi Pro • აქტიური გამოწერა'
                  : '✨ გახსენი 120+ კურსი შეუზღუდავად'}
              </span>
              <h2 className="text-3xl sm:text-5xl font-bold text-white max-w-3xl leading-tight">
                {isInstructor
                  ? 'მართეთ თქვენი კურსები და სტუდენტების პროგრესი'
                  : isAdmin
                  ? 'მართეთ პლატფორმა და ანალიტიკა ერთ სივრცეში'
                  : isPremiumStudent
                  ? 'განაგრძე სწავლა — ყველა კურსი უკვე გახსნილია'
                  : 'გადადი Pro წვდომაზე და აიღე სერტიფიკატები'}
              </h2>
              <p className="text-base sm:text-lg text-[#DAD7FF] max-w-2xl">
                {isInstructor
                  ? 'შექმენით ახალი ლექციები, ატვირთეთ ვიდეოები და უპასუხეთ სტუდენტების კითხვებს სტუდიიდან.'
                  : isAdmin
                  ? 'გამოაქვეყნეთ კურსები, აკონტროლეთ B2B ორგანიზაციები და პლატფორმის ფინანსები.'
                  : isPremiumStudent
                  ? 'გადადი შენს კაბინეტში დაწყებული ლექციების გასაგრძელებლად ან შეარჩიე ახალი კურსი კატალოგიდან.'
                  : 'მიიღე შეუზღუდავი წვდომა ყველა პრაქტიკულ კურსზე, AI სასწავლო ასისტენტზე და სერტიფიკატებზე.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setActivePage(
                      isInstructor ? 'instructor-dashboard' : isAdmin ? 'admin-dashboard' : 'dashboard'
                    )
                  }
                  className="px-7 py-3.5 rounded-xl bg-white text-[#6D28D9] hover:bg-[#F4F4F6] text-[13px] font-bold shadow-lg transition-colors cursor-pointer"
                >
                  {isInstructor
                    ? 'ლექტორის სტუდია'
                    : isAdmin
                    ? 'ადმინ-პანელი'
                    : 'ჩემს სწავლაზე გადასვლა'}
                </button>
                {!isPremiumStudent && !isInstructor && !isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setActivePage('membership')}
                    className="px-7 py-3.5 rounded-xl bg-[#006C49] hover:bg-[#4EDEA3] hover:text-[#002113] text-white text-[13px] font-bold shadow-lg transition-colors cursor-pointer"
                  >
                    Pro პაკეტზე გადასვლა
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenCourses}
                    className="px-7 py-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-[13px] font-bold transition-colors cursor-pointer"
                  >
                    კურსების კატალოგი
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
