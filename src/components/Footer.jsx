import React from 'react';
import { Globe, Headphones, PlayCircle, ShieldCheck } from 'lucide-react';
import BrandLogo from './common/BrandLogo';
import { useSettings } from '../context/SettingsContext';

export default function Footer({ setActivePage }) {
  const { settings } = useSettings();
  const go = (page) => {
    if (setActivePage) {
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <footer className="w-full bg-[#0B0719] text-white border-t border-white/10 relative overflow-hidden">
      {/* Subtle UnarAi Violet Ambient Glow */}
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[220px] rounded-full bg-[#7C3AED]/18 blur-[110px]" />

      <div className="relative max-w-[1640px] mx-auto px-6 lg:px-12 pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
          <div className="flex flex-col gap-4">
            <button
              type="button"
              onClick={() => go('home')}
              className="flex items-center gap-2.5 w-fit cursor-pointer focus:outline-none"
              aria-label={settings?.siteName || 'UnarAi'}
            >
              <BrandLogo
                variant="dark"
                size="md"
                customLogoUrl={settings?.darkLogoUrl || settings?.logoUrl}
                siteName={settings?.siteName || 'UnarAi'}
              />
            </button>
            <p className="text-sm text-[#B8B2CC] leading-relaxed">
              {settings?.footerText ||
                'ინოვაციური საგანმანათლებლო ეკოსისტემა. თანამედროვე ციფრული უნარები, პერსონალური AI მენტორი, საერთაშორისო სერტიფიკაცია და კარიერული წინსვლა ერთ პლატფორმაზე.'}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-[11px] px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 font-semibold">
                ISO 9001 VERIFIED
              </span>
              <span className="text-[11px] px-2.5 py-1 rounded bg-[#7C3AED]/20 border border-[#A855F7]/30 text-[#D8B4FE] font-semibold">
                EDTECH 2026
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#B8B2CC] pt-2">
              <button
                type="button"
                onClick={() => go('courses')}
                className="w-8 h-8 rounded-lg bg-white/8 border border-white/10 flex items-center justify-center hover:bg-[#7C3AED] hover:border-[#7C3AED] hover:text-white transition-colors cursor-pointer"
                aria-label="Community"
              >
                <Globe className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => go('blog')}
                className="w-8 h-8 rounded-lg bg-white/8 border border-white/10 flex items-center justify-center hover:bg-[#7C3AED] hover:border-[#7C3AED] hover:text-white transition-colors cursor-pointer"
                aria-label="Podcast"
              >
                <Headphones className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => go('courses')}
                className="w-8 h-8 rounded-lg bg-white/8 border border-white/10 flex items-center justify-center hover:bg-[#7C3AED] hover:border-[#7C3AED] hover:text-white transition-colors cursor-pointer"
                aria-label="Video Lessons"
              >
                <PlayCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base text-white font-semibold mb-1">კურსები და მიმართულებები</h3>
            <ul className="flex flex-col gap-2 text-sm text-[#B8B2CC]">
              {['IT და პროგრამირება', 'UI/UX და გრაფიკული დიზაინი', 'ბიზნეს მენეჯმენტი', 'ციფრული მარკეტინგი', 'მონაცემთა ანალიზი და AI'].map(
                (label) => (
                  <li
                    key={label}
                    onClick={() => go('courses')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {label}
                  </li>
                )
              )}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base text-white font-semibold mb-1">კომპანიებისთვის</h3>
            <ul className="flex flex-col gap-2 text-sm text-[#B8B2CC]">
              {[
                { label: 'პარტნიორები და ალიანსები', page: 'partners' },
                { label: 'B2B Seats & გუნდური ლიცენზიები', page: 'corporate-inquiry' },
                { label: 'კორპორატიული ტრენინგი', page: 'corporate-inquiry' },
                { label: 'ინდუსტრიული სერტიფიკაცია', page: 'membership' },
                { label: 'HR რეპორტინგი', page: 'corporate-inquiry' },
              ].map((item) => (
                <li
                  key={item.label}
                  onClick={() => go(item.page)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {item.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base text-white font-semibold mb-1">მხარდაჭერა და წესები</h3>
            <ul className="flex flex-col gap-2 text-sm text-[#B8B2CC]">
              <li onClick={() => go('faq')} className="hover:text-white transition-colors cursor-pointer">
                ხშირად დასმული კითხვები (FAQ)
              </li>
              <li onClick={() => go('refund-policy')} className="hover:text-white transition-colors cursor-pointer">
                თანხის დაბრუნების პოლიტიკა
              </li>
              <li onClick={() => go('privacy-policy')} className="hover:text-white transition-colors cursor-pointer">
                კონფიდენციალურობის პოლიტიკა
              </li>
              <li onClick={() => go('terms')} className="hover:text-white transition-colors cursor-pointer">
                სერვისის გამოყენების წესები
              </li>
              <li className="text-[#C084FC] font-medium pt-1">კონტაქტი: support@unarai.ge</li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-[#9891B2]">© 2026 UnarAi. ყველა უფლება დაცულია.</p>
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-1 rounded bg-white/8 border border-white/10 text-[#C8C3DA] font-mono">VISA</span>
            <span className="text-[11px] px-2.5 py-1 rounded bg-white/8 border border-white/10 text-[#C8C3DA] font-mono">MASTERCARD</span>
            <span className="text-[11px] px-2.5 py-1 rounded bg-white/8 border border-white/10 text-[#C8C3DA] font-mono">AMEX</span>
            <div className="flex items-center gap-1 pl-2 text-emerald-400 text-[11px] font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>256-BIT SSL SECURE</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
