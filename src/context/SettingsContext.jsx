import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

export const defaultHomeContent = {
  hero: {
    titlePart1: 'ონლაინ სწავლა',
    titlePart2: 'ახლა ბევრად მარტივია',
    description: 'TOTC არის თანამედროვე საგანმანათლებლო პლატფორმა, რომელიც გასწავლით ინტერაქტიული და პრაქტიკული მეთოდებით',
    button1Text: 'შეუერთდი უფასოდ',
    button2Text: 'ნახე როგორ მუშაობს',
    imageUrl: '/assets/hero_student_cards.png',
  },
  stats: {
    title: 'ჩვენი წარმატება',
    description: 'ათასობით სტუდენტმა უკვე გაიუმჯობესა კარიერა TOTC-ის პრაქტიკული კურსებითა და ოფიციალური სერტიფიკატებით.',
    items: [
      { number: '15K+', label: 'აქტიური სტუდენტი' },
      { number: '75%', label: 'წარმატების მაჩვენებელი' },
      { number: '35+', label: 'პრაქტიკული კურსი' },
      { number: '26', label: 'წამყვანი ექსპერტი' },
      { number: '16', label: 'წლიანი გამოცდილება' },
    ],
  },
  cloudSoftware: {
    titlePart1: 'ყველაფერი ერთ',
    titlePart2: 'ღრუბლოვან სისტემაში',
    description: 'TOTC არის მძლავრი ონლაინ პლატფორმა, რომელიც აერთიანებს ყველა ინსტრუმენტს წარმატებული სწავლებისა და ადმინისტრირებისთვის.',
    cards: [
      {
        icon: '/assets/all_in_one_billing.png',
        title: 'ონლაინ გადახდები, ინვოისები და კონტრაქტები',
        desc: 'თქვენი ორგანიზაციის ფინანსური და იურიდიული ოპერაციების მარტივი და უსაფრთხო კონტროლი. გააგზავნეთ ინვოისები მომენტალურად',
      },
      {
        icon: '/assets/all_in_one_schedule.png',
        title: 'მარტივი განრიგი და დასწრების აღრიცხვა',
        desc: 'დაგეგმეთ გაკვეთილები და დაჯავშნეთ ვირტუალური აუდიტორიები. აწარმოეთ სტუდენტების დასწრების დეტალური სტატისტიკა',
      },
      {
        icon: '/assets/all_in_one_tracking.png',
        title: 'სტუდენტებთან კომუნიკაცია',
        desc: 'ავტომატიზებული შეტყობინებები და ელ-ფოსტის მართვა ჯგუფებისა და ინდივიდუალური მსმენელებისთვის ერთ სივრცეში',
      },
    ],
  },
  whatIsTotc: {
    title: 'რა არის TOTC?',
    description: 'TOTC არის ინოვაციური საგანმანათლებლო პლატფორმა, რომელიც პედაგოგებსა და ექსპერტებს აძლევს საშუალებას შექმნან ონლაინ კურსები, მართონ დავალებები და გამოცდები, ხოლო სტუდენტებს სთავაზობს ინტერაქტიულ და პრაქტიკულ სწავლებას ერთ სივრცეში.',
    instructorCard: {
      title: 'ინსტრუქტორებისთვის',
      buttonText: 'დაიწყე სწავლება დღესვე',
      image: '/assets/instructor_card.png',
    },
    studentCard: {
      title: 'სტუდენტებისთვის',
      buttonText: 'დაიწყე სწავლა ახლავე',
      image: '/assets/student_card.png',
    },
  },
  classroom: {
    title: 'ყველაფერი, რაც ფიზიკურ აუდიტორიაშია შესაძლებელი, ხელმისაწვდომია TOTC-ში',
    description: 'TOTC-ის სასწავლო მართვის სისტემა ეხმარება ტრადიციულ და ონლაინ სკოლებს მართონ განრიგი, დასწრება, გადახდები და ვირტუალური გაკვეთილები ერთ დაცულ ღრუბლოვან სისტემაში.',
    buttonText: 'გაიგეთ მეტი',
    image: '/assets/classroom_feature.png',
  },
  features: {
    title: 'ჩვენი შესაძლებლობები',
    description: 'უნიკალური ფუნქციონალი, რომელიც სასწავლო პროცესს ბევრად უფრო ეფექტურს ხდის',
    feature1Title: 'საკლასო ოთახზე მორგებული ინტერფეისი',
    feature1Bullets: [
      'ლექტორებს აქვთ გამოყოფილი პოდიუმის სივრცე და მარტივი ნავიგაცია.',
      'ასისტენტებსა და პრეზენტატორებს მარტივად შეუძლიათ აუდიტორიის წინ გამოსვლა.',
      'ინსტრუქტორებს შეუძლიათ ერთდროულად აკონტროლონ ყველა სტუდენტი და პროგრესი.',
    ],
    feature2Title: 'ინსტრუმენტები ლექტორებისა და სტუდენტებისთვის',
    feature2Description: 'სისტემა გთავაზობთ სასწავლო ინსტრუმენტების დინამიურ ნაკრებს. ინსტრუქტორებს შეუძლიათ რეალურ დროში გასცენ დავალებები სტუდენტებისთვის შესასრულებლად.',
  },
  testimonials: {
    badge: 'შეფასებები',
    title: 'რას ამბობენ TOTC-ის კურსდამთავრებულები',
    description: 'TOTC-ს უკვე 6,800-ზე მეტი დადებითი შეფასება აქვს. ათასობით სტუდენტმა და ლექტორმა გააუმჯობესა კარიერა ჩვენი პლატფორმით.',
    buttonText: 'დაწერეთ შეფასება',
    items: [
      {
        quote: '„UI/UX კურსის გავლამდე სრულიად სხვა სფეროში ვმუშაობდი. მენტორის 1-on-1 უკუკავშირმა და რეალურმა დავალებებმა მომცა ის თავდაჯერებულობა, რომ სწავლის დასრულებიდან 1 თვეში მიმეღო შეთავაზება საერთაშორისო ფინტექ კომპანიიდან.“',
        name: 'ნინო ქავთარაძე',
        role: 'Product Designer @ Space Neobank',
        initials: 'ნქ',
        badge: 'ვერიფიცირებული',
      },
      {
        quote: '„React & Next.js კურსი გამოირჩეოდა წარმოუდგენელი პრაქტიკული სიღრმით. არანაირი მშრალი თეორია — ყველა ლექცია პირდაპირ production-ready კოდის წერა იყო. სერტიფიკატის LinkedIn-ზე გაზიარებამ დამსაქმებლები თავად მომიზიდა.“',
        name: 'ლევან გოგოლაძე',
        role: 'Frontend Developer @ EPAM Systems',
        initials: 'ლგ',
        badge: 'ვერიფიცირებული',
      },
      {
        quote: '„ჩვენი 25-კაციანი მარკეტინგის გუნდისთვის გამოვიყენეთ TOTC Business. ანალიტიკის პანელმა საშუალება მოგვცა ზუსტად გვენახა ვინ რა ტემპით პროგრესირებდა. გუნდის კვალიფიკაციის ნახტომი პირველივე კვარტალში აისახა ROI-ზე.“',
        name: 'მარიამ ჯაფარიძე',
        role: 'Head of Marketing @ TBC Pay',
        initials: 'მჯ',
        badge: 'B2B Team Lead',
      },
      {
        quote: '„AI ხელის აწევის ფუნქცია ჩემთვის ნამდვილი აღმოჩენა იყო — რთულ C# არქიტექტურულ თემებზე წამში ვიღებდი გასაგებ განმარტებებს და ფლეშქარდებით ტესტის შეცდომებს ვამუშავებდი.“',
        name: 'გიორგი ბერიძე',
        role: '.NET Backend Engineer @ BogTech',
        initials: 'გბ',
        badge: 'TOTC PRO+AI',
      },
      {
        quote: '„Figma-ს Auto-Layout და Design Systems მოდულების შემდეგ პორტფოლიოში 3 სრული პროექტი მქონდა. გასაუბრებაზე სწორედ ამ პროექტებმა გადაწყვიტა ჩემი აყვანა.“',
        name: 'ანა კაპანაძე',
        role: 'UI/UX Designer @ Redberry',
        initials: 'აკ',
        badge: 'ვერიფიცირებული',
      },
      {
        quote: '„Agile და Scrum პრაქტიკის კურსმა დამეხმარა გუნდში სპრინტების პროცესი თავიდან ბოლომდე გამემართა. ყველა თემა რეალურ ქეისებზე იყო აგებული.“',
        name: 'დავით შენგელია',
        role: 'IT Project Manager @ Silknet',
        initials: 'დშ',
        badge: 'ვერიფიცირებული',
      },
      {
        quote: '„ქართულ ენაზე ასეთი მაღალი ხარისხის ვიდეო ლექციები და სტრუქტურირებული გამოცდები იშვიათობაა. ტელეფონიდანაც და კომპიუტერიდანაც უპრობლემოდ ვსწავლობდი.“',
        name: 'თამარ ნადირაძე',
        role: 'Data Analyst @ Bank of Georgia',
        initials: 'თნ',
        badge: 'ვერიფიცირებული',
      },
      {
        quote: '„ციფრული მარკეტინგის კურსის შემდეგ ჩვენი ონლაინ მაღაზიის Meta და Google რეკლამების ROAS 2.4-ჯერ გავზარდეთ. განსაკუთრებით ძლიერი იყო GA4-ის ნაწილი.“',
        name: 'სანდრო მელიქიშვილი',
        role: 'Performance Marketer',
        initials: 'სმ',
        badge: 'ვერიფიცირებული',
      },
      {
        quote: '„B2B ლიცენზიების პანელი HR-ისთვის ძალიან მოსახერხებელია — 1 წუთში ვუგზავნი თანამშრომლებს მოწვევას და ვაკონტროლებ სერტიფიკატებს.“',
        name: 'ეკა ლომიძე',
        role: 'HR & L&D Manager @ Tegeta',
        initials: 'ელ',
        badge: 'B2B HR Lead',
      },
      {
        quote: '„PRO გამოწერით ერთდროულად რამდენიმე მიმართულება მოვსინჯე და საბოლოოდ Cloud არქიტექტურაზე შევჩერდი. საუკეთესო ინვესტიცია იყო ჩემს განათლებაში.“',
        name: 'ნიკა ხუციშვილი',
        role: 'Cloud Engineer @ Sweeft',
        initials: 'ნხ',
        badge: 'TOTC PRO',
      },
    ],
  },
  news: {
    title: 'ბოლო სიახლეები და რესურსები',
    description: 'გაეცანით TOTC-ის განვითარებას და სიახლეებს საგანმანათლებლო ტექნოლოგიებში',
  },
  learningPaths: {
    enabled: true,
    badge: 'სასწავლო მიმართულებები',
    title: 'აირჩიე შენი პროფესიული ბილიკი',
    subtitle: 'თითოეული მიმართულება გაერთიანებულია პრაქტიკულ მოდულებად — დამწყებიდან სენიორ დონემდე.',
    buttonText: 'ყველა მიმართულება',
    customCards: [],
  },
  mentors: {
    enabled: true,
    badge: 'პრაქტიკოსი ექსპერტები',
    title: 'გაიცანი TOTC-ის ტოპ ინსტრუქტორები',
    subtitle: 'ისწავლე სპეციალისტებისგან, რომლებიც ყოველდღიურად ქმნიან რეალურ პროდუქტებს წამყვან ტექ-კომპანიებში.',
    verificationText: 'ყველა ლექტორი გადის ავტორიზაციას',
    mode: 'auto', // 'auto' | 'custom'
    customMentors: [],
  },
  faq: {
    enabled: true,
    badge: 'ხშირი კითხვები',
    title: 'გაქვთ შეკითხვა?',
    highlightTitle: 'პასუხები აქვეა',
    subtitle: 'შევაგროვეთ ყველაზე გავრცელებული კითხვები სწავლის პროცესზე, სერტიფიკატებზე, გამოწერაზე და კორპორატიულ პაკეტებზე.',
    ctaBadge: 'დაიწყე დღესვე',
    ctaTitle: 'მზად ხარ სასურველი კურსის ან PRO წვდომის ასარჩევად?',
    ctaPrimaryText: 'კურსების ნახვა',
    ctaSecondaryText: 'ტარიფები & PRO',
    items: [
      {
        id: 'cert',
        category: 'სწავლა & სერტიფიკატი',
        question: 'როგორ გაიცემა სერტიფიკატი კურსის დასრულების შემდეგ?',
        answer: 'ვიდეო ლექციების სრულად გავლისა და ფინალური ტესტის წარმატებით ჩაბარებისთანავე სერტიფიკატი ავტომატურად გენერირდება თქვენს კაბინეტში. მას აქვს უნიკალური ID კოდი და პირდაპირი ღილაკი LinkedIn პროფილში დასამატებლად.',
      },
      {
        id: 'pro-vs-single',
        category: 'ფასები & Pro',
        question: 'რა განსხვავებაა ერთჯერად კურსსა და TOTC PRO გამოწერას შორის?',
        answer: 'ერთჯერადი შეძენისას კონკრეტულ კურსზე გეძლევათ მუდმივი წვდომა. ხოლო TOTC PRO (და PRO + AI) გამოწერით იხსნება კატალოგის ყველა პრემიუმ კურსი, მასტერკლასი და ყოველთვიურად დამატებული ახალი გაკვეთილები ერთ ფასად.',
      },
      {
        id: 'ai-mentor',
        category: 'სწავლა & სერტიფიკატი',
        question: 'როგორ მუშაობს AI ხელის აწევა და პერსონალური ფლეშქარდები?',
        answer: 'ვიდეოს ყურებისას ნებისმიერ წამზე შეგიძლიათ დააჭიროთ „AI ახსნას“ და მიიღოთ კონკრეტული მონაკვეთის მყისიერი განმარტება. გამოცდაზე დაშვებული შეცდომები კი ავტომატურად იქცევა სავარჯიშო ფლეშქარდებად სუსტი თემების გამოსასწორებლად.',
      },
      {
        id: 'cancel-refund',
        category: 'ფასები & Pro',
        question: 'შემიძლია გამოწერის გაუქმება ან თანხის დაბრუნება?',
        answer: 'დიახ — გამოწერის გაუქმება შეგიძლიათ ნებისმიერ დროს პარამეტრებიდან ზედმეტი პროცედურების გარეშე. ინდივიდუალურ კურსებზე მოქმედებს პლატფორმის გამჭვირვალე დაბრუნების პოლიტიკა.',
      },
      {
        id: 'b2b',
        category: 'B2B გუნდები',
        question: 'როგორ ერთვებიან კომპანიები B2B კორპორატიულ პროგრამაში?',
        answer: 'კომპანია არჩევს თანამშრომლების ადგილების (Seats) რაოდენობას, იღებს HR კომპანიის პანელს წევრების მოსაწვევად და ინვოისების სამართავად. თანამშრომლები შემოდიან ელ-ფოსტის ბმულით და იღებენ მყისიერ წვდომას კურსებზე.',
      },
      {
        id: 'devices',
        category: 'სწავლა & სერტიფიკატი',
        question: 'რამდენ მოწყობილობაზე შემიძლია ანგარიშის გამოყენება?',
        answer: 'ერთ ანგარიშზე შეგიძლიათ მიაბათ მაქსიმუმ 4 მოწყობილობა (მაგ. სახლის კომპიუტერი, ლეპტოპი, ტელეფონი) და მართოთ ისინი პარამეტრებიდან. საავტორო უფლებების დასაცავად ვიდეოს ყურება ერთდროულად შესაძლებელია 1 მოწყობილობაზე.',
      },
    ],
  },
};

