import { resolveBackendUrl } from '../services/api/httpClient';
import { getPathForPage } from './appRouting';
import { stripTextForMeta } from './formatters';

const SITE_NAME = 'TOTC Pro';
const DEFAULT_TITLE = 'TOTC Pro — ონლაინ სწავლებისა და AI მენტორის პლატფორმა';
const DEFAULT_DESCRIPTION =
  'ისწავლეთ პროგრამირება, დიზაინი და თანამედროვე ტექნოლოგიები TOTC Pro-ზე — HD ვიდეო გაკვეთილები, პერსონალური AI მენტორი, პრაქტიკული პროექტები და ვერიფიცირებული სერტიფიკატები.';
const DEFAULT_KEYWORDS =
  'ონლაინ კურსები, პროგრამირების კურსები, AI მენტორი, ვიდეო გაკვეთილები, სერტიფიკატი, B2B ტრენინგები, TOTC Pro, ქართული ონლაინ აკადემია';

const NOINDEX_PAGES = new Set([
  'dashboard',
  'achievements',
  'course-player',
  'settings',
  'instructor-dashboard',
  'create-course',
  'edit-course',
  'admin-dashboard',
  'company-dashboard',
  'checkout',
  'login',
  'register',
  'forgot-password',
  'reset-password',
  'verify-email',
  'invite',
  'not-found',
]);

function getOrigin() {
  if (typeof window === 'undefined' || !window.location?.origin) return '';
  return window.location.origin.replace(/\/+$/, '');
}

function toAbsoluteUrl(pathOrUrl) {
  const origin = getOrigin();
  if (!pathOrUrl) return `${origin}/assets/header_logo.png`;
  const resolved = resolveBackendUrl(pathOrUrl);
  if (/^https?:\/\//i.test(resolved)) return resolved;
  const normalized = resolved.startsWith('/') ? resolved : `/${resolved}`;
  return `${origin}${normalized}`;
}

function upsertMeta(selector, attrName, attrValue, content) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(selector);
  if (!content) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!href) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(schemaObject) {
  if (typeof document === 'undefined') return;
  const scriptId = 'totc-page-jsonld';
  let script = document.getElementById(scriptId);
  if (!schemaObject) {
    if (script) script.remove();
    return;
  }
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(schemaObject);
}

