import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Star,
  Clock,
  CheckCircle,
  Play,
  SlidersHorizontal,
  X,
  RotateCcw,
  TrendingUp,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Layers,
  Flame,
  Heart
} from 'lucide-react';
import { api } from '../services/api';
import { getWishlistIds, getWishlistCourses, toggleWishlistCourse, subscribeWishlistChanges } from '../utils/wishlist';
import { useSettings, getProPlanPricing } from '../context/SettingsContext';

const LEVEL_OPTIONS = [
  { value: '', label: 'ყველა დონე' },
  { value: 'Beginner', label: 'დამწყები' },
  { value: 'Intermediate', label: 'საშუალო' },
  { value: 'Advanced', label: 'გაღრმავებული' }
];

const PRICE_PRESETS = [
  { value: 'all', label: 'ყველა ფასი', min: null, max: null },
  { value: 'free', label: 'უფასო (0 ₾)', min: 0, max: 0 },
  { value: 'under200', label: '200 ₾-მდე', min: 0, max: 200 },
  { value: '200to400', label: '200 ₾ – 400 ₾', min: 200, max: 400 },
  { value: 'over400', label: '400 ₾ და მეტი', min: 400, max: null }
];

const RATING_OPTIONS = [
  { value: 0, label: 'ყველა შეფასება' },
  { value: 4.5, label: '4.5 ★ და მეტი' },
  { value: 4.0, label: '4.0 ★ და მეტი' },
  { value: 3.5, label: '3.5 ★ და მეტი' }
];

const DURATION_OPTIONS = [
  { value: '', label: 'ნებისმიერი' },
  { value: 'short', label: 'მოკლე (5 სთ-მდე)' },
  { value: 'medium', label: 'საშუალო (5–20 სთ)' },
  { value: 'long', label: 'ვრცელი (20+ სთ)' }
];

const SORT_OPTIONS = [
  { value: 'popular', label: '⭐ პოპულარობით' },
  { value: 'newest', label: '🆕 უახლესი' },
  { value: 'rating', label: '🏆 მაღალი რეიტინგით' },
  { value: 'price_asc', label: '💲 ფასი: დაბლიდან' },
  { value: 'price_desc', label: '💎 ფასი: მაღლიდან' },
  { value: 'duration_asc', label: '⏱️ ხანგრძლივობა: მოკლიდან' }
];

const LEVEL_LABELS = {
  Beginner: 'დამწყები',
  Intermediate: 'საშუალო',
  Advanced: 'გაღრმავებული'
};

const INITIAL_FALLBACK_COURSES = [
  {
    id: '1',
    title: 'AWS Certified Solutions Architect & Cloud Operations',
    category: 'Development',
    level: 'Advanced',
    instructor: 'Lina Wilson',
    instructorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    rating: 4.9,
    reviews: 1420,
    totalDurationMinutes: 1920,
    hours: '32 საათი',
    students: '12.5k',
    numericPrice: 450,
    price: '450 ₾',
    oldPrice: '600 ₾',
    image: '/assets/explore_row_1.png',
    isPopular: true,
    badge: 'ბესტსელერი'
  },
  {
    id: '2',
    title: 'Full-Stack Modern Web Design & Interactive UI/UX Systems',
    category: 'Design',
    level: 'Intermediate',
    instructor: 'Marcus Chen',
    instructorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
    rating: 4.8,
    reviews: 980,
    totalDurationMinutes: 1680,
    hours: '28 საათი',
    students: '8.3k',
    numericPrice: 380,
    price: '380 ₾',
    oldPrice: '520 ₾',
    image: '/assets/explore_row_2.png',
    isPopular: false,
    badge: 'პოპულარული'
  },
  {
    id: '3',
    title: 'Mastering Digital Photography, Lighting & Visual Storytelling',
    category: 'Photography',
    level: 'Beginner',
    instructor: 'Sophia Perez',
    instructorAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&auto=format&fit=crop&q=80',
    rating: 5.0,
    reviews: 750,
    totalDurationMinutes: 1200,
    hours: '20 საათი',
    students: '6.1k',
    numericPrice: 290,
    price: '290 ₾',
    oldPrice: '400 ₾',
    image: '/assets/explore_row_3.png',
    isPopular: false,
    badge: 'ტოპ რეიტინგი'
  }
];

const MODERN_THUMBS = [
  'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80'
];

function formatDurationLabel(totalMinutes) {
  const mins = Number(totalMinutes || 0);
  if (mins <= 0) return '15 საათი';
  if (mins < 60) return `${mins} წუთი`;
  return `${Math.round(mins / 60)} საათი`;
}