export const defaultMembershipContent = {
  header: {
    badgeText: 'შეუზღუდავი სწავლების პაკეტი',
    title: 'მარტივი, სრული წვდომის წევრობა',
    subtitle: 'გამოიწერეთ ერთხელ და გახსენით ყველა კურსი, ვიდეო გაკვეთილი და სერტიფიკატი მთელ TOTC პლატფორმაზე.',
    monthlyBillingText: 'ყოველთვიური გადახდა',
    annualBillingText: 'წლიური გადახდა',
    discountBadge: 'დაზოგე 25%',
    guaranteeText: '14-დღიანი თანხის დაბრუნების გარანტია. გაუქმება ნებისმიერ დროს.',
  },
  plans: [
    {
      id: 'free',
      planId: 'Free',
      name: 'უფასო სტარტერი',
      monthlyPrice: 0,
      annualMonthlyPrice: 0,
      annualFullPrice: 0,
      currency: '₾',
      periodText: 'უფასო სამუდამოდ',
      desc: 'იდეალურია დამწყები მსმენელებისთვის შესავალი ონლაინ გაკვეთილების გასაცნობად.',
      features: [
        'წვდომა უფასო შესავალ საჩვენებელ ლექციებზე',
        'სტანდარტული სასწავლო ფორუმები და დისკუსიები',
        'წვდომა მობილურიდან და კომპიუტერიდან',
        'შეზღუდული ტესტირებები (თვეში 3 ტესტი)',
      ],
      buttonText: 'მიმდინარე უფასო პაკეტი',
      buttonStyle: 'secondary',
      isPopular: false,
      isEnabled: true,
    },
    {
      id: 'pro',
      planId: 'Pro',
      name: 'სტუდენტური Pro სრული წვდომა',
      monthlyPrice: 65,
      annualMonthlyPrice: 49,
      annualFullPrice: 588,
      currency: '₾',
      periodText: '/ თვეში',
      desc: 'გახსენით შეუზღუდავი წვდომა ყველა კურსზე, ვორქშოპზე და სერტიფიკატზე.',
      features: [
        '✨ შეუზღუდავი მყისიერი წვდომა კატალოგის ყველა კურსზე',
        'პირდაპირი ვიდეო ჩართვები ინსტრუქტორებთან',
        'ავტომატური შეფასების და პროგრესის კონტროლი',
        'ინდივიდუალური პრივატული კონსულტაციები',
        'ოფიციალური ვერიფიცირებული სერტიფიკატები',
        'ოფლაინ მასალებისა და კოდის ფაილების ჩამოტვირთვა',
      ],
      buttonText: 'Pro სრული წვდომის გააქტიურება',
      buttonStyle: 'primary',
      isPopular: true,
      isEnabled: true,
    },
    {
      id: 'enterprise',
      planId: 'Enterprise',
      name: 'ორგანიზაცია / კამპუსი',
      monthlyPrice: 279,
      annualMonthlyPrice: 229,
      annualFullPrice: 2748,
      currency: '₾',
      periodText: '/ მომხმარებელი / თვეში',
      desc: 'შექმნილია სკოლებისთვის, უნივერსიტეტებისა და კორპორატიული აკადემიებისთვის.',
      features: [
        'სრული Zoom API და LMS ინტეგრაცია (Canvas, Blackboard)',
        'შეუზღუდავი სტუდენტური სიები და დასწრების აღრიცხვა',
        'ადმინისტრაციული ანალიტიკის პანელი',
        'ორგანიზაციის ბრენდირება და ქვედომენი',
        '24/7 პრიორიტეტული მხარდაჭერა და დანერგვის მენეჯერი',
      ],
      buttonText: 'კორპორატიული პაკეტის გააქტიურება',
      buttonStyle: 'dark',
      isPopular: false,
      isEnabled: true,
    },
  ],
  aiSection: {
    isEnabled: true,
    monthlyAddonPrice: 20,
    annualMonthlyAddonPrice: 17,
    name: 'Pro + AI სრული პაკეტი',
    desc: 'ყველა კურსზე შეუზღუდავი წვდომა + პერსონალური AI ასისტენტი ერთ პაკეტში.',
    buttonText: 'Pro + AI-ს გააქტიურება',
    extraFeatures: [
      '🤖 24/7 AI მენტორი ყველა გაკვეთილში',
      '📝 გაკვეთილების მყისიერი შეჯამება და კონსპექტები',
      '🎯 ტესტების შეცდომების ანალიზი და მინიშნებები',
    ],
  },
};

