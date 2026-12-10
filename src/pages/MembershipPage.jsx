import React, { useState, useEffect } from 'react';
import { 
  Check, Star, ArrowRight, HelpCircle, Sparkles, ShieldCheck, 
  Zap, X, CreditCard, Calendar, Clock, AlertTriangle, Download, 
  BookOpen, ExternalLink, RefreshCw, Lock, User, Shield, CheckCircle2, Bot, Gift
} from 'lucide-react';
import { api } from '../services/api';
import { useSettings, defaultMembershipContent } from '../context/SettingsContext';
import SavedCardSelector from '../components/common/SavedCardSelector';

export default function MembershipPage({ setActivePage, openAuthModal, currentUser, onSubscriptionUpdated }) {
  const { settings } = useSettings();
  const membershipContent = settings?.membershipContent || defaultMembershipContent;
  const headerContent = membershipContent.header || defaultMembershipContent.header;

  const [annualBilling, setAnnualBilling] = useState(true);
  const [proWithAi, setProWithAi] = useState(false);
  const [selectedPlanModal, setSelectedPlanModal] = useState(null);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [subscriptionSuccess, setSubscriptionSuccess] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [viewOtherPlans, setViewOtherPlans] = useState(false);
  const [checkoutReferralCode, setCheckoutReferralCode] = useState(() => {
    try {
      return (localStorage.getItem('totc_referral_code') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });
  const [referralValidation, setReferralValidation] = useState(null);

  useEffect(() => {
    const clean = (checkoutReferralCode || '').trim();
    if (clean.length < 4 || !selectedPlanModal) {
      setReferralValidation(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api.auth.validateReferralCode(clean)
        .then((res) => {
          if (!cancelled) setReferralValidation(res);
        })
        .catch(() => {
          if (!cancelled) setReferralValidation(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [checkoutReferralCode, selectedPlanModal]);

  // Real Payment / Checkout form state
  const [paymentMethod, setPaymentMethod] = useState('card'); // 'card', 'paypal', 'googlepay'
  const [selectedSavedCard, setSelectedSavedCard] = useState(null);
  const [cardData, setCardData] = useState({
    cardholderName: currentUser?.fullName || '',
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
    postalCode: ''
  });

  const rawPlans = (membershipContent.plans && membershipContent.plans.length > 0)
    ? membershipContent.plans
    : defaultMembershipContent.plans;

  const formatPlanCard = (plan) => {
    const isFree = plan.planId === 'Free' || (Number(plan.monthlyPrice) === 0 && Number(plan.annualMonthlyPrice) === 0);
    const isCorporate = plan.planId === 'Enterprise' || plan.id === 'enterprise' || plan.isCorporate || plan.planId?.toLowerCase?.() === 'enterprise';
    const curr = plan.currency || '₾';

    let displayPrice = `${curr}0`;
    let displayPeriod = plan.periodText || 'უფასო სამუდამოდ';

    if (isCorporate) {
      displayPrice = 'მოთხოვნით';
      displayPeriod = 'ინდივიდუალური გაანგარიშება';
    } else if (!isFree) {
      if (annualBilling) {
        const mPrice = Number(plan.annualMonthlyPrice !== undefined ? plan.annualMonthlyPrice : plan.monthlyPrice) || 0;
        const fullAnnual = Math.round(mPrice * 12 * 100) / 100;
        displayPrice = `${curr}${mPrice}`;
        displayPeriod = `/ თვეში (წლიური ${curr}${fullAnnual})`;
      } else {
        displayPrice = `${curr}${plan.monthlyPrice}`;
        displayPeriod = plan.periodText || '/ თვეში';
      }
    }

    let btnStyle = 'bg-gray-100 text-totc-navy hover:bg-gray-200';
    if (plan.buttonStyle === 'primary' || plan.isPopular) {
      btnStyle = 'bg-totc-teal text-white hover:bg-totc-teal-dark shadow-lg shadow-totc-teal/30';
    } else if (plan.buttonStyle === 'dark' || isCorporate) {
      btnStyle = 'bg-totc-navy text-white hover:bg-slate-800 shadow-lg';
    } else if (plan.buttonStyle && plan.buttonStyle.includes(' ')) {
      btnStyle = plan.buttonStyle;
    }

    return {
      ...plan,
      isCorporate,
      price: displayPrice,
      period: displayPeriod,
      buttonStyle: btnStyle,
      buttonText: isCorporate
        ? 'კორპორატიული შეთავაზების მიღება'
        : (plan.buttonText || (isFree ? 'მიმდინარე უფასო პაკეტი' : `${plan.name}-ის გააქტიურება`))
    };
  };

  const plans = rawPlans
    .filter(p => p.isEnabled !== false)
    .map(formatPlanCard);

  const aiSection = membershipContent.aiSection || defaultMembershipContent.aiSection;
  const rawProPlan = rawPlans.find(p => p.planId?.toLowerCase() === 'pro') || defaultMembershipContent.plans[1];
  const aiCurrency = rawProPlan?.currency || '₾';
  const aiMonthlyAddon = Number(aiSection?.monthlyAddonPrice ?? 20);
  const aiAnnualMonthlyAddon = Number(aiSection?.annualMonthlyAddonPrice ?? 17);
  const aiStandalonePlan = {
    id: 'ai-addon',
    planId: 'AiAddon',
    currency: aiCurrency,
    name: 'AI ასისტენტის დამატება (Add-on)',
    desc: aiSection?.desc || 'პერსონალური AI მენტორი გაკვეთილებში, კონსპექტები და ტესტების ანალიზი.',
    price: annualBilling ? `${aiCurrency}${aiAnnualMonthlyAddon}` : `${aiCurrency}${aiMonthlyAddon}`,
    period: annualBilling ? `/ თვეში (წლიური ${aiCurrency}${aiAnnualMonthlyAddon * 12})` : '/ თვეში',
    checkoutAmount: annualBilling ? aiAnnualMonthlyAddon * 12 : aiMonthlyAddon,
    features: aiSection?.extraFeatures || [],
  };
  const getCheckoutAmountLabel = (plan) => {
    if (!plan) return '₾0.00';
    const curr = plan.currency || aiCurrency;
    if (plan.checkoutAmount != null) return `${curr}${Number(plan.checkoutAmount).toFixed(2)}`;
    const annualMonthly = Number(plan.annualMonthlyPrice ?? plan.monthlyPrice ?? 0);
    const raw = annualBilling
      ? Math.round(annualMonthly * 12 * 100) / 100
      : Number(plan.monthlyPrice ?? 0);
    return `${curr}${raw.toFixed(2)}`;
  };
  const proAiPlan = aiSection?.isEnabled !== false && rawProPlan
    ? formatPlanCard({
        ...rawProPlan,
        id: 'pro-ai',
        planId: 'ProAI',
        name: aiSection?.name || 'Pro + AI სრული პაკეტი',
        desc: aiSection?.desc || rawProPlan.desc,
        monthlyPrice: Number(rawProPlan.monthlyPrice ?? 65) + aiMonthlyAddon,
        annualMonthlyPrice: Number(rawProPlan.annualMonthlyPrice ?? rawProPlan.monthlyPrice ?? 49) + aiAnnualMonthlyAddon,
        annualFullPrice: Math.round((Number(rawProPlan.annualMonthlyPrice ?? rawProPlan.monthlyPrice ?? 49) + aiAnnualMonthlyAddon) * 12 * 100) / 100,
        features: [
          ...(rawProPlan.features || []),
          ...(aiSection?.extraFeatures || []),
        ],
        buttonText: aiSection?.buttonText || 'Pro + AI-ს გააქტიურება',
        buttonStyle: 'primary',
        isPopular: true,
      })
    : null;

  const handleSelectPlan = (plan) => {
    if (plan.isCorporate || plan.planId === 'Enterprise' || plan.id === 'enterprise' || plan.planId?.toLowerCase?.() === 'enterprise') {
      setActivePage('corporate-inquiry');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (plan.planId === 'Free') {
      if (!currentUser) openAuthModal('register');
      else setActivePage('courses');
      return;
    }

    if (!currentUser) {
      openAuthModal('login');
      return;
    }

    // Initialize cardholder name from current user
    setCardData(prev => ({
      ...prev,
      cardholderName: prev.cardholderName || currentUser.fullName || ''
    }));
    setErrorMessage('');
    setSelectedPlanModal(plan);
  };

  const handleCardNumberChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
    const formatted = raw.replace(/(.{4})/g, '$1 ').trim();
    setCardData(prev => ({ ...prev, cardNumber: formatted }));
  };

  const handleExpiryChange = (e) => {
    let raw = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (raw.length >= 3) {
      raw = `${raw.slice(0, 2)}/${raw.slice(2)}`;
    }
    setCardData(prev => ({ ...prev, cardExpiry: raw }));
  };

  const handleCvcChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
    setCardData(prev => ({ ...prev, cardCvc: raw }));
  };

  const handleConfirmSubscription = async (e) => {
    if (e) e.preventDefault();
    if (!selectedPlanModal) return;
    setErrorMessage('');

    if (paymentMethod === 'card' && !selectedSavedCard) {
      const cleanNum = cardData.cardNumber.replace(/\s+/g, '');
      if (cleanNum.length < 13) {
        setErrorMessage('გთხოვთ შეიყვანოთ ბარათის ვალიდური ნომერი (16 ციფრი).');
        return;
      }
      if (!cardData.cardholderName.trim()) {
        setErrorMessage('გთხოვთ მიუთითოთ ბარათის მფლობელის სახელი და გვარი.');
        return;
      }
      if (cardData.cardExpiry.length < 5) {
        setErrorMessage('გთხოვთ მიუთითოთ ბარათის მოქმედების ვადა (MM/YY).');
        return;
      }
      if (cardData.cardCvc.length < 3) {
        setErrorMessage('გთხოვთ მიუთითოთ ბარათის CVC კოდი (3 ციფრი).');
        return;
      }
    }

    setIsSubscribing(true);

    try {
      const billingCycle = annualBilling ? 'annual' : 'monthly';
      const activeReferral = (checkoutReferralCode || '').trim() || undefined;
      const effectiveCardPayload = selectedSavedCard
        ? {
            cardNumber: `**** **** **** ${selectedSavedCard.last4}`,
            cardholderName: selectedSavedCard.cardholderName,
            cardExpiry: `${String(selectedSavedCard.expiryMonth).padStart(2, '0')}/${String(selectedSavedCard.expiryYear).slice(-2)}`,
            cardCvc: '***',
            postalCode: cardData.postalCode,
          }
        : {
            cardNumber: cardData.cardNumber,
            cardholderName: cardData.cardholderName,
            cardExpiry: cardData.cardExpiry,
            cardCvc: cardData.cardCvc,
            postalCode: cardData.postalCode,
          };
      const res = await api.subscriptions.subscribe(selectedPlanModal.planId, billingCycle, {
        paymentMethod,
        ...effectiveCardPayload,
        ...(activeReferral ? { referralCode: activeReferral } : {})
      });
      try { localStorage.removeItem('totc_referral_code'); } catch {}

      if (onSubscriptionUpdated && res.user) {
        onSubscriptionUpdated({ ...currentUser, ...res.user });
      }

      setSubscriptionSuccess(res);
      setTimeout(() => {
        setSelectedPlanModal(null);
        setSubscriptionSuccess(null);
        setActivePage('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 2500);
    } catch (err) {
      setErrorMessage(err.message || 'გადახდა ვერ განხორციელდა. გთხოვთ გადაამოწმოთ ბარათის მონაცემები.');
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleCancelSubscription = async () => {
    setIsCancelling(true);
    try {
      await api.subscriptions.cancel();
      const updatedUser = {
        ...currentUser,
        isSubscribed: false,
        subscriptionPlan: 'None',
        subscriptionExpiresAt: null,
        hasAiSubscription: false,
        aiSubscriptionPlan: 'None',
        aiSubscriptionExpiresAt: null
      };
      if (onSubscriptionUpdated) {
        onSubscriptionUpdated(updatedUser);
      }
      setShowCancelModal(false);
    } catch (err) {
      alert(err.message || 'გამოწერის გაუქმება ვერ მოხერხდა.');
    } finally {
      setIsCancelling(false);
    }
  };

  const formattedExpiryDate = currentUser?.subscriptionExpiresAt
    ? new Date(currentUser.subscriptionExpiresAt).toLocaleDateString('ka-GE', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    : 'შემდეგი გადახდის ციკლი (30 დღე)';

  return (
    <div className="pt-32 pb-24 bg-[#FAFAFB]">
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        
        {/* =====================================================================
            VIEW A-0: ACTIVE CORPORATE B2B LICENSE HUB (When user has org seat)
            ===================================================================== */}
        {currentUser?.hasActiveOrganizationAccess && !currentUser?.isSubscribed && !viewOtherPlans ? (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="bg-gradient-to-r from-totc-navy via-[#252b4a] to-indigo-700 rounded-[32px] p-6 sm:p-12 text-white shadow-2xl relative overflow-hidden">
              <div className="relative z-10 max-w-3xl space-y-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-400/20 text-indigo-100 border border-indigo-300/30 text-xs font-black uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4 text-totc-teal shrink-0" />
                    <span>კორპორატიული B2B ლიცენზია აქტიურია</span>
                  </div>
                  {currentUser?.hasAiSubscription && (
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-400/20 text-emerald-100 border border-emerald-300/40 text-xs font-bold">
                      <Bot className="w-3.5 h-3.5" />
                      <span>AI სტუდია აქტიურია</span>
                    </div>
                  )}
                </div>
                <h1 className="font-poppins font-bold text-2xl sm:text-4xl text-white leading-tight">
                  თქვენი სასწავლო გამოწერა გააქტიურებულია კომპანიის მიერ
                </h1>
                <p className="text-white/85 text-sm sm:text-base leading-relaxed">
                  ორგანიზაციამ <strong className="text-white">{currentUser.activeOrganizationName || 'თქვენი კომპანია'}</strong> მოგანიჭათ კორპორატიული სასწავლო ადგილი. დამატებითი ინდივიდუალური კურს-გამოწერის შეძენა საჭირო არ არის.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    onClick={() => {
                      setActivePage('dashboard');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-6 py-3.5 rounded-full font-bold text-sm bg-totc-teal text-white hover:bg-totc-teal-dark shadow-md flex items-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>ჩემი სწავლება</span>
                  </button>
                  {!currentUser?.hasAiSubscription && aiSection?.isEnabled !== false && (
                    <button
                      type="button"
                      onClick={() => handleSelectPlan(aiStandalonePlan)}
                      className="px-6 py-3.5 rounded-full font-extrabold text-sm bg-amber-400 hover:bg-amber-300 text-totc-navy shadow-lg flex items-center gap-2 cursor-pointer transition-all"
                    >
                      <Bot className="w-4 h-4 shrink-0" />
                      <span>AI სტუდიის ცალკე შეძენა ({aiStandalonePlan.price}/თვე)</span>
                    </button>
                  )}
                  <button
                    onClick={() => setViewOtherPlans(true)}
                    className="px-5 py-3.5 rounded-full font-semibold text-xs bg-white/10 text-white hover:bg-white/20 border border-white/20 transition-all cursor-pointer"
                  >
                    ინდივიდუალური ტარიფების ნახვა
                  </button>
                </div>
              </div>
            </div>

            {!currentUser?.hasAiSubscription && aiSection?.isEnabled !== false && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#7C3AED]/25 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F4F6] text-[#7C3AED] text-[11px] font-bold uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI Add-on კორპორატიული წევრებისთვის</span>
                  </span>
                  <h2 className="font-poppins font-bold text-xl sm:text-2xl text-[#0B0719]">
                    გაააქტიურე პერსონალური AI მენტორი ცალკე
                  </h2>
                  <p className="text-xs sm:text-sm text-[#464555] leading-relaxed">
                    თუ კომპანიის B2B პაკეტში AI ფუნქციები არ შედის, შეგიძლია ცალკე გაიაქტიურო სასწავლო სტუდია: ვიდეოს ანალიზი, ქეშირებული კონსპექტები, პროექტზე მორგებული დავალებები და 24/7 AI მენტორის ჩატი.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end gap-3 shrink-0">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-poppins font-black text-3xl text-[#0B0719]">{aiStandalonePlan.price}</span>
                    <span className="text-xs text-[#464555] font-medium">/ თვეში</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(aiStandalonePlan)}
                    className="px-6 py-3 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:brightness-110 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-md cursor-pointer transition-all whitespace-nowrap"
                  >
                    <Bot className="w-4 h-4 shrink-0" />
                    <span>AI პაკეტის გააქტიურება</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : currentUser?.isSubscribed && !viewOtherPlans ? (
          <div className="space-y-10 animate-in fade-in duration-300">
            
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-4 border-b border-[#E2E8F0]">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  გამოწერა და გადახდების ცენტრი
                </div>
                <h1 className="font-poppins font-bold text-3xl sm:text-4xl text-totc-navy">
                  წევრობა და გადახდები
                </h1>
                <p className="font-poppins text-totc-gray text-base">
                  მართეთ თქვენი აქტიური Pro სრული წვდომის პაკეტი, გადახდის მეთოდები და ინვოისები.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setActivePage('dashboard');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-6 py-3.5 rounded-full font-bold text-sm bg-totc-teal text-white hover:bg-totc-teal-dark shadow-md flex items-center gap-2"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>ჩემი სწავლება</span>
                </button>
              </div>
            </div>

            {/* Active Subscription Hero Card */}
            <div className="bg-gradient-to-r from-totc-navy via-[#252b4a] to-totc-teal rounded-[32px] p-8 sm:p-10 text-white shadow-2xl relative overflow-hidden">
              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                
                {/* Left side details */}
                <div className="lg:col-span-8 space-y-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="px-3.5 py-1 rounded-full bg-amber-400 text-totc-navy font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow">
                      <Sparkles className="w-3.5 h-3.5 fill-totc-navy" />
                      აქტიური პაკეტი
                    </span>
                    {currentUser?.hasAiSubscription && (
                      <span className="px-3 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-100 font-bold text-xs inline-flex items-center gap-1.5">
                        <Bot className="w-3.5 h-3.5" />
                        AI ასისტენტი აქტიურია
                      </span>
                    )}
                    <span className="text-white/80 text-xs font-medium">
                      განახლდება: {formattedExpiryDate}
                    </span>
                  </div>

                  <h2 className="font-poppins font-bold text-3xl sm:text-4xl text-white">
                    სტუდენტური Pro სრული წვდომის პაკეტი
                  </h2>

                  <p className="text-white/85 text-sm sm:text-base max-w-2xl leading-relaxed">
                    თქვენ გაქვთ სრული, შეუზღუდავი წვდომა 42+ კურსზე, ვიდეო ლექციებზე, პროექტების საწყის ფაილებზე და ვერიფიცირებულ სერტიფიკატებზე.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3">
                    <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
                      <p className="text-xs text-white/70">მიმდინარე ფასი</p>
                      <p className="font-poppins font-bold text-xl text-white">₾49.00 / თვეში</p>
                    </div>

                    <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
                      <p className="text-xs text-white/70">გადახდის მეთოდი</p>
                      <p className="font-poppins font-bold text-base text-white flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-totc-cyan" />
                        <span>•••• 4242</span>
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15">
                      <p className="text-xs text-white/70">კურსების სტატუსი</p>
                      <p className="font-poppins font-bold text-base text-emerald-300 flex items-center gap-1.5">
                        <Check className="w-4 h-4" />
                        <span>100% გახსნილია</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right side quick actions */}
                <div className="lg:col-span-4 flex flex-col gap-3 sm:items-end">
                  <button
                    onClick={() => {
                      setActivePage('dashboard');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="w-full sm:w-auto px-8 py-4 rounded-full font-bold text-sm bg-white text-totc-navy hover:bg-gray-100 transition-all shadow-lg flex items-center justify-center gap-2 group"
                  >
                    <span>გახსნილი კურსების ნახვა</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>

                  {!currentUser?.hasAiSubscription && aiSection?.isEnabled !== false && (
                    <button
                      onClick={() => handleSelectPlan(aiStandalonePlan)}
                      className="w-full sm:w-auto px-6 py-3 rounded-full font-bold text-xs bg-amber-400 hover:bg-amber-300 text-totc-navy transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Bot className="w-4 h-4" />
                      <span>
                        AI-ს დამატება (+{aiCurrency}
                        {annualBilling ? aiAnnualMonthlyAddon : aiMonthlyAddon}/თვე)
                      </span>
                    </button>
                  )}

                  <button
                    onClick={() => setShowCancelModal(true)}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-full text-xs font-semibold text-white/70 hover:text-red-300 hover:bg-white/10 transition-colors"
                  >
                    გამოწერის გაუქმება
                  </button>
                </div>

              </div>

              {/* Ambient visual background glow */}
              <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-totc-teal/30 rounded-full blur-3xl pointer-events-none" />
            </div>

            {/* Invoices and Billing History */}
            <div className="bg-white rounded-[28px] border border-[#E2E8F0] p-8 shadow-sm space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-poppins font-bold text-xl text-totc-navy">გადახდების ისტორია და ინვოისები</h3>
                  <p className="text-xs text-totc-gray">ჩამოტვირთეთ ქვითრები და ნახეთ ტრანზაქციების სტატუსი.</p>
                </div>
                <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
                  ანგარიში აქტიურია
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-totc-gray">
                  <thead className="bg-[#F4F4F6] text-xs font-semibold uppercase text-totc-navy">
                    <tr>
                      <th className="px-6 py-3.5">ინვოისი</th>
                      <th className="px-6 py-3.5">გადახდის თარიღი</th>
                      <th className="px-6 py-3.5">პაკეტის აღწერა</th>
                      <th className="px-6 py-3.5">თანხა</th>
                      <th className="px-6 py-3.5">სტატუსი</th>
                      <th className="px-6 py-3.5 text-right">ქვითარი</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    <tr className="hover:bg-[#F4F4F6]/50">
                      <td className="px-6 py-4 font-semibold text-totc-navy">#INV-2026-0941</td>
                      <td className="px-6 py-4 text-xs">დღეს</td>
                      <td className="px-6 py-4 text-xs font-medium text-totc-navy">სტუდენტური Pro სრული წვდომის წევრობა</td>
                      <td className="px-6 py-4 font-bold text-totc-navy">₾49.00</td>
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                          გადახდილია
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button className="text-xs font-semibold text-totc-teal hover:underline flex items-center gap-1 ml-auto">
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Switch to Enterprise or Compare Plans Banner */}
            <div className="p-6 rounded-[24px] bg-slate-100/80 border border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-center sm:text-left">
                <h4 className="font-poppins font-bold text-base text-totc-navy">გჭირდებათ გუნდური ან კამპუსის პაკეტი?</h4>
                <p className="text-xs text-totc-gray">
                  გადადით ორგანიზაციულ პაკეტზე შეუზღუდავი სტუდენტური ადგილების, LMS ინტეგრაციისა და SLA მხარდაჭერისთვის.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => {
                    setActivePage('corporate-inquiry');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-5 py-2.5 rounded-full text-xs font-bold bg-totc-navy text-white hover:bg-slate-800 shadow-md flex items-center gap-1.5 transition-all"
                >
                  <span>კორპორატიული შეთავაზების მიღება</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewOtherPlans(true)}
                  className="px-4 py-2.5 rounded-full text-xs font-bold bg-white text-totc-navy border border-gray-300 hover:bg-[#F4F4F6] shadow-sm"
                >
                  სხვა პაკეტების შედარება
                </button>
              </div>
            </div>

          </div>
        ) : (

          /* =====================================================================
             VIEW B: PUBLIC MEMBERSHIP PRICING TIERS (When not subscribed)
             ===================================================================== */
          <div className="space-y-8 animate-in fade-in duration-300">
            
            {/* Header */}
            <div className="text-center max-w-3xl mx-auto space-y-3">
              {viewOtherPlans && (
                <button
                  onClick={() => setViewOtherPlans(false)}
                  className="mb-2 text-xs font-bold text-totc-teal hover:underline flex items-center gap-1 mx-auto"
                >
                  ← ჩემი გამოწერის მართვაზე დაბრუნება
                </button>
              )}

              <span className="px-4 py-1.5 rounded-full bg-totc-teal-light text-totc-teal font-semibold text-xs tracking-wider uppercase">
                {headerContent.badgeText || 'შეუზღუდავი სწავლების პაკეტი'}
              </span>
              <h1 className="font-poppins font-bold text-3xl sm:text-5xl text-totc-navy leading-tight">
                {headerContent.title || 'მარტივი, სრული წვდომის წევრობა'}
              </h1>
              <p className="text-totc-gray text-base sm:text-lg">
                {headerContent.subtitle || 'გამოიწერეთ ერთხელ და გახსენით ყველა კურსი, ვიდეო გაკვეთილი და სერტიფიკატი მთელ UnarAi პლატფორმაზე.'}
              </p>

              {/* Billing Switch (1-to-1 Stitch Pill Switcher) */}
              <div className="mt-4 inline-flex flex-wrap sm:flex-nowrap justify-center items-center gap-1.5 sm:gap-2 p-1.5 max-w-full bg-white rounded-2xl sm:rounded-full shadow-sm border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setAnnualBilling(false)}
                  className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    !annualBilling ? 'bg-[#6D28D9] text-white shadow-sm' : 'text-[#464555]'
                  }`}
                >
                  {headerContent.monthlyBillingText || 'თვიური'}
                </button>
                <button
                  type="button"
                  onClick={() => setAnnualBilling(true)}
                  className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-[13px] font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    annualBilling ? 'bg-[#6D28D9] text-white shadow-sm' : 'text-[#464555]'
                  }`}
                >
                  <span>{headerContent.annualBillingText || 'წლიური'}</span>
                  {headerContent.discountBadge && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#006C49] text-white font-bold whitespace-nowrap">
                      {headerContent.discountBadge}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Pricing Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch mb-20">
              {plans.map((plan, index) => {
                const isProCard = plan.planId?.toLowerCase() === 'pro';
                const canToggleAi = isProCard && Boolean(proAiPlan) && aiSection?.isEnabled !== false;
                const activeProAi = canToggleAi && proWithAi;
                const effectivePlan = activeProAi ? proAiPlan : plan;
                const proMonthlyDelta = canToggleAi
                  ? Math.max(
                      0,
                      annualBilling
                        ? Number(proAiPlan.annualMonthlyPrice ?? proAiPlan.monthlyPrice ?? 0) - Number(plan.annualMonthlyPrice ?? plan.monthlyPrice ?? 0)
                        : Number(proAiPlan.monthlyPrice ?? 0) - Number(plan.monthlyPrice ?? 0)
                    )
                  : 0;

                return (
                <div
                  key={index}
                  className={`bg-white rounded-3xl p-8 flex flex-col justify-between transition-all duration-300 relative ${
                    effectivePlan.isPopular || plan.isPopular
                      ? 'shadow-xl ring-2 ring-[#6D28D9] z-10'
                      : 'border border-[#E2E8F0] shadow-sm hover:shadow-lg'
                  }`}
                >
                  {(effectivePlan.isPopular || plan.isPopular) && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-[#0B0719] text-white text-[11px] sm:text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-wider shadow-md flex items-center gap-1.5 whitespace-nowrap">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                      <span>{activeProAi ? 'Pro + AI კომბო' : 'ყველაზე პოპულარული'}</span>
                    </div>
                  )}

                  <div className="space-y-6">
                    <div>
                      <h3 className="font-poppins font-bold text-xl text-totc-navy mb-2">
                        {activeProAi ? proAiPlan.name : plan.name}
                      </h3>
                      <p className="text-totc-gray text-xs leading-relaxed">
                        {activeProAi ? proAiPlan.desc : plan.desc}
                      </p>
                    </div>

                    <div className="border-t border-b border-[#E2E8F0] py-5 space-y-3">
                      {plan.isCorporate ? (
                        <div className="py-1">
                          <span className="font-poppins font-black text-3xl sm:text-4xl text-totc-navy tracking-tight block">
                            მოთხოვნით
                          </span>
                          <span className="text-zinc-500 text-xs font-semibold mt-1 inline-flex items-center gap-1">
                            ინდივიდუალური ტარიფი • გუნდზე მორგებული
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-baseline gap-1">
                            <span className="font-poppins font-black text-4xl sm:text-5xl text-totc-navy transition-all">
                              {effectivePlan.price}
                            </span>
                            <span className="text-totc-gray text-xs font-medium">{effectivePlan.period}</span>
                          </div>

                          {canToggleAi && (
                            <button
                              type="button"
                              onClick={() => setProWithAi(prev => !prev)}
                              aria-pressed={proWithAi}
                              className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs font-bold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                proWithAi
                                  ? 'bg-[#0B0719] text-white border-[#0B0719] shadow-md'
                                  : 'bg-[#F4F4F6]/80 hover:bg-[#EEEEF2] text-[#0B0719] border-zinc-200'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <Bot className={`w-4 h-4 ${proWithAi ? 'text-violet-300' : 'text-[#6C2BFF]'}`} />
                                <span>AI სტუდიით</span>
                                {proMonthlyDelta > 0 && (
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                    proWithAi ? 'bg-white/15 text-white' : 'bg-white text-[#6C2BFF] border border-zinc-200'
                                  }`}>
                                    +{plan.currency || '₾'}{proMonthlyDelta}/თვე
                                  </span>
                                )}
                              </span>
                              <span className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                                proWithAi ? 'bg-[#6C2BFF] justify-end' : 'bg-zinc-300 justify-start'
                              }`}>
                                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* Features list */}
                    <div className="space-y-3">
                      <p className="font-poppins font-semibold text-xs text-totc-navy uppercase tracking-wider">
                        პაკეტში შედის:
                      </p>
                      <ul className="space-y-3">
                        {effectivePlan.features.map((feature, fIdx) => (
                          <li key={fIdx} className="flex items-start gap-3 text-xs text-totc-gray">
                            <Check className="w-4 h-4 text-totc-mint shrink-0 mt-0.5" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-8">
                    <button
                      onClick={() => handleSelectPlan(effectivePlan)}
                      className={`w-full px-5 py-3.5 sm:py-4 rounded-full font-bold text-xs sm:text-sm leading-snug text-center transition-all duration-200 flex items-center justify-center gap-2 group cursor-pointer ${effectivePlan.buttonStyle}`}
                    >
                      <span>{effectivePlan.buttonText}</span>
                      <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>

            {/* Standalone AI Add-on Banner (useful for B2B or individual-course learners) */}
            {!currentUser?.hasAiSubscription && aiSection?.isEnabled !== false && (
              <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-[#F4F4F6] via-white to-[#F4F4F6] border border-[#7C3AED]/25 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                <div className="space-y-2 max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F4F6] text-[#7C3AED] text-[11px] font-bold uppercase tracking-wider">
                    <Bot className="w-3.5 h-3.5" />
                    <span>დამოუკიდებელი AI პაკეტი (Add-on)</span>
                  </span>
                  <h3 className="font-poppins font-bold text-xl text-[#0B0719]">
                    გაააქტიურე მხოლოდ AI სასწავლო სტუდია
                  </h3>
                  <p className="text-xs sm:text-sm text-[#464555] leading-relaxed">
                    კორპორატიული ან ცალკეული კურსების მფლობელებისთვის: იხსნება მხოლოდ AI სტუდია (ვიდეო-ანალიზი, კონსპექტი, პერსონალური დავალებები და მენტორის ჩატი) სრული კატალოგის ყიდვის გარეშე.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end gap-3 shrink-0">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-poppins font-black text-3xl text-[#0B0719]">{aiStandalonePlan.price}</span>
                    <span className="text-xs text-[#464555] font-medium">/ თვეში</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(aiStandalonePlan)}
                    className="px-6 py-3 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:brightness-110 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-md cursor-pointer transition-all whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>AI პაკეტის ყიდვა</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </div>
            )}

            {headerContent.guaranteeText && (
              <div className="text-center text-xs text-totc-gray flex items-center justify-center gap-2 mt-2 mb-8">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{headerContent.guaranteeText}</span>
              </div>
            )}

          </div>
        )}

      </div>

      {/* Subscription Checkout / Payment Modal */}
      {selectedPlanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div className="relative w-full max-w-xl bg-white rounded-[28px] p-6 sm:p-8 shadow-2xl border border-[#E2E8F0] overflow-hidden my-8">
            
            <button
              onClick={() => setSelectedPlanModal(null)}
              className="absolute top-5 right-5 w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-totc-navy transition-colors z-10"
              aria-label="დახურვა"
            >
              <X className="w-5 h-5" />
            </button>

            {subscriptionSuccess ? (
              <div className="py-8 text-center space-y-5 animate-in zoom-in-95">
                <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                  <CheckCircle2 className="w-10 h-10 animate-bounce" />
                </div>
                <div className="space-y-1">
                  <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider">
                    გადახდა დამოწმებულია ✓
                  </span>
                  <h3 className="font-poppins font-black text-2xl sm:text-3xl text-totc-navy">
                    Pro All-Access გააქტიურებულია! 🎉
                  </h3>
                  <p className="text-totc-gray text-xs sm:text-sm max-w-md mx-auto pt-1">
                    {subscriptionSuccess.message || 'გილოცავთ! თქვენ მიიღეთ ულიმიტო წვდომა ყველა კურსზე, ვიდეო ლექციაზე და ოფიციალურ სერტიფიკატებზე.'}
                  </p>
                  {subscriptionSuccess.referralBonusMessage && (
                    <div className="mt-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#006C49] max-w-md mx-auto">
                      {subscriptionSuccess.referralBonusMessage}
                    </div>
                  )}
                </div>

                {subscriptionSuccess.order && (
                  <div className="p-4 bg-[#F4F4F6] rounded-2xl border border-[#E2E8F0] text-xs text-left max-w-md mx-auto space-y-2">
                    <div className="flex justify-between text-totc-gray font-medium">
                      <span>შეკვეთის # ID:</span>
                      <span className="font-mono font-bold text-totc-navy">{subscriptionSuccess.order.id}</span>
                    </div>
                    <div className="flex justify-between text-totc-gray font-medium">
                      <span>გადახდილი თანხა:</span>
                      <span className="font-bold text-emerald-600">₾{subscriptionSuccess.order.totalAmount?.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-totc-gray font-medium">
                      <span>სტატუსი:</span>
                      <span className="font-bold text-emerald-600">გადახდილი და დადასტურებული</span>
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <div className="inline-flex items-center gap-2 text-xs text-totc-teal font-semibold">
                    <div className="w-4 h-4 border-2 border-totc-teal border-t-transparent rounded-full animate-spin" />
                    <span>გადამისამართება სტუდენტის მართვის პანელზე...</span>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmSubscription} className="space-y-5">
                {/* Header */}
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-totc-teal-light text-totc-teal text-[11px] font-bold uppercase tracking-wider">
                      <Lock className="w-3 h-3" />
                      უსაფრთხო გადახდა
                    </span>
                    <span className="text-xs text-totc-gray font-medium">256-Bit SSL Checkout</span>
                  </div>
                  <h3 className="font-poppins font-black text-2xl text-totc-navy">
                    {selectedPlanModal.name} – გამოწერა
                  </h3>
                  <p className="text-xs text-totc-gray">
                    შეიყვანეთ საბანკო ბარათის მონაცემები ულიმიტო წვდომის მყისიერი გააქტიურებისთვის.
                  </p>
                </div>

                {errorMessage && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-semibold rounded-xl flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Plan Price Summary Card */}
                <div className="p-4 bg-gradient-to-br from-gray-50 to-emerald-50/40 rounded-2xl border border-[#E2E8F0] flex items-center justify-between">
                  <div>
                    <div className="text-xs text-totc-gray font-medium">არჩეული ტარიფი</div>
                    <div className="text-sm font-bold text-totc-navy flex items-center gap-1.5">
                      <span>{selectedPlanModal.name}</span>
                      <span className="text-[10px] font-semibold text-totc-teal bg-totc-teal-light px-2 py-0.5 rounded-full">
                        {annualBilling ? 'წლიური (დაზოგე 25%)' : 'თვიური'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-totc-gray font-medium">გადასახდელი თანხა</div>
                    <div className="text-2xl font-black text-totc-teal">
                      {getCheckoutAmountLabel(selectedPlanModal)}
                    </div>
                  </div>
                </div>

                {/* Referral Bonus Callout / Optional Code Input for Pro Packages */}
                {(selectedPlanModal.planId === 'Pro' || selectedPlanModal.planId === 'ProAI') && (
                  currentUser?.hasPendingReferralBonus ? (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-950">
                      <Gift className="w-4 h-4 text-[#006C49] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold block">რეფერალური ბონუსი გააქტიურდება!</span>
                        <span className="text-[11px] text-emerald-800">
                          Pro პაკეტის შეძენისას თქვენც და თქვენი მომწვევიც მიიღებთ 1-თვიან უფასო AI გამოწერას.
                        </span>
                      </div>
                    </div>
                  ) : !currentUser?.referralRewardClaimed ? (
                    <div className="p-3.5 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0] space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0B0719]">
                        <div className="flex items-center gap-1.5">
                          <Gift className="w-4 h-4 text-[#7C3AED]" />
                          <span>გაქვთ რეფერალური კოდი? (არასავალდებულო)</span>
                        </div>
                        {checkoutReferralCode && referralValidation && (
                          <span className={`text-[11px] font-bold ${referralValidation.valid ? 'text-[#006C49]' : 'text-rose-600'}`}>
                            {referralValidation.valid ? '✓ კოდი ვალიდურია' : 'კოდი ვერ მოიძებნა'}
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={checkoutReferralCode}
                        onChange={(e) => setCheckoutReferralCode(e.target.value.toUpperCase())}
                        placeholder="შეიყვანეთ მეგობრის კოდი (მაგ. 09901C5F)"
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-mono uppercase text-[#0B0719] focus:outline-none focus:border-[#7C3AED]"
                      />
                      <p className="text-[11px] text-[#464555]">
                        Pro პაკეტის შეძენისას ორივეს დაგერიცხებათ <strong>1-თვიანი უფასო AI გამოწერა</strong>.
                      </p>
                    </div>
                  ) : null
                )}

                {/* Payment Method Selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-totc-navy uppercase tracking-wider">
                    გადახდის მეთოდი
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                        paymentMethod === 'card'
                          ? 'border-totc-teal bg-totc-teal-light/40 text-totc-teal font-bold shadow-sm ring-1 ring-totc-teal'
                          : 'border-[#E2E8F0] hover:border-gray-300 text-totc-gray font-medium'
                      }`}
                    >
                      <CreditCard className="w-5 h-5" />
                      <span className="text-xs">საბანკო ბარათი</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('paypal')}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                        paymentMethod === 'paypal'
                          ? 'border-totc-teal bg-totc-teal-light/40 text-totc-teal font-bold shadow-sm ring-1 ring-totc-teal'
                          : 'border-[#E2E8F0] hover:border-gray-300 text-totc-gray font-medium'
                      }`}
                    >
                      <span className="font-black text-blue-600 text-sm">PayPal</span>
                      <span className="text-[11px]">მომენტალური გადახდა</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('googlepay')}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                        paymentMethod === 'googlepay'
                          ? 'border-totc-teal bg-totc-teal-light/40 text-totc-teal font-bold shadow-sm ring-1 ring-totc-teal'
                          : 'border-[#E2E8F0] hover:border-gray-300 text-totc-gray font-medium'
                      }`}
                    >
                      <span className="font-black text-totc-navy text-sm">G Pay</span>
                      <span className="text-[11px]">სწრაფი გადახდა</span>
                    </button>
                  </div>
                </div>

                {/* Card Fields Form */}
                {paymentMethod === 'card' && (
                  <div className="space-y-3.5 bg-[#F4F4F6]/70 p-4 rounded-2xl border border-[#E2E8F0]/80">
                    <SavedCardSelector
                      currentUser={currentUser}
                      selectedCard={selectedSavedCard}
                      onSelectCard={setSelectedSavedCard}
                    />

                    {selectedSavedCard ? (
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center justify-between gap-2">
                        <span>
                          არჩეული ბარათი: <strong>{selectedSavedCard.brand} •••• {selectedSavedCard.last4}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedSavedCard(null)}
                          className="text-[11px] font-bold text-[#6D28D9] hover:underline cursor-pointer"
                        >
                          შეცვლა
                        </button>
                      </div>
                    ) : (
                      <>
                    {/* Fast Fill Demo Button */}
                    <div className="flex items-center justify-between pb-1 border-b border-[#E2E8F0]/60">
                      <span className="text-[11px] font-semibold text-totc-gray flex items-center gap-1">
                        <CreditCard className="w-3.5 h-3.5 text-totc-teal" />
                        ბარათის მონაცემები (Visa / Mastercard)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCardData({
                            cardholderName: currentUser?.fullName || 'Davit Glonti',
                            cardNumber: '4242 4242 4242 4242',
                            cardExpiry: '12/28',
                            cardCvc: '888',
                            postalCode: '0179'
                          });
                        }}
                        className="text-[11px] font-bold text-totc-teal hover:underline flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        ტესტ ბარათის შევსება
                      </button>
                    </div>

                    {/* Cardholder Name */}
                    <div>
                      <label className="block text-xs font-semibold text-totc-navy mb-1">
                        ბარათის მფლობელი
                      </label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-totc-gray" />
                        <input
                          type="text"
                          required
                          placeholder="მაგ: დავით ბერიძე"
                          value={cardData.cardholderName}
                          onChange={(e) => setCardData(prev => ({ ...prev, cardholderName: e.target.value }))}
                          className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-medium text-totc-navy placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-totc-teal/30 focus:border-totc-teal"
                        />
                      </div>
                    </div>

                    {/* Card Number */}
                    <div>
                      <label className="block text-xs font-semibold text-totc-navy mb-1">
                        ბარათის ნომერი
                      </label>
                      <div className="relative">
                        <CreditCard className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-totc-gray" />
                        <input
                          type="text"
                          required
                          maxLength={19}
                          placeholder="4242 •••• •••• 4242"
                          value={cardData.cardNumber}
                          onChange={handleCardNumberChange}
                          className="w-full pl-10 pr-16 py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-mono font-medium text-totc-navy placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-totc-teal/30 focus:border-totc-teal"
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] font-black text-totc-navy bg-gray-100 px-1.5 py-0.5 rounded">
                          VISA/MC
                        </div>
                      </div>
                    </div>

                    {/* Expiry & CVC & Postal Code */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-totc-navy mb-1">
                          ვადა (MM/YY)
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={5}
                          placeholder="12/28"
                          value={cardData.cardExpiry}
                          onChange={handleExpiryChange}
                          className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-mono font-medium text-totc-navy text-center placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-totc-teal/30 focus:border-totc-teal"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-totc-navy mb-1 flex items-center justify-between">
                          <span>CVC / CVV</span>
                          <Lock className="w-3 h-3 text-totc-gray" />
                        </label>
                        <input
                          type="password"
                          required
                          maxLength={4}
                          placeholder="•••"
                          value={cardData.cardCvc}
                          onChange={handleCvcChange}
                          className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-mono font-medium text-totc-navy text-center placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-totc-teal/30 focus:border-totc-teal"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-totc-navy mb-1">
                          საფოსტო კოდი
                        </label>
                        <input
                          type="text"
                          placeholder="0179"
                          value={cardData.postalCode}
                          onChange={(e) => setCardData(prev => ({ ...prev, postalCode: e.target.value }))}
                          className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-mono font-medium text-totc-navy text-center placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-totc-teal/30 focus:border-totc-teal"
                        />
                      </div>
                    </div>
                      </>
                    )}

                  </div>
                )}

                {paymentMethod !== 'card' && (
                  <div className="p-4 bg-[#F4F4F6] rounded-2xl border border-[#E2E8F0] text-center space-y-2">
                    <p className="text-xs text-totc-gray font-medium">
                      თქვენ გადამისამართდებით {paymentMethod === 'paypal' ? 'PayPal-ის' : 'Google Pay-ს'} დაცულ გვერდზე ავტორიზაციისა და გადახდის დასადასტურებლად.
                    </p>
                    <p className="text-[11px] text-emerald-600 font-semibold">
                      ✓ თანხის ჩამოჭრის შემდეგ Pro All-Access გააქტიურდება მყისიერად.
                    </p>
                  </div>
                )}

                {/* Trust Badges */}
                <div className="pt-1 flex items-center justify-between text-[11px] text-totc-gray border-t border-[#E2E8F0]">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>PCI-DSS Level 1 დაცული</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-totc-teal" />
                    <span>30-დღიანი თანხის დაბრუნების გარანტია</span>
                  </div>
                </div>

                {/* Buttons */}
                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedPlanModal(null)}
                    className="px-5 py-3 rounded-full text-xs font-semibold text-totc-gray hover:bg-gray-100 transition-colors"
                  >
                    გაუქმება
                  </button>
                  <button
                    type="submit"
                    disabled={isSubscribing}
                    className="flex-1 sm:flex-none px-8 py-3.5 rounded-full font-bold text-sm bg-totc-teal text-white hover:bg-totc-teal-dark shadow-lg shadow-totc-teal/25 flex items-center justify-center gap-2 transition-all disabled:opacity-70 cursor-pointer"
                  >
                    {isSubscribing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>გადახდა მუშავდება...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>
                          გადახდა ({getCheckoutAmountLabel(selectedPlanModal)}) და გააქტიურება
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-md bg-white rounded-[28px] p-8 shadow-2xl border border-[#E2E8F0] space-y-6">
            <div className="w-14 h-14 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-poppins font-bold text-xl text-totc-navy">
                გააუქმოთ Pro გამოწერა?
              </h3>
              <p className="text-xs text-totc-gray leading-relaxed">
                გაუქმების შემთხვევაში დაკარგავთ შეუზღუდავ წვდომას 42+ კურსზე, პირდაპირ ონლაინ ჩართვებზე და სერტიფიკატებზე.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setShowCancelModal(false)}
                className="flex-1 py-3 rounded-full text-xs font-bold bg-gray-100 text-totc-navy hover:bg-gray-200 transition-colors"
              >
                პაკეტის შენარჩუნება
              </button>
              <button
                onClick={handleCancelSubscription}
                disabled={isCancelling}
                className="flex-1 py-3 rounded-full text-xs font-bold bg-red-600 text-white hover:bg-red-700 shadow-sm transition-colors"
              >
                {isCancelling ? 'უქმდება...' : 'დიახ, გაუქმება'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}