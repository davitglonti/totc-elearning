import { BLOG_POSTS } from '../data/blogPosts';

export const SESSION_KEYS = {
  SELECTED_COURSE: 'totc_selected_course',
  ACTIVE_COURSE: 'totc_active_course',
  COURSE_TO_EDIT: 'totc_course_to_edit',
  BLOG_POST: 'totc_selected_blog_post',
};

export const readSessionJson = (key) => {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const writeSessionJson = (key, value) => {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {}
};

export const resolveInitialPageHint = () => {
  if (typeof window === 'undefined') return 'home';
  const raw = window.location.pathname.toLowerCase();
  const clean = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  if (clean === '/' || clean === '') return 'home';
  if (clean === '/login') return 'login';
  if (clean === '/register') return 'register';
  if (clean === '/forgot-password') return 'forgot-password';
  if (clean.startsWith('/reset-password')) return 'reset-password';
  if (clean.startsWith('/verify-email')) return 'verify-email';
  if (clean === '/invite' || clean.startsWith('/invite/')) return 'invite';
  if (clean.startsWith('/ref/')) return 'register';
  if (clean === '/company-dashboard' || clean.startsWith('/company-dashboard/')) return 'company-dashboard';
  if (clean === '/instructor/courses/new' || clean === '/create-course') return 'create-course';
  if (clean === '/instructor/courses/edit') return 'edit-course';
  if (clean === '/instructor' || clean.startsWith('/instructor/studio') || clean.startsWith('/instructor/courses')) return 'instructor-dashboard';
  if (clean.startsWith('/instructor/')) return 'instructor-profile';
  if (clean === '/courses') return 'courses';
  if (clean.startsWith('/courses/')) return 'course-detail';
  if (clean === '/learn' || clean.startsWith('/learn/')) return 'course-player';
  if (clean === '/my-courses' || clean === '/dashboard') return 'dashboard';
  if (clean === '/achievements') return 'achievements';
  if (clean === '/settings') return 'settings';
  if (clean === '/admin' || clean.startsWith('/admin/')) return 'admin-dashboard';
  if (clean === '/membership') return 'membership';
  if (clean === '/partners') return 'partners';
  if (clean === '/corporate-inquiry' || clean === '/corporateinquiry' || clean === '/enterprise') return 'corporate-inquiry';
  if (clean === '/blog') return 'blog';
  if (clean.startsWith('/blog/')) return 'blog-detail';
  if (clean === '/checkout') return 'checkout';
  if (clean === '/faq') return 'faq';
  if (clean === '/refund-policy') return 'refund-policy';
  if (clean === '/privacy-policy') return 'privacy-policy';
  if (clean === '/terms') return 'terms';
  if (clean.startsWith('/certificates/') || clean.startsWith('/verify/certificate/') || clean.startsWith('/certificate/')) return 'certificate-detail';
  return 'not-found';
};

export const slugify = (text, id) => {
  if (!text && !id) return 'course';
  const clean = text
    ? text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\p{L}\p{N}\-]+/gu, '')
        .replace(/\-\-+/g, '-')
        .replace(/^-+|-+$/g, '')
    : '';
  return clean || (id ? String(id).substring(0, 8) : 'course');
};

