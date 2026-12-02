import React, { useState, useEffect } from 'react';
import { Search, Star, Clock, Users, ArrowRight, Filter, Sparkles, TrendingUp, Play, CheckCircle } from 'lucide-react';
import { api } from '../services/api';

// Instant in-memory cache for course catalog and categories
let cachedCatalogCourses = null;
let cachedCatalogCategories = null;

export default function CoursesPage({ setActivePage, setSelectedCourse, currentUser, enrolledCourseIds }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [categories, setCategories] = useState(cachedCatalogCategories || ['All', 'Design', 'Development', 'Business', 'Marketing', 'Photography']);
  const [sortBy, setSortBy] = useState('popular'); // 'popular' | 'newest' | 'rating' | 'price_asc' | 'price_desc'
  const [coursesList, setCoursesList] = useState(cachedCatalogCourses || []);
  const [loading, setLoading] = useState(!cachedCatalogCourses);

  // Initial fallback list matching TOTC platform
  const initialCourses = [
    {
      id: '1',
      title: 'AWS Certified Solutions Architect & Cloud Operations',
      category: 'Development',
      instructor: 'Lina Wilson',
      instructorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      rating: 4.9,
      reviews: 1420,
      hours: '32 hrs',
      students: '12.5k',
      price: '$450',
      oldPrice: '$600',
      image: '/assets/explore_row_1.png',
      badge: 'Bestseller'
    },
    {
      id: '2',
      title: 'Full-Stack Modern Web Design & Interactive UI/UX Systems',
      category: 'Design',
      instructor: 'Marcus Chen',
      instructorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      rating: 4.8,
      reviews: 980,
      hours: '28 hrs',
      students: '8.3k',
      price: '$380',
      oldPrice: '$520',
      image: '/assets/explore_row_2.png',
      badge: 'Popular'
    },
    {
      id: '3',
      title: 'Mastering Digital Photography, Lighting & Visual Storytelling',
      category: 'Photography',
      instructor: 'Sophia Perez',
      instructorAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&auto=format&fit=crop&q=80',
      rating: 5.0,
      reviews: 750,
      hours: '20 hrs',
      students: '6.1k',
      price: '$290',
      oldPrice: '$400',
      image: '/assets/explore_row_3.png',
      badge: 'Top Rated'
    }
  ];

  // Fetch live categories from backend API
  useEffect(() => {
    async function loadCategories() {
      try {
        const cats = await api.categories.getAll();
        if (cats && cats.length > 0) {
          const list = ['All', ...cats.map(c => c.name)];
          cachedCatalogCategories = list;
          setCategories(list);
        }
      } catch (e) {
        console.warn('Using local categories:', e.message);
      }
    }
    loadCategories();
  }, []);

  // Fetch live courses from backend API with popularity priority
  useEffect(() => {
    let isMounted = true;

    async function loadCourses() {
      if (coursesList.length === 0) {
        setLoading(true);
      }
      try {
        const res = await api.courses.getAll({
          search: searchTerm,
          category: activeCategory,
          sortBy: sortBy
        });

        if (isMounted && res && res.items && res.items.length > 0) {
          const modernThumbs = [
            'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80',
          ];
          const mapped = res.items.map((c, idx) => ({
            id: c.id,
            title: c.title,
            description: c.description || 'პრაქტიკული ვიდეო ლექციები, დავალებები და ვერიფიცირებული სერტიფიკატი.',
            category: c.categoryName || 'General',
            instructor: c.instructorName || 'TOTC მენტორი',
            instructorAvatar: c.instructorAvatar || '',
            rating: c.averageRating || 5.0,
            reviews: c.reviewsCount || 0,
            hours: `${Math.round(c.totalDurationMinutes / 60) || 15} საათი`,
            students: `${c.studentsCount || 0}`,
            price: `${c.price} ₾`,
            oldPrice: `${Math.round(c.price * 1.3)} ₾`,
            image: (!c.thumbnailUrl || c.thumbnailUrl.includes('explore_row_')) ? modernThumbs[idx % modernThumbs.length] : c.thumbnailUrl,
            isPopular: Boolean(c.isPopular),
            badge: c.isPopular ? 'ბესტსელერი' : (c.price > 400 ? 'ახალი კურსი' : 'რჩეული')
          }));
          cachedCatalogCourses = mapped;
          setCoursesList(mapped);
        } else if (isMounted) {
          setCoursesList(initialCourses);
        }
      } catch (err) {
        console.warn('Falling back to local course list:', err.message);
        if (isMounted && coursesList.length === 0) setCoursesList(initialCourses);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    // Only debounce if the user is typing in the search box; otherwise fetch immediately!
    if (searchTerm) {
      const timer = setTimeout(loadCourses, 250);
      return () => {
        isMounted = false;
        clearTimeout(timer);
      };
    } else {
      loadCourses();
      return () => { isMounted = false; };
    }
  }, [searchTerm, activeCategory, sortBy]);

  const filteredCourses = coursesList.filter((c) => {
    const matchesCategory = activeCategory === 'All' || c.category === activeCategory;
    const matchesSearch = c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          c.instructor.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleCourseClick = (course) => {
    if (setSelectedCourse) setSelectedCourse(course);
    setActivePage('course-detail', course);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="pt-28 pb-24 bg-[#FAF8FF] min-h-screen">
      <div className="max-w-[1640px] mx-auto px-6 lg:px-12 flex flex-col gap-10">
        {/* Clean Stitch Header + Search */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2">
            <span className="text-[11px] text-[#3525CD] uppercase font-bold tracking-widest">
              პრაქტიკული განათლება • კურსების კატალოგი
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#131B2E] tracking-tight">
              ყველა კურსი &amp; სერტიფიკაცია
            </h1>
            <p className="text-sm sm:text-base text-[#464555] max-w-2xl">
              ისწავლე ინდუსტრიის ტოპ ექსპერტებთან ერთად — პრაქტიკული პროექტებით, ტესტებით და ვერიფიცირებული სერტიფიკატებით.
            </p>
          </div>

          <div className="w-full lg:w-[420px] bg-white rounded-xl p-1.5 shadow-sm border border-[#E2E8F0] flex items-center gap-2">
            <div className="flex items-center gap-2.5 pl-3 flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#3525CD] shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="მოძებნეთ კურსი, თემა ან ლექტორი..."
                className="w-full bg-transparent text-sm text-[#131B2E] placeholder-[#777587] outline-none py-2"
              />
            </div>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="px-3 py-1.5 rounded-lg bg-[#F2F3FF] text-xs font-semibold text-[#464555] hover:text-[#131B2E] cursor-pointer"
              >
                გასუფთავება
              </button>
            )}
          </div>
        </div>

        {/* Filter & Sorting Controls (Exact Stitch Pill Switcher) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#EAEDFF] rounded-xl self-start">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-white text-[#3525CD] shadow-sm'
                    : 'text-[#464555] hover:text-[#131B2E]'
                }`}
              >
                {cat === 'All' ? 'ყველა' : cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 self-start lg:self-auto shrink-0 bg-white px-4 py-2 rounded-xl border border-[#E2E8F0] shadow-sm">
            <TrendingUp className="w-4 h-4 text-[#4F46E5]" />
            <span className="text-[#464555] font-medium text-xs">დალაგება:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent font-semibold text-[#131B2E] focus:outline-none cursor-pointer text-xs sm:text-sm"
            >
              <option value="popular">⭐ პოპულარობით</option>
              <option value="newest">🆕 უახლესი</option>
              <option value="rating">🏆 მაღალი რეიტინგით</option>
              <option value="price_asc">💲 ფასი: დაბლიდან</option>
              <option value="price_desc">💎 ფასი: მაღლიდან</option>
            </select>
          </div>
        </div>

        {/* Course Cards Grid */}
        {loading && filteredCourses.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((sk) => (
              <div
                key={sk}
                className="bg-white rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-sm animate-pulse flex flex-col justify-between"
              >
                <div>
                  <div className="h-48 bg-[#EAEDFF]" />
                  <div className="p-6 space-y-4">
                    <div className="h-4 bg-[#F2F3FF] rounded-md w-1/3" />
                    <div className="h-6 bg-[#F2F3FF] rounded-md w-4/5" />
                    <div className="flex items-center gap-3 pt-2">
                      <div className="w-9 h-9 rounded-full bg-[#F2F3FF] shrink-0" />
                      <div className="h-4 bg-[#F2F3FF] rounded-md w-1/2" />
                    </div>
                  </div>
                </div>
                <div className="p-6 pt-0 border-t border-[#E2E8F0] mt-4 flex items-center justify-between">
                  <div className="h-6 bg-[#F2F3FF] rounded-md w-20" />
                  <div className="h-9 bg-[#F2F3FF] rounded-lg w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="py-20 text-center space-y-3 bg-white rounded-2xl border border-[#E2E8F0] p-8">
            <div className="w-12 h-12 rounded-full bg-[#F2F3FF] text-[#4F46E5] mx-auto flex items-center justify-center font-bold">
              🔍
            </div>
            <h4 className="font-bold text-lg text-[#131B2E]">კურსები ვერ მოიძებნა</h4>
            <p className="text-xs text-[#464555] max-w-sm mx-auto">
              მითითებული ფილტრით ან საძიებო სიტყვით კურსები არ არსებობს. სცადეთ სხვა კატეგორია.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCourses.map((c) => {
              const isSubscribed = Boolean(currentUser?.isSubscribed);
              const isEnrolled = Boolean(
                c.isEnrolled ||
                (enrolledCourseIds && enrolledCourseIds.has(String(c.id).toLowerCase()))
              );
              const hasAccess = isSubscribed || isEnrolled;

              return (
                <div
                  key={c.id}
                  onClick={() => handleCourseClick(c)}
                  className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col group border border-[#E2E8F0] cursor-pointer"
                >
                  <div className="relative h-48 w-full overflow-hidden bg-[#EAEDFF]">
                    <img
                      src={c.image}
                      alt={c.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3 flex gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-[#006C49] text-white text-[11px] font-semibold shadow-sm">
                        {c.badge || c.category}
                      </span>
                    </div>
                    <div className="absolute bottom-3 right-3 bg-white/90 px-2 py-1 rounded text-[#131B2E] text-[11px] flex items-center gap-1 font-semibold">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      <span>{c.rating} ({c.reviews})</span>
                    </div>
                  </div>

                  <div className="p-6 flex flex-col flex-1 justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-2 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[#EAEDFF] text-[#464555] font-semibold">
                          {c.category}
                        </span>
                        <span className="text-[#777587]">• {c.hours}</span>
                      </div>
                      <h3 className="text-lg font-bold text-[#131B2E] group-hover:text-[#3525CD] transition-colors line-clamp-2">
                        {c.title}
                      </h3>
                      <p className="text-sm text-[#464555] mt-2 line-clamp-2">
                        {c.description || 'პრაქტიკული ვიდეო ლექციები, დავალებები და ვერიფიცირებული სერტიფიკატი.'}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center gap-3 pt-2">
                        <div className="w-9 h-9 rounded-full bg-[#E2DFFF] text-[#3525CD] flex items-center justify-center font-bold text-xs shrink-0">
                          {(c.instructor || 'TC').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[13px] text-[#131B2E] font-semibold truncate">
                            {c.instructor}
                          </span>
                          <span className="text-[11px] text-[#777587]">
                            {c.students} სტუდენტი
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex items-center justify-between">
                        <div>
                          {hasAccess ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#006C49] text-xs font-bold">
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>{isSubscribed ? 'Pro წვდომა' : 'შეძენილია'}</span>
                            </span>
                          ) : (
                            <>
                              <span className="text-[11px] text-[#006C49] font-semibold block">გამოწერით უფასო</span>
                              <div className="flex items-baseline gap-2">
                                <span className="text-lg font-bold text-[#131B2E]">{c.price}</span>
                                <span className="text-xs text-[#777587] line-through">{c.oldPrice}</span>
                              </div>
                            </>
                          )}
                        </div>

                        <span className="px-4 py-2 rounded-lg bg-[#F2F3FF] group-hover:bg-[#3525CD] group-hover:text-white text-[#3525CD] text-[13px] font-semibold transition-colors inline-flex items-center gap-1.5">
                          {hasAccess ? (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>გახსნა</span>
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

            {/* TOTC UNLIMITED PASS Promo Card */}
            <div className="bg-gradient-to-br from-[#3525CD] via-[#4F46E5] to-[#3323CC] rounded-2xl p-6 text-white flex flex-col justify-between shadow-md relative overflow-hidden">
              <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-[#006C49]/20 rounded-full blur-2xl" />
              <div className="relative z-10">
                <span className="inline-block px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] text-white font-semibold">
                  TOTC UNLIMITED PASS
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
                  <span className="text-3xl font-bold">49 ₾</span>
                  <span className="text-sm text-white/75">/ თვეში</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage('membership')}
                  className="w-full py-3.5 rounded-lg bg-white text-[#3525CD] text-[13px] font-bold text-center hover:bg-[#6FFBBE] hover:text-[#002113] transition-colors shadow-md cursor-pointer"
                >
                  გამოიწერე TOTC PRO
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
