const WISHLIST_EVENT = 'totc-wishlist-changed';

export function isWishlistUserAuthenticated(user = null) {
  return Boolean(user && (user.id || user.email));
}

function getStorageKey(user) {
  const uid = user?.id || user?.email;
  return uid ? `totc_wishlist_${String(uid).toLowerCase()}` : null;
}

export function getWishlistCourses(user = null) {
  const key = getStorageKey(user);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getWishlistIds(user = null) {
  return new Set(
    getWishlistCourses(user)
      .map((c) => String(c.id || c.courseId || '').toLowerCase())
      .filter(Boolean)
  );
}

export function isCourseWishlisted(courseId, user = null) {
  if (!courseId) return false;
  return getWishlistIds(user).has(String(courseId).toLowerCase());
}

export function toggleWishlistCourse(course, user = null) {
  if (!isWishlistUserAuthenticated(user)) return [];
  const cid = course?.id || course?.courseId;
  if (!cid) return [];
  const key = getStorageKey(user);
  if (!key) return [];
  const current = getWishlistCourses(user);
  const normalizedId = String(cid).toLowerCase();
  const exists = current.some((c) => String(c.id || c.courseId || '').toLowerCase() === normalizedId);

  const next = exists
    ? current.filter((c) => String(c.id || c.courseId || '').toLowerCase() !== normalizedId)
    : [
        {
          id: cid,
          courseId: cid,
          title: course.title || 'კურსი',
          category: course.category || course.categoryName || 'კურსი',
          image: course.image || course.thumbnailUrl || '/assets/course_placeholder.png',
          instructor: course.instructor || course.instructorName || 'UnarAi მენტორი',
          price: course.price ?? 0,
          rating: course.rating ?? course.averageRating ?? 4.9,
          hours: course.hours || '',
          level: course.level || '',
          savedAt: new Date().toISOString(),
        },
        ...current,
      ];

  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new CustomEvent(WISHLIST_EVENT, { detail: { items: next } }));
  return next;
}

export function subscribeWishlistChanges(handler) {
  window.addEventListener(WISHLIST_EVENT, handler);
  return () => window.removeEventListener(WISHLIST_EVENT, handler);
}
