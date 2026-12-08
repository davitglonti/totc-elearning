import React, { useState, useMemo, useEffect } from 'react';
import {
  Building2, Users, Plus, Search, Edit3, Shield, UserPlus,
  Trash2, Globe, Calendar, BookOpen, Sparkles, CheckCircle,
  AlertCircle, Clock, X, Check, Mail, Layers, Receipt, CreditCard, RefreshCw, Bot
} from 'lucide-react';
import { adminOrganizationsApi } from '../../services/api/organizationsApi';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseUtcDate(isoString) {
  if (!isoString) return null;
  if (typeof isoString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
    return new Date(`${isoString}T00:00:00.000Z`);
  }
  const normalized =
    typeof isoString === 'string' &&
    /^\d{4}-\d{2}-\d{2}T/.test(isoString) &&
    !/(Z|[+-]\d{2}:\d{2})$/i.test(isoString)
      ? `${isoString}Z`
      : isoString;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateInputValue(isoString) {
  const date = parseUtcDate(isoString);
  return date ? date.toISOString().slice(0, 10) : '';
}

function getDefaultDateRange() {
  const start = new Date();
  const end = new Date(start);
  end.setFullYear(end.getFullYear() + 1);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function toUtcStartIso(dateStr) {
  return new Date(`${dateStr}T00:00:00.000Z`).toISOString();
}

function toUtcEndIso(dateStr) {
  return new Date(`${dateStr}T23:59:59.999Z`).toISOString();
}

function formatDateKa(isoString) {
  const date = parseUtcDate(isoString);
  if (!date) return '—';
  return date.toLocaleDateString('ka-GE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatWatchDuration(seconds) {
  const sec = Number(seconds ?? 0);
  if (sec <= 0) return '0 წთ';
  if (sec >= 3600) {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    return mins > 0 ? `${hrs} სთ ${mins} წთ` : `${hrs} სთ`;
  }
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins > 0) return remSec > 0 ? `${mins} წთ ${remSec} წმ` : `${mins} წთ`;
  return `${sec} წმ`;
}

function getOrganizationStatus(org) {
  if (!org?.isActive) {
    return {
      key: 'Inactive',
      label: 'არააქტიური',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      dotClass: 'bg-slate-400',
    };
  }

  const endDate = parseUtcDate(org.subscriptionEndAt);
  if (endDate && endDate.getTime() <= Date.now()) {
    return {
      key: 'Expired',
      label: 'ვადაგასული',
      badgeClass: 'bg-rose-100 text-rose-700 border-rose-200',
      dotClass: 'bg-rose-500',
    };
  }

  return {
    key: 'Active',
    label: 'აქტიური',
    badgeClass: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  };
}

function getAdminStatusMeta(status) {
  if (status === 'Active') {
    return {
      label: 'აქტიური',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-500',
    };
  }
  if (status === 'PendingInvite') {
    return {
      label: 'მოწვეული',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      dotClass: 'bg-amber-500',
    };
  }
  if (status === 'Revoked') {
    return {
      label: 'გაუქმებული',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      dotClass: 'bg-rose-400',
    };
  }
  return {
    label: status || 'უცნობი',
    badgeClass: 'bg-[#F2F3FF] text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  };
}

function formatGel(amount) {
  const num = Number(amount || 0);
  return `${num.toLocaleString('ka-GE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ₾`;
}

function buildInitialFormState(org = null) {
  if (org) {
    const normalizedAccessType =
      org.accessType === 'SelectedCourses'
        ? 'SelectedCourses'
        : org.accessType === 'SelectedCategories'
        ? 'SelectedCategories'
        : 'AllCourses';
    return {
      name: org.name || '',
      seatLimit: String(org.seatLimit ?? 10),
      accessType: normalizedAccessType,
      billingModel: org.billingModel === 'ActiveSeatMetered' ? 'ActiveSeatMetered' : 'PrepaidSeats',
      pricePerSeatMonthly: org.pricePerSeatMonthly != null ? String(org.pricePerSeatMonthly) : '0',
      billingCycle: org.billingCycle === 'annual' ? 'annual' : 'monthly',
      subscriptionStartAt: toDateInputValue(org.subscriptionStartAt),
      subscriptionEndAt: toDateInputValue(org.subscriptionEndAt),
      isActive: Boolean(org.isActive),
      includesAiAccess: Boolean(org.includesAiAccess),
      allowedDomain: org.allowedDomain || '',
      courseIds: Array.isArray(org.courseIds) ? org.courseIds : [],
      categoryIds: Array.isArray(org.categoryIds) ? org.categoryIds : [],
      initialAdminEmail: '',
      initialAdminConsumesSeat: false,
    };
  }

  const { startDate, endDate } = getDefaultDateRange();
  return {
    name: '',
    seatLimit: '10',
    accessType: 'AllCourses',
    billingModel: 'ActiveSeatMetered',
    pricePerSeatMonthly: '50',
    billingCycle: 'monthly',
    subscriptionStartAt: startDate,
    subscriptionEndAt: endDate,
    isActive: true,
    includesAiAccess: false,
    allowedDomain: '',
    courseIds: [],
    categoryIds: [],
    initialAdminEmail: '',
    initialAdminConsumesSeat: false,
  };
}

function OrganizationFormModal({
  mode,
  organization,
  courses = [],
  categories = [],
  onClose,
  onSaved,
  setActionMessage,
}) {
  const isEdit = mode === 'edit';
  const [form, setForm] = useState(() => buildInitialFormState(isEdit ? organization : null));
  const [courseSearch, setCourseSearch] = useState('');
  const [courseCategoryFilter, setCourseCategoryFilter] = useState('ALL');
  const [categorySearch, setCategorySearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setForm(buildInitialFormState(isEdit ? organization : null));
    setCourseSearch('');
    setCourseCategoryFilter('ALL');
    setCategorySearch('');
    setError(null);
  }, [isEdit, organization]);

  const filteredCourses = useMemo(() => {
    const term = courseSearch.trim().toLowerCase();
    const selectedCat = courseCategoryFilter === 'ALL'
      ? null
      : categories.find(cat => String(cat.id) === String(courseCategoryFilter));
    return courses.filter(c => {
      const matchesCat =
        courseCategoryFilter === 'ALL' ||
        (c.categoryId && String(c.categoryId) === String(courseCategoryFilter)) ||
        (selectedCat?.name && c.categoryName && c.categoryName.toLowerCase() === selectedCat.name.toLowerCase());
      if (!matchesCat) return false;
      if (!term) return true;
      return (
        (c.title && c.title.toLowerCase().includes(term)) ||
        (c.categoryName && c.categoryName.toLowerCase().includes(term)) ||
        (c.instructorName && c.instructorName.toLowerCase().includes(term))
      );
    });
  }, [courses, categories, courseSearch, courseCategoryFilter]);

  const filteredCategories = useMemo(() => {
    const term = categorySearch.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter(cat =>
      (cat.name && cat.name.toLowerCase().includes(term)) ||
      (cat.slug && cat.slug.toLowerCase().includes(term))
    );
  }, [categories, categorySearch]);

  const toggleCategorySelection = (categoryId) => {
    setForm(prev => {
      const exists = prev.categoryIds.includes(categoryId);
      return {
        ...prev,
        categoryIds: exists
          ? prev.categoryIds.filter(id => id !== categoryId)
          : [...prev.categoryIds, categoryId],
      };
    });
    if (error) setError(null);
  };

  const selectAllFilteredCategories = () => {
    const ids = filteredCategories.map(c => c.id);
    setForm(prev => ({
      ...prev,
      categoryIds: Array.from(new Set([...prev.categoryIds, ...ids])),
    }));
  };

  const clearSelectedCategories = () => {
    setForm(prev => ({ ...prev, categoryIds: [] }));
  };

  const handleFieldChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (error) setError(null);
  };

  const toggleCourseSelection = (courseId) => {
    setForm(prev => {
      const exists = prev.courseIds.includes(courseId);
      const nextIds = exists
        ? prev.courseIds.filter(id => id !== courseId)
        : [...prev.courseIds, courseId];
      return { ...prev, courseIds: nextIds };
    });
    if (error) setError(null);
  };

  const selectAllFilteredCourses = () => {
    const filteredIds = filteredCourses.map(c => c.id);
    setForm(prev => ({
      ...prev,
      courseIds: Array.from(new Set([...prev.courseIds, ...filteredIds])),
    }));
  };

  const clearSelectedCourses = () => {
    setForm(prev => ({ ...prev, courseIds: [] }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setError('გთხოვთ მიუთითოთ ორგანიზაციის დასახელება.');
      return;
    }

    const parsedSeatLimit = Number(form.seatLimit);
    if (!Number.isInteger(parsedSeatLimit) || parsedSeatLimit <= 0) {
      setError('ადგილების ლიმიტი (Seat Limit) უნდა იყოს 0-ზე მეტი მთელი რიცხვი.');
      return;
    }

    if (!form.subscriptionStartAt || !form.subscriptionEndAt) {
      setError('გთხოვთ მიუთითოთ ლიცენზიის დაწყებისა და დასრულების თარიღები.');
      return;
    }

    if (form.subscriptionEndAt < form.subscriptionStartAt) {
      setError('ლიცენზიის დასრულების თარიღი არ შეიძლება იყოს დაწყების თარიღზე ადრე.');
      return;
    }

    if (form.accessType === 'SelectedCourses' && form.courseIds.length === 0) {
      setError('SelectedCourses რეჟიმში გთხოვთ აირჩიოთ მინიმუმ ერთი კურსი.');
      return;
    }

    if (form.accessType === 'SelectedCategories' && form.categoryIds.length === 0) {
      setError('SelectedCategories რეჟიმში გთხოვთ აირჩიოთ მინიმუმ ერთი მიმართულება (კატეგორია).');
      return;
    }

    const trimmedDomain = form.allowedDomain.trim();
    if (trimmedDomain && (/\s/.test(trimmedDomain) || !trimmedDomain.includes('.'))) {
      setError('ნებადართული დომენი უნდა ჰქონდეს სწორი ფორმატი, მაგ: @company.ge');
      return;
    }

    const trimmedAdminEmail = form.initialAdminEmail.trim();
    if (!isEdit && trimmedAdminEmail && !EMAIL_REGEX.test(trimmedAdminEmail)) {
      setError('გთხოვთ მიუთითოთ HR ადმინისტრატორის სწორი ელ-ფოსტის მისამართი.');
      return;
    }

    const parsedPricePerSeat = Math.max(0, Number(form.pricePerSeatMonthly) || 0);

    const basePayload = {
      name: trimmedName,
      seatLimit: parsedSeatLimit,
      accessType: form.accessType,
      billingModel: form.billingModel || 'PrepaidSeats',
      pricePerSeatMonthly: parsedPricePerSeat,
      billingCycle: form.billingCycle === 'annual' ? 'annual' : 'monthly',
      subscriptionStartAt: toUtcStartIso(form.subscriptionStartAt),
      subscriptionEndAt: toUtcEndIso(form.subscriptionEndAt),
      isActive: Boolean(form.isActive),
      includesAiAccess: Boolean(form.includesAiAccess),
      allowedDomain: trimmedDomain || null,
      courseIds: form.accessType === 'SelectedCourses' ? form.courseIds : [],
      categoryIds: form.accessType === 'SelectedCategories' ? form.categoryIds : [],
    };

    setSubmitting(true);
    try {
      if (isEdit) {
        await adminOrganizationsApi.update(organization.id, basePayload);
        if (setActionMessage) {
          setActionMessage({
            type: 'success',
            text: `✓ ორგანიზაცია „${trimmedName}“ წარმატებით განახლდა!`,
          });
        }
      } else {
        await adminOrganizationsApi.create({
          ...basePayload,
          initialAdminEmail: trimmedAdminEmail || null,
          initialAdminConsumesSeat: Boolean(form.initialAdminConsumesSeat),
        });
        if (setActionMessage) {
          setActionMessage({
            type: 'success',
            text: `✓ ახალი B2B ორგანიზაცია „${trimmedName}“ წარმატებით შეიქმნა!`,
          });
        }
      }

      if (onSaved) {
        await onSaved();
      }
      onClose();
    } catch (err) {
      setError(err.message || 'ორგანიზაციის შენახვა ვერ მოხერხდა.');
    } finally {
      setSubmitting(false);
    }
  };

  const seatLimitNumber = Number(form.seatLimit) || 0;
  const usedSeatsWarning = isEdit && organization && seatLimitNumber > 0 && seatLimitNumber < (organization.usedSeats || 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-[28px] max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-[#E2E8F0] max-h-[92vh] overflow-y-auto space-y-6 relative my-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] border border-[#E2E8F0] flex items-center justify-center text-totc-teal shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] uppercase tracking-wider mb-1">
                <Sparkles className="w-3 h-3" />
                {isEdit ? 'B2B ლიცენზიის რედაქტირება' : 'ახალი B2B კლიენტი'}
              </div>
              <h3 className="font-poppins font-black text-xl text-totc-navy">
                {isEdit ? `ორგანიზაციის განახლება: ${organization?.name}` : 'ახალი ორგანიზაციის შექმნა'}
              </h3>
              <p className="text-xs text-totc-gray">
                განსაზღვრეთ ლიცენზირებული ადგილები, კურსებზე წვდომა და ლიცენზიის ვადა.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2.5 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Name & Seat Limit */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-totc-navy mb-1.5">
                ორგანიზაციის დასახელება <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="მაგ: TBC Bank / Georgian Tech LLC"
                  value={form.name}
                  onChange={(e) => handleFieldChange('name', e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal focus:ring-2 focus:ring-totc-teal/10 font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-totc-navy mb-1.5">
                ადგილები (Seat Limit) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Users className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={form.seatLimit}
                  onChange={(e) => handleFieldChange('seatLimit', e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal focus:ring-2 focus:ring-totc-teal/10 font-bold"
                />
              </div>
              {isEdit && organization && (
                <p className={`text-[10px] mt-1 font-semibold ${usedSeatsWarning ? 'text-amber-600' : 'text-slate-400'}`}>
                  გამოყენებულია: {organization.usedSeats || 0} ადგილი
                </p>
              )}
            </div>
          </div>

          {/* Dates & Allowed Domain */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-totc-navy mb-1.5">
                დაწყების თარიღი <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  required
                  value={form.subscriptionStartAt}
                  onChange={(e) => handleFieldChange('subscriptionStartAt', e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-totc-navy mb-1.5">
                დასრულების თარიღი <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  required
                  value={form.subscriptionEndAt}
                  onChange={(e) => handleFieldChange('subscriptionEndAt', e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-totc-navy mb-1.5">
                ნებადართული დომენი <span className="text-totc-gray font-normal">(არასავალდებულო)</span>
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="@company.ge"
                  value={form.allowedDomain}
                  onChange={(e) => handleFieldChange('allowedDomain', e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-medium"
                />
              </div>
            </div>
          </div>

          {/* AI Pro License Toggle */}
          <div className="p-4 rounded-2xl border border-[#E2E8F0] bg-gradient-to-r from-[#FAF8FF] to-[#EEF2FF]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                form.includesAiAccess ? 'bg-[#4F46E5] text-white' : 'bg-slate-200 text-slate-500'
              }`}>
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-black text-totc-navy">
                  AI Pro მოდელზე წვდომა (B2B ლიცენზია)
                </p>
                <p className="text-[11px] text-totc-gray leading-relaxed mt-0.5">
                  ჩართვის შემთხვევაში კომპანიის ყველა აქტიურ წევრს ავტომატურად გაეხსნება AI ვიდეო-მენტორი, დავალებები, ქვიზები და Flashcards.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleFieldChange('includesAiAccess', !form.includesAiAccess)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all shrink-0 inline-flex items-center gap-1.5 cursor-pointer border ${
                form.includesAiAccess
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5] shadow-sm'
                  : 'bg-white text-slate-600 border-slate-300 hover:border-[#4F46E5]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{form.includesAiAccess ? 'AI Pro ჩართულია' : 'AI Pro გამორთულია'}</span>
            </button>
          </div>

          {/* Billing Model & Seat Pricing */}
          <div className="p-4 rounded-2xl bg-[#F2F3FF]/90 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-totc-teal" />
                <span>ბილინგის მოდელი და ტარიფი</span>
              </label>
              <span className="text-[11px] font-semibold text-totc-gray">
                {form.billingModel === 'ActiveSeatMetered'
                  ? 'იხდის მხოლოდ აქტიური სტუდენტების მიხედვით (გაუქმებული წევრები არ იბილება)'
                  : 'იხდის არჩეული ადგილების სრული ლიმიტით (SeatLimit)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleFieldChange('billingModel', 'ActiveSeatMetered')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  form.billingModel === 'ActiveSeatMetered'
                    ? 'border-totc-teal bg-[#EEF2FF]/70 ring-2 ring-totc-teal/20'
                    : 'border-[#E2E8F0] bg-white hover:border-gray-300'
                }`}
              >
                <div className="text-xs font-black text-totc-navy">
                  აქტიური ადგილებით (ActiveSeatMetered)
                </div>
                <p className="text-[11px] text-totc-gray mt-0.5">
                  მაგ. 15 წევრიდან 3-ის გაუქმებისას ინვოისი დგება მხოლოდ 12 აქტიურზე.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleFieldChange('billingModel', 'PrepaidSeats')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  form.billingModel === 'PrepaidSeats'
                    ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20'
                    : 'border-[#E2E8F0] bg-white hover:border-gray-300'
                }`}
              >
                <div className="text-xs font-black text-totc-navy">
                  ფიქსირებული ლიმიტით (PrepaidSeats)
                </div>
                <p className="text-[11px] text-totc-gray mt-0.5">
                  კომპანია იხდის სრული Seat Limit პაკეტის ღირებულებას.
                </p>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-totc-navy mb-1">
                  ფასი 1 ადგილზე / თვეში (₾)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.pricePerSeatMonthly}
                  onChange={(e) => handleFieldChange('pricePerSeatMonthly', e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-totc-navy mb-1">
                  ბილინგის ციკლი
                </label>
                <select
                  value={form.billingCycle}
                  onChange={(e) => handleFieldChange('billingCycle', e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-bold"
                >
                  <option value="monthly">ყოველთვიური (monthly)</option>
                  <option value="annual">წლიური (annual • 12 თვე)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Access Type Selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-totc-navy">
              კურსებზე წვდომის ტიპი (Access Type) <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => handleFieldChange('accessType', 'AllCourses')}
                className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                  form.accessType === 'AllCourses'
                    ? 'border-totc-teal bg-[#EEF2FF]/60 ring-2 ring-totc-teal/20'
                    : 'border-[#E2E8F0] hover:border-gray-300 bg-white'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  form.accessType === 'AllCourses' ? 'bg-totc-teal text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-totc-navy">ყველა კურსი</div>
                  <p className="text-[11px] text-totc-gray mt-0.5">
                    სრული წვდომა ყველა გამოქვეყნებულ კურსზე.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleFieldChange('accessType', 'SelectedCategories')}
                className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                  form.accessType === 'SelectedCategories'
                    ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/20'
                    : 'border-[#E2E8F0] hover:border-gray-300 bg-white'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  form.accessType === 'SelectedCategories' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-totc-navy">მიმართულებები</div>
                  <p className="text-[11px] text-totc-gray mt-0.5">
                    არჩეული კატეგორიების ყველა კურსი (ახლების ჩათვლით).
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleFieldChange('accessType', 'SelectedCourses')}
                className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                  form.accessType === 'SelectedCourses'
                    ? 'border-totc-teal bg-[#EEF2FF]/60 ring-2 ring-totc-teal/20'
                    : 'border-[#E2E8F0] hover:border-gray-300 bg-white'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  form.accessType === 'SelectedCourses' ? 'bg-totc-teal text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-totc-navy">არჩეული კურსები</div>
                  <p className="text-[11px] text-totc-gray mt-0.5">
                    წვდომა მხოლოდ მონიშნულ კონკრეტულ კურსებზე.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Searchable Multi-Select Categories (Directions) List */}
          {form.accessType === 'SelectedCategories' && (
            <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-totc-navy flex items-center gap-2">
                  <span>აირჩიეთ მიმართულებები (კატეგორიები)</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black">
                    არჩეულია: {form.categoryIds.length}
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllFilteredCategories}
                    className="text-[11px] font-bold text-indigo-600 hover:underline"
                  >
                    ყველას მონიშვნა
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={clearSelectedCategories}
                    className="text-[11px] font-bold text-slate-500 hover:text-rose-600"
                  >
                    გასუფთავება
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="მოძებნეთ მიმართულება (მაგ: Development, Design, Photography)..."
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs text-totc-navy focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
                {filteredCategories.length === 0 ? (
                  <p className="col-span-2 text-center py-6 text-xs text-slate-400">
                    {categories.length === 0 ? 'კატეგორიები ვერ მოიძებნა.' : 'ძიების შედეგად მიმართულება ვერ მოიძებნა.'}
                  </p>
                ) : (
                  filteredCategories.map(cat => {
                    const isChecked = form.categoryIds.includes(cat.id);
                    const catCoursesCount = courses.filter(c =>
                      (c.categoryId && String(c.categoryId) === String(cat.id)) ||
                      (c.categoryName && cat.name && c.categoryName.toLowerCase() === cat.name.toLowerCase())
                    ).length;
                    return (
                      <label
                        key={cat.id}
                        className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-indigo-100/70 border-indigo-400'
                            : 'bg-white border-[#E2E8F0] hover:bg-[#F2F3FF]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCategorySelection(cat.id)}
                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-totc-navy truncate">{cat.name}</p>
                            <p className="text-[10px] text-totc-gray truncate">{catCoursesCount} კურსი</p>
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Searchable Multi-Select Courses List */}
          {form.accessType === 'SelectedCourses' && (
            <div className="p-4 rounded-2xl bg-[#F2F3FF] border border-slate-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-totc-navy flex items-center gap-2">
                  <span>აირჩიეთ კურსები</span>
                  <span className="px-2 py-0.5 rounded-full bg-totc-teal text-white text-[10px] font-black">
                    არჩეულია: {form.courseIds.length}
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllFilteredCourses}
                    className="text-[11px] font-bold text-totc-teal hover:underline"
                  >
                    ყველას მონიშვნა
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={clearSelectedCourses}
                    className="text-[11px] font-bold text-slate-500 hover:text-rose-600"
                  >
                    გასუფთავება
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="მოძებნეთ კურსი სახელით, კატეგორიით ან ინსტრუქტორით..."
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal"
                />
              </div>

              {categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCourseCategoryFilter('ALL')}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                      courseCategoryFilter === 'ALL'
                        ? 'bg-totc-navy text-white border-totc-navy'
                        : 'bg-white text-totc-gray border-[#E2E8F0] hover:border-gray-300'
                    }`}
                  >
                    ყველა მიმართულება
                  </button>
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCourseCategoryFilter(cat.id)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                        String(courseCategoryFilter) === String(cat.id)
                          ? 'bg-totc-teal text-white border-totc-teal'
                          : 'bg-white text-totc-gray border-[#E2E8F0] hover:border-gray-300'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {filteredCourses.length === 0 ? (
                  <p className="text-center py-6 text-xs text-slate-400">
                    {courses.length === 0 ? 'კურსების სია ცარიელია.' : 'ძიების შედეგად კურსები ვერ მოიძებნა.'}
                  </p>
                ) : (
                  filteredCourses.map(course => {
                    const isChecked = form.courseIds.includes(course.id);
                    return (
                      <label
                        key={course.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[#EEF2FF]/70 border-totc-teal/50'
                            : 'bg-white border-[#E2E8F0] hover:bg-[#F2F3FF]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCourseSelection(course.id)}
                            className="w-4 h-4 rounded text-totc-teal focus:ring-totc-teal border-gray-300 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-totc-navy truncate">{course.title}</p>
                            <p className="text-[10px] text-totc-gray truncate">
                              {course.categoryName || 'კატეგორიის გარეშე'} • {course.instructorName || 'ინსტრუქტორი'}
                            </p>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          course.isPublished && course.approvalStatus === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}>
                          {course.isPublished && course.approvalStatus === 'Approved' ? 'აქტიური' : 'მონახაზი'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Initial HR OrgAdmin (Create Mode Only) */}
          {!isEdit && (
            <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-totc-navy">
                <Shield className="w-4 h-4 text-indigo-600" />
                <span>პირველადი HR ადმინისტრატორი (OrgAdmin)</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-totc-navy mb-1.5">
                  HR წარმომადგენლის ელ-ფოსტა
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    placeholder="hr@company.ge"
                    value={form.initialAdminEmail}
                    onChange={(e) => handleFieldChange('initialAdminEmail', e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-medium"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.initialAdminConsumesSeat}
                  onChange={(e) => handleFieldChange('initialAdminConsumesSeat', e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-totc-teal focus:ring-totc-teal border-gray-300"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-bold text-totc-navy">ConsumesSeat — დაიკავოს 1 ლიცენზირებული ადგილი</span>
                  <span className="block text-[11px] text-slate-500">
                    ნაგულისხმევად გამორთულია (HR მართავს თანამშრომლებს ადგილის დაკავების გარეშე). ჩართეთ, თუ HR-ს თავადაც სჭირდება კურსებზე წვდომა.
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* IsActive Toggle */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]">
            <div>
              <p className="text-xs font-bold text-totc-navy">ორგანიზაციის სტატუსი (IsActive)</p>
              <p className="text-[11px] text-totc-gray">
                გამორთული ორგანიზაციის თანამშრომლებს დროებით ეზღუდებათ B2B კურსებზე წვდომა.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.isActive}
              onClick={() => handleFieldChange('isActive', !form.isActive)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                form.isActive ? 'bg-totc-teal' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                  form.isActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 rounded-full text-xs font-bold text-totc-gray hover:text-totc-navy hover:bg-gray-100 transition-colors"
            >
              გაუქმება
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-full text-xs font-bold bg-totc-teal hover:bg-[#3525CD] text-white shadow-md hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>ინახება...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{isEdit ? 'ცვლილებების შენახვა' : 'ორგანიზაციის შექმნა'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ManageOrgAdminsModal({ organization, onClose, onRefresh, setActionMessage }) {
  const [email, setEmail] = useState('');
  const [consumesSeat, setConsumesSeat] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removingEmail, setRemovingEmail] = useState(null);
  const [error, setError] = useState(null);
  const [successNote, setSuccessNote] = useState(null);

  if (!organization) return null;

  const admins = Array.isArray(organization.admins) ? organization.admins : [];
  const activeOrPendingAdmins = admins.filter(a => a.status !== 'Revoked');
  const seatsFull = (organization.usedSeats || 0) >= (organization.seatLimit || 0);

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessNote(null);

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('გთხოვთ მიუთითოთ სწორი ელ-ფოსტის მისამართი.');
      return;
    }

    setAdding(true);
    try {
      await adminOrganizationsApi.manageAdmin(organization.id, {
        action: 'Add',
        email: trimmedEmail,
        consumesSeat: Boolean(consumesSeat),
      });

      const msg = `✓ HR ადმინისტრატორი (${trimmedEmail}) დაემატა ორგანიზაციას „${organization.name}“.`;
      setSuccessNote(msg);
      setEmail('');
      setConsumesSeat(false);
      if (setActionMessage) {
        setActionMessage({ type: 'success', text: msg });
      }
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      setError(err.message || 'HR ადმინისტრატორის დამატება ვერ მოხერხდა.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveAdmin = async (admin) => {
    if (!window.confirm(`დარწმუნებული ხართ, რომ გსურთ HR ადმინისტრატორის „${admin.email}“ ამოშლა ორგანიზაციიდან „${organization.name}“?`)) {
      return;
    }

    setError(null);
    setSuccessNote(null);
    setRemovingEmail(admin.email);
    try {
      await adminOrganizationsApi.manageAdmin(organization.id, {
        action: 'Remove',
        email: admin.email,
        consumesSeat: Boolean(admin.consumesSeat),
      });

      const msg = `✓ HR ადმინისტრატორი (${admin.email}) ამოიშალა ორგანიზაციიდან.`;
      setSuccessNote(msg);
      if (setActionMessage) {
        setActionMessage({ type: 'success', text: msg });
      }
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      setError(err.message || 'HR ადმინისტრატორის ამოშლა ვერ მოხერხდა.');
    } finally {
      setRemovingEmail(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-[28px] max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-[#E2E8F0] max-h-[92vh] overflow-y-auto space-y-6 relative my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-indigo-600 mb-0.5">
                HR ადმინისტრატორების მართვა
              </div>
              <h3 className="font-poppins font-black text-lg sm:text-xl text-totc-navy">
                {organization.name}
              </h3>
              <p className="text-xs text-totc-gray">
                გამოყენებული ადგილები: <span className="font-bold text-totc-navy">{organization.usedSeats || 0} / {organization.seatLimit || 0}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2.5 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}
        {successNote && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2.5 text-xs font-semibold">
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successNote}</span>
          </div>
        )}

        {/* Add HR OrgAdmin Form */}
        <form onSubmit={handleAddAdmin} className="p-4 rounded-2xl bg-[#F2F3FF] border border-slate-200/80 space-y-3">
          <h4 className="text-xs font-black text-totc-navy flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-totc-teal" />
            <span>ახალი HR OrgAdmin-ის დამატება</span>
          </h4>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Mail className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                placeholder="hr@company.ge"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-medium"
              />
            </div>
            <button
              type="submit"
              disabled={adding}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-totc-teal hover:bg-[#3525CD] text-white transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              {adding ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>ემატება...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>დამატება</span>
                </>
              )}
            </button>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={consumesSeat}
              onChange={(e) => setConsumesSeat(e.target.checked)}
              className="w-4 h-4 rounded text-totc-teal focus:ring-totc-teal border-gray-300"
            />
            <span className="text-xs font-semibold text-slate-700">
              დაიკავოს ადგილი (ConsumesSeat — კურსებზე წვდომით)
            </span>
          </label>

          {consumesSeat && seatsFull && (
            <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
              ორგანიზაციის ყველა ლიცენზირებული ადგილი ({organization.usedSeats}/{organization.seatLimit}) დაკავებულია.
            </p>
          )}
        </form>

        {/* Existing HR Admins List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-totc-navy">
              მიმდინარე HR ადმინისტრატორები ({activeOrPendingAdmins.length})
            </h4>
            {admins.length > activeOrPendingAdmins.length && (
              <span className="text-[11px] text-slate-400">
                +{admins.length - activeOrPendingAdmins.length} გაუქმებული
              </span>
            )}
          </div>

          {admins.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-[#E2E8F0] text-center text-xs text-totc-gray">
              ამ ორგანიზაციას ჯერ არ ჰყავს დანიშნული HR ადმინისტრატორი.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {admins.map((admin, idx) => {
                const statusMeta = getAdminStatusMeta(admin.status);
                const isRemoving = removingEmail === admin.email;
                const isRevoked = admin.status === 'Revoked';

                return (
                  <div
                    key={admin.memberId || `${admin.email}-${idx}`}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                      isRevoked ? 'bg-[#F2F3FF]/70 border-[#E2E8F0] opacity-75' : 'bg-white border-[#E2E8F0]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-totc-navy truncate">
                          {admin.fullName || admin.email}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${statusMeta.badgeClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {statusMeta.label}
                        </span>
                        {admin.consumesSeat ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            იკავებს ადგილს
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">
                            ადგილის გარეშე
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-totc-gray truncate">{admin.email}</p>
                    </div>

                    {!isRevoked && (
                      <button
                        type="button"
                        disabled={isRemoving}
                        onClick={() => handleRemoveAdmin(admin)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                        title="HR ადმინისტრატორის ამოშლა"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isRemoving ? 'იშლება...' : 'ამოშლა'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full text-xs font-bold bg-slate-100 hover:bg-slate-200 text-totc-navy transition-colors"
          >
            დახურვა
          </button>
        </div>
      </div>
    </div>
  );
}

function getInvoiceStatusBadge(status) {
  if (status === 'Paid') {
    return {
      label: 'გადახდილია',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (status === 'Voided') {
    return {
      label: 'გაუქმებული (ჩანაცვლდა)',
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    };
  }
  return {
    label: 'გადაუხდელი (Pending)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  };
}

function OrganizationInvoicesModal({
  organization,
  onClose,
  onRefresh,
  setActionMessage,
}) {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [payingId, setPayingId] = useState(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);

  const loadInvoices = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminOrganizationsApi.getInvoices(organization.id);
      setInvoices(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.message || 'ინვოისების ჩატვირთვა ვერ მოხერხდა.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoices();
  }, [organization.id]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const created = await adminOrganizationsApi.generateInvoice(organization.id, {
        notes: notes.trim() || null,
      });
      setNotes('');
      setActionMessage?.({
        type: 'success',
        text: `✓ ინვოისი ${created.invoiceNumber} დაგენერირდა (${created.billableSeatsCount} ადგილი • ${formatGel(created.totalAmount)}).`,
      });
      await loadInvoices();
      await onRefresh?.();
    } catch (err) {
      setError(err?.message || 'ინვოისის გენერირება ვერ მოხერხდა.');
    } finally {
      setGenerating(false);
    }
  };

  const handleMarkPaid = async (inv) => {
    setPayingId(inv.id);
    setError(null);
    try {
      await adminOrganizationsApi.markInvoicePaid(inv.id, {
        paymentReference: `ADMIN-${inv.invoiceNumber}`,
      });
      setActionMessage?.({
        type: 'success',
        text: `✓ ინვოისი ${inv.invoiceNumber} მონიშნულია გადახდილად და ორგანიზაციის ვადა გაგრძელდა.`,
      });
      await loadInvoices();
      await onRefresh?.();
    } catch (err) {
      setError(err?.message || 'ინვოისის გადახდის დაფიქსირება ვერ მოხერხდა.');
    } finally {
      setPayingId(null);
    }
  };

  const isMetered = organization.billingModel === 'ActiveSeatMetered';
  const billableSeats = organization.billableSeatsCount ?? (isMetered ? (organization.activeSeats ?? 0) : (organization.seatLimit ?? 0));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-totc-teal">
              B2B ბილინგი & ინვოისები
            </span>
            <h3 className="font-poppins font-black text-lg text-totc-navy">
              {organization.name}
            </h3>
            <p className="text-xs text-totc-gray">
              მოდელი:{' '}
              <strong className="text-totc-navy">
                {isMetered ? 'ActiveSeatMetered (მხოლოდ აქტიური სტუდენტები)' : 'PrepaidSeats (ლიმიტით)'}
              </strong>{' '}
              • ტარიფი: <strong className="text-totc-navy">{formatGel(organization.pricePerSeatMonthly)} / ადგილი</strong>{' '}
              • გადასახდელი ადგილები: <strong className="text-totc-teal">{billableSeats}</strong>{' '}
              • შემდეგი შეფასება: <strong className="text-totc-navy">{formatGel(organization.estimatedNextInvoiceAmount)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-totc-navy shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Generate New Invoice Box */}
        <div className="p-4 rounded-2xl bg-[#F2F3FF] border border-slate-200 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="შენიშვნა ინვოისზე (არასავალდებულო, მაგ. მაისის ციკლი)"
            className="flex-1 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal"
          />
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="px-4 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {generating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Receipt className="w-3.5 h-3.5" />}
            <span>ინვოისის გენერირება ({billableSeats} ადგილი)</span>
          </button>
        </div>

        {/* Invoices List */}
        {loading ? (
          <div className="py-10 text-center text-xs text-totc-gray">ინვოისები იტვირთება...</div>
        ) : invoices.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-[#E2E8F0] rounded-2xl">
            <Receipt className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-totc-navy">ინვოისები ჯერ არ შექმნილა</p>
            <p className="text-xs text-totc-gray">დააჭირეთ „ინვოისის გენერირებას“ მიმდინარე აქტიური ადგილების ფიქსაციისთვის.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {invoices.map((inv) => {
              const statusMeta = getInvoiceStatusBadge(inv.status);
              return (
                <div
                  key={inv.id}
                  className="p-4 rounded-2xl border border-[#E2E8F0] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-poppins font-black text-sm text-totc-navy">
                        {inv.invoiceNumber}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}>
                        {statusMeta.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {inv.billingModel === 'ActiveSeatMetered' ? 'Active-Seat Metered' : 'Prepaid Seats'}
                      </span>
                    </div>
                    <p className="text-xs text-totc-gray">
                      პერიოდი: {formatDateKa(inv.billingPeriodStart)} — {formatDateKa(inv.billingPeriodEnd)} •{' '}
                      <strong className="text-totc-navy">{inv.billableSeatsCount} გადასახდელი ადგილი</strong>{' '}
                      (აქტიური: {inv.activeSeatsSnapshot}, მოწვეული: {inv.pendingSeatsSnapshot}, გაუქმებული: {inv.revokedSeatsSnapshot})
                    </p>
                    {inv.paymentReference && (
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        გადახდის კოდი: {inv.paymentReference} {inv.paidAt ? `• ${formatDateKa(inv.paidAt)}` : ''}
                      </p>
                    )}
                    {inv.notes && (
                      <p className="text-[11px] text-slate-500">შენიშვნა: {inv.notes}</p>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="text-right">
                      <div className="font-poppins font-black text-base text-totc-navy">
                        {formatGel(inv.totalAmount)}
                      </div>
                      <div className="text-[10px] text-totc-gray">
                        {formatGel(inv.unitPricePerSeat)} × {inv.billableSeatsCount}
                      </div>
                    </div>

                    {inv.status === 'Pending' && (
                      <button
                        type="button"
                        disabled={payingId === inv.id}
                        onClick={() => handleMarkPaid(inv)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{payingId === inv.id ? 'მუშავდება...' : 'გადახდილად მონიშვნა'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full text-xs font-bold bg-slate-100 hover:bg-slate-200 text-totc-navy transition-colors cursor-pointer"
          >
            დახურვა
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminOrganizationsTab({
  organizations = [],
  courses = [],
  categories = [],
  onRefresh,
  setActionMessage,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [formModal, setFormModal] = useState({ isOpen: false, mode: 'create', org: null });
  const [manageAdminsOrgId, setManageAdminsOrgId] = useState(null);
  const [invoicesOrgId, setInvoicesOrgId] = useState(null);
  const [togglingAiOrgId, setTogglingAiOrgId] = useState(null);

  const handleToggleOrganizationAiAccess = async (org) => {
    if (!org?.id || togglingAiOrgId) return;
    const nextValue = !org.includesAiAccess;
    setTogglingAiOrgId(org.id);
    try {
      await adminOrganizationsApi.setAiAccess(org.id, nextValue);
      if (setActionMessage) {
        setActionMessage({
          type: 'success',
          text: nextValue
            ? `✓ „${org.name}“-ს გაეხსნა AI Pro მოდელზე წვდომა!`
            : `✓ „${org.name}“-ს შეუჩერდა AI Pro მოდელზე წვდომა.`,
        });
      }
      if (onRefresh) await onRefresh();
    } catch (err) {
      if (setActionMessage) {
        setActionMessage({
          type: 'error',
          text: err?.message || 'AI Pro წვდომის შეცვლა ვერ მოხერხდა.',
        });
      }
    } finally {
      setTogglingAiOrgId(null);
    }
  };

  const courseTitleMap = useMemo(() => {
    const map = new Map();
    courses.forEach(c => {
      if (c?.id) map.set(c.id, c.title || c.id);
    });
    return map;
  }, [courses]);

  const categoryNameMap = useMemo(() => {
    const map = new Map();
    categories.forEach(cat => {
      if (cat?.id) map.set(cat.id, cat.name || cat.id);
    });
    return map;
  }, [categories]);

  const metrics = useMemo(() => {
    let activeCount = 0;
    let expiredCount = 0;
    let inactiveCount = 0;
    let totalSeatLimit = 0;
    let totalUsedSeats = 0;
    let totalActiveSeats = 0;
    let totalPendingInvites = 0;
    let totalAdmins = 0;

    organizations.forEach(org => {
      const status = getOrganizationStatus(org).key;
      if (status === 'Active') activeCount += 1;
      else if (status === 'Expired') expiredCount += 1;
      else inactiveCount += 1;

      totalSeatLimit += org.seatLimit || 0;
      totalUsedSeats += org.usedSeats || 0;
      totalActiveSeats += org.activeSeats || 0;
      totalPendingInvites += org.pendingInvites || 0;
      totalAdmins += (org.admins || []).filter(a => a.status !== 'Revoked').length;
    });

    return {
      totalCount: organizations.length,
      activeCount,
      expiredCount,
      inactiveCount,
      totalSeatLimit,
      totalUsedSeats,
      totalActiveSeats,
      totalPendingInvites,
      totalAdmins,
    };
  }, [organizations]);

  const filteredOrganizations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return organizations.filter(org => {
      const status = getOrganizationStatus(org).key;
      const matchesStatus = statusFilter === 'ALL' || status === statusFilter;
      if (!matchesStatus) return false;

      if (!term) return true;
      const adminMatch = (org.admins || []).some(
        a =>
          (a.email && a.email.toLowerCase().includes(term)) ||
          (a.fullName && a.fullName.toLowerCase().includes(term))
      );

      return (
        (org.name && org.name.toLowerCase().includes(term)) ||
        (org.allowedDomain && org.allowedDomain.toLowerCase().includes(term)) ||
        adminMatch
      );
    });
  }, [organizations, searchTerm, statusFilter]);

  const manageAdminsOrg = useMemo(
    () => organizations.find(o => o.id === manageAdminsOrgId) || null,
    [organizations, manageAdminsOrgId]
  );

  const invoicesOrg = useMemo(
    () => organizations.find(o => o.id === invoicesOrgId) || null,
    [organizations, invoicesOrgId]
  );

  return (
    <div className="space-y-6">
      {/* Top Telemetry KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#E2E8F0] shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEF2FF] flex items-center justify-center text-totc-teal shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">სულ ორგანიზაცია</p>
            <h3 className="font-poppins font-black text-2xl text-totc-navy">{metrics.totalCount}</h3>
            <p className="text-[10px] text-emerald-600 font-bold">{metrics.activeCount} აქტიური ლიცენზია</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E2E8F0] shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">ლიცენზირებული ადგილები</p>
            <h3 className="font-poppins font-black text-2xl text-totc-navy">
              {metrics.totalUsedSeats} <span className="text-sm font-bold text-slate-400">/ {metrics.totalSeatLimit}</span>
            </h3>
            <p className="text-[10px] text-totc-gray font-medium">
              {metrics.totalActiveSeats} აქტიური • {metrics.totalPendingInvites} მოწვეული
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E2E8F0] shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">HR ადმინისტრატორები</p>
            <h3 className="font-poppins font-black text-2xl text-indigo-700">{metrics.totalAdmins}</h3>
            <p className="text-[10px] text-totc-gray font-medium">კომპანიის პანელზე წვდომით</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E2E8F0] shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">შეჩერებული / ვადაგასული</p>
            <h3 className="font-poppins font-black text-2xl text-amber-600">
              {metrics.expiredCount + metrics.inactiveCount}
            </h3>
            <p className="text-[10px] text-totc-gray font-medium">
              {metrics.expiredCount} ვადაგასული • {metrics.inactiveCount} არააქტიური
            </p>
          </div>
        </div>
      </div>

      {/* Toolbar: Search, Filter Tabs & Create Button */}
      <div className="bg-white rounded-2xl p-4 border border-[#E2E8F0] shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ძებნა ორგანიზაციის სახელით, დომენით ან HR ადმინის ელ-ფოსტით..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-medium text-totc-navy focus:outline-none focus:border-totc-teal transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'ALL', label: `ყველა (${metrics.totalCount})`, activeClass: 'bg-totc-navy text-white' },
                { id: 'Active', label: `აქტიური (${metrics.activeCount})`, activeClass: 'bg-emerald-600 text-white' },
                { id: 'Expired', label: `ვადაგასული (${metrics.expiredCount})`, activeClass: 'bg-rose-600 text-white' },
                { id: 'Inactive', label: `არააქტიური (${metrics.inactiveCount})`, activeClass: 'bg-slate-700 text-white' },
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? `${tab.activeClass} shadow-sm`
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setFormModal({ isOpen: true, mode: 'create', org: null })}
              className="px-4 py-2.5 rounded-full font-bold text-xs bg-totc-teal text-white hover:bg-[#3525CD] transition-all shadow-sm hover:shadow flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ახალი ორგანიზაცია</span>
            </button>
          </div>
        </div>
      </div>

      {/* Organizations List */}
      {filteredOrganizations.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-[#E2E8F0] space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Building2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h4 className="font-poppins font-bold text-lg text-totc-navy">
              ორგანიზაციები ვერ მოიძებნა
            </h4>
            <p className="text-xs text-totc-gray max-w-md mx-auto">
              {searchTerm || statusFilter !== 'ALL'
                ? 'არჩეული ფილტრის ან ძებნის პარამეტრებით ორგანიზაციები არ იძებნება.'
                : 'ჯერ არც ერთი B2B ორგანიზაცია არ არის დამატებული. შექმენით პირველი კორპორატიული ლიცენზია.'}
            </p>
          </div>
          {searchTerm || statusFilter !== 'ALL' ? (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('ALL');
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-totc-teal text-white hover:bg-totc-teal-dark transition-colors inline-block"
            >
              ფილტრების გასუფთავება
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFormModal({ isOpen: true, mode: 'create', org: null })}
              className="px-5 py-2.5 rounded-full text-xs font-bold bg-totc-teal text-white hover:bg-[#3525CD] transition-colors inline-flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>პირველი ორგანიზაციის შექმნა</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrganizations.map(org => {
            const statusMeta = getOrganizationStatus(org);
            const seatLimit = Math.max(0, org.seatLimit || 0);
            const usedSeats = Math.max(0, org.usedSeats || 0);
            const activeSeats = Math.max(0, org.activeSeats || 0);
            const pendingInvites = Math.max(0, org.pendingInvites || 0);
            const availableSeats = Math.max(0, seatLimit - usedSeats);
            const usagePct = seatLimit > 0 ? Math.min(100, Math.round((usedSeats / seatLimit) * 100)) : 0;
            const activePct = seatLimit > 0 ? Math.min(100, (activeSeats / seatLimit) * 100) : 0;
            const pendingPct = seatLimit > 0 ? Math.min(100 - activePct, (pendingInvites / seatLimit) * 100) : 0;
            const admins = Array.isArray(org.admins) ? org.admins : [];
            const selectedCourseIds = Array.isArray(org.courseIds) ? org.courseIds : [];
            const selectedCategoryIds = Array.isArray(org.categoryIds) ? org.categoryIds : [];

            return (
              <div
                key={org.id}
                className="bg-white rounded-[26px] p-6 border border-[#E2E8F0] shadow-sm hover:shadow-md transition-all space-y-5"
              >
                {/* Header Row */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-totc-navy text-totc-teal flex items-center justify-center shrink-0">
                      <Building2 className="w-6 h-6" />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-poppins font-black text-lg text-totc-navy truncate">
                          {org.name}
                        </h3>

                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border inline-flex items-center gap-1.5 ${statusMeta.badgeClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {statusMeta.label}
                        </span>

                        {org.accessType === 'SelectedCategories' ? (
                      selectedCategoryIds.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedCategoryIds.slice(0, 4).map(catId => (
                            <span
                              key={catId}
                              className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800 truncate max-w-[170px]"
                              title={categoryNameMap.get(catId) || catId}
                            >
                              {categoryNameMap.get(catId) || 'მიმართულება'}
                            </span>
                          ))}
                          {selectedCategoryIds.length > 4 && (
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                              +{selectedCategoryIds.length - 4} სხვა
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">მიმართულებები არჩეული არ არის</p>
                      )
                    ) : org.accessType === 'SelectedCourses' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EEF2FF] text-totc-teal border border-[#C7C4D8]/60 inline-flex items-center gap-1">
                            <BookOpen className="w-3 h-3" />
                            <span>არჩეული კურსები ({selectedCourseIds.length})</span>
                          </span>
                        ) : org.accessType === 'SelectedCategories' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                            <Layers className="w-3 h-3" />
                            <span>მიმართულებები ({selectedCategoryIds.length})</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            <span>ყველა კურსი (AllCourses)</span>
                          </span>
                        )}

                        {org.includesAiAccess ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-indigo-50 text-[#3525CD] border border-indigo-200 inline-flex items-center gap-1">
                            <Bot className="w-3 h-3" />
                            <span>AI Pro ჩართულია</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200 inline-flex items-center gap-1">
                            <Bot className="w-3 h-3" />
                            <span>AI Pro გამორთულია</span>
                          </span>
                        )}

                        {org.allowedDomain ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 inline-flex items-center gap-1">
                            <Globe className="w-3 h-3 text-totc-teal" />
                            <span>{org.allowedDomain}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">
                            დომენის შეზღუდვის გარეშე
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-totc-gray">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            მოქმედების ვადა:{' '}
                            <strong className="text-totc-navy">
                              {formatDateKa(org.subscriptionStartAt)} — {formatDateKa(org.subscriptionEndAt)}
                            </strong>
                          </span>
                        </span>
                        {org.createdAt && (
                          <span className="text-slate-400">
                            შექმნილია: {formatDateKa(org.createdAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleOrganizationAiAccess(org)}
                      disabled={togglingAiOrgId === org.id}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                        org.includesAiAccess
                          ? 'bg-[#4F46E5] text-white border-[#4F46E5] hover:bg-[#3525CD]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#4F46E5] hover:text-[#3525CD]'
                      }`}
                      title={org.includesAiAccess ? 'დააჭირეთ AI Pro წვდომის გამოსართავად' : 'დააჭირეთ AI Pro წვდომის გასახსნელად'}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>
                        {togglingAiOrgId === org.id
                          ? 'ინახება...'
                          : org.includesAiAccess
                          ? 'AI Pro: ჩართულია'
                          : 'AI Pro ჩართვა'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setInvoicesOrgId(org.id)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>
                        ინვოისები ({org.billingModel === 'ActiveSeatMetered' ? `${org.billableSeatsCount ?? activeSeats} აქტ.` : 'Prepaid'})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setManageAdminsOrgId(org.id)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>HR ადმინების მართვა ({admins.filter(a => a.status !== 'Revoked').length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormModal({ isOpen: true, mode: 'edit', org })}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-totc-navy hover:bg-totc-teal hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>რედაქტირება</span>
                    </button>
                  </div>
                </div>

                {/* Seat Utilization & Selected Courses Summary */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-center">
                  {/* Seat Counter + Progress Bar */}
                  <div className="lg:col-span-2 p-4 rounded-2xl bg-[#F2F3FF]/80 border border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-totc-teal" />
                        <span>ადგილების გამოყენება (Seats)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-poppins font-black text-sm text-totc-navy">
                          {usedSeats} / {seatLimit}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          usagePct >= 100
                            ? 'bg-rose-100 text-rose-700'
                            : usagePct >= 80
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-teal-100 text-totc-teal'
                        }`}>
                          {usagePct}%
                        </span>
                      </div>
                    </div>

                    {/* Stacked Progress Bar */}
                    <div className="h-2.5 w-full rounded-full bg-gray-200 overflow-hidden flex">
                      {activePct > 0 && (
                        <div
                          className="h-full bg-totc-teal transition-all duration-300"
                          style={{ width: `${activePct}%` }}
                          title={`აქტიური ადგილები: ${activeSeats}`}
                        />
                      )}
                      {pendingPct > 0 && (
                        <div
                          className="h-full bg-amber-400 transition-all duration-300"
                          style={{ width: `${pendingPct}%` }}
                          title={`მოწვევის მოლოდინში: ${pendingInvites}`}
                        />
                      )}
                    </div>

                    {/* Breakdown */}
                    <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1.5 text-slate-700">
                        <span className="w-2 h-2 rounded-full bg-totc-teal" />
                        აქტიური: <strong className="text-totc-navy">{activeSeats}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-slate-700">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        მოწვეული: <strong className="text-amber-700">{pendingInvites}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-slate-500">
                        <span className="w-2 h-2 rounded-full bg-gray-300" />
                        თავისუფალი: <strong className="text-slate-700">{availableSeats}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Selected Courses or AllCourses Preview */}
                  <div className="p-4 rounded-2xl bg-[#F2F3FF]/80 border border-slate-100 space-y-2 h-full flex flex-col justify-center">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      კურსებზე წვდომა
                    </span>
                    {org.accessType === 'SelectedCategories' ? (
                      selectedCategoryIds.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedCategoryIds.slice(0, 4).map(catId => (
                            <span
                              key={catId}
                              className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800 truncate max-w-[170px]"
                              title={categoryNameMap.get(catId) || catId}
                            >
                              {categoryNameMap.get(catId) || 'მიმართულება'}
                            </span>
                          ))}
                          {selectedCategoryIds.length > 4 && (
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                              +{selectedCategoryIds.length - 4} სხვა
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">მიმართულებები არჩეული არ არის</p>
                      )
                    ) : org.accessType === 'SelectedCourses' ? (
                      selectedCourseIds.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedCourseIds.slice(0, 3).map(courseId => (
                            <span
                              key={courseId}
                              className="px-2 py-0.5 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-bold text-totc-navy truncate max-w-[170px]"
                              title={courseTitleMap.get(courseId) || courseId}
                            >
                              {courseTitleMap.get(courseId) || courseId}
                            </span>
                          ))}
                          {selectedCourseIds.length > 3 && (
                            <span className="px-2 py-0.5 rounded-lg bg-[#EEF2FF] text-totc-teal text-[10px] font-black">
                              +{selectedCourseIds.length - 3} კურსი
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-rose-600 font-semibold">კურსები არ არის მონიშნული</p>
                      )
                    ) : (
                      <p className="text-xs font-bold text-totc-navy">
                        კატალოგის ყველა გამოქვეყნებული კურსი ჩართულია
                      </p>
                    )}
                  </div>
                </div>

                {/* Organization Watch Time & Popular Courses Strip */}
                <div className="px-4 py-3 rounded-2xl bg-gradient-to-r from-teal-50/70 via-white to-indigo-50/60 border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-100/80 text-totc-teal text-[11px] font-black border border-[#C7C4D8]/60/80">
                      <Clock className="w-3.5 h-3.5" />
                      <span>ჯამური ყურება: {formatWatchDuration(org.totalWatchedSeconds)}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-bold text-slate-500 mr-1">პოპულარული კურსები:</span>
                    {Array.isArray(org.topWatchedCourses) && org.topWatchedCourses.length > 0 ? (
                      org.topWatchedCourses.map((tc, idx) => (
                        <span
                          key={tc.courseId || idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-indigo-200/80 text-[11px] font-bold text-totc-navy shadow-2xs max-w-[240px]"
                          title={`${tc.courseTitle} — ${formatWatchDuration(tc.watchedSeconds)}`}
                        >
                          <span className="text-indigo-600 font-black">#{idx + 1}</span>
                          <span className="truncate">{tc.courseTitle}</span>
                          <span className="text-[10px] font-extrabold text-totc-teal shrink-0">
                            ({formatWatchDuration(tc.watchedSeconds)})
                          </span>
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400">ჯერ ყურება არ დაფიქსირებულა</span>
                    )}
                  </div>
                </div>

                {/* HR OrgAdmin Pills */}
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                    HR ადმინები:
                  </span>
                  {admins.length === 0 ? (
                    <span className="text-xs text-slate-400 italic">
                      HR ადმინისტრატორი დანიშნული არ არის
                    </span>
                  ) : (
                    admins.map((admin, idx) => {
                      const adminStatus = getAdminStatusMeta(admin.status);
                      return (
                        <span
                          key={admin.memberId || `${admin.email}-${idx}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${adminStatus.badgeClass}`}
                          title={`${admin.email} • ${adminStatus.label}${admin.consumesSeat ? ' • იკავებს ადგილს' : ''}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${adminStatus.dotClass}`} />
                          <span>{admin.fullName || admin.email}</span>
                          {admin.fullName && (
                            <span className="opacity-75 font-medium hidden sm:inline">({admin.email})</span>
                          )}
                          {admin.consumesSeat && (
                            <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-white/70 text-[9px] font-black">
                              Seat
                            </span>
                          )}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Organization Modal */}
      {formModal.isOpen && (
        <OrganizationFormModal
          mode={formModal.mode}
          organization={formModal.org}
          courses={courses}
          categories={categories}
          onClose={() => setFormModal({ isOpen: false, mode: 'create', org: null })}
          onSaved={onRefresh}
          setActionMessage={setActionMessage}
        />
      )}

      {/* Manage HR Admins Modal */}
      {manageAdminsOrg && (
        <ManageOrgAdminsModal
          organization={manageAdminsOrg}
          onClose={() => setManageAdminsOrgId(null)}
          onRefresh={onRefresh}
          setActionMessage={setActionMessage}
        />
      )}

      {/* Organization Invoices & Active-Seat Billing Modal */}
      {invoicesOrg && (
        <OrganizationInvoicesModal
          organization={invoicesOrg}
          onClose={() => setInvoicesOrgId(null)}
          onRefresh={onRefresh}
          setActionMessage={setActionMessage}
        />
      )}
    </div>
  );
}

export default AdminOrganizationsTab;
