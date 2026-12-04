import React, { useState, useRef, useEffect } from 'react';
import { 
  Menu, X, ChevronDown, BookOpen, User, CreditCard, 
  LogOut, LayoutDashboard, Shield, Sparkles, Building2, Settings 
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { resolveBackendUrl } from '../services/api';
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
  const dropdownRef = useRef(null);
  const { settings } = useSettings();

  // Close user dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setUserDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Role-tailored navigation links
  let navLinks = [];
  if (currentUser?.role === 'Admin') {
    navLinks = [
      { name: 'ადმინ პანელი', id: 'admin-dashboard' },
      { name: 'ჩემი სწავლა', id: 'dashboard' },
      { name: 'კურსები', id: 'courses' },
      { name: 'მთავარი', id: 'home' },
      { name: 'ბლოგი', id: 'blog' },
    ];
  } else if (currentUser?.role === 'Instructor') {
    navLinks = [
      { name: 'ინსტრუქტორის სტუდია', id: 'instructor-dashboard' },
      { name: 'ჩემი სწავლა', id: 'dashboard' },
      { name: 'კურსები', id: 'courses' },
      { name: 'მთავარი', id: 'home' },
      { name: 'ბლოგი', id: 'blog' },
    ];
  } else {
    // Student or Guest
    navLinks = [
      { name: 'მთავარი', id: 'home' },
      { name: 'კურსები', id: 'courses' },
      ...(currentUser ? [{ name: 'ჩემი სწავლა', id: 'dashboard' }] : []),
      ...(!currentUser?.hasActiveOrganizationAccess ? [{ name: 'გამოწერა', id: 'membership' }] : []),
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
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#FAF8FF]/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] h-20 flex items-center">
      <div className="w-full max-w-[1640px] mx-auto px-6 lg:px-12 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <button
          onClick={() => handleNavClick('home')}
          className="flex items-center gap-2.5 group focus:outline-none cursor-pointer"
        >
          {settings?.logoUrl ? (
            <img 
              src={settings.logoUrl} 
              alt={settings.siteName || "TOTC"} 
              className="h-8 max-w-[140px] object-contain rounded-md" 
            />
          ) : (
            <img src="/assets/header_logo.png" alt="TOTC" className="h-8 w-auto object-contain" />
          )}
          <span className="text-xl text-[#3525CD] font-bold tracking-tight">
            {settings?.siteName || 'TOTC'}
          </span>
        </button>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-1.5">
          {navLinks.map((link) => {
            const isActive = activePage === link.id;
            return (
              <button
                key={link.id}
                onClick={() => handleNavClick(link.id)}
                className={`px-4 py-2 rounded-lg text-[13px] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#4F46E5] text-white font-semibold shadow-sm'
                    : 'text-[#464555] hover:text-[#131B2E] hover:bg-[#F2F3FF] font-semibold'
                }`}
              >
                {link.id === 'dashboard' && <BookOpen className="w-4 h-4" />}
                {link.id === 'company-dashboard' && <Building2 className="w-4 h-4" />}
                <span>{link.name}</span>
              </button>
            );
          })}
        </nav>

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

        {/* Mobile Notification + Menu Toggle */}
        <div className="lg:hidden flex items-center gap-2">
          {currentUser && (
            <NotificationBell currentUser={currentUser} setActivePage={setActivePage} />
          )}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className={`p-2 rounded-lg transition-colors ${
              isLightNav ? 'text-totc-navy hover:bg-gray-100' : 'text-white hover:bg-white/20'
            }`}
            aria-label="მენიუ"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden fixed inset-0 top-20 bg-[#131B2E]/35 backdrop-blur-xs z-40"
        />
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed top-20 left-0 right-0 max-h-[calc(100vh-5rem)] overflow-y-auto z-50 bg-white/95 backdrop-blur-xl border-b border-[#E2E8F0] px-5 py-5 space-y-4 shadow-2xl">
          {currentUser && (
            <div className="p-3 bg-[#F2F3FF] border border-[#E2E8F0] rounded-xl flex items-center gap-3 mb-2">
              <img
                src={currentUser.avatarUrl ? resolveBackendUrl(currentUser.avatarUrl) : '/assets/testimonial_avatar.png'}
                alt={currentUser.fullName}
                className="w-10 h-10 rounded-full object-cover border border-[#4F46E5]"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#131B2E] truncate">{currentUser.fullName}</p>
                <p className="text-xs text-[#464555] truncate">{currentUser.email}</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-[10px] font-bold text-[#4F46E5] uppercase">{currentUser.role}</span>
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
                    ? 'bg-[#4F46E5] text-white shadow-sm'
                    : 'text-[#464555] hover:text-[#131B2E] hover:bg-[#F2F3FF]'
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
                    ? 'bg-[#4F46E5] text-white shadow-sm'
                    : 'text-[#464555] hover:text-[#131B2E] hover:bg-[#F2F3FF]'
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
                    ? 'bg-[#4F46E5] text-white shadow-sm'
                    : 'text-[#464555] hover:text-[#131B2E] hover:bg-[#F2F3FF]'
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
                  className="w-full py-3 rounded-xl font-semibold text-sm bg-[#F2F3FF] text-[#131B2E] hover:bg-[#EAEDFF] transition-colors"
                >
                  შესვლა
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (setActivePage) setActivePage('register');
                    else if (openAuthModal) openAuthModal('register');
                  }}
                  className="w-full py-3 rounded-xl font-semibold text-sm bg-[#4F46E5] text-white hover:bg-[#3525CD] transition-colors shadow-sm"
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