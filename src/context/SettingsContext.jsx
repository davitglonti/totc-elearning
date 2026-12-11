import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, resolveBackendUrl } from '../services/api';
import { BLOG_POSTS } from '../data/blogPosts';

export const defaultHomeContent = {
  hero: {
    titlePart1: 'ონლაინ სწავლა',
    titlePart2: 'ახლა ბევრად მარტივია',
    description: 'UnarAi არის თანამედროვე საგანმანათლებლო პლატფორმა, რომელიც გასწავლით ინტერაქტიული და პრაქტიკული მეთოდებით',
    button1Text: 'შეუერთდი უფასოდ',
    button2Text: 'ნახე როგორ მუშაობს',
    imageUrl: '/assets/hero_student_cards.png',
  },
  stats: {
    title: 'ჩვენი წარმატება',
    description: 'ათასობით სტუდენტმა უკვე გაიუმჯობესა კარიერა UnarAi-ს პრაქტიკული კურსებითა და ოფიციალური სერტიფიკატებით.',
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
    description: 'UnarAi არის მძლავრი ონლაინ პლატფორმა, რომელიც აერთიანებს ყველა ინსტრუმენტს წარმატებული სწავლებისა და ადმინისტრირებისთვის.',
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
    title: 'რა არის UnarAi?',
    description: 'UnarAi არის ინოვაციური საგანმანათლებლო პლატფორმა, რომელიც პედაგოგებსა და ექსპერტებს აძლევს საშუალებას შექმნან ონლაინ კურსები, მართონ დავალებები და გამოცდები, ხოლო სტუდენტებს სთავაზობს ინტერაქტიულ და პრაქტიკულ სწავლებას ერთ სივრცეში.',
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
    title: 'ყველაფერი, რაც ფიზიკურ აუდიტორიაშია შესაძლებელი, ხელმისაწვდომია UnarAi-ში',
    description: 'UnarAi-ს სასწავლო მართვის სისტემა ეხმარება ტრადიციულ და ონლაინ სკოლებს მართონ განრიგი, დასწრება, გადახდები და ვირტუალური გაკვეთილები ერთ დაცულ ღრუბლოვან სისტემაში.',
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
    title: 'რას ამბობენ UnarAi-ს კურსდამთავრებულები',
    description: 'UnarAi-ს უკვე 6,800-ზე მეტი დადებითი შეფასება აქვს. ათასობით სტუდენტმა და ლექტორმა გააუმჯობესა კარიერა ჩვენი პლატფორმით.',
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
        quote: '„ჩვენი 25-კაციანი მარკეტინგის გუნდისთვის გამოვიყენეთ UnarAi Business. ანალიტიკის პანელმა საშუალება მოგვცა ზუსტად გვენახა ვინ რა ტემპით პროგრესირებდა. გუნდის კვალიფიკაციის ნახტომი პირველივე კვარტალში აისახა ROI-ზე.“',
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
        badge: 'UNARAI PRO+AI',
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
        badge: 'UNARAI PRO',
      },
    ],
  },
  news: {
    title: 'ბოლო სიახლეები და რესურსები',
    description: 'გაეცანით UnarAi-ს განვითარებას და სიახლეებს საგანმანათლებლო ტექნოლოგიებში',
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
    title: 'გაიცანი UnarAi-ს ტოპ ინსტრუქტორები',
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
        question: 'რა განსხვავებაა ერთჯერად კურსსა და UnarAi PRO გამოწერას შორის?',
        answer: 'ერთჯერადი შეძენისას კონკრეტულ კურსზე გეძლევათ მუდმივი წვდომა. ხოლო UnarAi PRO (და PRO + AI) გამოწერით იხსნება კატალოგის ყველა პრემიუმ კურსი, მასტერკლასი და ყოველთვიურად დამატებული ახალი გაკვეთილები ერთ ფასად.',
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
  socialLinks: {
    facebook: 'https://facebook.com',
    instagram: 'https://instagram.com',
    linkedin: 'https://linkedin.com',
    youtube: 'https://youtube.com',
    discord: 'https://discord.com',
  },
  aiStudio: {
    enabled: true,
    style: {
      theme: 'obsidian',
      accent: 'violet',
      sectionBg: 'white',
      layout: 'split-5-7',
    },
    badge: 'UnarAi — AI სასწავლო სტუდია',
    title: 'ხელოვნური ინტელექტი, რომელიც ყოველ ლექციაზე გვერდით გყავს',
    subtitle:
      'უბრალო ვიდეო ჩანაწერების ნაცვლად, თითოეულ კურსს მოჰყვება ჩაშენებული AI სტუდია — მომენტალური ახსნით, კონსპექტებით, პერსონალური პროექტითა და სასერტიფიკაციო ტესტებით.',
    primaryButtonGuest: 'სცადე AI სტუდია უფასოდ',
    primaryButtonAuth: 'ჩემს სწავლაზე გადასვლა',
    secondaryButton: 'კურსების ნახვა',
    footerLeft: 'ჩაშენებულია პირდაპირ ვიდეო პლეერში',
    footerRight: '24/7 ხელმისაწვდომი',
    features: [
      {
        id: 'explain',
        icon: 'sparkles',
        previewType: 'explain',
        badge: 'მულტიმოდალური AI',
        title: '„AI ახსნა“ ვიდეოს ნებისმიერ წამზე',
        shortTitle: 'ვიდეოს AI ახსნა',
        description:
          'დააპაუზე ლექცია გაუგებარ მომენტზე — AI აანალიზებს ზუსტად იმ ეკრანის კადრს და წინა 90 წამის კონტექსტს, შემდეგ კი მარტივად გიხსნის დეტალურად.',
        highlights: ['კადრისა და ბოლო 90 წამის ანალიზი', 'კითხვა-პასუხი ქართულ ენაზე'],
      },
      {
        id: 'summary',
        icon: 'file',
        previewType: 'summary',
        badge: 'ჭკვიანი ნავიგაცია',
        title: 'ავტომატური კონსპექტი, თავები და ძიება',
        shortTitle: 'კონსპექტი და თავები',
        description:
          'ყოველი ვიდეო ლექცია ავტომატურად იშლება მთავარ თემებად, კლიკებად თაიმსტემპებად და სრულ ტექსტად — საჭირო ადგილს წამებში იპოვი.',
        highlights: ['თავებად დაყოფილი ვიდეო პლეერი', 'სწრაფი ძიება მთელი კურსის მასშტაბით'],
      },
      {
        id: 'project',
        icon: 'folder',
        previewType: 'project',
        badge: 'პრაქტიკული გამოცდილება',
        title: 'პერსონალური პროექტი და პრაქტიკული მაგალითები',
        shortTitle: 'პროექტი და მაგალითები',
        description:
          'აირჩიე შენთვის საინტერესო პროექტი და ყოველი ახალი გაკვეთილი ეტაპობრივად აგაწყობინებს მას — დამატებითი 5–6 მაგალითითა და ახსნით.',
        highlights: ['შენს იდეაზე მორგებული ეტაპები', 'პრაქტიკული ამოცანები პასუხებით'],
      },
      {
        id: 'exam',
        icon: 'brain',
        previewType: 'exam',
        badge: 'ცოდნის გამყარება',
        title: 'სასერტიფიკაციო AI ტესტები და ფლეშბარათები',
        shortTitle: 'ტესტები და ფლეშბარათები',
        description:
          'საერთაშორისო სტანდარტის კონცეპტუალური გამოცდები და შენს შეცდომებზე ავტომატურად აწყობილი სმარტ ფლეშბარათები სუსტი თემების დასახვეწად.',
        highlights: ['სცენარზე დაფუძნებული საგამოცდო ბანკი', 'შეცდომებიდან შექმნილი ფლეშბარათები'],
      },
    ],
    previews: {
      explain: {
        mode: 'code',
        imageUrl: '',
        moduleTitle: 'მოდული 3: არქიტექტურა და Async ნაკადი',
        fileName: 'CacheMiddleware.cs',
        pauseLabel: 'დაპაუზებულია · 14:28',
        codeLine1: 'var cached = await cache.GetAsync(key);',
        codeLine2: 'if (cached != null) return cached;',
        codeLine3: 'var fresh = await next();',
        currentTime: '14:28',
        totalTime: '38:10',
        aiButtonLabel: 'AI ახსნა',
        explanationTitle: 'AI ახსნა · 14:28 მომენტი',
        explanationBadge: 'კადრი + ბოლო 90 წმ',
        explanationText:
          'ამ მომენტში ვამოწმებთ, ინახება თუ არა პასუხი ქეშში — თუ cached უკვე არსებობს, სერვერი ბაზას საერთოდ აღარ ეკითხება და შედეგს მყისიერად აბრუნებს.',
      },
      summary: {
        headerTitle: 'ლექციის თავები (დააკლიკე გადასასვლელად)',
        searchLabel: 'ძიება: „ოპტიმიზაცია“',
        summaryLabel: 'AI კონსპექტი · არჩეული მონაკვეთი',
        chapters: [
          { time: '00:00', title: 'ამოცანის დასმა და სისტემის სტრუქტურა', duration: '06:15', summary: 'განხილულია სისტემის მოთხოვნები, მოდულების დაყოფა და კომპონენტებს შორის კავშირი.' },
          { time: '06:15', title: 'მონაცემთა ნაკადი და მდგომარეობის მართვა', duration: '08:13', summary: 'ნაჩვენებია, როგორ მოძრაობს მონაცემი API-დან ინტერფეისამდე ზედმეტი დუბლირების გარეშე.' },
          { time: '14:28', title: 'ოპტიმიზაცია და რეალური ქეისის გარჩევა', duration: '11:40', summary: 'დეტალურად ირჩევა რეალური წარმადობის პრობლემა, ბაზის ინდექსირება და პასუხის დროის 3x დაჩქარება.' },
          { time: '26:08', title: 'შეჯამება და პრაქტიკული დავალება', duration: '05:22', summary: 'მთავარი დასკვნები, ჩამოსატვირთი ჩექლისტი და მომდევნო ნაბიჯის პრაქტიკული დავალება.' },
        ],
      },
      project: {
        projectLabel: 'შენი პერსონალური კურსის პროექტი',
        stageLabel: 'ეტაპი 3 / 6',
        projectTitle: 'პირადი ფინანსებისა და ბიუჯეტის სმარტ პლატფორმა',
        projectTask: 'ამ გაკვეთილის დავალება: დაამატე ტრანზაქციების ფილტრაცია კატეგორიების მიხედვით და შეინახე მომხმარებლის თვიური ლიმიტები.',
        examplesHeader: 'AI პრაქტიკული მაგალითები პასუხებით',
        examples: [
          {
            title: 'მაგალითი 1: API მოთხოვნის ქეშირება',
            prompt: 'როგორ შევამციროთ სერვერზე განმეორებითი მოთხოვნები მომხმარებლის პროფილის ჩატვირთვისას?',
            answer: 'გამოიყენეთ TTL-ზე დაფუძნებული ქეში და ინვალიდაცია მხოლოდ პროფილის განახლების მომენტში — დაყოვნება მცირდება ~70%-ით.',
          },
          {
            title: 'მაგალითი 2: კომპონენტის რენდერის ოპტიმიზაცია',
            prompt: 'როდის იწვევს დიდი სიის ფილტრაცია ინტერფეისის შენელებას და როგორ მოვაგვაროთ?',
            answer: 'მემოიზაციით და debounce-ით ძიების ველზე, რათა ყოველ სიმბოლოზე მთელი სია ხელახლა არ გადაითვალოს.',
          },
        ],
      },
      exam: {
        questionBadge: 'ინტერაქტიული AI ფლეშბარათი',
        answerBadge: 'სწორი პასუხი და ახსნა',
        question: 'მაღალი დატვირთვის API-ში რომელი მექანიზმი იცავს სერვერს ერთი IP-დან ჭარბი მოთხოვნებისგან?',
        topicHint: 'შექმნილია შენი წინა საგამოცდო შეცდომის საფუძველზე · თემა: API Security',
        answerTitle: 'Rate Limiting (მოთხოვნების სიხშირის შეზღუდვა)',
        answerBody: 'Rate Limiting განსაზღვრავს კონკრეტულ დროში დაშვებულ მაქსიმალურ მოთხოვნებს და ლიმიტის გადაჭარბებისას აბრუნებს 429 Too Many Requests სტატუსს.',
        card1Label: 'საგამოცდო სტანდარტი',
        card1Title: '25-კითხვიანი სასერტიფიკაციო ბანკი',
        card1Desc: 'ყოველ მცდელობაზე უნიკალური კონცეპტუალური კითხვები',
        card2Label: 'პერსონალური ანალიტიკა',
        card2Title: 'სუსტი თემების ავტომატური აღმოჩენა',
        card2Desc: 'შეცდომები ავტომატურად იქცევა სავარჯიშო ბარათებად',
      },
    },
  },
};

