import React, { useState } from 'react';
import {
  HelpCircle, RotateCcw, ShieldCheck, FileText, ChevronDown,
  ArrowLeft, Mail, CheckCircle2, AlertCircle
} from 'lucide-react';

const PAGE_TABS = [
  { id: 'faq', label: 'FAQ', fullTitle: 'ხშირად დასმული კითხვები (FAQ)', icon: HelpCircle },
  { id: 'refund-policy', label: 'თანხის დაბრუნება', fullTitle: 'თანხის დაბრუნების პოლიტიკა', icon: RotateCcw },
  { id: 'privacy-policy', label: 'კონფიდენციალურობა', fullTitle: 'კონფიდენციალურობის პოლიტიკა', icon: ShieldCheck },
  { id: 'terms', label: 'გამოყენების წესები', fullTitle: 'სერვისის გამოყენების წესები', icon: FileText },
];

const FAQ_ITEMS = [
  {
    q: 'როგორ დავიწყო სწავლა TOTC პლატფორმაზე?',
    a: 'გაიარეთ უფასო რეგისტრაცია, აირჩიეთ სასურველი კურსი კატალოგიდან და შეიძინეთ ინდივიდუალურად ან გაააქტიურეთ TOTC Pro გამოწერა ყველა კურსზე წვდომისთვის.',
  },
  {
    q: 'რა განსხვავებაა ინდივიდუალურ კურსსა და TOTC Pro გამოწერას შორის?',
    a: 'ინდივიდუალური შეძენით იღებთ სამუდამო წვდომას კონკრეტულ კურსზე. TOTC Pro გამოწერა გაძლევთ ულიმიტო წვდომას პლატფორმის ყველა კურსზე, სერტიფიკატებსა და AI სასწავლო ინსტრუმენტებზე (Pro+AI პაკეტში).',
  },
  {
    q: 'როგორ მუშაობს რეფერალური ბონუსი?',
    a: 'თქვენს კაბინეტში მოცემული რეფერალური კოდის გაზიარებისას, როცა მოწვეული მომხმარებელი შეიძენს Pro პაკეტს და შეიყვანს კოდს ყიდვის დროს, ორივეს დაგერიცხებათ 1-თვიანი უფასო AI გამოწერა.',
  },
  {
    q: 'როგორ მივიღო კურსის დასრულების სერტიფიკატი?',
    a: 'კურსის ყველა სავალდებულო ლექციის დასრულებისა და ქვიზების ჩაბარების შემდეგ, სერტიფიკატი ავტომატურად გენერირდება უნიკალური ვერიფიკაციის ნომრითა და QR/ბმულით.',
  },
  {
    q: 'როგორ მოვითხოვო თანხის დაბრუნება?',
    a: 'გადადით „ჩემი სწავლა“ → „შესყიდვები & დაბრუნება“ ტაბში. თუ შეძენიდან არ გასულა 14 დღე და კურსის მოხმარება 20%-ზე ნაკლებია, შეგიძლიათ იქვე გააგზავნოთ მოთხოვნა.',
  },
  {
    q: 'შესაძლებელია თუ არა კორპორატიული (B2B) გუნდური წვდომის შეძენა?',
    a: 'დიახ, კომპანიებისთვის გვაქვს B2B გუნდური ლიცენზიები HR/L&D პანელით, თანამშრომელთა პროგრესის მონიტორინგითა და ინვოისინგით.',
  },
];

