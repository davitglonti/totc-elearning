import React, { useState, useEffect } from 'react';
import {
  Crown, Sparkles, Bot, Building2, Calendar, Copy, Check,
  Gift, AlertTriangle, ArrowUpRight, Loader2, X, CheckCircle2, ShieldCheck
} from 'lucide-react';
import { api } from '../../services/api';

function formatDateKa(dateStr) {
  if (!dateStr) return 'უვადო';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'უვადო';
  return d.toLocaleDateString('ka-GE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function getDaysRemaining(dateStr) {
  if (!dateStr) return null;
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function resolvePlanLabel(plan) {
  switch ((plan || '').toLowerCase()) {
    case 'pro':
      return 'Unario Pro პაკეტი';
    case 'proai':
      return 'Unario Pro + AI სრული პაკეტი';
    case 'aiaddon':
      return 'AI ასისტენტის პაკეტი';
    case 'enterprise':
      return 'კორპორატიული პაკეტი';
    default:
      return 'უფასო საბაზისო პაკეტი (Free)';
  }
}

export default function SettingsSubscriptionTab({
  currentUser,
  setActivePage,
  onUserUpdated,
  setNotice,
}) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await api.subscriptions.getStatus();
      setStatus(res);
    } catch {
      setStatus({
        isSubscribed: Boolean(currentUser?.isSubscribed),
        plan: currentUser?.subscriptionPlan || 'None',
        expiresAt: currentUser?.subscriptionExpiresAt || null,
        hasAiSubscription: Boolean(currentUser?.hasAiSubscription),
        aiPlan: currentUser?.aiSubscriptionPlan || 'None',
        aiExpiresAt: currentUser?.aiSubscriptionExpiresAt || null,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const isSubscribed = Boolean(status?.isSubscribed ?? currentUser?.isSubscribed);
  const hasAi = Boolean(status?.hasAiSubscription ?? currentUser?.hasAiSubscription);
  const planCode = status?.plan || currentUser?.subscriptionPlan || 'None';
  const expiresAt = status?.expiresAt || currentUser?.subscriptionExpiresAt;
  const aiPlanCode = status?.aiPlan || currentUser?.aiSubscriptionPlan || 'None';
  const aiExpiresAt = status?.aiExpiresAt || currentUser?.aiSubscriptionExpiresAt;
  const daysLeft = getDaysRemaining(expiresAt);
  const aiDaysLeft = getDaysRemaining(aiExpiresAt);

  const hasOrgAccess = Boolean(currentUser?.hasActiveOrganizationAccess);
  const hasAnyActiveSub = isSubscribed || hasAi;

  const handleCancelSubscription = async () => {
    setCancelling(true);
    try {
      await api.subscriptions.cancel();
      const updatedUser = {
        ...currentUser,
        isSubscribed: false,
        subscriptionPlan: 'None',
        subscriptionExpiresAt: null,
        hasAiSubscription: false,
        aiSubscriptionPlan: 'None',
        aiSubscriptionExpiresAt: null,
      };
      if (onUserUpdated) onUserUpdated(updatedUser);
      setShowCancelModal(false);
      await loadStatus();
      setNotice?.({ type: 'success', text: 'გამოწერა წარმატებით გაუქმდა.' });
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'გამოწერის გაუქმება ვერ მოხერხდა.' });
    } finally {
      setCancelling(false);
    }
  };

  const handleCopyReferral = async () => {
    if (!currentUser?.referralCode) return;
    try {
      await navigator.clipboard.writeText(currentUser.referralCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setNotice?.({ type: 'info', text: `თქვენი კოდი: ${currentUser.referralCode}` });
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-10 border border-[#E2E8F0] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-[#7C3AED] animate-spin" />
        <span className="text-xs text-[#777587]">იტვირთება გამოწერის სტატუსი...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Main Subscription Card */}
      <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F4F4F6] text-[#7C3AED] flex items-center justify-center">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0B0719]">გამოწერის მართვა</h2>
              <p className="text-xs text-[#777587]">მიმდინარე პაკეტი, მოქმედების ვადა და AI წვდომა.</p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              isSubscribed || hasOrgAccess
                ? 'bg-emerald-50 text-[#006C49] border border-emerald-200'
                : 'bg-slate-100 text-[#464555] border border-[#E2E8F0]'
            }`}
          >
            {isSubscribed ? 'აქტიური გამოწერა' : hasOrgAccess ? 'B2B ლიცენზია' : 'უფასო პაკეტი'}
          </span>
        </div>

        {/* Current Plan Summary */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#FAFAFB] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#777587]">აქტიური ტარიფი</p>
            <h3 className="text-lg font-extrabold text-[#0B0719] flex flex-wrap items-center gap-2">
              <span>{isSubscribed ? resolvePlanLabel(planCode) : hasOrgAccess ? `კორპორატიული (${currentUser.activeOrganizationName || 'B2B'})` : 'Free საბაზისო პაკეტი'}</span>
            </h3>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#464555]">
              {isSubscribed ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#7C3AED]" />
                    ვადა: <strong className="text-[#0B0719]">{formatDateKa(expiresAt)}</strong>
                  </span>
                  {daysLeft !== null && (
                    <span className="text-[#006C49] font-bold">დარჩა {daysLeft} დღე</span>
                  )}
                </>
              ) : hasOrgAccess ? (
                <span className="inline-flex items-center gap-1.5 text-indigo-700 font-semibold">
                  <Building2 className="w-3.5 h-3.5" />
                  კურსებზე წვდომა უზრუნველყოფილია კომპანიის მიერ
                </span>
              ) : (
                <span>Pro პაკეტით გახსნით პლატფორმის ყველა კურსს და სერტიფიკატს.</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isSubscribed ? (
              <button
                type="button"
                onClick={() => {
                  setActivePage('membership');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2.5 rounded-xl bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] border border-[#E2E8F0] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>პაკეტის შეცვლა</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            ) : hasOrgAccess ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-[#006C49] border border-emerald-200 text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                <span>ყველა კურსი გახსნილია</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActivePage('membership');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pro პაკეტზე გადასვლა</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}

            {hasAnyActiveSub && (
              <button
                type="button"
                onClick={() => setShowCancelModal(true)}
                className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
              >
                გამოწერის გაუქმება
              </button>
            )}
          </div>
        </div>

        {/* AI Assistant Status Row */}
        <div className="p-4 rounded-xl bg-white border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              hasAi ? 'bg-emerald-50 text-[#006C49]' : 'bg-slate-100 text-[#777587]'
            }`}>
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-[#0B0719]">
                AI სასწავლო ასისტენტი {hasAi ? '— აქტიურია' : '— გამორთულია'}
              </p>
              <p className="text-[11px] text-[#777587]">
                {hasAi
                  ? `პაკეტი: ${aiPlanCode}${aiExpiresAt ? ` • მოქმედებს ${formatDateKa(aiExpiresAt)}-მდე (${aiDaysLeft} დღე)` : ''}`
                  : 'გაააქტიურეთ AI მენტორი ვიდეოების კონსპექტისა და სმარტ ფლეშბარათებისთვის.'}
              </p>
            </div>
          </div>

          {hasAi ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-[#006C49] text-[11px] font-bold self-start sm:self-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
              აქტიური
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setActivePage('membership')}
              className="px-3.5 py-2 rounded-xl bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] text-xs font-bold transition-colors cursor-pointer self-start sm:self-center"
            >
              AI დამატება
            </button>
          )}
        </div>
      </div>

      {/* Referral Card */}
      {currentUser?.referralCode && (
        <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#0B0719]">თქვენი რეფერალური კოდი</h3>
              <p className="text-xs text-[#777587]">
                გაუზიარეთ მეგობრებს — Pro პაკეტის შეძენისას ორივე მიიღებთ <strong>1-თვიან უფასო AI გამოწერას</strong>.
              </p>
              <p className="text-[11px] font-semibold text-[#006C49]">
                წარმატებული მოწვევა: {currentUser.successfulReferralsCount || 0}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyReferral}
            className="px-4 py-2.5 rounded-xl bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] border border-[#E2E8F0] text-xs font-mono font-bold flex items-center gap-2 shrink-0 cursor-pointer self-start sm:self-center"
          >
            <span>{currentUser.referralCode}</span>
            {copiedCode ? <Check className="w-3.5 h-3.5 text-[#006C49]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Cancel Subscription Confirmation Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E8F0] shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0B0719]">გამოწერის გაუქმება</h3>
              <p className="text-xs text-[#464555] mt-1 leading-relaxed">
                დარწმუნებული ხართ, რომ გსურთ მიმდინარე გამოწერის გაუქმება? გაუქმების შემდეგ დაკარგავთ წვდომას Pro კურსებზე და AI ასისტენტზე (ცალკე შეძენილი კურსები შეგინარჩუნდებათ).
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B0719] text-xs font-bold cursor-pointer"
              >
                დარჩენა
              </button>
              <button
                type="button"
                onClick={handleCancelSubscription}
                disabled={cancelling}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {cancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>დიახ, გაუქმება</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