export const defaultMembershipContent = {
  header: {
    badgeText: 'შეუზღუდავი სწავლების პაკეტი',
    title: 'მარტივი, სრული წვდომის წევრობა',
    subtitle: 'გამოიწერეთ ერთხელ და გახსენით ყველა კურსი, ვიდეო გაკვეთილი და სერტიფიკატი მთელ UnarAi პლატფორმაზე.',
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
  darkLogoUrl: '',
  faviconUrl: '',
  videoWatermarkUrl: '',
  siteName: 'UnarAi',
  heroTitle: 'ისწავლეთ ონლაინ შეუზღუდავად',
  heroSubtitle: 'თანამედროვე საგანმანათლებლო პლატფორმა პროფესიონალური კურსებით, სერტიფიკატებითა და ინტერაქტიული ლექციებით.',
  contactEmail: 'support@unarai.ge',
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
  blogPosts: BLOG_POSTS,
  achievementRewards: [
    { levelNumber: 1, levelTitle: 'დამწყები მკვლევარი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 1-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 2, levelTitle: 'აქტიური სტუდენტი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 2-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 3, levelTitle: 'პრაქტიკოსი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 3-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 4, levelTitle: 'პროფესიონალი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 4-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
    { levelNumber: 5, levelTitle: 'UnarAi ექსპერტი', rewardEnabled: false, rewardType: 'open', rewardTitle: 'ჯილდო მალე დაემატება', rewardDescription: 'დონე 5-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს', rewardValue: 0 },
  ],
  partners: [
    {
      id: 'bog',
      name: 'საქართველოს ბანკი',
      monogram: 'BOG',
      logoUrl: '',
      categoryLabel: 'ფინტექი და ბანკინგი',
      since: '2023',
      accentFrom: '#FF6B00',
      accentTo: '#FF9E2C',
      featured: true,
      isActive: true,
      metrics: ['140+ დასაქმებული სტუდენტი', 'კორპორატიული აკადემია', 'Data & AI ტრეკი'],
      quote: 'UnarAi-ს კურსდამთავრებულები რეალური პორტფოლიოთი და პრაქტიკული გამოცდილებით გამოირჩევიან, რაც გუნდში ინტეგრაციას მნიშვნელოვნად აჩქარებს.',
      quoteAuthor: 'ტალანტების მოზიდვის და განვითარების დეპარტამენტი',
    },
    {
      id: 'tbc',
      name: 'TBC ბანკი',
      monogram: 'TBC',
      logoUrl: '',
      categoryLabel: 'ფინტექი და ბანკინგი',
      since: '2023',
      accentFrom: '#00AEEF',
      accentTo: '#2563EB',
      featured: true,
      isActive: true,
      metrics: ['180+ კურსდამთავრებული', 'Agile & UI/UX მენტორობა', 'B2B ლიცენზიები'],
      quote: 'პრაქტიკული დავალებები და AI მენტორის მხარდაჭერა სტუდენტებს სწავლის პროცესშივე საწარმოო სტანდარტებზე ამზადებს.',
      quoteAuthor: 'TBC ტექნოლოგიური აკადემიის პარტნიორობა',
    },
    {
      id: 'epam',
      name: 'EPAM Systems',
      monogram: 'EPAM',
      logoUrl: '',
      categoryLabel: 'ტექნოლოგიები & IT',
      since: '2024',
      accentFrom: '#1E293B',
      accentTo: '#7C3AED',
      featured: true,
      isActive: true,
      metrics: ['საერთაშორისო სტანდარტი', 'Senior Tech მენტორები', 'Capstone პროექტები'],
      quote: 'UnarAi-სთან თანამშრომლობით ვაძლიერებთ ადგილობრივ საინჟინრო ეკოსისტემას და ვამზადებთ გლობალური ბაზრისთვის მზა დეველოპერებს.',
      quoteAuthor: 'EPAM Georgia Engineering Hub',
    },
    {
      id: 'silknet',
      name: 'სილქნეტი',
      monogram: 'SLK',
      logoUrl: '',
      categoryLabel: 'ტელეკომი & ბიზნესი',
      since: '2024',
      accentFrom: '#0D9488',
      accentTo: '#00C896',
      featured: true,
      isActive: true,
      metrics: ['450+ გადამზადებული თანამშრომელი', 'HR ანალიტიკა', 'ციფრული უნარები'],
      quote: 'ერთიანი კორპორატიული პანელი საშუალებას გვაძლევს რეალურ დროში ვმართოთ გუნდების პროგრესი და სერტიფიცირება.',
      quoteAuthor: 'კორპორატიული განვითარების მიმართულება',
    },
    {
      id: 'tegeta',
      name: 'თეგეტა ჰოლდინგი',
      monogram: 'TGT',
      logoUrl: '',
      categoryLabel: 'ტელეკომი & ბიზნესი',
      since: '2024',
      accentFrom: '#1D4ED8',
      accentTo: '#38BDF8',
      featured: true,
      isActive: true,
      metrics: ['300+ აქტიური ლიცენზია', 'ERP & ბიზნეს ანალიტიკა', 'სერთიფიცირებული გუნდი'],
      quote: 'თანამშრომლების გადამზადების სისწრაფე და პრაქტიკული ქეისები უშუალოდ აისახა ოპერაციულ ეფექტიანობაზე.',
      quoteAuthor: 'Tegeta Academy & HR Team',
    },
    {
      id: 'btu',
      name: 'BTU უნივერსიტეტი',
      monogram: 'BTU',
      logoUrl: '',
      categoryLabel: 'უნივერსიტეტები & კამპუსი',
      since: '2023',
      accentFrom: '#6D28D9',
      accentTo: '#EC4899',
      featured: false,
      isActive: true,
      metrics: ['1,200+ ჩართული სტუდენტი', 'ერთობლივი ჰაკათონები', 'კარიერული დღეები'],
      quote: 'ინდუსტრიაზე მორგებული პრაქტიკული მოდულები სტუდენტებს უნივერსიტეტიდანვე აძლევს რეალურ კარიერულ უპირატესობას.',
      quoteAuthor: 'აკადემიური პარტნიორობის ოფისი',
    },
    {
      id: 'kiu',
      name: 'KIU კამპუსი',
      monogram: 'KIU',
      logoUrl: '',
      categoryLabel: 'უნივერსიტეტები & კამპუსი',
      since: '2025',
      accentFrom: '#0F172A',
      accentTo: '#0EA5E9',
      featured: false,
      isActive: true,
      metrics: ['სტემ ჰაკათონები', 'ალგორითმების ლაბი', 'საერთაშორისო მენტორები'],
      quote: 'ძლიერი თეორიული ბაზის და UnarAi-ს ინდუსტრიული პრაქტიკის სინთეზი საუკეთესო შედეგებს იძლევა.',
      quoteAuthor: 'კომპიუტერული მეცნიერებების მიმართულება',
    },
    {
      id: 'leavingstone',
      name: 'Leavingstone Tech',
      monogram: 'LVS',
      logoUrl: '',
      categoryLabel: 'ტექნოლოგიები & IT',
      since: '2024',
      accentFrom: '#E11D48',
      accentTo: '#F97316',
      featured: false,
      isActive: true,
      metrics: ['რეალური კლიენტ-ბრიფები', 'პორტფოლიო რევიუ', 'კრეატიული მენტორობა'],
      quote: 'სტუდენტების მიერ შესრულებული ნამუშევრები რეგულარულად ხვდება ჩვენი სტაჟირების ფინალისტებში.',
      quoteAuthor: 'დიზაინისა და ტექნოლოგიების გუნდი',
    },
    {
      id: 'liberty',
      name: 'ლიბერთი ბანკი',
      monogram: 'LBT',
      logoUrl: '',
      categoryLabel: 'ფინტექი და ბანკინგი',
      since: '2025',
      accentFrom: '#047857',
      accentTo: '#34D399',
      featured: false,
      isActive: true,
      metrics: ['220+ სერტიფიკატი', 'QA & Frontend ტრეკი', 'გუნდური სწავლება'],
      quote: 'ინდივიდუალურად მორგებული კორპორატიული გეგმები გვეხმარება ტექნიკური გუნდის სწრაფ მასშტაბირებაში.',
      quoteAuthor: 'Liberty Digital Transformation',
    },
  ],
};

export const defaultAchievementRewards = defaultSettings.achievementRewards;
export const defaultPartners = defaultSettings.partners;

const SettingsContext = createContext({
  settings: defaultSettings,
  loading: true,
  refreshSettings: async () => {},
  updateSettings: async () => {},
  updateHomeContent: async () => {},
  updateMembershipContent: async () => {},
  updateAchievementRewards: async () => {},
  updatePartners: async () => {},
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
              socialLinks: { ...defaultHomeContent.socialLinks, ...(parsed.socialLinks || {}) },
              aiStudio: {
                ...defaultHomeContent.aiStudio,
                ...(parsed.aiStudio || {}),
                style: {
                  ...defaultHomeContent.aiStudio.style,
                  ...(parsed.aiStudio?.style || {}),
                },
                features: Array.isArray(parsed.aiStudio?.features) && parsed.aiStudio.features.length > 0
                  ? parsed.aiStudio.features
                  : defaultHomeContent.aiStudio.features,
                previews: {
                  explain: { ...defaultHomeContent.aiStudio.previews.explain, ...(parsed.aiStudio?.previews?.explain || {}) },
                  summary: {
                    ...defaultHomeContent.aiStudio.previews.summary,
                    ...(parsed.aiStudio?.previews?.summary || {}),
                    chapters: Array.isArray(parsed.aiStudio?.previews?.summary?.chapters) && parsed.aiStudio.previews.summary.chapters.length > 0
                      ? parsed.aiStudio.previews.summary.chapters
                      : defaultHomeContent.aiStudio.previews.summary.chapters,
                  },
                  project: {
                    ...defaultHomeContent.aiStudio.previews.project,
                    ...(parsed.aiStudio?.previews?.project || {}),
                    examples: Array.isArray(parsed.aiStudio?.previews?.project?.examples) && parsed.aiStudio.previews.project.examples.length > 0
                      ? parsed.aiStudio.previews.project.examples
                      : defaultHomeContent.aiStudio.previews.project.examples,
                  },
                  exam: { ...defaultHomeContent.aiStudio.previews.exam, ...(parsed.aiStudio?.previews?.exam || {}) },
                },
              },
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

        let parsedPartners = defaultSettings.partners;
        if (data.partnersJson) {
          try {
            const rawPartners = JSON.parse(data.partnersJson);
            if (Array.isArray(rawPartners)) {
              parsedPartners = rawPartners;
            }
          } catch (e) {
            console.warn('Could not parse partnersJson:', e.message);
          }
        }

        let parsedBlogPosts = BLOG_POSTS;
        if (data.blogPostsJson) {
          try {
            const rawPosts = JSON.parse(data.blogPostsJson);
            if (Array.isArray(rawPosts) && rawPosts.length > 0) {
              parsedBlogPosts = rawPosts;
            }
          } catch (e) {
            console.warn('Could not parse blogPostsJson:', e.message);
          }
        }

        setSettings({
          logoUrl: data.logoUrl || '',
          darkLogoUrl: data.darkLogoUrl || '',
          faviconUrl: data.faviconUrl || '',
          videoWatermarkUrl: data.videoWatermarkUrl || '',
          siteName: data.siteName || 'UnarAi',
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
          partners: parsedPartners,
          blogPosts: parsedBlogPosts,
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

  // Apply dynamic favicon from Admin branding settings whenever updated
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rawFavicon = (settings?.faviconUrl || '').trim();
    const resolvedFavicon = rawFavicon ? resolveBackendUrl(rawFavicon) : '/favicon.png';
    const resolvedApple = rawFavicon ? resolveBackendUrl(rawFavicon) : '/apple-touch-icon.png';

    const iconLink = document.head.querySelector('link[rel="icon"]');
    if (iconLink) {
      iconLink.setAttribute('href', resolvedFavicon);
    }
    const appleLink = document.head.querySelector('link[rel="apple-touch-icon"]');
    if (appleLink) {
      appleLink.setAttribute('href', resolvedApple);
    }
  }, [settings?.faviconUrl]);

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
    if (payload.partners) {
      payload.partnersJson = JSON.stringify(payload.partners);
      delete payload.partners;
    }
    if (payload.blogPosts) {
      payload.blogPostsJson = JSON.stringify(payload.blogPosts);
      delete payload.blogPosts;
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

  const updatePartners = async (newPartners) => {
    const updated = await api.settings.update({
      partnersJson: JSON.stringify(newPartners),
    });
    await fetchSettings();
    return updated;
  };

  const updateBlogPosts = async (newBlogPosts) => {
    const updated = await api.settings.update({
      blogPostsJson: JSON.stringify(newBlogPosts),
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
        updatePartners,
        updateBlogPosts,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}

/**
 * Resolves the active UnarAi Pro plan price from dynamic DB SiteSettings (with safe fallback).
 */
export function getProPlanPricing(settings) {
  const plans = settings?.membershipContent?.plans;
  const list = Array.isArray(plans) && plans.length > 0 ? plans : defaultMembershipContent.plans;
  const proPlan =
    list.find((p) => String(p.planId || p.id || '').toLowerCase() === 'pro') ||
    defaultMembershipContent.plans.find((p) => p.id === 'pro');
  const currency = proPlan?.currency || '₾';
  const rawPrice = proPlan?.annualMonthlyPrice ?? proPlan?.monthlyPrice ?? 49;
  const numeric = Number(rawPrice);
  const value = Number.isFinite(numeric) && numeric > 0 ? numeric : 49;
  const displayValue = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return {
    currency,
    price: value,
    displayValue,
    formattedPerMonth: `${currency}${displayValue} / თვე`,
    formattedStarting: `${displayValue} ${currency}`,
  };
}
