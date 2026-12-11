import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Mail,
  ArrowRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';

export default function VerifyEmailPage({
  token: initialToken,
  setActivePage,
  onAuthSuccess,
}) {
  const [status, setStatus] = useState('verifying'); // 'verifying' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [verifiedUser, setVerifiedUser] = useState(null);
  const attemptedTokenRef = useRef('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const activeToken = (initialToken || params.get('token') || '').trim();

    if (!activeToken) {
      setStatus('error');
      setErrorMsg('დადასტურების ტოკენი ვერ მოიძებნა. გთხოვთ გამოიყენოთ ელ-ფოსტით მიღებული ბმული.');
      return;
    }

    if (attemptedTokenRef.current === activeToken) return;
    attemptedTokenRef.current = activeToken;

    setStatus('verifying');
    setErrorMsg('');

    (async () => {
      try {
        const res = await api.auth.verifyEmail(activeToken);
        setVerifiedUser(res?.user || null);
        setStatus('success');
      } catch (err) {
        setStatus('error');
        setErrorMsg(err?.message || 'დადასტურების ბმული არასწორია ან ვადაგასულია.');
      }
    })();
  }, [initialToken]);

  const handleContinue = () => {
    if (verifiedUser && onAuthSuccess) {
      onAuthSuccess(verifiedUser);
      return;
    }
    if (setActivePage) {
      setActivePage('login');
    }
  };

  const handleResend = async (e) => {
    e.preventDefault();
    const cleaned = resendEmail.trim();
    if (!cleaned || resending) return;

    setResending(true);
    try {
      await api.auth.resendVerification(cleaned);
      setResendSent(true);
    } catch {
      setResendSent(true);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F4F6] flex items-center justify-center pt-24 pb-12 px-4 sm:px-6 lg:px-8 font-poppins">
      <div className="max-w-md w-full bg-white rounded-[28px] p-6 sm:p-8 shadow-xl border border-[#E2E8F0] space-y-6 text-center">
        {status === 'verifying' && (
          <div className="py-6 space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#F4F4F6] border border-totc-teal/20 text-totc-teal mx-auto flex items-center justify-center">
              <RefreshCw className="w-8 h-8 animate-spin" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-totc-navy">
                მიმდინარეობს ანგარიშის გააქტიურება...
              </h2>
              <p className="text-xs text-totc-gray">
                გთხოვთ დაელოდოთ რამდენიმე წამი.
              </p>
            </div>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>ელ-ფოსტა დადასტურებულია</span>
              </div>
              <h2 className="text-2xl font-black text-totc-navy">
                ანგარიში გააქტიურდა!
              </h2>
              <p className="text-xs text-totc-gray leading-relaxed">
                თქვენი ელ-ფოსტა წარმატებით დადასტურდა. ახლა შეგიძლიათ სრულად ისარგებლოთ UnarAi პლატფორმით.
              </p>
            </div>
            <button
              type="button"
              onClick={handleContinue}
              className="w-full py-3 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs sm:text-sm transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>პლატფორმაზე გადასვლა</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 mx-auto flex items-center justify-center">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-totc-navy">
                ვერიფიკაცია ვერ მოხერხდა
              </h2>
              <p className="text-xs text-rose-700 leading-relaxed">
                {errorMsg}
              </p>
            </div>

            {resendSent ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs leading-relaxed">
                თუ მითითებული ელ-ფოსტა რეგისტრირებულია და ჯერ არ არის გააქტიურებული, ახალი დადასტურების ბმული გაგზავნილია.
              </div>
            ) : (
              <form onSubmit={handleResend} className="space-y-3 text-left pt-2">
                <label className="block text-xs font-bold text-totc-navy">
                  ახალი ბმულის მოთხოვნა
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={resendEmail}
                    onChange={(e) => setResendEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs sm:text-sm focus:outline-none focus:border-totc-teal"
                  />
                </div>
                <button
                  type="submit"
                  disabled={resending}
                  className="w-full py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {resending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>ბმულის ხელახლა გაგზავნა</span>
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => setActivePage && setActivePage('login')}
              className="text-xs font-semibold text-totc-teal hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              ← ავტორიზაციაზე დაბრუნება
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
