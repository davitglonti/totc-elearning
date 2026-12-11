import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bell, BookOpen, RefreshCw, CreditCard, CheckCheck, Sparkles,
  Award, ShieldCheck, UserPlus, Star, Building2
} from 'lucide-react';
import { api } from '../../services/api';

function formatRelativeTime(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return 'ახლახანს';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} წთ წინ`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} სთ წინ`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} დღის წინ`;

  return date.toLocaleDateString('ka-GE', { day: '2-digit', month: 'short' });
}

function getTypeMeta(type) {
  switch (type) {
    case 'CourseAdded':
      return {
        icon: Sparkles,
        bgClass: 'bg-[#EEEEF2] text-[#6D28D9]',
        label: 'ახალი კურსი',
      };
    case 'CourseUpdated':
      return {
        icon: RefreshCw,
        bgClass: 'bg-[#E0F2FE] text-[#0369A1]',
        label: 'განახლება',
      };
    case 'Payment':
      return {
        icon: CreditCard,
        bgClass: 'bg-[#D1FAE5] text-[#006C49]',
        label: 'გადახდა',
      };
    case 'CertificateIssued':
      return {
        icon: Award,
        bgClass: 'bg-amber-100 text-amber-700',
        label: 'სერტიფიკატი',
      };
    case 'Moderation':
      return {
        icon: ShieldCheck,
        bgClass: 'bg-indigo-100 text-indigo-700',
        label: 'მოდერაცია',
      };
    case 'Enrollment':
      return {
        icon: UserPlus,
        bgClass: 'bg-emerald-100 text-emerald-700',
        label: 'ჩარიცხვა',
      };
    case 'Review':
      return {
        icon: Star,
        bgClass: 'bg-amber-50 text-amber-600',
        label: 'შეფასება',
      };
    case 'Organization':
    case 'CorporateInquiry':
      return {
        icon: Building2,
        bgClass: 'bg-purple-100 text-purple-700',
        label: 'ორგანიზაცია',
      };
    default:
      return {
        icon: BookOpen,
        bgClass: 'bg-[#F4F4F6] text-[#7C3AED]',
        label: 'შეტყობინება',
      };
  }
}

export function NotificationBell({ currentUser, setActivePage }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const currentUserId = currentUser?.id || null;
  const isAuthenticated = Boolean(currentUserId && api.auth.getToken());

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    if (!isAuthenticated || !currentUserId) {
      setItems([]);
      setUnreadCount(0);
      return;
    }

    if (showSpinner) setLoading(true);
    try {
      const data = await api.notifications.list(30);
      setItems(Array.isArray(data?.items) ? data.items : []);
      setUnreadCount(typeof data?.unreadCount === 'number' ? data.unreadCount : 0);
    } catch {
      // Keep existing state on transient network errors
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [isAuthenticated, currentUserId]);

  useEffect(() => {
    setItems([]);
    setUnreadCount(0);
    setOpen(false);

    if (!isAuthenticated || !currentUserId) return undefined;

    fetchNotifications(false);

    const intervalId = window.setInterval(() => {
      fetchNotifications(false);
    }, 30000);

    const handleFocus = () => fetchNotifications(false);
    const handleCustomRefresh = () => fetchNotifications(false);

    window.addEventListener('focus', handleFocus);
    window.addEventListener('totc-notifications-refresh', handleCustomRefresh);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('totc-notifications-refresh', handleCustomRefresh);
    };
  }, [isAuthenticated, currentUserId, fetchNotifications]);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      fetchNotifications(items.length === 0);
    }
  };

  const handleItemClick = async (item) => {
    if (!item.isRead) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      api.notifications.markAsRead(item.id).catch(() => {});
    }

    setOpen(false);

    if (setActivePage) {
      if (item.targetPage === 'course-detail' && item.courseId) {
        setActivePage('course-detail', { id: item.courseId });
      } else if (item.targetPage) {
        setActivePage(item.targetPage);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await api.notifications.markAllAsRead();
    } catch {
      fetchNotifications(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={handleToggle}
        className="p-2 rounded-lg text-[#464555] hover:bg-[#EEEEF2] hover:text-[#0B0719] transition-colors relative cursor-pointer"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span
            className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#006C49] text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-xs"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-20 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_16px_40px_rgba(19,27,46,0.16)] z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#FAFAFB] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#0B0719]">შეტყობინებები</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#006C49] text-[11px] font-bold">
                  {unreadCount} ახალი
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#7C3AED] hover:text-[#6D28D9] transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>ყველას წაკითხვა</span>
              </button>
            )}
          </div>

          <div className="max-h-[65vh] sm:max-h-96 overflow-y-auto divide-y divide-[#F1F5F9]">
            {loading && items.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-[#777587]">
                შეტყობინებები იტვირთება...
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <div className="w-10 h-10 rounded-full bg-[#F4F4F6] text-[#7C3AED] flex items-center justify-center mx-auto mb-2.5">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[#0B0719]">ახალი შეტყობინებები არ არის</p>
                <p className="text-[11px] text-[#777587] mt-1">
                  აქ გამოჩნდება ინფორმაცია ახალი კურსების, განახლებებისა და გადახდების შესახებ.
                </p>
              </div>
            ) : (
              items.slice(0, 15).map((item) => {
                const meta = getTypeMeta(item.type);
                const Icon = meta.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      item.isRead ? 'bg-white hover:bg-[#FAFAFB]' : 'bg-[#F5F7FF] hover:bg-[#EEEEF2]/60'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.bgClass}`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0B0719] truncate">
                          {item.title}
                        </span>
                        <span className="text-[10px] text-[#777587] shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#464555] mt-0.5 leading-relaxed line-clamp-2">
                        {item.message}
                      </p>
                    </div>

                    {!item.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[#006C49] shrink-0 mt-2" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