export default function CoursesPage({ setActivePage, setSelectedCourse, currentUser, enrolledCourseIds }) {
  const initialPreset = useMemo(() => {
    try {
      const rawFilter = sessionStorage.getItem('totc_courses_initial_filter');
      if (rawFilter) {
        sessionStorage.removeItem('totc_courses_initial_filter');
        return JSON.parse(rawFilter);
      }
    } catch {}
    return {};
  }, []);

  const { settings } = useSettings();
  const proPricing = useMemo(() => getProPlanPricing(settings), [settings]);
  const [searchTerm, setSearchTerm] = useState(() => {
    try {
      const initial = sessionStorage.getItem('totc_courses_initial_search') || initialPreset.search || '';
      if (initial) sessionStorage.removeItem('totc_courses_initial_search');
      return initial;
    } catch {
      return initialPreset.search || '';
    }
  });
  const [activeCategory, setActiveCategory] = useState(initialPreset.category || 'All');

  useEffect(() => {
    const handleExternalSearch = (e) => {
      const nextSearch = e?.detail?.search;
      if (typeof nextSearch === 'string') {
        setSearchTerm(nextSearch);
        setPage(1);
      }
    };
    window.addEventListener('totc-courses-search', handleExternalSearch);
    return () => window.removeEventListener('totc-courses-search', handleExternalSearch);
  }, []);
  const [selectedLevel, setSelectedLevel] = useState(initialPreset.level || '');
  const [pricePreset, setPricePreset] = useState('all');
  const [customMinPrice, setCustomMinPrice] = useState('');
  const [customMaxPrice, setCustomMaxPrice] = useState('');
  const [minRating, setMinRating] = useState(0);
  const [duration, setDuration] = useState('');
  const [popularOnly, setPopularOnly] = useState(Boolean(initialPreset.popularOnly));
  const [sortBy, setSortBy] = useState('popular');
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState([
    { name: 'Development', coursesCount: null },
    { name: 'Design', coursesCount: null },
    { name: 'Photography', coursesCount: null },
    { name: 'Business', coursesCount: null },
    { name: 'Marketing', coursesCount: null }
  ]);
  const [coursesList, setCoursesList] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isFallbackMode, setIsFallbackMode] = useState(false);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [wishlistIds, setWishlistIds] = useState(() => getWishlistIds(currentUser));
  const [wishlistItems, setWishlistItems] = useState(() => getWishlistCourses(currentUser));

  useEffect(() => {
    setWishlistIds(getWishlistIds(currentUser));
    setWishlistItems(getWishlistCourses(currentUser));
    return subscribeWishlistChanges(() => {
      setWishlistIds(getWishlistIds(currentUser));
      setWishlistItems(getWishlistCourses(currentUser));
    });
  }, [currentUser?.id, currentUser?.email]);

  // Lock body scroll when mobile filter drawer is open
  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileFiltersOpen]);

  // Fetch live categories with published course counts
  useEffect(() => {
    let mounted = true;
    async function loadCategories() {
      try {
        const cats = await api.categories.getAll();
        if (mounted && Array.isArray(cats) && cats.length > 0) {
          setCategories(cats.map(c => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            coursesCount: c.coursesCount
          })));
        }
      } catch (e) {
        console.warn('Using local categories:', e.message);
      }
    }
    loadCategories();
    return () => {
      mounted = false;
    };
  }, []);

  // Resolve effective min/max price from preset or custom inputs
  const effectivePriceBounds = useMemo(() => {
    if (pricePreset === 'custom') {
      const minP = customMinPrice !== '' && !Number.isNaN(Number(customMinPrice)) ? Number(customMinPrice) : null;
      const maxP = customMaxPrice !== '' && !Number.isNaN(Number(customMaxPrice)) ? Number(customMaxPrice) : null;
      return { minPrice: minP, maxPrice: maxP };
    }
    const preset = PRICE_PRESETS.find(p => p.value === pricePreset) || PRICE_PRESETS[0];
    return { minPrice: preset.min, maxPrice: preset.max };
  }, [pricePreset, customMinPrice, customMaxPrice]);

  // Fetch live filtered courses from backend API
  useEffect(() => {
    let isMounted = true;

    async function loadCourses() {
      setLoading(true);
      try {
        const res = await api.courses.getAll({
          search: searchTerm.trim(),
          category: activeCategory,
          level: selectedLevel || undefined,
          minPrice: effectivePriceBounds.minPrice,
          maxPrice: effectivePriceBounds.maxPrice,
          minRating: minRating > 0 ? minRating : undefined,
          duration: duration || undefined,
          popularOnly: popularOnly || undefined,
          sortBy,
          page,
          pageSize: 12
        });

        if (!isMounted) return;

        if (res && Array.isArray(res.items)) {
          const mapped = res.items.map((c, idx) => ({
            id: c.id,
            title: c.title,
            description: c.description || 'პრაქტიკული ვიდეო ლექციები, დავალებები და ვერიფიცირებული სერტიფიკატი.',
            category: c.categoryName || 'General',
            level: c.level || 'Beginner',
            instructor: c.instructorName || 'UnarAi მენტორი',
            instructorAvatar: c.instructorAvatar || '',
            rating: c.averageRating || 5.0,
            reviews: c.reviewsCount || 0,
            totalDurationMinutes: c.totalDurationMinutes || 0,
            hours: formatDurationLabel(c.totalDurationMinutes),
            students: `${c.studentsCount || 0}`,
            numericPrice: Number(c.price || 0),
            price: Number(c.price || 0) === 0 ? 'უფასო' : `${c.price} ₾`,
            oldPrice: Number(c.price || 0) > 0 ? `${Math.round(c.price * 1.3)} ₾` : '',
            image: (!c.thumbnailUrl || c.thumbnailUrl.includes('explore_row_'))
              ? MODERN_THUMBS[idx % MODERN_THUMBS.length]
              : c.thumbnailUrl,
            isPopular: Boolean(c.isPopular),
            hasAccess: Boolean(c.hasAccess),
            badge: c.isPopular ? 'ბესტსელერი' : (c.price > 400 ? 'ახალი კურსი' : 'რჩეული')
          }));
          setIsFallbackMode(false);
          setCoursesList(mapped);
          setTotalCount(Number(res.totalCount ?? mapped.length));
          setTotalPages(Math.max(1, Number(res.totalPages ?? 1)));
        } else {
          setIsFallbackMode(false);
          setCoursesList([]);
          setTotalCount(0);
          setTotalPages(1);
        }
      } catch (err) {
        console.warn('Falling back to local course list:', err.message);
        if (isMounted) {
          setIsFallbackMode(true);
          setCoursesList(INITIAL_FALLBACK_COURSES);
          setTotalCount(INITIAL_FALLBACK_COURSES.length);
          setTotalPages(1);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    if (searchTerm || customMinPrice || customMaxPrice) {
      const timer = setTimeout(loadCourses, 250);
      return () => {
        isMounted = false;
        clearTimeout(timer);
      };
    } else {
      loadCourses();
      return () => {
        isMounted = false;
      };
    }
  }, [
    searchTerm,
    activeCategory,
    selectedLevel,
    effectivePriceBounds.minPrice,
    effectivePriceBounds.maxPrice,
    minRating,
    duration,
    popularOnly,
    sortBy,
    page,
    currentUser?.id,
    currentUser?.isSubscribed,
    currentUser?.hasActiveOrganizationAccess
  ]);

  // Client-side filter fallback ONLY when offline fallback data is active
  const displayedCourses = useMemo(() => {
    if (wishlistOnly) {
      const matched = coursesList.filter((c) => wishlistIds.has(String(c.id).toLowerCase()));
      return matched.length > 0 ? matched : wishlistItems;
    }
    if (!isFallbackMode) return coursesList;
    return coursesList.filter((c) => {
      if (activeCategory !== 'All' && c.category !== activeCategory) return false;
      if (selectedLevel && c.level !== selectedLevel) return false;
      if (minRating > 0 && Number(c.rating || 0) < minRating) return false;
      if (popularOnly && !c.isPopular) return false;
      if (effectivePriceBounds.minPrice !== null && c.numericPrice < effectivePriceBounds.minPrice) return false;
      if (effectivePriceBounds.maxPrice !== null && c.numericPrice > effectivePriceBounds.maxPrice) return false;
      if (duration === 'short' && c.totalDurationMinutes > 300) return false;
      if (duration === 'medium' && (c.totalDurationMinutes <= 300 || c.totalDurationMinutes > 1200)) return false;
      if (duration === 'long' && c.totalDurationMinutes <= 1200) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        if (!c.title.toLowerCase().includes(q) && !c.instructor.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [
    isFallbackMode,
    coursesList,
    activeCategory,
    selectedLevel,
    minRating,
    popularOnly,
    effectivePriceBounds,
    duration,
    searchTerm,
    wishlistOnly,
    wishlistIds,
    wishlistItems
  ]);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (searchTerm.trim()) {
      chips.push({
        key: 'search',
        label: `ძიება: "${searchTerm.trim()}"`,
        onRemove: () => { setSearchTerm(''); setPage(1); }
      });
    }
    if (activeCategory !== 'All') {
      chips.push({
        key: 'category',
        label: `კატეგორია: ${activeCategory}`,
        onRemove: () => { setActiveCategory('All'); setPage(1); }
      });
    }
    if (selectedLevel) {
      chips.push({
        key: 'level',
        label: `დონე: ${LEVEL_LABELS[selectedLevel] || selectedLevel}`,
        onRemove: () => { setSelectedLevel(''); setPage(1); }
      });
    }
    if (pricePreset !== 'all') {
      const presetObj = PRICE_PRESETS.find(p => p.value === pricePreset);
      const priceLabel = pricePreset === 'custom'
        ? `ფასი: ${customMinPrice || 0}₾ – ${customMaxPrice || '∞'}₾`
        : `ფასი: ${presetObj?.label || ''}`;
      chips.push({
        key: 'price',
        label: priceLabel,
        onRemove: () => {
          setPricePreset('all');
          setCustomMinPrice('');
          setCustomMaxPrice('');
          setPage(1);
        }
      });
    }
    if (minRating > 0) {
      chips.push({
        key: 'rating',
        label: `რეიტინგი: ${minRating}★+`,
        onRemove: () => { setMinRating(0); setPage(1); }
      });
    }
    if (duration) {
      const durObj = DURATION_OPTIONS.find(d => d.value === duration);
      chips.push({
        key: 'duration',
        label: `ხანგრძლივობა: ${durObj?.label || duration}`,
        onRemove: () => { setDuration(''); setPage(1); }
      });
    }
    if (popularOnly) {
      chips.push({
        key: 'popular',
        label: 'მხოლოდ ბესტსელერები',
        onRemove: () => { setPopularOnly(false); setPage(1); }
      });
    }
    return chips;
  }, [searchTerm, activeCategory, selectedLevel, pricePreset, customMinPrice, customMaxPrice, minRating, duration, popularOnly]);

  const activeFilterCount = activeFilterChips.length;

  const resetAllFilters = () => {
    setSearchTerm('');
    setActiveCategory('All');
    setSelectedLevel('');
    setPricePreset('all');
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setMinRating(0);
    setDuration('');
    setPopularOnly(false);
    setSortBy('popular');
    setPage(1);
  };

  const handleCategoryChange = (catName) => {
    setActiveCategory(catName);
    setPage(1);
  };

  const handleCourseClick = (course) => {
    if (setSelectedCourse) setSelectedCourse(course);
    setActivePage('course-detail', course);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderFilterSections = () => (
    <div className="space-y-6">
      {/* Category */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B0719]">კატეგორია</h4>
          {activeCategory !== 'All' && (
            <button
              type="button"
              onClick={() => handleCategoryChange('All')}
              className="text-[11px] font-semibold text-[#7C3AED] hover:underline cursor-pointer"
            >
              ყველა
            </button>
          )}
        </div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => handleCategoryChange('All')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeCategory === 'All'
                ? 'bg-[#F4F4F6] text-[#6D28D9] border border-[#7C3AED]/30'
                : 'text-[#464555] hover:bg-[#FAFAFB]'
            }`}
          >
            <span>ყველა კატეგორია</span>
          </button>
          {categories.map((cat) => {
            const isSelected = activeCategory === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => handleCategoryChange(cat.name)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#F4F4F6] text-[#6D28D9] border border-[#7C3AED]/30'
                    : 'text-[#464555] hover:bg-[#FAFAFB]'
                }`}
              >
                <span className="truncate">{cat.name}</span>
                {cat.coursesCount !== null && cat.coursesCount !== undefined && (
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${
                    isSelected ? 'bg-white text-[#6D28D9]' : 'bg-[#F4F4F6] text-[#777587]'
                  }`}>
                    {cat.coursesCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-[#E2E8F0]" />

      {/* Difficulty Level */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B0719]">სირთულის დონე</h4>
        <div className="grid grid-cols-2 gap-1.5">
          {LEVEL_OPTIONS.map((lvl) => {
            const active = selectedLevel === lvl.value;
            return (
              <button
                key={lvl.value || 'all'}
                type="button"
                onClick={() => { setSelectedLevel(lvl.value); setPage(1); }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-center cursor-pointer ${
                  active
                    ? 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-xs'
                    : 'bg-white text-[#464555] border-[#E2E8F0] hover:border-[#7C3AED]/40'
                }`}
              >
                {lvl.label}
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-[#E2E8F0]" />

      {/* Price Filter */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B0719]">ფასი</h4>
        <div className="space-y-1.5">
          {PRICE_PRESETS.map((p) => {
            const active = pricePreset === p.value;
            return (
              <label
                key={p.value}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  active ? 'bg-[#F4F4F6] text-[#6D28D9]' : 'text-[#464555] hover:bg-[#FAFAFB]'
                }`}
              >
                <input
                  type="radio"
                  name="price-preset"
                  checked={active}
                  onChange={() => {
                    setPricePreset(p.value);
                    if (p.value !== 'custom') {
                      setCustomMinPrice('');
                      setCustomMaxPrice('');
                    }
                    setPage(1);
                  }}
                  className="accent-[#7C3AED]"
                />
                <span>{p.label}</span>
              </label>
            );
          })}

          {/* Custom Min/Max Price Inputs */}
          <div className="pt-1.5 grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-semibold text-[#777587] block mb-1">მინ. (₾)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={customMinPrice}
                onChange={(e) => {
                  setPricePreset('custom');
                  setCustomMinPrice(e.target.value);
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-xs text-[#0B0719] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-[#777587] block mb-1">მაქს. (₾)</label>
              <input
                type="number"
                min="0"
                placeholder="500"
                value={customMaxPrice}
                onChange={(e) => {
                  setPricePreset('custom');
                  setCustomMaxPrice(e.target.value);
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#FAFAFB] text-xs text-[#0B0719] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>
        </div>
      </div>

      <hr className="border-[#E2E8F0]" />

      {/* Minimum Rating */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B0719]">რეიტინგი</h4>
        <div className="space-y-1">
          {RATING_OPTIONS.map((r) => {
            const active = minRating === r.value;
            return (
              <button
                key={r.value}
                type="button"
                onClick={() => { setMinRating(r.value); setPage(1); }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#F4F4F6] text-[#6D28D9] border border-[#7C3AED]/30'
                    : 'text-[#464555] hover:bg-[#FAFAFB]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {r.value > 0 && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                  <span>{r.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-[#E2E8F0]" />

      {/* Duration */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B0719]">ხანგრძლივობა</h4>
        <div className="space-y-1">
          {DURATION_OPTIONS.map((d) => {
            const active = duration === d.value;
            return (
              <button
                key={d.value || 'any'}
                type="button"
                onClick={() => { setDuration(d.value); setPage(1); }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#F4F4F6] text-[#6D28D9] border border-[#7C3AED]/30'
                    : 'text-[#464555] hover:bg-[#FAFAFB]'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                <span>{d.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-[#E2E8F0]" />

      {/* Popular / Bestseller Toggle */}
      <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAFAFB] border border-[#E2E8F0] cursor-pointer">
        <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0B0719]">
          <Flame className="w-4 h-4 text-amber-500" />
          <span>მხოლოდ ბესტსელერები</span>
        </span>
        <input
          type="checkbox"
          checked={popularOnly}
          onChange={(e) => { setPopularOnly(e.target.checked); setPage(1); }}
          className="w-4 h-4 rounded accent-[#7C3AED] cursor-pointer"
        />
      </label>
    </div>
  );

  return (
    <div className="pt-24 sm:pt-28 pb-24 bg-[#FAFAFB] min-h-screen">
      <div className="max-w-[1640px] mx-auto px-4 sm:px-6 lg:px-12 flex flex-col gap-6 sm:gap-8">
        {/* Clean Header */}
        <div className="space-y-2">
          <span className="text-[11px] text-[#6D28D9] uppercase font-bold tracking-widest block">
            პრაქტიკული განათლება • კურსების კატალოგი
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#0B0719] tracking-tight">
            ყველა კურსი &amp; სერტიფიკაცია
          </h1>
          <p className="text-sm sm:text-base text-[#464555] max-w-2xl">
            ისწავლე ინდუსტრიის ტოპ ექსპერტებთან ერთად — პრაქტიკული პროექტებით, ტესტებით და ვერიფიცირებული სერტიფიკატებით.
          </p>
        </div>

        {/* Category Quick Strip + Filter/Sort Control Bar */}
        <div className="space-y-3.5">
          {/* Single-Row Scrollable Category Pills on Mobile, Clean Wrap on Desktop */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:flex-wrap">
            <button
              type="button"
              onClick={() => handleCategoryChange('All')}
              className={`px-4 py-2 rounded-full text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                activeCategory === 'All'
                  ? 'bg-[#6D28D9] text-white border-[#6D28D9] shadow-sm'
                  : 'bg-white text-[#464555] border-[#E2E8F0] hover:border-[#7C3AED]/40 hover:text-[#0B0719]'
              }`}
            >
              ყველა
            </button>
            {categories.map((cat) => {
              const active = activeCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => handleCategoryChange(cat.name)}
                  className={`px-4 py-2 rounded-full text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer border inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#6D28D9] text-white border-[#6D28D9] shadow-sm'
                      : 'bg-white text-[#464555] border-[#E2E8F0] hover:border-[#7C3AED]/40 hover:text-[#0B0719]'
                  }`}
                >
                  <span>{cat.name}</span>
                  {cat.coursesCount !== null && cat.coursesCount !== undefined && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-[#F4F4F6] text-[#777587]'
                    }`}>
                      {cat.coursesCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Filter Trigger, Result Count & Sort Dropdown */}
          <div className="bg-white rounded-2xl p-3 sm:p-3.5 border border-[#E2E8F0] shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Mobile Filter Sheet Trigger */}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F4F4F6] text-[#6D28D9] border border-[#7C3AED]/20 text-xs font-bold cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>ფილტრები</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#6D28D9] text-white text-[10px] font-extrabold leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Desktop Sidebar Toggle */}
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen((prev) => !prev)}
                className={`hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  desktopSidebarOpen
                    ? 'bg-[#F4F4F6] text-[#6D28D9] border-[#7C3AED]/25'
                    : 'bg-white text-[#0B0719] border-[#E2E8F0] hover:bg-[#FAFAFB]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{desktopSidebarOpen ? 'ფილტრების დამალვა' : 'ფილტრების ჩვენება'}</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#6D28D9] text-white text-[10px] font-extrabold leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <span className="text-xs font-semibold text-[#464555] whitespace-nowrap">
                ნაპოვნია <strong className="text-[#0B0719]">{(isFallbackMode || wishlistOnly) ? displayedCourses.length : totalCount}</strong> კურსი
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              {/* Wishlist Quick Filter Pill */}
              <button
                type="button"
                onClick={() => { setWishlistOnly((v) => !v); setPage(1); }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  wishlistOnly
                    ? 'bg-rose-50 text-rose-600 border-rose-300 shadow-2xs'
                    : 'bg-[#FAFAFB] text-[#464555] border-[#E2E8F0] hover:border-rose-300 hover:text-rose-600'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${wishlistOnly ? 'fill-rose-500 text-rose-500' : ''}`} />
                <span>შენახული ({wishlistIds.size})</span>
              </button>

              {/* Sort Selector */}
              <div className="flex items-center gap-2 bg-[#FAFAFB] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
              <TrendingUp className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
              <span className="text-[#464555] font-medium text-xs hidden sm:inline">დალაგება:</span>
              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
                aria-label="კურსების დალაგება"
                className="bg-transparent font-semibold text-[#0B0719] focus:outline-none cursor-pointer text-xs sm:text-sm"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              </div>
            </div>
          </div>

          {/* Active Filter Chips */}
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] hover:border-[#7C3AED] text-xs font-semibold text-[#0B0719] shadow-2xs transition-colors cursor-pointer"
                >
                  <span>{chip.label}</span>
                  <X className="w-3.5 h-3.5 text-[#777587]" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F4F6] text-[#6D28D9] hover:bg-[#E4E4E9] text-xs font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>ყველას გასუფთავება</span>
              </button>
            </div>
          )}
        </div>

        {/* Main Workspace: Desktop Filter Sidebar + Course Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Desktop Sidebar */}
          {desktopSidebarOpen && (
            <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 sticky top-24 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#7C3AED]" />
                  <h3 className="font-bold text-sm text-[#0B0719]">დეტალური ფილტრი</h3>
                </div>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-xs font-bold text-[#7C3AED] hover:underline cursor-pointer"
                  >
                    გასუფთავება
                  </button>
                )}
              </div>
              {renderFilterSections()}
            </aside>
          )}

          {/* Course Cards Area */}
          <div className={desktopSidebarOpen ? 'lg:col-span-9' : 'lg:col-span-12'}>
            {loading && displayedCourses.length === 0 ? (
              <div className={`grid grid-cols-1 md:grid-cols-2 ${desktopSidebarOpen ? 'xl:grid-cols-3' : 'lg:grid-cols-3'} gap-6`}>
                {[1, 2, 3, 4, 5, 6].map((sk) => (
                  <div
                    key={sk}
                    className="bg-white rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-sm animate-pulse flex flex-col justify-between"
                  >
                    <div>
                      <div className="h-48 bg-[#EEEEF2]" />
                      <div className="p-6 space-y-4">
                        <div className="h-4 bg-[#F4F4F6] rounded-md w-1/3" />
                        <div className="h-6 bg-[#F4F4F6] rounded-md w-4/5" />
                        <div className="flex items-center gap-3 pt-2">
                          <div className="w-9 h-9 rounded-full bg-[#F4F4F6] shrink-0" />
                          <div className="h-4 bg-[#F4F4F6] rounded-md w-1/2" />
                        </div>
                      </div>
                    </div>
                    <div className="p-6 pt-0 border-t border-[#E2E8F0] mt-4 flex items-center justify-between">
                      <div className="h-6 bg-[#F4F4F6] rounded-md w-20" />
                      <div className="h-9 bg-[#F4F4F6] rounded-lg w-24" />
                    </div>
                  </div>
                ))}
              </div>
            ) : displayedCourses.length === 0 ? (
              <div className="py-16 sm:py-20 text-center space-y-4 bg-white rounded-2xl border border-[#E2E8F0] p-8 shadow-xs">
                <div className="w-14 h-14 rounded-2xl bg-[#F4F4F6] text-[#7C3AED] mx-auto flex items-center justify-center">
                  <Search className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="font-bold text-lg text-[#0B0719]">კურსები ვერ მოიძებნა</h4>
                  <p className="text-xs sm:text-sm text-[#464555] max-w-md mx-auto">
                    მითითებული ფილტრით ან საძიებო სიტყვით კურსები არ მოიძებნა. სცადეთ ფილტრის შეცვლა ან გასუფთავება.
                  </p>
                </div>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-5 py-2.5 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>ფილტრების გასუფთავება</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className={`grid grid-cols-1 md:grid-cols-2 ${desktopSidebarOpen ? 'xl:grid-cols-3' : 'lg:grid-cols-3'} gap-6`}>
                  {displayedCourses.map((c) => {
                    const isSubscribed = Boolean(currentUser?.isSubscribed);
                    const hasOrgAccess = Boolean(currentUser?.hasActiveOrganizationAccess);
                    const isStarted = Boolean(
                      enrolledCourseIds && enrolledCourseIds.has(String(c.id).toLowerCase())
                    );
                    const hasAccess = Boolean(c.hasAccess || isSubscribed || isStarted);

                    return (
                      <div
                        key={c.id}
                        onClick={() => handleCourseClick(c)}
                        className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col group border border-[#E2E8F0] cursor-pointer"
                      >
                        <div className="relative h-48 w-full overflow-hidden bg-[#EEEEF2]">
                          <img
                            src={c.image}
                            alt={c.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pr-11">
                            <span className="px-2.5 py-1 rounded-full bg-[#006C49] text-white text-[11px] font-semibold shadow-sm">
                              {c.badge || c.category}
                            </span>
                            {c.level && (
                              <span className="px-2.5 py-1 rounded-full bg-white/95 text-[#0B0719] text-[10px] font-bold shadow-sm">
                                {LEVEL_LABELS[c.level] || c.level}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!currentUser?.id && !currentUser?.email) {
                                setActivePage('login');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                return;
                              }
                              toggleWishlistCourse(c, currentUser);
                            }}
                            title={wishlistIds.has(String(c.id).toLowerCase()) ? 'სურვილების სიიდან ამოშლა' : 'სურვილების სიაში შენახვა'}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 hover:bg-white shadow-sm flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                          >
                            <Heart
                              className={`w-4 h-4 transition-colors ${
                                wishlistIds.has(String(c.id).toLowerCase())
                                  ? 'fill-rose-500 text-rose-500'
                                  : 'text-[#464555]'
                              }`}
                            />
                          </button>
                          <div className="absolute bottom-3 right-3 bg-white/95 px-2 py-1 rounded-lg text-[#0B0719] text-[11px] flex items-center gap-1 font-semibold shadow-xs">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            <span>{c.rating} ({c.reviews})</span>
                          </div>
                        </div>

                        <div className="p-6 flex flex-col flex-1 justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 mb-2 text-[11px]">
                              <span className="px-2 py-0.5 rounded bg-[#EEEEF2] text-[#464555] font-semibold">
                                {c.category}
                              </span>
                              <span className="text-[#777587] inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {c.hours}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-[#0B0719] group-hover:text-[#6D28D9] transition-colors line-clamp-2">
                              {c.title}
                            </h3>
                            <p className="text-sm text-[#464555] mt-2 line-clamp-2">
                              {c.description || 'პრაქტიკული ვიდეო ლექციები, დავალებები და ვერიფიცირებული სერტიფიკატი.'}
                            </p>
                          </div>

                          <div>
                            <div className="flex items-center gap-3 pt-2">
                              <div className="w-9 h-9 rounded-full bg-[#F1F0F5] text-[#6D28D9] flex items-center justify-center font-bold text-xs shrink-0">
                                {(c.instructor || 'TC').slice(0, 2).toUpperCase()}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="text-[13px] text-[#0B0719] font-semibold truncate">
                                  {c.instructor}
                                </span>
                                <span className="text-[11px] text-[#777587]">
                                  {c.students} სტუდენტი
                                </span>
                              </div>
                            </div>

                            <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                              <div>
                                {isStarted ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#006C49] text-xs font-bold">
                                    <CheckCircle className="w-3.5 h-3.5" />
                                    <span>ჩემს კურსებშია</span>
                                  </span>
                                ) : hasAccess ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-xs font-bold">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>
                                      {isSubscribed ? 'Pro წვდომა' : hasOrgAccess ? 'B2B წვდომა' : 'წვდომა გახსნილია'}
                                    </span>
                                  </span>
                                ) : (
                                  <>
                                    <span className="text-[11px] text-[#006C49] font-semibold block">გამოწერით უფასო</span>
                                    <div className="flex items-baseline gap-2">
                                      <span className="text-lg font-bold text-[#0B0719]">{c.price}</span>
                                      {c.oldPrice && (
                                        <span className="text-xs text-[#777587] line-through">{c.oldPrice}</span>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>

                              <span className="px-4 py-2 rounded-lg bg-[#F4F4F6] group-hover:bg-[#6D28D9] group-hover:text-white text-[#6D28D9] text-[13px] font-semibold transition-colors inline-flex items-center gap-1.5 shrink-0">
                                {isStarted ? (
                                  <>
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>გაგრძელება</span>
                                  </>
                                ) : hasAccess ? (
                                  <>
                                    <Layers className="w-3.5 h-3.5" />
                                    <span>დეტალურად</span>
                                  </>
                                ) : (
                                  <span>დეტალურად</span>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* UNARAI UNLIMITED PASS Promo Card */}
                  {!currentUser?.isSubscribed && !currentUser?.hasActiveOrganizationAccess && (
                    <div className="bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#3323CC] rounded-2xl p-6 text-white flex flex-col justify-between shadow-md relative overflow-hidden">
                      <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-[#006C49]/20 rounded-full blur-2xl" />
                      <div className="relative z-10">
                        <span className="inline-block px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] text-white font-semibold">
                          UNARAI UNLIMITED PASS
                        </span>
                        <h3 className="text-2xl font-bold mt-4 leading-tight">
                          მიიღე წვდომა ყველა კურსზე ერთი გამოწერით
                        </h3>
                        <p className="text-sm text-white/80 mt-3 leading-relaxed">
                          პრემიუმ მასალები, სერტიფიკატები და სასწავლო სტუდია შეუზღუდავად.
                        </p>
                      </div>
                      <div className="mt-8 flex flex-col gap-3 relative z-10">
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-bold">{proPricing.formattedStarting}</span>
                          <span className="text-sm text-white/75">/ თვეში</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActivePage('membership')}
                          className="w-full py-3.5 rounded-lg bg-white text-[#6D28D9] text-[13px] font-bold text-center hover:bg-[#6FFBBE] hover:text-[#002113] transition-colors shadow-md cursor-pointer"
                        >
                          გამოიწერე UnarAi PRO
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Pagination */}
                {!isFallbackMode && totalPages > 1 && (
                  <div className="mt-8 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => {
                        setPage(p => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0B0719] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>წინა</span>
                    </button>
                    <span className="px-3 py-2 text-xs font-bold text-[#464555]">
                      {page} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => {
                        setPage(p => Math.min(totalPages, p + 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0B0719] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>შემდეგი</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer / Bottom Sheet */}
      {mobileFiltersOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full sm:max-w-lg max-h-[88vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            {/* Sticky Sheet Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#7C3AED]" />
                <h3 className="font-bold text-base text-[#0B0719]">ფილტრები</h3>
                {activeFilterCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-xs font-extrabold">
                    {activeFilterCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-9 h-9 rounded-full bg-[#F4F4F6] text-[#0B0719] flex items-center justify-center cursor-pointer"
                aria-label="ფილტრის დახურვა"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {renderFilterSections()}
            </div>

            {/* Sticky Bottom Actions */}
            <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-white flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-4 py-3 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#464555] hover:bg-[#FAFAFB] cursor-pointer"
              >
                გასუფთავება
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
              >
                კურსების ჩვენება ({isFallbackMode ? displayedCourses.length : totalCount})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