export const getPathForPage = (page, course, playCourse, instructor, extraToken, blogPost) => {
  switch (page) {
    case 'home':
      return '/';
    case 'login':
      return '/login';
    case 'register':
      return '/register';
    case 'forgot-password':
      return '/forgot-password';
    case 'reset-password':
      return '/reset-password';
    case 'verify-email':
      return '/verify-email';
    case 'invite': {
      const tok = typeof extraToken === 'string' ? extraToken.trim() : '';
      return tok ? `/invite?token=${encodeURIComponent(tok)}` : '/invite';
    }
    case 'company-dashboard':
      return '/company-dashboard';
    case 'instructor-profile': {
      const name = instructor?.fullName || instructor?.instructorName || instructor?.name || (typeof instructor === 'string' ? instructor : 'profile');
      return `/instructor/${slugify(name, instructor?.id)}`;
    }
    case 'courses':
      return '/courses';
    case 'course-detail': {
      const active = course || playCourse;
      const slug = active ? (active.slug || slugify(active.title, active.id || active.courseId)) : 'overview';
      return `/courses/${slug}`;
    }
    case 'course-player': {
      const active = playCourse || course;
      const slug = active ? (active.slug || slugify(active.title, active.id || active.courseId)) : 'classroom';
      return `/learn/${slug}`;
    }
    case 'dashboard':
      return '/my-courses';
    case 'achievements':
      return '/achievements';
    case 'settings':
      return '/settings';
    case 'instructor-dashboard':
      return '/instructor/studio';
    case 'create-course':
      return '/instructor/courses/new';
    case 'edit-course':
      return '/instructor/courses/edit';
    case 'admin-dashboard':
      return '/admin';
    case 'membership':
      return '/membership';
    case 'partners':
      return '/partners';
    case 'corporate-inquiry':
    case 'corporate_inquiry':
      return '/corporate-inquiry';
    case 'blog':
      return '/blog';
    case 'blog-detail':
      return `/blog/${blogPost?.slug || BLOG_POSTS[0].slug}`;
    case 'checkout':
      return '/checkout';
    case 'faq':
      return '/faq';
    case 'refund-policy':
      return '/refund-policy';
    case 'privacy-policy':
      return '/privacy-policy';
    case 'terms':
      return '/terms';
    case 'certificate-detail': {
      const activeCert = course || playCourse;
      const certNum = activeCert?.certificateNumber || activeCert?.verificationHash || activeCert?.id || 'UNARAI-2026-ARCH';
      return `/certificates/${certNum}`;
    }
    default:
      return '/';
  }
};

export const resolveAuthorizedRoute = (targetPage, user) => {
  if (targetPage === 'dashboard' || targetPage === 'achievements' || targetPage === 'course-player' || targetPage === 'settings') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'პირადი კაბინეტისა და კურსების სანახავად გთხოვთ გაიაროთ ავტორიზაცია.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  if (targetPage === 'instructor-dashboard' || targetPage === 'create-course' || targetPage === 'edit-course') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'ლექტორის სტუდიაში შესასვლელად საჭიროა ავტორიზაცია.',
      };
    }
    if (user.role !== 'Instructor' && user.role !== 'Admin') {
      return {
        allowed: false,
        page: 'dashboard',
        notice: 'წვდომა შეზღუდულია: ამ გვერდის სანახავად საჭიროა ლექტორის ანგარიში.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  if (targetPage === 'admin-dashboard') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'ადმინ-პანელში შესასვლელად საჭიროა ავტორიზაცია.',
      };
    }
    if (user.role !== 'Admin') {
      return {
        allowed: false,
        page: user.role === 'Instructor' ? 'instructor-dashboard' : 'dashboard',
        notice: 'წვდომა შეზღუდულია: საჭიროა ადმინისტრატორის უფლებები.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  if (targetPage === 'company-dashboard') {
    if (!user) {
      return {
        allowed: false,
        page: 'login',
        notice: 'კომპანიის პანელში შესასვლელად საჭიროა ორგანიზაციის ადმინისტრატორის ანგარიში.',
      };
    }
    if (!user.isOrgAdmin) {
      return {
        allowed: false,
        page: user.role === 'Admin'
          ? 'admin-dashboard'
          : user.role === 'Instructor'
          ? 'instructor-dashboard'
          : 'dashboard',
        notice: 'წვდომა შეზღუდულია: საჭიროა ორგანიზაციის ადმინისტრატორის უფლებები.',
      };
    }
    return { allowed: true, page: targetPage, notice: '' };
  }

  return { allowed: true, page: targetPage, notice: '' };
};
