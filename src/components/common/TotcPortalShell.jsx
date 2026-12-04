import React, { useState } from 'react';
import {
  LayoutDashboard, GraduationCap, Building2, Tag, Search, X,
  BadgeCheck, BookOpen, Layers, MessageSquare, DollarSign, Settings,
  Users, BarChart3, CreditCard, ShieldCheck, Plus, Menu, LogOut, Sparkles, Home
} from 'lucide-react';
import NotificationBell from './NotificationBell';

/**
 * Shared 1-to-1 TOTC Pro / Hub / Business sidebar + top header shell
 * matching the Stitch design system (#FAF8FF surface, #F2F3FF sidebar, #4F46E5 indigo).
 */
export function TotcPortalShell({
  variant = 'student', // 'student' | 'instructor' | 'b2b' | 'admin'
  activeNavId,
  onSelectNav,
  navItems,
  currentUser,
  setActivePage,
  onLogout,
  searchPlaceholder = 'სწრაფი ძებნა...',
  searchValue = '',
  onSearchChange,
  onSearchSubmit,
  headerActions,
  sidebarFooter,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const badgeLabel =
    variant === 'instructor'
      ? 'HUB'
      : variant === 'b2b'
      ? 'BUSINESS'
      : variant === 'admin'
      ? 'ADMIN'
      : 'Pro';

  const defaultNavItems =
    variant === 'instructor'
      ? [
          { id: 'overview', label: 'მთავარი პანელი', icon: LayoutDashboard },
          { id: 'courses', label: 'ჩემი კურსები', icon: BookOpen },
          { id: 'builder', label: 'კურსის კონსტრუქტორი', icon: Layers, page: 'create-course' },
          { id: 'qa', label: 'კითხვა-პასუხი / Q&A', icon: MessageSquare },
          { id: 'finance', label: 'შემოსავლები & ფინანსები', icon: DollarSign },
        ]
      : variant === 'b2b'
      ? [
          { id: 'overview', label: 'მიმოხილვა & ანალიტიკა', icon: LayoutDashboard },
          { id: 'employees', label: 'თანამშრომლები & გუნდები', icon: Users },
          { id: 'analytics', label: 'სასწავლო პროგრამები', icon: BarChart3 },
          { id: 'billing', label: 'ბიუჯეტი & ინვოისები', icon: CreditCard },
        ]
      : [
          { id: 'dashboard', label: 'ჩემი კაბინეტი', icon: LayoutDashboard, page: 'dashboard' },
          { id: 'courses', label: 'კურსები', icon: GraduationCap, page: 'courses' },
          {
            id: 'b2b',
            label: 'B2B პორტალი',
            icon: Building2,
            page: currentUser?.isOrgAdmin ? 'company-dashboard' : 'corporate-inquiry',
          },
          { id: 'membership', label: 'გამოწერა', icon: Tag, page: 'membership' },
        ];

  const items = navItems || defaultNavItems;

  const roleLabel =
    currentUser?.role === 'Admin'
      ? 'ადმინისტრატორი'
      : currentUser?.role === 'Instructor'
      ? 'უფროსი ინსტრუქტორი'
      : currentUser?.isOrgAdmin
      ? 'Head of Talent & L&D'
      : 'სტუდენტი';

  const handleNavClick = (item) => {
    setMobileMenuOpen(false);
    if (item.page && setActivePage) {
      setActivePage(item.page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (onSelectNav) {
      onSelectNav(item.id);
    }
  };

  return (
    <div className="bg-[#FAF8FF] text-[#131B2E] min-h-screen font-sans antialiased">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-[#131B2E]/40 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Fixed Left Navigation Sidebar */}
      <aside
        className={`fixed left-0 top-0 h-full w-64 bg-[#F2F3FF] z-50 flex flex-col justify-between py-6 px-4 shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col gap-6 overflow-y-auto">
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                if (setActivePage) setActivePage('home');
              }}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <img src="/assets/header_logo.png" alt="TOTC Logo" className="h-7 w-auto object-contain" />
              <span className="text-xl text-[#3525CD] font-bold tracking-tight">TOTC</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                  variant === 'b2b'
                    ? 'bg-[#131B2E] text-white'
                    : 'bg-[#E2E7FF] text-[#3525CD]'
                }`}
              >
                {badgeLabel}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-[#464555] hover:bg-[#E2E7FF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex flex-col gap-1.5">
            {items.map((item) => {
              const Icon = item.icon || LayoutDashboard;
              const isActive = activeNavId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors cursor-pointer text-left ${
                    isActive
                      ? 'bg-[#4F46E5] text-white font-semibold shadow-sm'
                      : 'text-[#464555] hover:bg-[#E2E7FF] hover:text-[#131B2E] font-semibold'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            <div className="pt-3 mt-2 border-t border-[#E2E8F0] flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (setActivePage) setActivePage('settings');
                }}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  activeNavId === 'settings'
                    ? 'bg-[#4F46E5] text-white font-semibold shadow-sm'
                    : 'text-[#464555] hover:bg-[#E2E7FF] hover:text-[#131B2E] font-medium'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>სეთინგები</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (setActivePage) setActivePage('home');
                }}
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#464555] hover:bg-[#E2E7FF] hover:text-[#131B2E] font-medium text-xs transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>მთავარი გვერდი</span>
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#BA1A1A] hover:bg-[#FFDAD6]/60 font-medium text-xs transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>გასვლა</span>
                </button>
              )}
            </div>
          </nav>
        </div>

        {/* Bottom Sidebar Footer Widget */}
        {sidebarFooter && <div className="pt-4">{sidebarFooter}</div>}
      </aside>

      {/* Right Shell Container */}
      <div className="lg:pl-64">
        {/* Fixed Top Header Bar */}
        <header className="fixed top-0 left-0 lg:left-64 right-0 h-16 bg-[#FAF8FF]/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] z-30 flex items-center justify-between px-4 sm:px-8 gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#F2F3FF] text-[#131B2E] hover:bg-[#E2E7FF]"
              aria-label="მენიუ"
            >
              <Menu className="w-5 h-5" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (onSearchSubmit) onSearchSubmit(searchValue);
              }}
              className="w-full max-w-xs sm:max-w-sm flex items-center gap-2 px-3 py-1.5 bg-[#F2F3FF] rounded-lg border border-[#E2E8F0] focus-within:border-[#4F46E5]"
            >
              <Search className="w-4 h-4 text-[#777587] shrink-0" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs sm:text-sm text-[#131B2E] placeholder-[#777587] outline-none"
              />
              <span className="hidden sm:inline text-[11px] px-1.5 py-0.5 rounded bg-[#E2E7FF] text-[#464555] font-mono shrink-0">
                ⌘K
              </span>
            </form>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            {headerActions}

            {variant === 'student' && (
              <button
                type="button"
                onClick={() =>
                  setActivePage &&
                  setActivePage(currentUser?.isOrgAdmin ? 'company-dashboard' : 'corporate-inquiry')
                }
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAEDFF] text-[11px] font-semibold text-[#464555] hover:bg-[#E2E7FF] transition-colors cursor-pointer"
              >
                <BadgeCheck className="w-4 h-4 text-[#006C49]" />
                <span>B2B პორტალი</span>
              </button>
            )}

            <NotificationBell currentUser={currentUser} setActivePage={setActivePage} />

            <div className="flex items-center gap-2.5 pl-1">
              <div className="w-8 h-8 rounded-full bg-[#4F46E5] text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
                {(currentUser?.fullName || 'U').charAt(0)}
              </div>
              <div className="hidden md:flex flex-col text-left">
                <span className="text-[13px] text-[#131B2E] font-semibold leading-tight truncate max-w-[130px]">
                  {currentUser?.fullName || 'მომხმარებელი'}
                </span>
                <span className="text-[11px] text-[#464555] leading-none">{roleLabel}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="pt-20 pb-16 px-4 sm:px-8 bg-[#FAF8FF] min-h-screen">{children}</main>
      </div>
    </div>
  );
}

export default TotcPortalShell;
