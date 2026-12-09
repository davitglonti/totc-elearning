import React, { useState } from 'react';
import { Play, Search, ShieldCheck, Users, Sparkles, ArrowRight } from 'lucide-react';
import { useSettings, defaultHomeContent } from '../context/SettingsContext';

export default function Hero({ openAuthModal, openVideoModal }) {
  const { settings } = useSettings();
  const hero = settings?.homeContent?.hero || defaultHomeContent.hero;
  const [heroSearch, setHeroSearch] = useState('');

  const handleSearchJump = (e) => {
    e.preventDefault();
    const el = document.getElementById('courses-explore-section') || document.querySelector('#courses');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section className="relative w-full overflow-hidden bg-[#FAFAFB] pt-28 md:pt-36 pb-16 md:pb-24 border-b border-[#E2E8F0]">
      <div className="max-w-[1280px] mx-auto px-6 md:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Content Column */}
          <div className="lg:col-span-6 z-10 text-center lg:text-left space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E4E4E9] text-[#6D28D9] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#6C2BFF]" />
              <span>Unario ეკოსისტემა • ინდივიდუალური &amp; B2B სწავლება</span>
            </div>

            <h1 className="font-bold text-3xl sm:text-4xl lg:text-[48px] leading-[1.2] tracking-tight text-[#0B0719]">
              <span>{hero.titlePart1 || 'დაეუფლე მოთხოვნად'}</span>{' '}
              <span className="text-[#7C3AED]">{hero.titlePart2 || 'პროფესიებს'}</span>{' '}
              <span>პრაქტიკოსი მენტორებისგან</span>
            </h1>

            <p className="text-[#464555] text-base sm:text-lg leading-relaxed max-w-xl mx-auto lg:mx-0">
              {hero.description ||
                'ქართულენოვანი ონლაინ აკადემია B2C სტუდენტებისა და B2B კორპორატიული გუნდებისთვის. 120+ პრაქტიკული კურსი, ვერიფიცირებული სერტიფიკატები და AI სასწავლო ასისტენტი.'}
            </p>

            {/* Quick Course Search Bar */}
            <form
              onSubmit={handleSearchJump}
              className="flex items-center gap-2 p-1.5 bg-white rounded-xl border border-[#E2E8F0] shadow-totc-card max-w-xl mx-auto lg:mx-0"
            >
              <div className="flex items-center gap-2.5 pl-3 flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#777587] shrink-0" />
                <input
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="რისი სწავლა გსურს დღეს? (UI/UX, Python, AI...)"
                  className="w-full bg-transparent text-xs sm:text-sm text-[#0B0719] placeholder-[#777587] outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0"
              >
                ძებნა
              </button>
            </form>

            {/* Popular Tags */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 text-xs">
              <span className="text-[#464555] font-medium">პოპულარული:</span>
              {['UI/UX დიზაინი', 'React & Next.js', 'Data Science & AI', 'პროექტების მართვა'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={handleSearchJump}
                  className="px-2.5 py-1 rounded-full bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] font-medium transition-colors cursor-pointer"
                >
                  {tag}
                </button>
              ))}
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-2">
              <button
                onClick={() => openAuthModal('register')}
                className="px-6 py-3.5 rounded-xl font-semibold text-sm text-white bg-[#7C3AED] hover:bg-[#6D28D9] transition-all shadow-totc-float flex items-center gap-2 cursor-pointer"
              >
                <span>{hero.button1Text || 'დაიწყე სწავლა უფასოდ'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={openVideoModal}
                className="group flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F4F4F6] transition-all cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[#F4F4F6] flex items-center justify-center">
                  <Play className="w-4 h-4 text-[#7C3AED] fill-[#7C3AED] ml-0.5" />
                </div>
                <span className="font-semibold text-sm text-[#0B0719]">
                  {hero.button2Text || 'ნახე როგორ მუშაობს'}
                </span>
              </button>
            </div>
          </div>

          {/* Right Hero Card Column */}
          <div className="lg:col-span-6 relative flex justify-center items-center">
            <div className="relative w-full max-w-[540px] bg-white rounded-3xl p-4 border border-[#E2E8F0] shadow-totc-subtle">
              {/* Top Emerald Verification Badge */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#ECFDF5] border border-[#10B981]/25 text-[#006C49] text-xs font-bold mb-3">
                <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                <span>სერთიფიცირებული აკადემია • ISO 9001 / LinkedIn</span>
              </div>

              <div className="relative rounded-2xl overflow-hidden bg-[#0B0719]">
                <img
                  src={hero.imageUrl || '/assets/hero_student_cards.png'}
                  alt="Student learning with Unario interactive online platform"
                  className="w-full h-auto object-cover select-none pointer-events-none"
                  loading="eager"
                />
                <div className="absolute bottom-3 left-3 right-3 bg-[#0B0719]/85 backdrop-blur-md rounded-xl p-3 border border-white/10 flex items-center justify-between text-white">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-[#7C3AED] text-[10px] font-bold uppercase tracking-wider">
                      LIVE MASTERCLASS
                    </span>
                    <p className="text-xs font-bold mt-1">UX არქიტექტურა &amp; AI სასწავლო სტუდია</p>
                  </div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold shrink-0">
                    <Users className="w-3.5 h-3.5 text-[#6CF8BB]" />
                    <span>45,000+</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