const defaultSettings = {
  logoUrl: '',
  siteName: 'TOTC',
  heroTitle: 'ისწავლეთ ონლაინ შეუზღუდავად',
  heroSubtitle: 'თანამედროვე საგანმანათლებლო პლატფორმა პროფესიონალური კურსებით, სერტიფიკატებითა და ინტერაქტიული ლექციებით.',
  contactEmail: 'support@totc.edu.ge',
  contactPhone: '+995 32 200 00 00',
  footerText: 'ვირტუალური საკლასო ოთახი და ონლაინ განათლების სისტემა',
  instructorReferralShare: 80,
  platformReferralShare: 20,
  instructorOrganicShare: 60,
  platformOrganicShare: 40,
  subscriptionPoolShare: 80,
  platformSubscriptionShare: 20,
  minimumPayoutThreshold: 50,
  payoutScheduleDays: '5-10',
  refundBufferDays: 14,
  homeContent: defaultHomeContent,
  membershipContent: defaultMembershipContent,
  achievementRewards: [
    { levelNumber: 1, levelTitle: 'დამწყები მკვლევარი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 1-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 2, levelTitle: 'აქტიური სტუდენტი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 2-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 3, levelTitle: 'პრაქტიკოსი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 3-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 4, levelTitle: 'პროფესიონალი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 4-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 5, levelTitle: 'TOTC ექსპერტი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 5-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
  ],
};

export const defaultAchievementRewards = defaultSettings.achievementRewards;

const SettingsContext = createContext({
  settings: defaultSettings,
  loading: true,
  refreshSettings: async () => {},
  updateSettings: async () => {},
  updateHomeContent: async () => {},
  updateMembershipContent: async () => {},
  updateAchievementRewards: async () => {},
});

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(defaultSettings);
  const [loading, setLoading] = useState(true);

  const fetchSettings = useCallback(async () => {
    try {
      const data = await api.settings.get();
      if (data) {
        let parsedHome = defaultHomeContent;
        if (data.homeContentJson) {
          try {
            const parsed = JSON.parse(data.homeContentJson);
            parsedHome = {
              hero: { ...defaultHomeContent.hero, ...(parsed.hero || {}) },
              stats: { ...defaultHomeContent.stats, ...(parsed.stats || {}) },
              cloudSoftware: { ...defaultHomeContent.cloudSoftware, ...(parsed.cloudSoftware || {}) },
              whatIsTotc: { ...defaultHomeContent.whatIsTotc, ...(parsed.whatIsTotc || {}) },
              classroom: { ...defaultHomeContent.classroom, ...(parsed.classroom || {}) },
              features: { ...defaultHomeContent.features, ...(parsed.features || {}) },
              testimonials: {
                ...defaultHomeContent.testimonials,
                ...(parsed.testimonials || {}),
                items: Array.isArray(parsed.testimonials?.items) && parsed.testimonials.items.length > 0
                  ? parsed.testimonials.items
                  : defaultHomeContent.testimonials.items,
              },
              news: { ...defaultHomeContent.news, ...(parsed.news || {}) },
              learningPaths: { ...defaultHomeContent.learningPaths, ...(parsed.learningPaths || {}) },
              mentors: { ...defaultHomeContent.mentors, ...(parsed.mentors || {}) },
              faq: {
                ...defaultHomeContent.faq,
                ...(parsed.faq || {}),
                items: Array.isArray(parsed.faq?.items) && parsed.faq.items.length > 0
                  ? parsed.faq.items
                  : defaultHomeContent.faq.items,
              },
            };
          } catch (e) {
            console.warn('Could not parse homeContentJson:', e.message);
          }
        }

        let parsedMembership = defaultMembershipContent;
        if (data.membershipContentJson) {
          try {
            const parsedMem = JSON.parse(data.membershipContentJson);
            parsedMembership = {
              header: { ...defaultMembershipContent.header, ...(parsedMem.header || {}) },
              plans: Array.isArray(parsedMem.plans) && parsedMem.plans.length > 0 
                ? parsedMem.plans 
                : defaultMembershipContent.plans,
              aiSection: {
                ...defaultMembershipContent.aiSection,
                ...(parsedMem.aiSection || {}),
                extraFeatures: Array.isArray(parsedMem.aiSection?.extraFeatures) && parsedMem.aiSection.extraFeatures.length > 0
                  ? parsedMem.aiSection.extraFeatures
                  : defaultMembershipContent.aiSection.extraFeatures,
              },
            };
          } catch (e) {
            console.warn('Could not parse membershipContentJson:', e.message);
          }
        }

        let parsedRewards = defaultSettings.achievementRewards;
        if (data.achievementRewardsJson) {
          try {
            const rawRewards = JSON.parse(data.achievementRewardsJson);
            if (Array.isArray(rawRewards) && rawRewards.length > 0) {
              parsedRewards = defaultSettings.achievementRewards.map((def) => {
                const match = rawRewards.find((r) => Number(r.levelNumber) === def.levelNumber);
                return match ? { ...def, ...match } : def;
              });
            }
          } catch (e) {
            console.warn('Could not parse achievementRewardsJson:', e.message);
          }
        }

        setSettings({
          logoUrl: data.logoUrl || '',
          siteName: data.siteName || 'TOTC',
          heroTitle: data.heroTitle || defaultSettings.heroTitle,
          heroSubtitle: data.heroSubtitle || defaultSettings.heroSubtitle,
          contactEmail: data.contactEmail || defaultSettings.contactEmail,
          contactPhone: data.contactPhone || defaultSettings.contactPhone,
          footerText: data.footerText || defaultSettings.footerText,
          instructorReferralShare: data.instructorReferralShare ?? 80,
          platformReferralShare: data.platformReferralShare ?? 20,
          instructorOrganicShare: data.instructorOrganicShare ?? 60,
          platformOrganicShare: data.platformOrganicShare ?? 40,
          subscriptionPoolShare: data.subscriptionPoolShare ?? 80,
          platformSubscriptionShare: data.platformSubscriptionShare ?? 20,
          minimumPayoutThreshold: data.minimumPayoutThreshold ?? 50,
          payoutScheduleDays: data.payoutScheduleDays || '5-10',
          refundBufferDays: data.refundBufferDays ?? 14,
          homeContent: parsedHome,
          membershipContent: parsedMembership,
          achievementRewards: parsedRewards,
        });
      }
    } catch (err) {
      console.warn('Could not load site settings from API, using defaults:', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSettings = async (newData) => {
    const payload = { ...newData };
    if (payload.homeContent) {
      payload.homeContentJson = JSON.stringify(payload.homeContent);
      delete payload.homeContent;
    }
    if (payload.membershipContent) {
      payload.membershipContentJson = JSON.stringify(payload.membershipContent);
      delete payload.membershipContent;
    }
    if (payload.achievementRewards) {
      payload.achievementRewardsJson = JSON.stringify(payload.achievementRewards);
      delete payload.achievementRewards;
    }
    const updated = await api.settings.update(payload);
    await fetchSettings();
    return updated;
  };

  const updateHomeContent = async (newHomeContent) => {
    const updated = await api.settings.update({
      homeContentJson: JSON.stringify(newHomeContent),
    });
    await fetchSettings();
    return updated;
  };

  const updateMembershipContent = async (newMembershipContent) => {
    const updated = await api.settings.update({
      membershipContentJson: JSON.stringify(newMembershipContent),
    });
    await fetchSettings();
    return updated;
  };

  const updateAchievementRewards = async (newRewards) => {
    const updated = await api.settings.update({
      achievementRewardsJson: JSON.stringify(newRewards),
    });
    await fetchSettings();
    return updated;
  };

  return (
    <SettingsContext.Provider
      value={{
        settings,
        loading,
        refreshSettings: fetchSettings,
        updateSettings,
        updateHomeContent,
        updateMembershipContent,
        updateAchievementRewards,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