export function buildPageSeoConfig({
  activePage,
  selectedCourse,
  activeCourseToPlay,
  selectedBlogPost,
  selectedInstructor,
  selectedCertificateData,
  certificateIdentifier,
}) {
  const origin = getOrigin();
  const basePath = getPathForPage(
    activePage,
    selectedCourse,
    activeCourseToPlay,
    selectedInstructor,
    '',
    selectedBlogPost
  );
  const certIdForPath = selectedCertificateData?.certificateNumber || certificateIdentifier;
  const path =
    activePage === 'certificate-detail' && certIdForPath
      ? `/certificates/${encodeURIComponent(certIdForPath)}`
      : basePath;
  const canonicalUrl = `${origin}${path === '/' ? '/' : path}`;
  let isNoIndex = NOINDEX_PAGES.has(activePage);
  const defaultImage = `${origin}/assets/header_logo.png`;

  const organizationSchema = {
    '@type': 'EducationalOrganization',
    name: SITE_NAME,
    url: `${origin}/`,
    logo: defaultImage,
    description: DEFAULT_DESCRIPTION,
  };

  let title = DEFAULT_TITLE;
  let description = DEFAULT_DESCRIPTION;
  let keywords = DEFAULT_KEYWORDS;
  let ogType = 'website';
  let image = defaultImage;
  let jsonLd = null;

  switch (activePage) {
    case 'home':
      title = DEFAULT_TITLE;
      description = DEFAULT_DESCRIPTION;
      jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
          organizationSchema,
          {
            '@type': 'WebSite',
            name: SITE_NAME,
            url: `${origin}/`,
            inLanguage: 'ka',
            potentialAction: {
              '@type': 'SearchAction',
              target: `${origin}/courses?q={search_term_string}`,
              'query-input': 'required name=search_term_string',
            },
          },
        ],
      };
      break;

    case 'courses':
      title = `ონლაინ კურსების კატალოგი | ${SITE_NAME}`;
      description =
        'დაათვალიერეთ პროგრამირების, UI/UX დიზაინის, ბიზნესისა და AI ტექნოლოგიების სრული კატალოგი პრაქტიკული პროექტებითა და სერტიფიკატებით.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'ონლაინ კურსების კატალოგი',
        description,
        url: canonicalUrl,
        inLanguage: 'ka',
      };
      break;

    case 'course-detail': {
      const course = selectedCourse || activeCourseToPlay;
      const courseTitle = course?.title || 'კურსის დეტალები';
      title = course?.seoTitle?.trim() || `${courseTitle} | ${SITE_NAME}`;
      description =
        course?.seoDescription?.trim() ||
        stripTextForMeta(course?.description, 160) ||
        `${courseTitle} — პრაქტიკული ონლაინ კურსი ვიდეო ლექციებით, AI მენტორით და სერტიფიკატით ${SITE_NAME}-ზე.`;
      if (course?.seoKeywords?.trim()) {
        keywords = course.seoKeywords.trim();
      }
      if (course?.seoNoIndex) {
        isNoIndex = true;
      }
      image = toAbsoluteUrl(course?.thumbnailUrl || course?.image);
      const priceValue = Number(String(course?.price ?? 0).replace(/[^0-9.]/g, '')) || 0;
      const ratingValue = Number(course?.averageRating || course?.rating || 0);
      const ratingCount = Number(course?.ratingsCount || course?.reviewsCount || 0);
      jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Course',
            name: courseTitle,
            description,
            url: canonicalUrl,
            image,
            inLanguage: 'ka',
            educationalLevel: course?.level || 'Beginner',
            provider: organizationSchema,
            ...(course?.instructorName || course?.instructor
              ? {
                  hasCourseInstance: {
                    '@type': 'CourseInstance',
                    courseMode: 'online',
                    instructor: {
                      '@type': 'Person',
                      name: course?.instructorName || course?.instructor,
                    },
                  },
                }
              : {}),
            offers: {
              '@type': 'Offer',
              price: priceValue,
              priceCurrency: 'GEL',
              availability: 'https://schema.org/InStock',
              url: canonicalUrl,
            },
            ...(ratingValue > 0 && ratingCount > 0
              ? {
                  aggregateRating: {
                    '@type': 'AggregateRating',
                    ratingValue: Number(ratingValue.toFixed(1)),
                    ratingCount,
                    bestRating: 5,
                    worstRating: 1,
                  },
                }
              : {}),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'მთავარი', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'კურსები', item: `${origin}/courses` },
              { '@type': 'ListItem', position: 3, name: courseTitle, item: canonicalUrl },
            ],
          },
        ],
      };
      break;
    }

    case 'blog':
      title = `ბლოგი და სასწავლო სტატიები | ${SITE_NAME}`;
      description =
        'სტატიები პროგრამირებაზე, კარიერულ განვითარებაზე, AI ინსტრუმენტებსა და ეფექტურ ონლაინ სწავლებაზე.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: `${SITE_NAME} ბლოგი`,
        description,
        url: canonicalUrl,
        inLanguage: 'ka',
      };
      break;

    case 'blog-detail': {
      const post = selectedBlogPost;
      const postTitle = post?.title || 'სტატია';
      title = `${postTitle} | ბლოგი | ${SITE_NAME}`;
      description = stripTextForMeta(post?.excerpt || post?.summary || post?.content, 160) || DEFAULT_DESCRIPTION;
      ogType = 'article';
      image = toAbsoluteUrl(post?.coverImageUrl || post?.image);
      jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BlogPosting',
            headline: postTitle,
            description,
            image,
            url: canonicalUrl,
            inLanguage: 'ka',
            datePublished: post?.publishedAt || post?.createdAt || undefined,
            dateModified: post?.updatedAt || post?.publishedAt || post?.createdAt || undefined,
            author: {
              '@type': 'Person',
              name: post?.authorName || post?.author || SITE_NAME,
            },
            publisher: organizationSchema,
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'მთავარი', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'ბლოგი', item: `${origin}/blog` },
              { '@type': 'ListItem', position: 3, name: postTitle, item: canonicalUrl },
            ],
          },
        ],
      };
      break;
    }

    case 'membership':
      title = `Pro და Pro + AI გამოწერის ტარიფები | ${SITE_NAME}`;
      description =
        'შეუზღუდავი წვდომა ყველა ონლაინ კურსზე, AI მენტორზე, პრაქტიკულ პროექტებსა და საერთაშორისო სტანდარტის სერტიფიკატებზე.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
        inLanguage: 'ka',
      };
      break;

    case 'partners':
      title = `პარტნიორი კომპანიები | ${SITE_NAME}`;
      description =
        'გაეცანით TOTC Pro-ს პარტნიორ ტექნოლოგიურ კომპანიებსა და კორპორაციულ საგანმანათლებლო პროგრამებს.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
        inLanguage: 'ka',
      };
      break;

    case 'corporate-inquiry':
    case 'corporate_inquiry':
      title = `კორპორაციული B2B სწავლება გუნდებისთვის | ${SITE_NAME}`;
      description =
        'აიმაღლეთ თქვენი გუნდის კვალიფიკაცია TOTC Pro B2B ლიცენზიით — მოქნილი ადგილები, HR ანალიტიკა და AI Pro წვდომა.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonicalUrl,
        inLanguage: 'ka',
      };
      break;

    case 'instructor-profile': {
      const name =
        (typeof selectedInstructor === 'string'
          ? selectedInstructor
          : selectedInstructor?.fullName || selectedInstructor?.name) || 'ლექტორი';
      title = `${name} — ლექტორის პროფილი | ${SITE_NAME}`;
      description =
        stripTextForMeta(selectedInstructor?.bio || selectedInstructor?.headline, 160) ||
        `${name} — TOTC Pro-ს ლექტორის კურსები და გამოცდილება.`;
      image = toAbsoluteUrl(typeof selectedInstructor === 'object' ? selectedInstructor?.avatarUrl : '');
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: canonicalUrl,
        mainEntity: {
          '@type': 'Person',
          name,
          description,
          image,
        },
      };
      break;
    }

    case 'certificate-detail': {
      const certNum =
        selectedCertificateData?.certificateNumber || certificateIdentifier || 'ვერიფიკაცია';
      title = `სერტიფიკატის ვერიფიკაცია ${certNum} | ${SITE_NAME}`;
      description = `ოფიციალური სერტიფიკატის (${certNum}) ონლაინ გადამოწმება ${SITE_NAME}-ზე.`;
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'EducationalOccupationalCredential',
        name: selectedCertificateData?.courseTitle || `სერტიფიკატი ${certNum}`,
        identifier: certNum,
        recognizedBy: organizationSchema,
        url: canonicalUrl,
      };
      break;
    }

    case 'faq':
      title = `ხშირად დასმული კითხვები (FAQ) | ${SITE_NAME}`;
      description = 'პასუხები ყველაზე ხშირ კითხვებზე კურსების, გამოწერების, AI მენტორისა და სერტიფიკატების შესახებ.';
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        name: title,
        url: canonicalUrl,
        inLanguage: 'ka',
      };
      break;

    case 'privacy-policy':
      title = `კონფიდენციალურობის პოლიტიკა | ${SITE_NAME}`;
      description = 'პერსონალური მონაცემების დამუშავებისა და უსაფრთხოების წესები TOTC Pro პლატფორმაზე.';
      break;

    case 'refund-policy':
      title = `თანხის დაბრუნების პოლიტიკა | ${SITE_NAME}`;
      description = 'კურსებისა და გამოწერების თანხის დაბრუნების პირობები TOTC Pro-ზე.';
      break;

    case 'terms':
      title = `მომსახურების პირობები | ${SITE_NAME}`;
      description = 'TOTC Pro პლატფორმის გამოყენების წესები და პირობები.';
      break;

    case 'course-player': {
      const playTitle = (activeCourseToPlay || selectedCourse)?.title || 'სასწავლო ოთახი';
      title = `${playTitle} — სწავლა | ${SITE_NAME}`;
      break;
    }

    case 'dashboard':
      title = `ჩემი სწავლა | ${SITE_NAME}`;
      break;

    case 'achievements':
      title = `მიღწევები და ბეჯები | ${SITE_NAME}`;
      break;

    case 'instructor-dashboard':
      title = `ლექტორის სტუდია | ${SITE_NAME}`;
      break;

    case 'admin-dashboard':
      title = `ადმინისტრატორის პანელი | ${SITE_NAME}`;
      break;

    case 'company-dashboard':
      title = `კომპანიის B2B პანელი | ${SITE_NAME}`;
      break;

    case 'login':
      title = `შესვლა | ${SITE_NAME}`;
      break;

    case 'register':
      title = `რეგისტრაცია | ${SITE_NAME}`;
      break;

    case 'settings':
      title = `პარამეტრები | ${SITE_NAME}`;
      break;

    case 'create-course':
      title = `ახალი კურსის შექმნა | ${SITE_NAME}`;
      break;

    case 'edit-course':
      title = `კურსის რედაქტირება | ${SITE_NAME}`;
      break;

    case 'checkout':
      title = `გადახდა | ${SITE_NAME}`;
      break;

    case 'forgot-password':
      title = `პაროლის აღდგენა | ${SITE_NAME}`;
      break;

    case 'reset-password':
      title = `ახალი პაროლის დაყენება | ${SITE_NAME}`;
      break;

    case 'verify-email':
      title = `ელ-ფოსტის დადასტურება | ${SITE_NAME}`;
      break;

    case 'invite':
      title = `ორგანიზაციის მოწვევა | ${SITE_NAME}`;
      break;

    case 'not-found':
      title = `გვერდი ვერ მოიძებნა (404) | ${SITE_NAME}`;
      break;

    default:
      title = DEFAULT_TITLE;
      break;
  }

  return {
    title,
    description,
    keywords,
    robots: isNoIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
    canonicalUrl: isNoIndex ? '' : canonicalUrl,
    ogType,
    image,
    jsonLd: isNoIndex ? null : jsonLd,
  };
}

