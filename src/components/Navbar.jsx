import React, { useState, useRef, useEffect } from 'react';
import { 
  Menu, X, ChevronDown, BookOpen, User, CreditCard, 
  LogOut, LayoutDashboard, Shield, Sparkles, Building2, Settings, Search, Loader2, Handshake 
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { api, resolveBackendUrl } from '../services/api';
import BrandLogo from './common/BrandLogo';
import NotificationBell from './common/NotificationBell';
import UserAccountMenu from './common/UserAccountMenu';

export default function Navbar({ 
  activePage, 
  setActivePage, 
  openAuthModal, 
  isScrolled, 
  currentUser, 
  onLogout 
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const dropdownRef = useRef(null);
  const searchBoxRef = useRef(null);
  const { settings } = useSettings();

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setUserDropdownOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced live course search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      api.courses
        .getAll({ search: q, pageSize: 5 })
        .then((res) => {
          if (cancelled) return;
          const items = Array.isArray(res) ? res : (res?.items || []);
          setSearchResults(items.slice(0, 5));
          setSearchOpen(true);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const submitGlobalSearch = (e) => {
    e?.preventDefault?.();
    const q = searchQuery.trim();
    try {
      if (q) sessionStorage.setItem('totc_courses_initial_search', q);
      else sessionStorage.removeItem('totc_courses_initial_search');
    } catch {}
    window.dispatchEvent(new CustomEvent('totc-courses-search', { detail: { search: q } }));
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
    setActivePage('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Role-tailored navigation links
  let navLinks = [];
  if (currentUser?.role === 'Admin') {
    navLinks = [
      { name: 'ადმინ პანელი', id: 'admin-dashboard' },
      { name: 'ჩემი სწავლა', id: 'dashboard' },
      { name: 'კურსები', id: 'courses' },
      { name: 'პარტნიორები', id: 'partners' },
      { name: 'ბლოგი', id: 'blog' },
    ];
  } else if (currentUser?.role === 'Instructor') {
    navLinks = [
      { name: 'ინსტრუქტორის სტუდია', id: 'instructor-dashboard' },
      { name: 'ჩემი სწავლა', id: 'dashboard' },
      { name: 'კურსები', id: 'courses' },
      { name: 'პარტნიორები', id: 'partners' },
      { name: 'ბლოგი', id: 'blog' },
    ];
  } else {
    // Student or Guest
    navLinks = [
      { name: 'კურსები', id: 'courses' },
      ...(currentUser ? [{ name: 'ჩემი სწავლა', id: 'dashboard' }] : []),
      ...(!currentUser?.isOrgAdmin ? [{ name: 'გამოწერა', id: 'membership' }] : []),
      { name: 'პარტნიორები', id: 'partners' },
      { name: 'ბლოგი', id: 'blog' },
    ];
  }

  if (currentUser?.isOrgAdmin) {
    navLinks = [...navLinks, { name: 'კომპანიის პანელი', id: 'company-dashboard' }];
  }

  const handleNavClick = (id) => {
    setActivePage(id);
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isLightNav = true;

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-xl shadow-[0_1px_8px_rgba(11,7,25,0.04)] border-b border-[#E4E4E7] h-20 flex items-center">
      <div className="w-full max-w-[1640px] mx-auto px-6 lg:px-12 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <button
          onClick={() => handleNavClick('home')}
          className="flex items-center gap-2.5 group focus:outline-none cursor-pointer"
          aria-label={settings?.siteName || 'UnarAi'}
        >
          <BrandLogo
            variant="light"
            size="md"
            customLogoUrl={settings?.logoUrl}
            siteName={settings?.siteName || 'UnarAi'}
          />
        </button>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-1.5">
          {navLinks.map((link) => {
            const isActive = activePage === link.id;
            return (
              <button
                key={link.id}
                onClick={() => handleNavClick(link.id)}
                className={`px-3 xl:px-4 py-2 rounded-lg text-[13px] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#7C3AED] text-white font-semibold shadow-sm shadow-[#7C3AED]/25'
                    : 'text-[#52525B] hover:text-[#0B0719] hover:bg-[#F4F4F6] font-semibold'
                }`}
              >
                {link.id === 'dashboard' && <BookOpen className="w-4 h-4" />}
                {link.id === 'partners' && <Handshake className="w-4 h-4" />}
                {link.id === 'company-dashboard' && <Building2 className="w-4 h-4" />}
                <span>{link.name}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Global Course Search */}
        <div ref={searchBoxRef} className="hidden lg:block relative flex-1 max-w-[270px] xl:max-w-[320px]">
          <form onSubmit={submitGlobalSearch} className="relative">
            <Search className="w-4 h-4 text-[#777587] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => {
                if (searchResults.length > 0) setSearchOpen(true);
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="მოძებნე კურსი..."
              className="w-full pl-9 pr-8 py-2 rounded-full bg-[#F4F4F6] border border-[#E2E8F0] focus:bg-white focus:border-[#7C3AED] text-xs text-[#0B0719] placeholder:text-[#777587] outline-none transition-all"
            />
            {searching ? (
              <Loader2 className="w-3.5 h-3.5 text-[#7C3AED] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchOpen(false);
                }}
                className="text-[#777587] hover:text-[#0B0719] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="გასუფთავება"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </form>

          {searchOpen && searchQuery.trim().length >= 2 && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl overflow-hidden z-50">
              {searchResults.length === 0 && !searching ? (
                <div className="p-4 text-center text-xs text-[#777587]">
                  კურსი ვერ მოიძებნა — დააჭირეთ Enter სრული ძიებისთვის
                </div>
              ) : (
                <div className="divide-y divide-[#F4F4F6]">
                  {searchResults.map((course) => (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        setActivePage('course-detail', course);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="w-full p-2.5 hover:bg-[#FAFAFB] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <img
                        src={course.thumbnailUrl ? resolveBackendUrl(course.thumbnailUrl) : '/assets/explore_row_1.png'}
                        alt={course.title}
                        className="w-10 h-8 rounded-lg object-cover shrink-0 bg-slate-100"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0B0719] truncate">{course.title}</p>
                        <p className="text-[10px] text-[#777587] truncate">
                          {course.instructorName || 'UnarAi'} • {Number(course.price) > 0 ? `₾${course.price}` : 'უფასო'}
                        </p>
                      </div>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={submitGlobalSearch}
                    className="w-full py-2 px-3 bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] text-[11px] font-bold text-center transition-colors cursor-pointer"
                  >
                    ყველა შედეგის ნახვა კატალოგში →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Desktop Action Buttons / User Menu */}
        <div className="hidden lg:flex items-center gap-3">
          {currentUser && (
            <NotificationBell currentUser={currentUser} setActivePage={setActivePage} />
          )}

          {currentUser ? (
            <UserAccountMenu
              currentUser={currentUser}
              activePage={activePage}
              setActivePage={setActivePage}
              onLogout={onLogout}
            />
          ) : (
            <>
              <button
                onClick={() => {
                  if (setActivePage) setActivePage('login');
                  else if (openAuthModal) openAuthModal('login');
                }}
                className={`px-7 py-2.5 rounded-full font-medium text-base transition-all duration-200 shadow-sm hover:shadow ${
                  isLightNav
                    ? 'bg-totc-gray-light text-totc-navy hover:bg-gray-100'
                    : 'bg-white text-totc-gray-dark hover:bg-white/90'
                }`}
              >
                შესვლა
              </button>
              <button
                onClick={() => {
                  if (setActivePage) setActivePage('register');
                  else if (openAuthModal) openAuthModal('register');
                }}
                className={`px-7 py-2.5 rounded-full font-medium text-base transition-all duration-200 shadow-sm hover:shadow ${
                  isLightNav
                    ? 'bg-totc-teal text-white hover:bg-totc-teal-dark'
                    : 'bg-white/30 text-white hover:bg-white/40 backdrop-blur-sm'
                }`}
              >
                რეგისტრაცია
              </button>
            </>
          )}
        </div>

        {/* Mobile Search + Notification + Menu Toggle */}
        <div className="lg:hidden flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            className="p-2 rounded-lg text-totc-navy hover:bg-gray-100 transition-colors cursor-pointer"
            aria-label="ძებნა"
          >
            <Search className="w-5 h-5" />
          </button>
          {currentUser ? (
            <>
              <NotificationBell currentUser={currentUser} setActivePage={setActivePage} />
              <UserAccountMenu
                currentUser={currentUser}
                activePage={activePage}
                setActivePage={setActivePage}
                onLogout={onLogout}
                compact
              />
            </>
          ) : (
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={`p-2 rounded-lg transition-colors ${
                isLightNav ? 'text-totc-navy hover:bg-gray-100' : 'text-white hover:bg-white/20'
              }`}
              aria-label="მენიუ"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Search Bar */}
      {mobileSearchOpen && (
        <div className="lg:hidden fixed top-20 left-0 right-0 z-50 bg-white border-b border-[#E2E8F0] px-4 py-3 shadow-lg">
          <form onSubmit={submitGlobalSearch} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#777587] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="მოძებნე კურსი..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F4F4F6] border border-[#E2E8F0] text-sm text-[#0B0719] outline-none focus:border-[#7C3AED]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              ძებნა
            </button>
          </form>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden fixed inset-0 top-20 bg-[#0B0719]/35 backdrop-blur-xs z-40"
        />
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed top-20 left-0 right-0 max-h-[calc(100vh-5rem)] overflow-y-auto z-50 bg-white/95 backdrop-blur-xl border-b border-[#E2E8F0] px-5 py-5 space-y-4 shadow-2xl">
          {currentUser && (
            <div className="p-3 bg-[#F4F4F6] border border-[#E2E8F0] rounded-xl flex items-center gap-3 mb-2">
              <img
                src={currentUser.avatarUrl ? resolveBackendUrl(currentUser.avatarUrl) : '/assets/testimonial_avatar.png'}
                alt={currentUser.fullName}
                className="w-10 h-10 rounded-full object-cover border border-[#7C3AED]"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#0B0719] truncate">{currentUser.fullName}</p>
                <p className="text-xs text-[#464555] truncate">{currentUser.email}</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-[10px] font-bold text-[#7C3AED] uppercase">{currentUser.role}</span>
                  {currentUser.hasActiveOrganizationAccess && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold inline-flex items-center gap-1">
                      <Building2 className="w-2.5 h-2.5" />
                      <span className="truncate max-w-[140px]">
                        {currentUser.activeOrganizationName || 'B2B'}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => handleNavClick(link.id)}
                className={`text-left text-sm py-3 px-3.5 rounded-xl font-semibold transition-colors ${
                  activePage === link.id
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-[#464555] hover:text-[#0B0719] hover:bg-[#F4F4F6]'
                }`}
              >
                {link.name}
              </button>
            ))}

            {currentUser && currentUser.role === 'Admin' && (
              <button
                onClick={() => handleNavClick('instructor-dashboard')}
                className={`text-left text-sm py-3 px-3.5 rounded-xl font-semibold transition-colors ${
                  activePage === 'instructor-dashboard'
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-[#464555] hover:text-[#0B0719] hover:bg-[#F4F4F6]'
                }`}
              >
                ინსტრუქტორის სტუდია
              </button>
            )}

            {currentUser && (
              <button
                onClick={() => handleNavClick('settings')}
                className={`text-left text-sm py-3 px-3.5 rounded-xl font-semibold transition-colors flex items-center gap-2.5 ${
                  activePage === 'settings'
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-[#464555] hover:text-[#0B0719] hover:bg-[#F4F4F6]'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>სეთინგები</span>
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-col gap-2.5">
            {currentUser ? (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="w-full py-3 rounded-xl font-semibold text-sm bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
              >
                გამოსვლა
              </button>
            ) : (
              <>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (setActivePage) setActivePage('login');
                    else if (openAuthModal) openAuthModal('login');
                  }}
                  className="w-full py-3 rounded-xl font-semibold text-sm bg-[#F4F4F6] text-[#0B0719] hover:bg-[#EEEEF2] transition-colors"
                >
                  შესვლა
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (setActivePage) setActivePage('register');
                    else if (openAuthModal) openAuthModal('register');
                  }}
                  className="w-full py-3 rounded-xl font-semibold text-sm bg-[#7C3AED] text-white hover:bg-[#6D28D9] transition-colors shadow-sm"
                >
                  რეგისტრაცია
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}