export default function SupportLegalPage({ pageType = 'faq', setActivePage }) {
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  const activeMeta = PAGE_TABS.find((t) => t.id === pageType) || PAGE_TABS[0];
  const ActiveIcon = activeMeta.icon;

  return (
    <div className="min-h-screen bg-[#FAF8FF] pt-24 sm:pt-28 pb-20 px-4 sm:px-6 lg:px-10">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Navigation Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActivePage('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#464555] hover:text-[#3525CD] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>მთავარ გვერდზე დაბრუნება</span>
          </button>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-1">
            {PAGE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeMeta.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActivePage(tab.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#4F46E5] text-white shadow-xs'
                      : 'bg-white text-[#464555] border border-[#E2E8F0] hover:bg-[#F2F3FF]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hero Header */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#E2E8F0] shadow-xs flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0">
            <ActiveIcon className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4F46E5]">
              მხარდაჭერა და წესები
            </span>
            <h1 className="font-poppins font-bold text-2xl sm:text-3xl text-[#131B2E]">
              {activeMeta.fullTitle}
            </h1>
            <p className="text-xs sm:text-sm text-[#464555]">
              ბოლო განახლება: 2026 წელი • TOTC E-Learning პლატფორმა
            </p>
          </div>
        </div>

        {/* Page Body */}
        {activeMeta.id === 'faq' && (
          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="w-full p-5 flex items-center justify-between gap-4 text-left hover:bg-[#FAF8FF] transition-colors cursor-pointer"
                  >
                    <span className="font-bold text-sm sm:text-base text-[#131B2E]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#464555] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-xs sm:text-sm text-[#464555] leading-relaxed border-t border-[#E2E8F0]/70 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeMeta.id === 'refund-policy' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#E2E8F0] shadow-xs space-y-6 text-sm text-[#464555] leading-relaxed">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-emerald-950">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <strong>14-დღიანი დაბრუნების გარანტია:</strong> ინდივიდუალურად შეძენილ კურსებზე შეგიძლიათ მოითხოვოთ თანხის სრული დაბრუნება შეძენიდან 14 კალენდარული დღის განმავლობაში, თუ კურსის მოხმარება არ აღემატება 20%-ს.
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">1. დაბრუნების უფლების პირობები</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                <li>მოთხოვნა უნდა გაიგზავნოს შეძენიდან <strong>14 დღის</strong> ვადაში.</li>
                <li>კურსის გავლის პროგრესი და ვიდეო მასალის მოხმარება უნდა იყოს <strong>20%-ზე ნაკლები</strong>.</li>
                <li>დაბრუნება არ ვრცელდება, თუ გაცემულია სერტიფიკატი, ჩაბარებულია ფინალური ქვიზი ან ჩამოტვირთულია დაცული სასწავლო მასალები.</li>
              </ul>
            </div>

            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">2. გამოწერების (TOTC Pro / Pro+AI) გაუქმება</h2>
              <p className="text-xs sm:text-sm">
                გამოწერის გაუქმება ნებისმიერ დროს შეგიძლიათ გამოწერის გვერდიდან — გაუქმების შემდეგ წვდომა გრძელდება მიმდინარე გადახდილი პერიოდის ბოლომდე და მომდევნო ჩამოჭრა აღარ მოხდება.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0] flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-[#131B2E]">
                მოთხოვნის გასაგზავნად ეწვიეთ თქვენს კაბინეტს (<strong>ჩემი სწავლა → შესყიდვები &amp; დაბრუნება</strong>) ან მოგვწერეთ მისამართზე <strong>support@totc.ge</strong>.
              </div>
            </div>
          </div>
        )}

        {activeMeta.id === 'privacy-policy' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#E2E8F0] shadow-xs space-y-5 text-xs sm:text-sm text-[#464555] leading-relaxed">
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">1. რა მონაცემებს ვაგროვებთ</h2>
              <p>
                TOTC E-Learning აგროვებს მხოლოდ სასწავლო სერვისის მიწოდებისთვის აუცილებელ მონაცემებს: სახელს, ელ-ფოსტას, პროფილის ფოტოსა და ბიოს (თქვენი სურვილით), ასევე სასწავლო პროგრესს, ქვიზების შედეგებს და ვიდეოს ყურების სტატისტიკას.
              </p>
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">2. მონაცემების გამოყენება და უსაფრთხოება</h2>
              <p>
                თქვენი მონაცემები გამოიყენება კურსებზე წვდომის უზრუნველსაყოფად, პერსონალიზებული სასწავლო ანალიტიკისა (კვირის მიზანი, AI სასწავლო სტუდია) და სერტიფიკატების გენერაციისთვის. პაროლები ინახება დაშიფრული (BCrypt) სახით, ხოლო კავშირი დაცულია HTTPS/TLS-ით.
              </p>
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">3. მესამე მხარეები</h2>
              <p>
                პერსონალური მონაცემები არ იყიდება და არ გადაეცემა მესამე პირებს მარკეტინგული მიზნებისთვის. გადახდის ოპერაციები და ავტორიზაცია (Google OAuth) ხორციელდება დაცული სტანდარტებით.
              </p>
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">4. მომხმარებლის უფლებები</h2>
              <p>
                პროფილის ინფორმაციის რედაქტირება ნებისმიერ დროს შეგიძლიათ <strong>სეთინგების</strong> გვერდიდან, ხოლო ანგარიშის წაშლის ან მონაცემების მოთხოვნისთვის მოგვწერეთ: <strong>support@totc.ge</strong>.
              </p>
            </div>
          </div>
        )}

        {activeMeta.id === 'terms' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#E2E8F0] shadow-xs space-y-5 text-xs sm:text-sm text-[#464555] leading-relaxed">
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">1. ანგარიში და წვდომა</h2>
              <p>
                პლატფორმაზე რეგისტრირებული ანგარიში არის პერსონალური. აკრძალულია ანგარიშის სხვა პირებზე გაზიარება ან ავტომატიზებული სისტემებით კურსის მასალების ჩამოტვირთვა/გავრცელება.
              </p>
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">2. ინტელექტუალური საკუთრება</h2>
              <p>
                ყველა ვიდეო ლექცია, ტესტი, პრეზენტაცია და სასწავლო მასალა დაცულია საავტორო უფლებებით. შეძენილი წვდომა გაძლევთ მხოლოდ პირადი, არაკომერციული სწავლის უფლებას.
              </p>
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">3. აკადემიური კეთილსინდისიერება</h2>
              <p>
                გამოცდებისა და ქვიზების ჩაბარებისას მოქმედებს ფოკუს-მონიტორინგი. სერტიფიკატი გაიცემა მხოლოდ დადგენილი ბარიერის კეთილსინდისიერად გავლის შემდეგ.
              </p>
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-bold text-[#131B2E]">4. კორპორატიული B2B სერვისები</h2>
              <p>
                კორპორატიული ლიცენზიები რეგულირდება ორგანიზაციასთან შეთანხმებული ადგილების (Seats) რაოდენობითა და მოქმედი ხელშეკრულების ვადით.
              </p>
            </div>
          </div>
        )}

        {/* Contact Card */}
        <div className="bg-[#F2F3FF] rounded-2xl p-5 border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#4F46E5] flex items-center justify-center border border-[#E2E8F0] shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-[#131B2E]">დამატებითი კითხვები გაქვთ?</p>
              <p className="text-xs text-[#464555]">დაგვიკავშირდით: support@totc.ge</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActivePage('courses');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="px-5 py-2.5 rounded-full bg-[#4F46E5] hover:bg-[#3525CD] text-white text-xs font-bold transition-colors self-start sm:self-auto cursor-pointer"
          >
            კურსების დათვალიერება
          </button>
        </div>
      </div>
    </div>
  );
}
