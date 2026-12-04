import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  Lock,
  User,
  GraduationCap,
  Sparkles,
  BookOpen,
  Award,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Video,
  KeyRound,
  Eye,
  EyeOff,
  ArrowLeft,
  Check,
  Building2,
  Gift
} from 'lucide-react';
import { api } from '../services/api';
import { GoogleAccountChooserModal } from '../components/modals/GoogleAccountChooserModal';

/**
 * Official Google G icon SVG
 */
function GoogleIcon({ className = "w-5 h-5" }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

export default function AuthPage({
  initialMode = 'login',
  setActivePage,
  onAuthSuccess,
  openAuthModal,
  inviteToken = '',
  prefilledEmail = '',
  inviteOrgName = '',
  inviteRole = '',
  embedded = false
}) {
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [verificationSentEmail, setVerificationSentEmail] = useState('');
  const [needsVerificationLogin, setNeedsVerificationLogin] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form inputs (strictly student public registration)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(prefilledEmail || '');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('ref') || localStorage.getItem('totc_referral_code') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });
  const [referralInfo, setReferralInfo] = useState(null);

  const referralCodeRef = useRef(referralCode);
  useEffect(() => {
    referralCodeRef.current = referralCode;
  }, [referralCode]);

  useEffect(() => {
    const clean = (referralCode || '').trim();
    if (clean.length < 4 || mode !== 'register') {
      setReferralInfo(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api.auth.validateReferralCode(clean)
        .then((res) => {
          if (!cancelled) setReferralInfo(res);
        })
        .catch(() => {
          if (!cancelled) setReferralInfo(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [referralCode, mode]);

  // Keep latest inviteToken accessible inside Google GIS callback
  const inviteTokenRef = useRef(inviteToken);
  useEffect(() => {
    inviteTokenRef.current = inviteToken;
  }, [inviteToken]);

  // Prefill email when invitation target email is provided and user hasn't edited it
  useEffect(() => {
    if (prefilledEmail && !emailTouched) {
      setEmail(prefilledEmail);
    }
  }, [prefilledEmail, emailTouched]);

  // Google OAuth 2.0 Integration State
  const [googleClientId, setGoogleClientId] = useState('');
  const [isGoogleConfigured, setIsGoogleConfigured] = useState(false);
  const [showGoogleChooser, setShowGoogleChooser] = useState(false);
  const googleBtnContainerRef = useRef(null);

  // Guard: if user is already authenticated on standalone auth pages, redirect them away immediately
  useEffect(() => {
    if (inviteToken || embedded) return;
    const existing = api.auth.getCurrentUser();
    if (existing) {
      if (existing.role === 'Instructor') {
        setActivePage('instructor-dashboard');
      } else if (existing.role === 'Admin') {
        setActivePage('admin-dashboard');
      } else {
        setActivePage('dashboard');
      }
    }
  }, [setActivePage, inviteToken, embedded]);

  // Fetch Google Auth Config on Mount
  useEffect(() => {
    let mounted = true;
    async function fetchConfig() {
      try {
        const config = await api.auth.getAuthConfig();
        if (!mounted) return;
        const envId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        const localId = localStorage.getItem('totc_google_client_id');
        const activeId = (localId || config.googleClientId || envId || '').trim();
        if (activeId) {
          setGoogleClientId(activeId);
          setIsGoogleConfigured(true);
        }
      } catch (err) {
        console.warn('Failed to load auth config:', err);
      }
    }
    fetchConfig();
    return () => { mounted = false; };
  }, []);

  // Sync mode whenever initialMode changes
  useEffect(() => {
    setMode(initialMode || 'login');
    setError('');
    setSuccessMsg('');
    setForgotSuccess(false);
  }, [initialMode]);

  /**
   * Handle real cryptographically verified Google JWT ID Token from Google GIS
   */
  const handleGoogleCredentialResponse = async (response) => {
    if (!response?.credential) return;
    setError('');
    setSuccessMsg('');
    setGoogleLoading(true);

    try {
      // Public registration / login is strictly for students
      const activeInviteToken = (inviteTokenRef.current || inviteToken || '').trim() || undefined;
      const activeReferralCode = (referralCodeRef.current || referralCode || '').trim() || undefined;
      const res = await api.auth.googleLogin({
        idToken: response.credential,
        role: 'Student',
        ...(activeInviteToken ? { inviteToken: activeInviteToken } : {}),
        ...(activeReferralCode ? { referralCode: activeReferralCode } : {})
      });

      try { localStorage.removeItem('totc_referral_code'); } catch {}

      setSuccessMsg(`🎉 Google-ით ავტორიზაცია წარმატებით დასრულდა (${res.user?.fullName || ''})! გადამისამართება...`);
      if (onAuthSuccess) {
        setTimeout(() => onAuthSuccess(res.user), 600);
      }
    } catch (err) {
      setError(err.message || 'Google-ით ავტორიზაცია ვერ განხორციელდა. დარწმუნდით რომ ტოკენი ვალიდურია.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSelectGoogleAccount = async (account) => {
    setShowGoogleChooser(false);
    const devToken = `dev-google-token:${account.email}:${account.name}:${account.avatar || ''}`;
    await handleGoogleCredentialResponse({ credential: devToken });
  };

  // Initialize and Render Official Google Identity Services Button
  useEffect(() => {
    if (!googleClientId) return;

    const setupGis = () => {
      if (window.google?.accounts?.id) {
        try {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleCredentialResponse,
            auto_select: false,
            cancel_on_tap_outside: true
          });

          if (googleBtnContainerRef.current) {
            googleBtnContainerRef.current.innerHTML = '';
            const btnWidth = Math.min(360, Math.max(240, googleBtnContainerRef.current.clientWidth || 300));
            window.google.accounts.id.renderButton(googleBtnContainerRef.current, {
              theme: 'outline',
              size: 'large',
              width: btnWidth,
              text: mode === 'login' ? 'signin_with' : 'signup_with',
              shape: 'pill'
            });
          }
        } catch (e) {
          console.warn('Google Identity initialization notice:', e);
        }
      }
    };

    if (window.google?.accounts?.id) {
      setupGis();
    } else {
      const timer = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(timer);
          setupGis();
        }
      }, 250);
      return () => clearInterval(timer);
    }
  }, [googleClientId, mode, inviteToken]);

  const handleStandardSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const activeInviteToken = (inviteToken || '').trim() || undefined;

      if (mode === 'forgot-password') {
        await api.auth.forgotPassword(email.trim());
        setForgotSuccess(true);
        setSuccessMsg('თუ ელ-ფოსტა რეგისტრირებულია, აღდგენის ბმული გაგზავნილია.');
        return;
      }

      if (mode === 'login') {
        setNeedsVerificationLogin(false);
        const res = await api.auth.login(
          email.trim(),
          password,
          activeInviteToken ? { inviteToken: activeInviteToken } : {}
        );
        if (onAuthSuccess) onAuthSuccess(res.user);
      } else {
        // Public registration is strictly for students
        const activeReferralCode = (referralCode || '').trim() || undefined;
        const res = await api.auth.register(
          fullName.trim(),
          email.trim(),
          password,
          'Student',
          {
            ...(activeInviteToken ? { inviteToken: activeInviteToken } : {}),
            ...(activeReferralCode ? { referralCode: activeReferralCode } : {}),
          }
        );
        try { localStorage.removeItem('totc_referral_code'); } catch {}
        if (res?.requiresEmailVerification || !res?.token) {
          setVerificationSentEmail(email.trim());
          setSuccessMsg('');
          return;
        }
        if (onAuthSuccess) onAuthSuccess(res.user);
      }
    } catch (err) {
      const msg = err.message || 'ავტორიზაცია ვერ მოხერხდა. გთხოვთ გადაამოწმოთ მონაცემები.';
      setError(msg);
      if (mode === 'login' && msg.includes('დაადასტუროთ')) {
        setNeedsVerificationLogin(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async (targetEmail) => {
    const cleanEmail = (targetEmail || email || '').trim();
    if (!cleanEmail || resendingVerification) return;

    setResendingVerification(true);
    setError('');
    try {
      await api.auth.resendVerification(cleanEmail);
      setSuccessMsg(`დადასტურების ბმული ხელახლა გაიგზავნა მისამართზე ${cleanEmail}.`);
      setNeedsVerificationLogin(false);
    } catch (err) {
      setError(err?.message || 'ბმულის გაგზავნა ვერ მოხერხდა.');
    } finally {
      setResendingVerification(false);
    }
  };

  const leftShowcasePanel = !embedded && (
    <div className="lg:col-span-5 hidden lg:flex flex-col justify-between bg-gradient-to-br from-[#3525CD] via-[#4F46E5] to-[#1E3A8A] p-8 xl:p-10 text-white relative overflow-hidden">
      <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-[#10B981]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="space-y-6 relative z-10">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[11px] font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-[#6FFBBE]" />
          <span>{mode === 'login' ? 'TOTC ციფრული აკადემიის პლატფორმა' : 'მიღება დაწყებულია'}</span>
        </span>

        {mode === 'login' ? (
          <>
            <h2 className="text-2xl xl:text-3xl font-bold leading-snug">
              გააგრძელე პროფესიული ზრდა და განვითარება
            </h2>
            <p className="text-sm text-white/80 leading-relaxed">
              შეუერთდი 45,000+ სტუდენტსა და წამყვან ქართულ კომპანიებს. 120+ პრაქტიკული კურსი და საერთაშორისო სერტიფიკატები.
            </p>

            <div className="grid grid-cols-3 gap-2.5 pt-2">
              <div className="bg-white/10 backdrop-blur rounded-xl p-3 border border-white/10">
                <div className="text-lg font-bold">120+</div>
                <div className="text-[11px] text-white/75">ექსპერტ კურსი</div>
              </div>
              <div className="bg-white/10 backdrop-blur rounded-xl p-3 border border-white/10">
                <div className="text-lg font-bold text-[#6FFBBE]">94%</div>
                <div className="text-[11px] text-white/75">დასაქმების მაჩვენებელი</div>
              </div>
              <div className="bg-white/10 backdrop-blur rounded-xl p-3 border border-white/10">
                <div className="text-lg font-bold text-amber-300">4.92★</div>
                <div className="text-[11px] text-white/75">სტუდენტთა შეფასება</div>
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur rounded-2xl p-4 border border-white/15 space-y-3 mt-2">
              <p className="text-xs text-white/90 leading-relaxed">
                „TOTC-ის კურსებმა სრულიად შეცვალა ჩემი კარიერული მიმართულება. რეალური პროექტები და მენტორების მხარდაჭერა შეუცვლელია.“
              </p>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-xs font-bold">
                  ნბ
                </div>
                <div>
                  <div className="text-xs font-bold">ნინო ბერიძე</div>
                  <div className="text-[10px] text-white/75">Lead Product Designer</div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-2xl xl:text-3xl font-bold leading-snug">
              დაიწყე სწავლა უფასოდ დღესვე
            </h2>
            <p className="text-sm text-white/80 leading-relaxed">
              გახდი TOTC-ის სტუდენტი და მიიღე წვდომა ქართულენოვან პრაქტიკულ კურსებზე ტექნოლოგიებში, დიზაინსა და ბიზნესში.
            </p>

            <div className="space-y-3 pt-1">
              {[
                { title: 'უფასო საცდელი წვდომა', desc: '15+ შესავალი ლექცია სრულიად უფასოდ.' },
                { title: 'პრაქტიკული მენტორინგი', desc: 'რეალური დავალებები და წამყვანი ლექტორების ყოველკვირეული უკუკავშირი.' },
                { title: 'ვერიფიცირებული სერტიფიკატი', desc: 'LinkedIn-სა და CV-ზე მარტივად ინტეგრირებადი ISO სერტიფიკატები.' },
              ].map((item) => (
                <div key={item.title} className="bg-white/10 backdrop-blur rounded-xl p-3.5 border border-white/10 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#6FFBBE] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">{item.title}</div>
                    <div className="text-[11px] text-white/80 mt-0.5">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="pt-6 border-t border-white/15 relative z-10">
        <p className="text-[10px] uppercase tracking-wider text-white/60 mb-2">კურსდამთავრებულთა დამსაქმებლები</p>
        <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
          {['Bank of Georgia', 'TBC', 'Silknet', 'EPAM'].map((b) => (
            <span key={b} className="px-2.5 py-1 rounded bg-white/10 border border-white/10">
              {b}
            </span>
          ))}
        </div>
      </div>
    </div>
  );

  const authCard = (
    <div className={`relative z-10 w-full ${embedded ? 'max-w-none' : 'max-w-5xl grid grid-cols-1 lg:grid-cols-12'} bg-white rounded-3xl border border-[#E2E8F0] shadow-[0_20px_50px_rgba(53,37,205,0.08)] overflow-hidden transition-all`}>
      {leftShowcasePanel}
      <div className={`${embedded ? '' : 'lg:col-span-7'} p-6 sm:p-10 space-y-5`}>
        
        {/* Top Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2FF] border border-[#E2E8F0] text-[#4F46E5] text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {mode === 'login'
                ? 'სტუდენტური ავტორიზაცია'
                : mode === 'forgot-password'
                ? 'უსაფრთხო აღდგენა'
                : 'სტუდენტის რეგისტრაცია'}
            </span>
          </div>

          <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#2F327D] tracking-tight font-poppins">
            {mode === 'login'
              ? 'ანგარიშში შესვლა'
              : mode === 'forgot-password'
              ? 'პაროლის აღდგენა'
              : 'შექმენით ანგარიში'}
          </h2>

          <p className="text-slate-500 text-xs sm:text-sm leading-relaxed max-w-sm mx-auto">
            {mode === 'login'
              ? 'შეიყვანეთ მონაცემები ან გამოიყენეთ სწრაფი Google შესვლა.'
              : mode === 'forgot-password'
              ? 'შეიყვანეთ თქვენი ელ-ფოსტის მისამართი აღდგენის ბმულის მისაღებად.'
              : 'დაიწყეთ ონლაინ სწავლა TOTC-ის სტუდენტურ საზოგადოებაში.'}
          </p>
        </div>

        {/* Subtle Referral Invite Banner when referral code is present during registration */}
        {Boolean(referralCode) && mode === 'register' && (
          <div className="p-3.5 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-emerald-950 text-xs flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-emerald-100 text-[#006C49] flex items-center justify-center shrink-0 mt-0.5">
              <Gift className="w-4 h-4" />
            </div>
            <div className="space-y-0.5 text-left min-w-0">
              <p className="font-bold text-emerald-950">
                რეფერალური კოდი: <span className="font-mono text-[#3525CD]">{referralCode}</span>
                {referralInfo?.valid && referralInfo?.referrerName ? ` (${referralInfo.referrerName})` : ''}
              </p>
              <p className="text-[11px] text-emerald-800 leading-relaxed">
                თუ Pro პაკეტს შეიძენთ, თქვენც და თქვენი მომწვევიც მიიღებთ <strong>1-თვიან უფასო AI გამოწერას</strong>!
              </p>
            </div>
          </div>
        )}

        {/* Subtle Invitation Banner when inviteToken is present */}
        {Boolean(inviteToken) && mode !== 'forgot-password' && (
          <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200/80 text-indigo-950 text-xs flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="space-y-0.5 text-left min-w-0">
              <p className="font-bold text-indigo-950">
                კორპორატიული მოწვევა{inviteOrgName ? ` — ${inviteOrgName}` : ''}
              </p>
              <p className="text-[11px] text-indigo-800/90 leading-relaxed">
                {prefilledEmail
                  ? `შედით ან დარეგისტრირდით მისამართით ${prefilledEmail}, რათა გააქტიუროთ წვდომა${inviteRole === 'OrgAdmin' ? ' (OrgAdmin)' : ''}.`
                  : 'ავტორიზაციის ან რეგისტრაციის დასრულებისთანავე თქვენი ორგანიზაციული წვდომა ავტომატურად გააქტიურდება.'}
              </p>
            </div>
          </div>
        )}

        {/* Full-Width Mode Switcher (Aligned 100% with inputs) */}
        {mode !== 'forgot-password' && (
          <div className="flex p-1 bg-slate-100 rounded-2xl w-full shadow-inner">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setSuccessMsg('');
              }}
              className={`flex-1 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all duration-200 cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#2F327D] shadow-sm'
                  : 'text-slate-500 hover:text-[#2F327D]'
              }`}
            >
              შესვლა
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setSuccessMsg('');
              }}
              className={`flex-1 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all duration-200 cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#4F46E5] text-white shadow-sm'
                  : 'text-slate-500 hover:text-[#2F327D]'
              }`}
            >
              რეგისტრაცია
            </button>
          </div>
        )}

        {/* Error / Success Alerts */}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm space-y-2 animate-in fade-in">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
              <span className="font-medium">{error}</span>
            </div>
            {needsVerificationLogin && (
              <button
                type="button"
                disabled={resendingVerification}
                onClick={() => handleResendVerification(email)}
                className="text-xs font-bold text-[#2F327D] hover:text-[#4F46E5] underline cursor-pointer disabled:opacity-50"
              >
                {resendingVerification ? 'იგზავნება...' : 'დადასტურების ბმულის ხელახლა გაგზავნა'}
              </button>
            )}
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm flex items-center gap-2.5 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="font-medium">{successMsg}</span>
          </div>
        )}

        {/* Email Verification Sent Screen after Registration */}
        {verificationSentEmail ? (
          <div className="p-6 rounded-2xl bg-[#EEF2FF]/70 border border-[#C7C4D8]/60 text-slate-800 space-y-4 text-center animate-in fade-in">
            <div className="w-12 h-12 rounded-2xl bg-teal-100 text-[#4F46E5] mx-auto flex items-center justify-center">
              <Mail className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-base text-[#2F327D]">
                შეამოწმეთ თქვენი ელ-ფოსტა
              </h4>
              <p className="text-xs leading-relaxed text-slate-600">
                გავგზავნეთ აქტივაციის ბმული მისამართზე{' '}
                <strong className="text-[#2F327D]">{verificationSentEmail}</strong>.
                ანგარიშის გასააქტიურებლად გადადით მეილში მოცემულ ბმულზე.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={resendingVerification}
                onClick={() => handleResendVerification(verificationSentEmail)}
                className="w-full py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#3DA5A7] text-white font-bold text-xs transition-colors shadow-sm cursor-pointer disabled:opacity-50"
              >
                {resendingVerification ? 'იგზავნება...' : 'ბმულის ხელახლა გაგზავნა'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerificationSentEmail('');
                  setMode('login');
                  setError('');
                  setSuccessMsg('');
                }}
                className="w-full py-2 rounded-xl text-xs font-bold text-[#2F327D] hover:bg-white transition-colors cursor-pointer"
              >
                ავტორიზაციაზე გადასვლა
              </button>
            </div>
          </div>
        ) : mode === 'forgot-password' ? (
          <div className="space-y-4 pt-1">
            {forgotSuccess ? (
              <div className="p-6 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-emerald-900 space-y-3 text-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h4 className="font-bold text-base text-emerald-950">აღდგენის ბმული გაგზავნილია</h4>
                <p className="text-xs leading-relaxed text-emerald-800">
                  თუ მითითებული ელ-ფოსტა რეგისტრირებულია, აღდგენის ინსტრუქცია გაგზავნილია.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setForgotSuccess(false);
                    setError('');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#3DA5A7] text-white font-bold text-xs transition-colors shadow-sm mt-2 cursor-pointer"
                >
                  ავტორიზაციაზე დაბრუნება
                </button>
              </div>
            ) : (
              <form onSubmit={handleStandardSubmit} className="space-y-4">
                <div className="space-y-1.5 text-left">
                  <label className="block text-xs font-bold text-[#2F327D] uppercase tracking-wider">
                    ელ-ფოსტის მისამართი *
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmailTouched(true);
                        setEmail(e.target.value);
                      }}
                      placeholder="name@example.com"
                      className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-[#F2F3FF]/50 focus:bg-white text-slate-800 text-sm focus:outline-none focus:border-[#49BBBD] focus:ring-2 focus:ring-[#49BBBD]/20 transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-[#4F46E5] hover:bg-[#3DA5A7] text-white font-bold text-sm transition-all shadow-[0_4px_15px_rgba(73,187,189,0.3)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'იგზავნება...' : 'აღდგენის ბმულის გაგზავნა'}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                      setForgotSuccess(false);
                    }}
                    className="text-xs font-semibold text-[#4F46E5] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>შესვლაზე დაბრუნება</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Google 1-Click Button (Full Width, Proportional) */}
            <div className="space-y-3">
              {isGoogleConfigured ? (
                <div className="flex justify-center w-full">
                  <div ref={googleBtnContainerRef} className="min-h-[44px] flex justify-center w-full" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowGoogleChooser(true)}
                  disabled={loading || googleLoading}
                  className="w-full h-11 px-4 rounded-xl border border-slate-200/90 bg-white hover:bg-[#F2F3FF] hover:border-[#49BBBD] text-slate-700 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-all shadow-xs cursor-pointer"
                >
                  <GoogleIcon className="w-4 h-4 shrink-0" />
                  <span>{mode === 'login' ? 'Google-ით შესვლა' : 'Google-ით სწრაფი რეგისტრაცია'}</span>
                </button>
              )}

              {googleLoading && (
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs flex items-center justify-center gap-2 animate-pulse">
                  <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  <span>მიმდინარეობს Google ავტორიზაცია...</span>
                </div>
              )}

              {/* Divider */}
              <div className="relative my-3 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <span className="relative px-3 bg-white text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  ან გააგრძელეთ ელ-ფოსტით
                </span>
              </div>
            </div>

            {/* Email/Password Form */}
            <form onSubmit={handleStandardSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <div className="space-y-1 text-left">
                  <label className="block text-xs font-bold text-[#2F327D] uppercase tracking-wider">
                    სახელი და გვარი *
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="მაგ. დავით ბერიძე"
                      className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-[#F2F3FF]/50 focus:bg-white text-slate-800 text-sm focus:outline-none focus:border-[#49BBBD] focus:ring-2 focus:ring-[#49BBBD]/20 transition-all"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1 text-left">
                <label className="block text-xs font-bold text-[#2F327D] uppercase tracking-wider">
                  ელ-ფოსტა *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmailTouched(true);
                      setEmail(e.target.value);
                    }}
                    placeholder="name@example.com"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-[#F2F3FF]/50 focus:bg-white text-slate-800 text-sm focus:outline-none focus:border-[#49BBBD] focus:ring-2 focus:ring-[#49BBBD]/20 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1 text-left">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-[#2F327D] uppercase tracking-wider">
                    პაროლი *
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot-password');
                        setError('');
                        setSuccessMsg('');
                      }}
                      className="text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                    >
                      დაგავიწყდათ?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="•••••••• (მინიმუმ 6 სიმბოლო)"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 bg-[#F2F3FF]/50 focus:bg-white text-slate-800 text-sm focus:outline-none focus:border-[#49BBBD] focus:ring-2 focus:ring-[#49BBBD]/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <>
                  <div className="space-y-1 text-left">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-[#2F327D] uppercase tracking-wider">
                        რეფერალური კოდი (არასავალდებულო)
                      </label>
                      {referralCode && referralInfo && (
                        <span className={`text-[11px] font-bold ${referralInfo.valid ? 'text-[#006C49]' : 'text-rose-600'}`}>
                          {referralInfo.valid ? '✓ კოდი ვალიდურია' : 'კოდი ვერ მოიძებნა'}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Gift className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        value={referralCode}
                        onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                        placeholder="მაგ. 09901C5F"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-[#F2F3FF]/50 focus:bg-white text-slate-800 text-sm font-mono uppercase focus:outline-none focus:border-[#49BBBD] focus:ring-2 focus:ring-[#49BBBD]/20 transition-all"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Pro პაკეტის შეძენისას თქვენც და მომწვევსაც მიიღებთ 1-თვიან უფასო AI გამოწერას.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-500">
                    <ShieldCheck className="w-4 h-4 text-[#4F46E5] shrink-0" />
                    <span>რეგისტრაცია უფასოა და იცავს თქვენს მონაცემებს.</span>
                  </div>
                </>
              )}

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full h-11 rounded-xl font-bold text-sm text-white bg-[#4F46E5] hover:bg-[#3DA5A7] transition-all duration-200 shadow-[0_4px_15px_rgba(73,187,189,0.3)] hover:shadow-[0_6px_20px_rgba(73,187,189,0.4)] flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50 cursor-pointer pt-0.5"
              >
                {loading ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>მუშავდება...</span>
                  </div>
                ) : mode === 'login' ? (
                  <>
                    <span>სისტემაში შესვლა</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <span>სტუდენტის რეგისტრაცია</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Bottom Switch Link */}
            <div className="text-center pt-1">
              {mode === 'login' ? (
                <p className="text-xs sm:text-sm text-slate-500">
                  ჯერ არ გაქვთ ანგარიში?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                      setSuccessMsg('');
                    }}
                    className="font-bold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    რეგისტრაცია
                  </button>
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-slate-500">
                  უკვე გაქვთ ანგარიში?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                      setSuccessMsg('');
                    }}
                    className="font-bold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    შესვლა
                  </button>
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <>
        {authCard}
        <GoogleAccountChooserModal
          isOpen={showGoogleChooser}
          onClose={() => setShowGoogleChooser(false)}
          role="Student"
          onSelectAccount={handleSelectGoogleAccount}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen pt-28 pb-16 bg-[#FAF8FF] flex flex-col justify-center items-center px-4 sm:px-6 relative overflow-hidden">
      {/* Subtle Ambient Background Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[350px] bg-gradient-to-tr from-[#49BBBD]/15 via-[#23BDEE]/10 to-purple-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-6 left-6 w-64 h-64 bg-[#4F46E5]/8 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute top-6 right-6 w-64 h-64 bg-[#2F327D]/5 rounded-full blur-2xl pointer-events-none" />

      {authCard}

      {/* Feature Highlights Pills Under Card */}
      <div className="relative z-10 mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs text-slate-500 font-medium px-4 max-w-lg mx-auto text-center">
        <div className="flex items-center gap-1.5 bg-white/60 backdrop-blur-xs px-3 py-1.5 rounded-full border border-slate-200/60 shadow-2xs">
          <Video className="w-3.5 h-3.5 text-[#4F46E5]" />
          <span>Bunny CDN 1080p Ultra HD</span>
        </div>
        <div className="flex items-center gap-1.5 bg-white/60 backdrop-blur-xs px-3 py-1.5 rounded-full border border-slate-200/60 shadow-2xs">
          <BookOpen className="w-3.5 h-3.5 text-cyan-600" />
          <span>ინტერაქტიული ტესტები</span>
        </div>
        <div className="flex items-center gap-1.5 bg-white/60 backdrop-blur-xs px-3 py-1.5 rounded-full border border-slate-200/60 shadow-2xs">
          <Award className="w-3.5 h-3.5 text-amber-500" />
          <span>ვერიფიცირებული სერტიფიკატები</span>
        </div>
      </div>

      {/* GOOGLE ACCOUNT CHOOSER MODAL */}
      <GoogleAccountChooserModal
        isOpen={showGoogleChooser}
        onClose={() => setShowGoogleChooser(false)}
        role="Student"
        onSelectAccount={handleSelectGoogleAccount}
      />
    </div>
  );
}