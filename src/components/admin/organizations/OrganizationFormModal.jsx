import React, { useState, useMemo, useEffect } from 'react';
import {
  Building2, Users, Search, Shield, Globe, Calendar, BookOpen,
  Sparkles, AlertCircle, X, Check, Mail, Layers, Receipt, Bot
} from 'lucide-react';
import { adminOrganizationsApi } from '../../../services/api/organizationsApi';
import {
  EMAIL_REGEX,
  buildInitialFormState,
  toUtcStartIso,
  toUtcEndIso,
} from './organizationHelpers';

export function OrganizationFormModal({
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
            <div className="w-12 h-12 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0] flex items-center justify-center text-totc-teal shrink-0">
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
          <div className="p-4 rounded-2xl border border-[#E2E8F0] bg-gradient-to-r from-[#FAFAFB] to-[#F4F4F6]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                form.includesAiAccess ? 'bg-[#7C3AED] text-white' : 'bg-slate-200 text-slate-500'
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
                  ? 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-sm'
                  : 'bg-white text-slate-600 border-slate-300 hover:border-[#7C3AED]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{form.includesAiAccess ? 'AI Pro ჩართულია' : 'AI Pro გამორთულია'}</span>
            </button>
          </div>

          {/* Billing Model & Seat Pricing */}
          <div className="p-4 rounded-2xl bg-[#F4F4F6]/90 border border-slate-200 space-y-3">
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
                    ? 'border-totc-teal bg-[#F4F4F6]/70 ring-2 ring-totc-teal/20'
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
                    ? 'border-totc-teal bg-[#F4F4F6]/60 ring-2 ring-totc-teal/20'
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
                    ? 'border-totc-teal bg-[#F4F4F6]/60 ring-2 ring-totc-teal/20'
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
                            : 'bg-white border-[#E2E8F0] hover:bg-[#F4F4F6]'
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
            <div className="p-4 rounded-2xl bg-[#F4F4F6] border border-slate-200/80 space-y-3">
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
                            ? 'bg-[#F4F4F6]/70 border-totc-teal/50'
                            : 'bg-white border-[#E2E8F0] hover:bg-[#F4F4F6]'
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
          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#F4F4F6] border border-[#E2E8F0]">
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
              className="px-6 py-2.5 rounded-full text-xs font-bold bg-totc-teal hover:bg-[#6D28D9] text-white shadow-md hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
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

export default OrganizationFormModal;
