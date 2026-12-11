import React from 'react';
import { ShieldCheck } from 'lucide-react';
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
            <div className="flex flex-wrap items-center gap-3.5 text-[#B8B2CC] pt-2">
              {[
                {
                  key: 'facebook',
                  label: 'Facebook',
                  href: settings?.homeContent?.socialLinks?.facebook,
                  hoverClass: 'hover:bg-[#1877F2] hover:border-[#1877F2] hover:shadow-[0_0_16px_rgba(24,119,242,0.45)]',
                  icon: (
                    <svg className="w-10 h-10 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M13.5 22v-8h2.7l.4-3H13.5V9.1c0-.9.3-1.5 1.6-1.5h1.7V4.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2V11H7.5v3h2.7v8h3.3z" />
                    </svg>
                  ),
                },
                {
                  key: 'instagram',
                  label: 'Instagram',
                  href: settings?.homeContent?.socialLinks?.instagram,
                  hoverClass: 'hover:bg-gradient-to-tr hover:from-[#F58529] hover:via-[#DD2A7B] hover:to-[#8134AF] hover:border-[#DD2A7B] hover:shadow-[0_0_16px_rgba(221,42,123,0.45)]',
                  icon: (
                    <svg className="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                    </svg>
                  ),
                },
                {
                  key: 'linkedin',
                  label: 'LinkedIn',
                  href: settings?.homeContent?.socialLinks?.linkedin,
                  hoverClass: 'hover:bg-[#0A66C2] hover:border-[#0A66C2] hover:shadow-[0_0_16px_rgba(10,102,194,0.45)]',
                  icon: (
                    <svg className="w-10 h-10 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
                    </svg>
                  ),
                },
                {
                  key: 'youtube',
                  label: 'YouTube',
                  href: settings?.homeContent?.socialLinks?.youtube,
                  hoverClass: 'hover:bg-[#FF0000] hover:border-[#FF0000] hover:shadow-[0_0_16px_rgba(255,0,0,0.45)]',
                  icon: (
                    <svg className="w-10 h-10 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.19 28.7 28.7 0 0 0 2 12a28.7 28.7 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95A28.7 28.7 0 0 0 22 12a28.7 28.7 0 0 0-.42-4.81ZM10 15.1V8.9l5.2 3.1L10 15.1Z" />
                    </svg>
                  ),
                },
                {
                  key: 'discord',
                  label: 'Discord',
                  href: settings?.homeContent?.socialLinks?.discord,
                  hoverClass: 'hover:bg-[#5865F2] hover:border-[#5865F2] hover:shadow-[0_0_16px_rgba(88,101,242,0.45)]',
                  icon: (
                    <svg className="w-10 h-10 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M19.54 5.33A16.3 16.3 0 0 0 15.5 4.07a11.3 11.3 0 0 0-.52 1.07 15.1 15.1 0 0 0-5.96 0A11.3 11.3 0 0 0 8.5 4.07a16.3 16.3 0 0 0-4.04 1.26C1.9 9.15 1.2 12.87 1.55 16.54a16.5 16.5 0 0 0 4.96 2.51 12.3 12.3 0 0 0 1.06-1.72 10.6 10.6 0 0 1-1.67-.8c.14-.1.28-.21.41-.32 3.23 1.5 6.74 1.5 9.93 0 .14.11.27.22.41.32-.54.32-1.1.59-1.67.8.3.6.66 1.18 1.06 1.72a16.5 16.5 0 0 0 4.96-2.51c.41-4.25-.7-7.93-2.45-11.21ZM8.68 14.3c-.97 0-1.77-.89-1.77-1.98 0-1.09.78-1.98 1.77-1.98.99 0 1.79.89 1.77 1.98 0 1.09-.78 1.98-1.77 1.98Zm6.64 0c-.97 0-1.77-.89-1.77-1.98 0-1.09.78-1.98 1.77-1.98.99 0 1.79.89 1.77 1.98 0 1.09-.78 1.98-1.77 1.98Z" />
                    </svg>
                  ),
                },
              ]
                .filter((item) => item.href && item.href.trim() !== '')
                .map((item) => (
                  <a
                    key={item.key}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-20 h-20 rounded-2xl bg-white/8 border border-white/10 flex items-center justify-center hover:text-white transition-all duration-200 ${item.hoverClass}`}
                    aria-label={item.label}
                    title={item.label}
                  >
                    {item.icon}
                  </a>
                ))}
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
