import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Building2,
  Users,
  UserPlus,
  Mail,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Globe,
  Calendar,
  BookOpen,
  History,
  Copy,
  Check,
  AlertCircle,
  ChevronDown,
  X,
  Receipt,
  Bot,
  CreditCard,
  TrendingDown
} from 'lucide-react';
import { api } from '../services/api';
import TotcPortalShell from '../components/common/TotcPortalShell';

const MEMBER_STATUS_CONFIG = {
  Active: {
    label: 'აქტიური',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  PendingInvite: {
    label: 'მოწვევა გაგზავნილია',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500 animate-pulse',
  },
  Revoked: {
    label: 'გაუქმებული',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
};

const AUDIT_ACTION_CONFIG = {
  CreatedOrg: {
    label: 'ორგანიზაციის შექმნა',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  UpdatedSeatLimit: {
    label: 'ადგილების განახლება',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
  InvitedMember: {
    label: 'წევრის მოწვევა',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  ActivatedMember: {
    label: 'წევრის გააქტიურება',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  RevokedMember: {
    label: 'წვდომის გაუქმება',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  GeneratedInvoice: {
    label: 'ინვოისის გენერირება',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  PaidInvoice: {
    label: 'ინვოისის გადახდა',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

function formatDate(dateValue, includeTime = false) {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('ka-GE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

function normalizeDomainDisplay(domain) {
  if (!domain) return '';
  const trimmed = domain.trim();
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

export default function CompanyDashboardPage({ currentUser, setActivePage, onLogout }) {
  const initialOrgId = currentUser?.managedOrganizations?.[0]?.organizationId || '';
  const [selectedOrgId, setSelectedOrgId] = useState(initialOrgId);
  const [dashboard, setDashboard] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [auditError, setAuditError] = useState('');

  // Tab & filtering
  const [activeTab, setActiveTab] = useState('members'); // 'members' | 'billing' | 'audit-logs'
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [generatingInvoice, setGeneratingInvoice] = useState(false);
  const [payingInvoiceId, setPayingInvoiceId] = useState(null);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [actionBanner, setActionBanner] = useState(null); // { type: 'success'|'error', text, inviteUrl? }
  const [copiedLink, setCopiedLink] = useState(false);

  // Row actions & revoke confirm modal
  const [rowActionId, setRowActionId] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const hasLoadedRef = useRef(false);
  const skipNextOrgFetchRef = useRef(null);

  const loadCompanyData = useCallback(async (orgIdToLoad, isManualRefresh = false) => {
    if (!api.company) {
      setError('კომპანიის API მოდული ჯერ ხელმისაწვდომი არ არის.');
      setLoading(false);
      return;
    }

    try {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');
      setAuditError('');

      const targetId = orgIdToLoad || undefined;
      const [dashboardData, logsData] = await Promise.all([
        api.company.getDashboard(targetId),
        api.company.getAuditLogs(targetId).catch((err) => {
          setAuditError(err?.message || 'აუდიტის ჟურნალის ჩატვირთვა ვერ მოხერხდა.');
          return [];
        }),
      ]);

      hasLoadedRef.current = true;
      setDashboard(dashboardData);
      setAuditLogs(Array.isArray(logsData) ? logsData : []);

      if (!orgIdToLoad && dashboardData?.organizationId) {
        skipNextOrgFetchRef.current = dashboardData.organizationId;
        setSelectedOrgId(dashboardData.organizationId);
      }
    } catch (err) {
      setError(err?.message || 'კომპანიის პანელის ჩატვირთვა ვერ მოხერხდა.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (skipNextOrgFetchRef.current && skipNextOrgFetchRef.current === selectedOrgId) {
      skipNextOrgFetchRef.current = null;
      return;
    }
    loadCompanyData(selectedOrgId, hasLoadedRef.current);
  }, [selectedOrgId, loadCompanyData]);

  const managedOrganizations = useMemo(() => {
    if (dashboard?.managedOrganizations?.length) {
      return dashboard.managedOrganizations;
    }
    return currentUser?.managedOrganizations || [];
  }, [dashboard?.managedOrganizations, currentUser?.managedOrganizations]);

  const activeOrgId = selectedOrgId || dashboard?.organizationId || undefined;
  const members = useMemo(() => dashboard?.members || [], [dashboard?.members]);
  const invoices = useMemo(() => dashboard?.invoices || [], [dashboard?.invoices]);
  const pendingInvoicesCount = useMemo(
    () => invoices.filter((inv) => inv.status === 'Pending').length,
    [invoices]
  );

  const billingModel = dashboard?.billingModel || 'PrepaidSeats';
  const isMeteredBilling = billingModel === 'ActiveSeatMetered';
  const pricePerSeatMonthly = dashboard?.pricePerSeatMonthly ?? 0;
  const billingCycle = dashboard?.billingCycle === 'annual' ? 'annual' : 'monthly';
  const revokedMembersCount = dashboard?.revokedMembersCount ?? 0;
  const billableSeatsCount = dashboard?.billableSeatsCount ?? (isMeteredBilling ? (dashboard?.activeSeats ?? 0) : (dashboard?.seatLimit ?? 0));
  const estimatedNextInvoiceAmount = dashboard?.estimatedNextInvoiceAmount ?? 0;
  const billingCurrency = dashboard?.currency || 'GEL';

  const isExpired = useMemo(() => {
    if (!dashboard?.subscriptionEndAt) return false;
    const end = new Date(dashboard.subscriptionEndAt);
    return !Number.isNaN(end.getTime()) && end <= new Date();
  }, [dashboard?.subscriptionEndAt]);

  const isOrgActive = Boolean(dashboard?.isActive);
  const seatLimit = dashboard?.seatLimit ?? 0;
  const usedSeats = dashboard?.usedSeats ?? 0;
  const activeSeats = dashboard?.activeSeats ?? 0;
  const pendingInvites = dashboard?.pendingInvites ?? 0;
  const availableSeats = dashboard?.availableSeats ?? Math.max(0, seatLimit - usedSeats);
  const seatsFull = usedSeats >= seatLimit || availableSeats <= 0;
  const canAddMembers = Boolean(dashboard) && isOrgActive && !isExpired && !seatsFull;

  const usagePercentage = seatLimit > 0
    ? Math.min(100, Math.round((usedSeats / seatLimit) * 100))
    : 0;

  const orgStatusBadge = useMemo(() => {
    if (!isOrgActive) {
      return {
        label: 'Inactive / შეჩერებული',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
        dotClass: 'bg-rose-500',
      };
    }
    if (isExpired) {
      return {
        label: 'Expired / ვადაგასული',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
        dotClass: 'bg-amber-500',
      };
    }
    return {
      label: 'Active / აქტიური',
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-500',
    };
  }, [isOrgActive, isExpired]);

  const statusCounts = useMemo(() => ({
    ALL: members.length,
    Active: members.filter((m) => m.status === 'Active').length,
    PendingInvite: members.filter((m) => m.status === 'PendingInvite').length,
    Revoked: members.filter((m) => m.status === 'Revoked').length,
  }), [members]);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return members.filter((member) => {
      const matchesStatus = statusFilter === 'ALL' || member.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        (member.email || '').toLowerCase().includes(q) ||
        (member.fullName || '').toLowerCase().includes(q) ||
        (member.orgRole || '').toLowerCase().includes(q)
      );
    });
  }, [members, searchTerm, statusFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((log) =>
      (log.action || '').toLowerCase().includes(q) ||
      (log.targetEmail || '').toLowerCase().includes(q) ||
      (log.actorEmail || '').toLowerCase().includes(q) ||
      (log.actorName || '').toLowerCase().includes(q) ||
      (log.details || '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const handleGenerateInvoice = async () => {
    if (!dashboard || generatingInvoice) return;
    setGeneratingInvoice(true);
    setActionBanner(null);

    try {
      const created = await api.company.generateInvoice({ organizationId: activeOrgId });
      setActionBanner({
        type: 'success',
        text: `ინვოისი ${created.invoiceNumber} დაგენერირდა (${created.billableSeatsCount} ადგილი • ${Number(created.totalAmount || 0).toLocaleString('ka-GE')} ${created.currency || 'GEL'}).`,
      });
      await loadCompanyData(activeOrgId, true);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'ინვოისის გენერირება ვერ მოხერხდა.',
      });
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handlePayInvoice = async (invoice) => {
    if (!invoice || payingInvoiceId) return;
    setPayingInvoiceId(invoice.id);
    setActionBanner(null);

    try {
      const paid = await api.company.payInvoice(invoice.id, {
        organizationId: activeOrgId,
        paymentReference: `CORP-${invoice.invoiceNumber}`,
      });
      setActionBanner({
        type: 'success',
        text: `ინვოისი ${paid.invoiceNumber} გადახდილია! ორგანიზაციის წვდომის ვადა განახლდა (${paid.billableSeatsCount} ადგილი).`,
      });
      await loadCompanyData(activeOrgId, true);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'ინვოისის გადახდა ვერ მოხერხდა.',
      });
    } finally {
      setPayingInvoiceId(null);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    const cleanedEmail = inviteEmail.trim();
    if (!cleanedEmail || !canAddMembers) return;

    setSubmittingInvite(true);
    setActionBanner(null);
    setCopiedLink(false);

    try {
      const res = await api.company.addMember(cleanedEmail, activeOrgId);
      const tokenFromRes = res?.inviteToken || res?.token;
      const generatedInviteUrl = res?.inviteUrl || (
        tokenFromRes ? `${window.location.origin}/invite?token=${encodeURIComponent(tokenFromRes)}` : ''
      );

      setInviteEmail('');
      setActionBanner({
        type: 'success',
        text: res?.message || `მოწვევა წარმატებით გაიგზავნა მისამართზე ${cleanedEmail}.`,
        inviteUrl: generatedInviteUrl,
      });
      await loadCompanyData(activeOrgId, true);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'თანამშრომლის დამატება ვერ მოხერხდა.',
      });
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleResendInvite = async (member) => {
    setRowActionId(member.id);
    setActionBanner(null);
    setCopiedLink(false);

    try {
      const res = await api.company.resendInvite(member.id, activeOrgId);
      const tokenFromRes = res?.inviteToken || res?.token;
      const generatedInviteUrl = res?.inviteUrl || (
        tokenFromRes ? `${window.location.origin}/invite?token=${encodeURIComponent(tokenFromRes)}` : ''
      );

      setActionBanner({
        type: 'success',
        text: res?.message || `მოწვევა ხელახლა გაიგზავნა: ${member.email}`,
        inviteUrl: generatedInviteUrl,
      });
      await loadCompanyData(activeOrgId, true);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'მოწვევის ხელახლა გაგზავნა ვერ მოხერხდა.',
      });
    } finally {
      setRowActionId(null);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    const member = revokeTarget;
    setRowActionId(member.id);
    setActionBanner(null);

    try {
      await api.company.revokeMember(member.id, activeOrgId);
      setRevokeTarget(null);
      setActionBanner({
        type: 'success',
        text: `${member.email}-ის წვდომა გაუქმდა და ადგილი გათავისუფლდა.`,
      });
      await loadCompanyData(activeOrgId, true);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'წევრის წვდომის გაუქმება ვერ მოხერხდა.',
      });
    } finally {
      setRowActionId(null);
    }
  };

  const handleCopyInviteUrl = async (url) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard API may be blocked in insecure contexts
    }
  };

  if (loading && !dashboard) {
    return (
      <div className="pt-28 pb-24 bg-[#F8F7FC] min-h-screen">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 flex flex-col items-center justify-center min-h-[55vh] space-y-4">
          <div className="w-12 h-12 border-4 border-totc-teal border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-totc-gray">
            კომპანიის პანელი იტვირთება...
          </p>
        </div>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="pt-28 pb-24 bg-[#F8F7FC] min-h-screen">
        <div className="max-w-xl mx-auto px-6">
          <div className="bg-white rounded-[28px] p-8 border border-rose-200 shadow-sm text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-poppins font-bold text-xl text-totc-navy">
                კომპანიის პანელის ჩატვირთვა ვერ მოხერხდა
              </h2>
              <p className="text-sm text-totc-gray">{error}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => loadCompanyData(selectedOrgId)}
                className="px-6 py-2.5 rounded-full bg-totc-teal text-white font-bold text-xs hover:bg-totc-teal-dark transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>ხელახლა ცდა</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePage && setActivePage('dashboard')}
                className="px-6 py-2.5 rounded-full bg-slate-100 text-totc-navy font-bold text-xs hover:bg-slate-200 transition-colors cursor-pointer"
              >
                ჩემს სწავლაზე დაბრუნება
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const seatPercent = usagePercentage;

  return (
    <TotcPortalShell
      variant="b2b"
      activeNavId={activeTab === 'billing' ? 'billing' : 'overview'}
      onSelectNav={(navId) => {
        if (navId === 'billing') setActiveTab('billing');
        else if (navId === 'employees' || navId === 'overview') setActiveTab('members');
        else if (navId === 'analytics') setActiveTab('audit-logs');
      }}
      currentUser={currentUser}
      setActivePage={setActivePage}
      onLogout={onLogout}
      searchPlaceholder="თანამშრომლის, გუნდის ან კურსის ძებნა..."
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      sidebarFooter={
        <div className="flex flex-col gap-3 p-3.5 bg-white rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[#464555]">ლიცენზიები</span>
            <span className="text-[#006C49]">{seatPercent}%</span>
          </div>
          <div className="text-xs font-bold text-[#0B0719]">
            {usedSeats}/{seatLimit} გამოყენებული
          </div>
          <div className="w-full h-1.5 bg-[#E2D9FF] rounded-full overflow-hidden">
            <div className="bg-[#006C49] h-full rounded-full transition-all duration-500" style={{ width: `${seatPercent}%` }} />
          </div>
        </div>
      }
    >
      <div className="max-w-[1440px] mx-auto space-y-8">

        {/* Organization Header */}
        <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold uppercase tracking-wide">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>B2B კომპანიის პანელი</span>
                </span>

                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${orgStatusBadge.className}`}>
                  <span className={`w-2 h-2 rounded-full ${orgStatusBadge.dotClass}`} />
                  <span>{orgStatusBadge.label}</span>
                </span>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2FF] text-totc-teal border border-[#C7C4D8]/60 text-xs font-bold">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    {dashboard?.accessType === 'SelectedCourses'
                      ? 'SelectedCourses • არჩეული კურსები'
                      : 'AllCourses • ყველა კურსი'}
                  </span>
                </span>

                {dashboard?.includesAiAccess && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-[#5218E5] border border-indigo-200 text-xs font-black">
                    <Bot className="w-3.5 h-3.5" />
                    <span>AI Pro მოდელი ჩართულია</span>
                  </span>
                )}

                {dashboard?.allowedDomain && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold">
                    <Globe className="w-3.5 h-3.5 text-slate-500" />
                    <span>დომენი: {normalizeDomainDisplay(dashboard.allowedDomain)}</span>
                  </span>
                )}
              </div>

              <h1 className="font-poppins font-extrabold text-2xl sm:text-3xl text-totc-navy tracking-tight">
                {dashboard?.organizationName || 'ორგანიზაცია'}
              </h1>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-totc-gray font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-totc-teal" />
                  <span>
                    ლიცენზიის პერიოდი: {formatDate(dashboard?.subscriptionStartAt)} — <strong className="text-totc-navy">{formatDate(dashboard?.subscriptionEndAt)}</strong>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <span>HR წარმომადგენელი: {currentUser?.email}</span>
                </span>
              </div>
            </div>

            {/* Right Controls: Multi-Org Selector & Refresh */}
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {managedOrganizations.length > 1 && (
                <div className="relative">
                  <select
                    aria-label="ორგანიზაციის არჩევა"
                    value={activeOrgId || ''}
                    onChange={(e) => setSelectedOrgId(e.target.value)}
                    className="appearance-none pl-4 pr-10 py-2.5 rounded-full border border-[#E2E8F0] bg-[#F3F0FF] hover:bg-white text-xs font-bold text-totc-navy focus:outline-none focus:border-totc-teal cursor-pointer transition-colors"
                  >
                    {managedOrganizations.map((org) => (
                      <option key={org.organizationId} value={org.organizationId}>
                        {org.organizationName} ({org.seatLimit} ადგილი)
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-totc-gray absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )}

              <button
                type="button"
                onClick={() => loadCompanyData(activeOrgId, true)}
                disabled={refreshing}
                className="px-4 py-2.5 rounded-full border border-[#E2E8F0] bg-white hover:bg-[#F3F0FF] text-xs font-bold text-totc-navy transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-totc-teal' : ''}`} />
                <span>განახლება</span>
              </button>
            </div>
          </div>
        </div>

        {/* Action Banner */}
        {actionBanner && (
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold ${
              actionBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {actionBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{actionBanner.text}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {actionBanner.inviteUrl && (
                <button
                  type="button"
                  onClick={() => handleCopyInviteUrl(actionBanner.inviteUrl)}
                  className="px-3 py-1.5 rounded-full bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'დაკოპირდა' : 'მოწვევის ბმულის კოპირება'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                className="p-1 rounded-full hover:bg-black/5 cursor-pointer"
                aria-label="დახურვა"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Top Grid: Seat Utilization Card + Add Employee Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">

          {/* Seat Utilization Card (6 cols) */}
          <div className="lg:col-span-6 bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm flex flex-col justify-between space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-totc-gray">
                  ადგილების გამოყენება (Seats)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="font-poppins font-black text-3xl sm:text-4xl text-totc-navy">
                    {usedSeats} / {seatLimit}
                  </span>
                  <span className="text-xs font-bold text-totc-gray">
                    ({usagePercentage}% დაკავებული)
                  </span>
                </div>
              </div>

              <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] text-totc-teal flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
            </div>

            {/* Visual Progress Bar */}
            <div className="space-y-2">
              <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden p-0.5 border border-slate-200/70">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    usagePercentage >= 100
                      ? 'bg-rose-500'
                      : usagePercentage >= 80
                      ? 'bg-amber-500'
                      : 'bg-gradient-to-r from-totc-teal to-totc-cyan'
                  }`}
                  style={{ width: `${usagePercentage}%` }}
                />
              </div>
              <p className="text-[11px] text-totc-gray">
                გამოყენებული ადგილები აერთიანებს აქტიურ თანამშრომლებსა და მოლოდინში მყოფ მოწვევებს.
              </p>
            </div>

            {/* Seat Pills */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Active Seats
                </p>
                <p className="text-xl font-black text-emerald-900 mt-0.5">{activeSeats}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                  Pending Invites
                </p>
                <p className="text-xl font-black text-amber-900 mt-0.5">{pendingInvites}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#EEF2FF]/70 border border-[#E2E8F0]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-totc-teal">
                  Available Seats
                </p>
                <p className="text-xl font-black text-totc-navy mt-0.5">{availableSeats}</p>
              </div>
            </div>

            {/* Active-Seat Metered Billing Telemetry Strip */}
            <div className="p-3.5 rounded-2xl bg-[#F3F0FF] border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-totc-navy">
                    {isMeteredBilling ? 'ბილინგი: მხოლოდ აქტიური ადგილებით' : 'ბილინგი: ფიქსირებული ლიმიტით (Prepaid)'}
                  </span>
                  {revokedMembersCount > 0 && isMeteredBilling && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      <TrendingDown className="w-3 h-3" />
                      {revokedMembersCount} გაუქმებული გამოკლებულია
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-totc-gray">
                  გადასახდელი ადგილები: <strong className="text-totc-navy">{billableSeatsCount}</strong> • ტარიფი:{' '}
                  <strong className="text-totc-navy">{Number(pricePerSeatMonthly).toLocaleString('ka-GE')} {billingCurrency}</strong> / თვე ({billingCycle === 'annual' ? 'წლიური' : 'თვიური'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('billing')}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-totc-teal text-xs font-bold text-totc-navy transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5 text-totc-teal" />
                <span>შემდეგი ინვოისი: ~{Number(estimatedNextInvoiceAmount).toLocaleString('ka-GE')} {billingCurrency}</span>
              </button>
            </div>
          </div>

          {/* Add Employee Form Card (6 cols) */}
          <div className="lg:col-span-6 bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm flex flex-col justify-between space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-totc-gray">
                  გუნდის გაფართოება
                </span>
                <h2 className="font-poppins font-bold text-xl text-totc-navy">
                  თანამშრომლის დამატება ელ-ფოსტით
                </h2>
                <p className="text-xs text-totc-gray leading-relaxed">
                  თანამშრომელს გაეგზავნება მოწვევის ბმული. რეგისტრაციის ან შესვლის შემდეგ ის ავტომატურად მიიღებს ორგანიზაციულ წვდომას.
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <UserPlus className="w-6 h-6" />
              </div>
            </div>

            {/* Domain Hint */}
            {dashboard?.allowedDomain && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#F3F0FF] border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                <Globe className="w-4 h-4 text-totc-teal shrink-0" />
                <span>
                  დასაშვებია მხოლოდ კორპორატიული დომენი:{' '}
                  <strong className="text-totc-navy">{normalizeDomainDisplay(dashboard.allowedDomain)}</strong>
                </span>
              </div>
            )}

            {/* Blocked Warnings */}
            {(!isOrgActive || isExpired || seatsFull) && (
              <div className="px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  {!isOrgActive
                    ? 'ორგანიზაციის ლიცენზია შეჩერებულია. ახალი თანამშრომლის მოწვევა დროებით გამორთულია.'
                    : isExpired
                    ? 'ორგანიზაციის სააბონენტო ვადა ამოიწურა. მოწვევის გასაგზავნად განაახლეთ ლიცენზია.'
                    : `ყველა ადგილი დაკავებულია (${usedSeats}/${seatLimit}). ახალი თანამშრომლის დასამატებლად გააუქმეთ გამოუყენებელი წვდომა ან გაზარდეთ ლიმიტი.`}
                </span>
              </div>
            )}

            <form onSubmit={handleAddMember} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    disabled={!canAddMembers || submittingInvite}
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder={
                      dashboard?.allowedDomain
                        ? `employee${normalizeDomainDisplay(dashboard.allowedDomain)}`
                        : 'employee@company.ge'
                    }
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E2E8F0] bg-[#F3F0FF]/70 focus:bg-white text-xs sm:text-sm text-totc-navy focus:outline-none focus:border-totc-teal focus:ring-2 focus:ring-totc-teal/20 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!canAddMembers || submittingInvite || !inviteEmail.trim()}
                  className="h-11 px-6 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs sm:text-sm transition-all shadow-sm hover:shadow flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submittingInvite ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>იგზავნება...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>მოწვევის გაგზავნა</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Section Tabs: Members & Audit Logs */}
        <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className={`px-4 py-2.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer ${
                  activeTab === 'members'
                    ? 'bg-totc-navy text-white shadow-sm'
                    : 'bg-slate-100 text-totc-gray hover:text-totc-navy'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>თანამშრომლები</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'members' ? 'bg-white/20 text-white' : 'bg-white text-totc-navy'
                }`}>
                  {members.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('audit-logs')}
                className={`px-4 py-2.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer ${
                  activeTab === 'audit-logs'
                    ? 'bg-totc-navy text-white shadow-sm'
                    : 'bg-slate-100 text-totc-gray hover:text-totc-navy'
                }`}
              >
                <History className="w-4 h-4" />
                <span>აუდიტის ჟურნალი</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'audit-logs' ? 'bg-white/20 text-white' : 'bg-white text-totc-navy'
                }`}>
                  {auditLogs.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('billing')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  activeTab === 'billing'
                    ? 'bg-totc-navy text-white shadow-sm'
                    : 'bg-slate-100 text-totc-gray hover:text-totc-navy'
                }`}
              >
                <Receipt className="w-4 h-4" />
                <span>ინვოისები და ბილინგი</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'billing'
                    ? 'bg-white/20 text-white'
                    : pendingInvoicesCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-white text-totc-navy'
                }`}>
                  {pendingInvoicesCount > 0 ? `${pendingInvoicesCount} გადასახდელი` : invoices.length}
                </span>
              </button>
            </div>

            {activeTab === 'members' ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ძებნა სახელით ან ელ-ფოსტით..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 pr-4 py-2 rounded-full border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal w-56 sm:w-64"
                  />
                </div>

                <select
                  aria-label="სტატუსის ფილტრი"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-4 py-2 rounded-full border border-[#E2E8F0] text-xs font-bold text-totc-navy bg-white focus:outline-none focus:border-totc-teal cursor-pointer"
                >
                  <option value="ALL">ყველა სტატუსი ({statusCounts.ALL})</option>
                  <option value="Active">Active ({statusCounts.Active})</option>
                  <option value="PendingInvite">PendingInvite ({statusCounts.PendingInvite})</option>
                  <option value="Revoked">Revoked ({statusCounts.Revoked})</option>
                </select>
              </div>
            ) : activeTab === 'billing' ? (
              <button
                type="button"
                disabled={generatingInvoice}
                onClick={handleGenerateInvoice}
                className="px-4 py-2.5 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold transition-colors flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {generatingInvoice ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Receipt className="w-3.5 h-3.5" />}
                <span>მიმდინარე ციკლის ინვოისის გენერირება ({billableSeatsCount} ადგილი)</span>
              </button>
            ) : (
              <div className="relative">
                <Search className="w-4 h-4 text-totc-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="ძებნა აუდიტის ჟურნალში..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="pl-9 pr-4 py-2 rounded-full border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal w-56 sm:w-64"
                />
              </div>
            )}
          </div>

          {activeTab === 'members' ? (
            <div className="overflow-x-auto">
              {filteredMembers.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Users className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-totc-navy">წევრები ვერ მოიძებნა</p>
                  <p className="text-xs text-totc-gray">
                    შეცვალეთ ძებნის პარამეტრები ან მოიწვიეთ ახალი თანამშრომელი ზემოთ მოცემული ფორმით.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-totc-gray font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">თანამშრომელი</th>
                      <th className="py-3 px-4">როლი</th>
                      <th className="py-3 px-4">სტატუსი</th>
                      <th className="py-3 px-4">მიმაგრების / ვადის თარიღი</th>
                      <th className="py-3 px-4 text-right">მოქმედება</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredMembers.map((member) => {
                      const statusMeta = MEMBER_STATUS_CONFIG[member.status] || MEMBER_STATUS_CONFIG.PendingInvite;
                      const isEmployee = member.orgRole === 'Employee';
                      const isBusy = rowActionId === member.id;

                      return (
                        <tr key={member.id} className="hover:bg-[#F3F0FF]/70 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="min-w-0">
                              <p className="font-bold text-totc-navy truncate">
                                {member.fullName || 'რეგისტრაციის მოლოდინში'}
                              </p>
                              <p className="text-[11px] text-totc-gray truncate">{member.email}</p>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                  member.orgRole === 'OrgAdmin'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-[#EEF2FF] text-totc-teal border-[#C7C4D8]/60'
                                }`}
                              >
                                {member.orgRole}
                              </span>
                              {!member.consumesSeat && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                  No Seat
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="space-y-1">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                                <span>
                                  {member.status === 'PendingInvite'
                                    ? 'Pending Invite'
                                    : member.status}
                                </span>
                              </span>

                              {member.status === 'PendingInvite' && member.inviteExpiresAt && (
                                <p className={`text-[10px] font-medium flex items-center gap-1 ${
                                  member.isInviteExpired ? 'text-rose-600 font-bold' : 'text-amber-700'
                                }`}>
                                  <Clock className="w-3 h-3" />
                                  <span>
                                    {member.isInviteExpired
                                      ? `ვადაგასულია (${formatDate(member.inviteExpiresAt)})`
                                      : `ვადა: ${formatDate(member.inviteExpiresAt)}`}
                                  </span>
                                </p>
                              )}

                              {member.status === 'Revoked' && member.revokedAt && (
                                <p className="text-[10px] text-slate-500">
                                  გაუქმდა: {formatDate(member.revokedAt)}
                                </p>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-totc-gray">
                            {formatDate(member.assignedAt)}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-2">
                              {!isEmployee ? (
                                <span className="text-[11px] font-semibold text-slate-400">
                                  ადმინისტრატორი
                                </span>
                              ) : member.status === 'Revoked' ? (
                                <span className="text-[11px] font-semibold text-slate-400">
                                  გაუქმებულია
                                </span>
                              ) : (
                                <>
                                  {member.status === 'PendingInvite' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleResendInvite(member)}
                                      className="px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                      {isBusy ? (
                                        <RefreshCw className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Send className="w-3 h-3" />
                                      )}
                                      <span>ხელახლა გაგზავნა</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setRevokeTarget(member)}
                                    className="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>გაუქმება</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          ) : activeTab === 'billing' ? (
            <div className="space-y-4">
              <div className={`p-4 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isMeteredBilling
                  ? 'bg-[#EEF2FF]/70 border-[#C7C4D8]/60 text-totc-navy'
                  : 'bg-[#F3F0FF] border-slate-200 text-totc-navy'
              }`}>
                <div className="space-y-1">
                  <p className="font-bold">
                    {isMeteredBilling
                      ? 'აქტიური ადგილებით ბილინგი (Active-Seat Metered)'
                      : 'ფიქსირებული ლიმიტით ბილინგი (Prepaid Seats)'}
                  </p>
                  <p className="text-totc-gray leading-relaxed">
                    {isMeteredBilling
                      ? `თუ თანამშრომელს წვდომას გაუუქმებთ, ის მყისიერად კარგავს კურსებზე წვდომას და მომდევნო ინვოისში აღარ ჩაითვლება. ამჟამად გადასახდელია ${billableSeatsCount} აქტიური ადგილი (გაუქმებული: ${revokedMembersCount}, მოლოდინში: ${pendingInvites}).`
                      : `ორგანიზაცია იხდის სრული Seat Limit პაკეტის (${seatLimit} ადგილი) ღირებულებას ყოველ ${billingCycle === 'annual' ? 'წლიურ' : 'თვიურ'} ციკლში.`}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-totc-gray block">
                    მომდევნო ინვოისის შეფასება
                  </span>
                  <span className="font-poppins font-black text-lg text-totc-teal">
                    {Number(estimatedNextInvoiceAmount).toLocaleString('ka-GE')} {billingCurrency}
                  </span>
                </div>
              </div>

              {invoices.length === 0 ? (
                <div className="py-12 text-center space-y-2 border border-dashed border-[#E2E8F0] rounded-2xl">
                  <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-totc-navy">ინვოისები ჯერ არ შექმნილა</p>
                  <p className="text-xs text-totc-gray">
                    დააჭირეთ „მიმდინარე ციკლის ინვოისის გენერირებას“, რათა დააფიქსიროთ {billableSeatsCount} ადგილის ინვოისი.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-totc-gray font-bold uppercase tracking-wider text-[10px]">
                        <th className="py-3 px-4">ინვოისი</th>
                        <th className="py-3 px-4">პერიოდი</th>
                        <th className="py-3 px-4">ადგილების ფიქსაცია</th>
                        <th className="py-3 px-4">ტარიფი / ჯამი</th>
                        <th className="py-3 px-4">სტატუსი</th>
                        <th className="py-3 px-4 text-right">მოქმედება</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {invoices.map((inv) => {
                        const isPaid = inv.status === 'Paid';
                        const isVoided = inv.status === 'Voided';
                        const badgeClass = isPaid
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : isVoided
                            ? 'bg-slate-100 text-slate-500 border-slate-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200';
                        const statusLabel = isPaid ? 'გადახდილია' : isVoided ? 'ჩანაცვლებულია' : 'გადასახდელი';

                        return (
                          <tr key={inv.id} className="hover:bg-[#F3F0FF]/70 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-poppins font-bold text-totc-navy">{inv.invoiceNumber}</div>
                              <div className="text-[10px] text-totc-gray">
                                {inv.billingModel === 'ActiveSeatMetered' ? 'Active-Seat Metered' : 'Prepaid Seats'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-totc-gray whitespace-nowrap">
                              {formatDate(inv.billingPeriodStart)} — {formatDate(inv.billingPeriodEnd)}
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="font-bold text-totc-navy">{inv.billableSeatsCount} გადასახდელი</span>
                              <div className="text-[10px] text-totc-gray">
                                აქტიური: {inv.activeSeatsSnapshot} • მოწვეული: {inv.pendingSeatsSnapshot} • გაუქმებული: {inv.revokedSeatsSnapshot}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="font-poppins font-black text-totc-navy">
                                {Number(inv.totalAmount || 0).toLocaleString('ka-GE')} {inv.currency || 'GEL'}
                              </div>
                              <div className="text-[10px] text-totc-gray">
                                {Number(inv.unitPricePerSeat || 0).toLocaleString('ka-GE')} × {inv.billableSeatsCount}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeClass}`}>
                                {statusLabel}
                              </span>
                              {inv.paidAt && (
                                <div className="text-[10px] text-emerald-700 mt-1">
                                  {formatDate(inv.paidAt)}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              {inv.status === 'Pending' ? (
                                <button
                                  type="button"
                                  disabled={payingInvoiceId === inv.id}
                                  onClick={() => handlePayInvoice(inv)}
                                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>{payingInvoiceId === inv.id ? 'იხდის...' : 'გადახდა'}</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-totc-gray font-medium">
                                  {inv.paymentReference || '—'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {auditError && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{auditError}</span>
                </div>
              )}

              <div className="overflow-x-auto">
                {filteredAuditLogs.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <History className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-totc-navy">აუდიტის ჩანაწერები არ არის</p>
                    <p className="text-xs text-totc-gray">
                      ორგანიზაციაში განხორციელებული ქმედებები აქ გამოჩნდება.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-totc-gray font-bold uppercase tracking-wider text-[10px]">
                        <th className="py-3 px-4">ქმედება</th>
                        <th className="py-3 px-4">სამიზნე ელ-ფოსტა</th>
                        <th className="py-3 px-4">შემსრულებელი</th>
                        <th className="py-3 px-4">დეტალები</th>
                        <th className="py-3 px-4 text-right">თარიღი</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredAuditLogs.map((log) => {
                        const actionMeta = AUDIT_ACTION_CONFIG[log.action] || {
                          label: log.action,
                          badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                        };
                        return (
                          <tr key={log.id} className="hover:bg-[#F3F0FF]/70 transition-colors">
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${actionMeta.badgeClass}`}
                              >
                                {log.action}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-totc-navy">
                              {log.targetEmail || '—'}
                            </td>
                            <td className="py-3.5 px-4">
                              <div>
                                <p className="font-semibold text-totc-navy">{log.actorName || 'სისტემა'}</p>
                                {log.actorEmail && (
                                  <p className="text-[11px] text-totc-gray">{log.actorEmail}</p>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 max-w-md">
                              {log.details || actionMeta.label}
                            </td>
                            <td className="py-3.5 px-4 text-right text-totc-gray whitespace-nowrap">
                              {formatDate(log.createdAt, true)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Revoke Confirmation Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 border border-[#E2E8F0] shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <XCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-poppins font-bold text-lg text-totc-navy">
                  თანამშრომლის წვდომის გაუქმება
                </h3>
                <p className="text-xs text-totc-gray leading-relaxed">
                  დარწმუნებული ხართ, რომ გსურთ გააუქმოთ{' '}
                  <strong className="text-totc-navy">{revokeTarget.email}</strong>-ის კორპორატიული წვდომა?
                  {revokeTarget.status === 'Active'
                    ? ' თანამშრომელი დაკარგავს წვდომას ორგანიზაციის კურსებზე და ადგილი გათავისუფლდება.'
                    : ' გაგზავნილი მოწვევის ბმული გაუქმდება და ადგილი გათავისუფლდება.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={rowActionId === revokeTarget.id}
                onClick={() => setRevokeTarget(null)}
                className="px-5 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-totc-navy text-xs font-bold transition-colors cursor-pointer"
              >
                გაუქმება
              </button>
              <button
                type="button"
                disabled={rowActionId === revokeTarget.id}
                onClick={handleConfirmRevoke}
                className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {rowActionId === revokeTarget.id ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>მუშავდება...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>დადასტურება და გაუქმება</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </TotcPortalShell>
  );
}
