import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Mail,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  LogOut,
  ArrowRight,
  Sparkles,
  Home,
  LogIn
} from 'lucide-react';
import { api } from '../services/api';
import AuthPage from './AuthPage';

function formatInviteDate(dateValue) {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('ka-GE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInvalidInviteDetails(status, apiMessage) {
  switch (status) {
    case 'Expired':
      return {
        title: 'მოწვევის ვადა ამოიწურა',
        description:
          apiMessage ||
          'ამ მოწვევის ბმულის მოქმედების ვადა დასრულდა. სთხოვეთ თქვენი კომპანიის HR ადმინისტრატორს მოწვევის ხელახლა გაგზავნა.',
        icon: Clock,
        toneClass: 'bg-amber-50 text-amber-600 border-amber-200',
      };
    case 'Revoked':
      return {
        title: 'მოწვევა გაუქმებულია',
        description:
          apiMessage ||
          'ეს მოწვევა გაუქმებულია ორგანიზაციის ადმინისტრატორის მიერ და მისი გამოყენება შეუძლებელია.',
        icon: XCircle,
        toneClass: 'bg-rose-50 text-rose-600 border-rose-200',
      };
    case 'AlreadyAccepted':
      return {
        title: 'მოწვევა უკვე გააქტიურებულია',
        description:
          apiMessage ||
          'ეს მოწვევა უკვე გამოყენებულია და გააქტიურებულია. შეგიძლიათ შეხვიდეთ თქვენს ანგარიშში.',
        icon: CheckCircle2,
        toneClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      };
    default:
      return {
        title: 'მოწვევის ბმული არასწორია',
        description:
          apiMessage ||
          'მოწვევის ტოკენი არასწორია ან ვერ მოიძებნა. გთხოვთ გადაამოწმოთ მიღებული ბმული.',
        icon: AlertTriangle,
        toneClass: 'bg-rose-50 text-rose-600 border-rose-200',
      };
  }
}

export default function InvitePage({
  token: initialToken = '',
  currentUser,
  setActivePage,
  onUserUpdated,
  onLogout
}) {
  const [activeToken, setActiveToken] = useState(() => {
    if (initialToken) return initialToken.trim();
    const params = new URLSearchParams(window.location.search);
    return (params.get('token') || '').trim();
  });

  const [validation, setValidation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshingProfile, setRefreshingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resolved = (initialToken || params.get('token') || '').trim();
    setActiveToken(resolved);
  }, [initialToken]);

  const validateInviteToken = useCallback(async (tokenValue) => {
    if (!tokenValue) {
      setValidation({
        isValid: false,
        status: 'Invalid',
        message: 'მოწვევის ტოკენი ბმულში მითითებული არ არის.',
      });
      setLoading(false);
      return;
    }

    if (!api.company?.validateInvite) {
      setError('მოწვევის შემოწმების სერვისი დროებით მიუწვდომელია.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await api.company.validateInvite(tokenValue);
      setValidation(res);
    } catch (err) {
      setError(err?.message || 'მოწვევის შემოწმება ვერ მოხერხდა.');
      setValidation(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    validateInviteToken(activeToken);
  }, [activeToken, validateInviteToken]);

  const routeAfterUserUpdate = useCallback((user) => {
    if (!user || !setActivePage) return;
    if (user.isOrgAdmin) {
      setActivePage('company-dashboard', null, user);
    } else if (user.role === 'Instructor') {
      setActivePage('instructor-dashboard', null, user);
    } else if (user.role === 'Admin') {
      setActivePage('admin-dashboard', null, user);
    } else {
      setActivePage('dashboard', null, user);
    }
  }, [setActivePage]);

  const handleInviteAuthSuccess = useCallback((user) => {
    if (!user) return;
    if (onUserUpdated) {
      onUserUpdated(user);
    } else {
      localStorage.setItem('totc_user', JSON.stringify(user));
    }
    routeAfterUserUpdate(user);
  }, [onUserUpdated, routeAfterUserUpdate]);

  const handleRefreshProfile = async (allowNavigateIfStillPending = false) => {
    setRefreshingProfile(true);
    setProfileFeedback(null);

    try {
      const profile = await api.users.getProfile();
      if (profile) {
        if (onUserUpdated) {
          onUserUpdated(profile);
        } else {
          localStorage.setItem('totc_user', JSON.stringify(profile));
        }

        const hasAccessNow = Boolean(profile.isOrgAdmin || profile.hasActiveOrganizationAccess);
        if (hasAccessNow || allowNavigateIfStillPending) {
          routeAfterUserUpdate(profile);
          return;
        }

        setProfileFeedback({
          type: 'info',
          text: 'პროფილი განახლდა, თუმცა მოწვევის გასააქტიურებლად საჭიროა ხელახალი შესვლა მოწვევის ტოკენით.',
        });
      }
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        text: err?.message || 'პროფილის განახლება ვერ მოხერხდა.',
      });
    } finally {
      setRefreshingProfile(false);
    }
  };

  const handleStayLogout = () => {
    setProfileFeedback(null);
    if (onLogout) {
      onLogout();
    } else {
      api.auth.logout();
      if (onUserUpdated) onUserUpdated(null);
    }
  };

  if (loading) {
    return (
      <div className="pt-28 pb-24 bg-[#FAFAFB] min-h-screen">
        <div className="max-w-xl mx-auto px-6 flex flex-col items-center justify-center min-h-[55vh] space-y-4">
          <div className="w-12 h-12 border-4 border-totc-teal border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-totc-gray">
            კორპორატიული მოწვევა მოწმდება...
          </p>
        </div>
      </div>
    );
  }

  if (error || !validation?.isValid) {
    const details = error
      ? {
          title: 'მოწვევის შემოწმება ვერ მოხერხდა',
          description: error,
          icon: AlertCircle,
          toneClass: 'bg-rose-50 text-rose-600 border-rose-200',
        }
      : getInvalidInviteDetails(validation?.status, validation?.message);

    const StatusIcon = details.icon;
    const isAlreadyAccepted = !error && validation?.status === 'AlreadyAccepted';

    return (
      <div className="pt-28 pb-24 bg-[#FAFAFB] min-h-screen">
        <div className="max-w-lg mx-auto px-6">
          <div className="bg-white rounded-[28px] p-8 border border-[#E2E8F0] shadow-lg text-center space-y-6">
            <div className={`w-16 h-16 rounded-2xl border mx-auto flex items-center justify-center ${details.toneClass}`}>
              <StatusIcon className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h1 className="font-poppins font-extrabold text-2xl text-totc-navy">
                {details.title}
              </h1>
              <p className="text-sm text-totc-gray leading-relaxed">
                {details.description}
              </p>
              {validation?.organizationName && (
                <p className="text-xs font-bold text-totc-navy pt-1">
                  ორგანიზაცია: {validation.organizationName}
                </p>
              )}
            </div>

            {profileFeedback && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {profileFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {isAlreadyAccepted && currentUser && (
                <button
                  type="button"
                  disabled={refreshingProfile}
                  onClick={() => handleRefreshProfile(true)}
                  className="px-6 py-3 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {refreshingProfile ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  <span>პანელზე გადასვლა</span>
                </button>
              )}

              {isAlreadyAccepted && !currentUser && (
                <button
                  type="button"
                  onClick={() => setActivePage && setActivePage('login')}
                  className="px-6 py-3 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>სისტემაში შესვლა</span>
                </button>
              )}

              {!error && (
                <button
                  type="button"
                  onClick={() => validateInviteToken(activeToken)}
                  className="px-5 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-totc-navy font-bold text-xs transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>ხელახლა შემოწმება</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActivePage && setActivePage('home')}
                className="px-5 py-3 rounded-full bg-white border border-[#E2E8F0] hover:bg-[#F4F4F6] text-totc-navy font-bold text-xs transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>მთავარ გვერდზე დაბრუნება</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const invitedEmail = (validation.email || '').trim();
  const loggedInEmail = (currentUser?.email || '').trim();
  const isMatchingEmail =
    Boolean(currentUser) &&
    Boolean(invitedEmail) &&
    loggedInEmail.toLowerCase() === invitedEmail.toLowerCase();

  return (
    <div className="pt-28 pb-24 bg-gradient-to-b from-slate-50 via-teal-50/15 to-slate-100 min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* Invitation Summary Card (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>ვალიდური კორპორატიული მოწვევა</span>
              </div>

              <h1 className="font-poppins font-extrabold text-2xl text-totc-navy leading-snug">
                მოწვევა ორგანიზაციაში:{' '}
                <span className="text-totc-teal">{validation.organizationName}</span>
              </h1>

              <p className="text-xs sm:text-sm text-totc-gray leading-relaxed">
                {validation.orgRole === 'OrgAdmin'
                  ? 'თქვენ მოწვეული ხართ კომპანიის ადმინისტრატორად (HR / OrgAdmin), თანამშრომლების და ადგილების სამართავად.'
                  : 'თქვენ მოწვეული ხართ კორპორატიული სასწავლო ლიცენზიით სარგებლობისთვის UnarAi პლატფორმაზე.'}
              </p>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-totc-gray font-medium flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-totc-teal" />
                  <span>ორგანიზაცია</span>
                </span>
                <span className="font-bold text-totc-navy text-right">
                  {validation.organizationName}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-totc-gray font-medium flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <span>მინიჭებული როლი</span>
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                    validation.orgRole === 'OrgAdmin'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-[#F4F4F6] text-totc-teal border-[#C7C4D8]/60'
                  }`}
                >
                  {validation.orgRole || 'Employee'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-totc-gray font-medium flex items-center gap-2">
                  <Mail className="w-4 h-4 text-totc-teal" />
                  <span>მოწვეული ელ-ფოსტა</span>
                </span>
                <span className="font-bold text-totc-navy truncate max-w-[200px]" title={invitedEmail}>
                  {invitedEmail}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-totc-gray font-medium flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-500" />
                  <span>მოქმედების ვადა</span>
                </span>
                <span className="font-semibold text-totc-navy text-right">
                  {formatInviteDate(validation.expiresAt)}
                </span>
              </div>
            </div>
          </div>

          {/* Action / Authentication Area (7 cols) */}
          <div className="lg:col-span-7">
            {currentUser ? (
              <div className="bg-white rounded-3xl p-6 sm:p-9 border border-slate-200/80 shadow-[0_20px_50px_rgba(47,50,125,0.08)] space-y-6">
                {isMatchingEmail ? (
                  <>
                    <div className="flex items-start gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <h2 className="font-poppins font-bold text-xl text-totc-navy">
                          თქვენ უკვე შესული ხართ მოწვეული ანგარიშით
                        </h2>
                        <p className="text-xs sm:text-sm text-totc-gray leading-relaxed">
                          აქტიური სესია: <strong className="text-totc-navy">{currentUser.email}</strong>. განაახლეთ პროფილი ორგანიზაციული წვდომის შესამოწმებლად და პანელზე გადასასვლელად.
                        </p>
                      </div>
                    </div>

                    {profileFeedback && (
                      <div
                        className={`p-4 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
                          profileFeedback.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{profileFeedback.text}</span>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        disabled={refreshingProfile}
                        onClick={() => handleRefreshProfile(false)}
                        className="flex-1 py-3 px-5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs sm:text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {refreshingProfile ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>მოწმდება...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-4 h-4" />
                            <span>პროფილის განახლება და გაგრძელება</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleStayLogout}
                        className="py-3 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-totc-navy font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>გამოსვლა და ტოკენით შესვლა</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-6 h-6" />
                      </div>
                      <div className="space-y-1.5">
                        <h2 className="font-poppins font-bold text-xl text-totc-navy">
                          სისტემაში შესული ხართ სხვა ელ-ფოსტით
                        </h2>
                        <p className="text-xs sm:text-sm text-totc-gray leading-relaxed">
                          მიმდინარე ანგარიში: <strong className="text-totc-navy">{currentUser.email}</strong>.
                          <br />
                          ეს მოწვევა განკუთვნილია მისამართისთვის:{' '}
                          <strong className="text-indigo-700">{invitedEmail}</strong>.
                          გთხოვთ გამოხვიდეთ მიმდინარე სესიიდან და შეხვიდეთ ან დარეგისტრირდეთ მოწვეული ელ-ფოსტით.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleStayLogout}
                        className="flex-1 py-3 px-6 rounded-xl bg-totc-navy hover:bg-slate-800 text-white font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>გამოსვლა და მოწვეულ ანგარიშზე გადასვლა</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => routeAfterUserUpdate(currentUser)}
                        className="py-3 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-totc-navy font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                      >
                        ჩემს პანელზე დაბრუნება
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <AuthPage
                initialMode={validation.userExists ? 'login' : 'register'}
                inviteToken={activeToken}
                prefilledEmail={invitedEmail}
                inviteOrgName={validation.organizationName || ''}
                inviteRole={validation.orgRole || ''}
                setActivePage={setActivePage}
                onAuthSuccess={handleInviteAuthSuccess}
                embedded
              />
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
