import React from 'react';
import { Globe, Headphones, PlayCircle, ShieldCheck } from 'lucide-react';

export default function Footer({ setActivePage }) {
  const go = (page) => {
    if (setActivePage) {
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <footer className="w-full bg-[#F2F3FF] border-t border-[#E2E8F0]">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <img src="/assets/header_logo.png" alt="TOTC" className="h-7 w-auto object-contain" />
              <span className="text-xl text-[#3525CD] font-bold tracking-tight">TOTC E-Learning</span>
            </div>
            <p className="text-sm text-[#464555] leading-relaxed">
              ინოვაციური საგანმანათლებლო ეკოსისტემა. თანამედროვე ციფრული უნარები, საერთაშორისო სერტიფიკაცია და კარიერული წინსვლა ერთ პლატფორმაზე.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-[11px] px-2.5 py-1 rounded bg-[#6CF8BB] text-[#00714D] font-semibold">
                ISO 9001 VERIFIED
              </span>
              <span className="text-[11px] px-2.5 py-1 rounded bg-[#E2E7FF] text-[#464555] font-semibold">
                EDTECH 2025
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#464555] pt-2">
              <button
                type="button"
                onClick={() => go('courses')}
                className="w-8 h-8 rounded-lg bg-[#EAEDFF] flex items-center justify-center hover:bg-[#E2E7FF] hover:text-[#131B2E] transition-colors cursor-pointer"
                aria-label="Community"
              >
                <Globe className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => go('blog')}
                className="w-8 h-8 rounded-lg bg-[#EAEDFF] flex items-center justify-center hover:bg-[#E2E7FF] hover:text-[#131B2E] transition-colors cursor-pointer"
                aria-label="Podcast"
              >
                <Headphones className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => go('courses')}
                className="w-8 h-8 rounded-lg bg-[#EAEDFF] flex items-center justify-center hover:bg-[#E2E7FF] hover:text-[#131B2E] transition-colors cursor-pointer"
                aria-label="Video Lessons"
              >
                <PlayCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base text-[#131B2E] font-semibold mb-1">კურსები და მიმართულებები</h3>
            <ul className="flex flex-col gap-2 text-sm text-[#464555]">
              {['IT და პროგრამირება', 'UI/UX და გრაფიკული დიზაინი', 'ბიზნეს მენეჯმენტი', 'ციფრული მარკეტინგი', 'მონაცემთა ანალიზი და AI'].map(
                (label) => (
                  <li
                    key={label}
                    onClick={() => go('courses')}
                    className="hover:text-[#131B2E] transition-colors cursor-pointer"
                  >
                    {label}
                  </li>
                )
              )}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base text-[#131B2E] font-semibold mb-1">კომპანიებისთვის</h3>
            <ul className="flex flex-col gap-2 text-sm text-[#464555]">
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
                  className="hover:text-[#131B2E] transition-colors cursor-pointer"
                >
                  {item.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base text-[#131B2E] font-semibold mb-1">მხარდაჭერა და წესები</h3>
            <ul className="flex flex-col gap-2 text-sm text-[#464555]">
              <li onClick={() => go('faq')} className="hover:text-[#131B2E] transition-colors cursor-pointer">
                ხშირად დასმული კითხვები (FAQ)
              </li>
              <li onClick={() => go('refund-policy')} className="hover:text-[#131B2E] transition-colors cursor-pointer">
                თანხის დაბრუნების პოლიტიკა
              </li>
              <li onClick={() => go('privacy-policy')} className="hover:text-[#131B2E] transition-colors cursor-pointer">
                კონფიდენციალურობის პოლიტიკა
              </li>
              <li onClick={() => go('terms')} className="hover:text-[#131B2E] transition-colors cursor-pointer">
                სერვისის გამოყენების წესები
              </li>
              <li className="text-[#3525CD] font-medium pt-1">კონტაქტი: support@totc.ge</li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-[#E2E8F0] flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-[#464555]">© 2026 TOTC E-Learning. ყველა უფლება დაცულია.</p>
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-1 rounded bg-[#EAEDFF] text-[#464555] font-mono">VISA</span>
            <span className="text-[11px] px-2.5 py-1 rounded bg-[#EAEDFF] text-[#464555] font-mono">MASTERCARD</span>
            <span className="text-[11px] px-2.5 py-1 rounded bg-[#EAEDFF] text-[#464555] font-mono">AMEX</span>
            <div className="flex items-center gap-1 pl-2 text-[#006C49] text-[11px] font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>256-BIT SSL SECURE</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