export function applyPageSeo(config) {
  if (typeof document === 'undefined' || !config) return;

  document.documentElement.lang = 'ka';
  document.title = config.title || DEFAULT_TITLE;

  upsertMeta('meta[name="description"]', 'name', 'description', config.description);
  upsertMeta('meta[name="keywords"]', 'name', 'keywords', config.keywords);
  upsertMeta('meta[name="robots"]', 'name', 'robots', config.robots);

  upsertMeta('meta[property="og:site_name"]', 'property', 'og:site_name', SITE_NAME);
  upsertMeta('meta[property="og:locale"]', 'property', 'og:locale', 'ka_GE');
  upsertMeta('meta[property="og:type"]', 'property', 'og:type', config.ogType || 'website');
  upsertMeta('meta[property="og:title"]', 'property', 'og:title', config.title);
  upsertMeta('meta[property="og:description"]', 'property', 'og:description', config.description);
  upsertMeta('meta[property="og:url"]', 'property', 'og:url', config.canonicalUrl || window.location.href);
  upsertMeta('meta[property="og:image"]', 'property', 'og:image', config.image);

  upsertMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', config.title);
  upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', config.description);
  upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', config.image);

  upsertLink('canonical', config.canonicalUrl);
  upsertJsonLd(config.jsonLd);
}
