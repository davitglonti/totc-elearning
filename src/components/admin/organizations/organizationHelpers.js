export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseUtcDate(isoString) {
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

export function toDateInputValue(isoString) {
  const date = parseUtcDate(isoString);
  return date ? date.toISOString().slice(0, 10) : '';
}

export function getDefaultDateRange() {
  const start = new Date();
  const end = new Date(start);
  end.setFullYear(end.getFullYear() + 1);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

export function toUtcStartIso(dateStr) {
  return new Date(`${dateStr}T00:00:00.000Z`).toISOString();
}

export function toUtcEndIso(dateStr) {
  return new Date(`${dateStr}T23:59:59.999Z`).toISOString();
}

export function formatDateKa(isoString) {
  const date = parseUtcDate(isoString);
  if (!date) return '—';
  return date.toLocaleDateString('ka-GE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatWatchDuration(seconds) {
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

export function getOrganizationStatus(org) {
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

export function getAdminStatusMeta(status) {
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
    badgeClass: 'bg-[#F3F0FF] text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  };
}

export function getInvoiceStatusBadge(status) {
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

export function formatGel(amount) {
  const num = Number(amount || 0);
  return `${num.toLocaleString('ka-GE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ₾`;
}

export function buildInitialFormState(org = null) {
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
