import React, { useState, useMemo } from 'react';
import {
  Building2, Plus, Search, Shield, CheckCircle, Clock
} from 'lucide-react';
import { adminOrganizationsApi } from '../../services/api/organizationsApi';
import { getOrganizationStatus } from './organizations/organizationHelpers';
import OrganizationFormModal from './organizations/OrganizationFormModal';
import ManageOrgAdminsModal from './organizations/ManageOrgAdminsModal';
import OrganizationInvoicesModal from './organizations/OrganizationInvoicesModal';
import OrganizationCard from './organizations/OrganizationCard';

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
          {filteredOrganizations.map(org => (
            <OrganizationCard
              key={org.id}
              org={org}
              courseTitleMap={courseTitleMap}
              categoryNameMap={categoryNameMap}
              togglingAiOrgId={togglingAiOrgId}
              onToggleAiAccess={handleToggleOrganizationAiAccess}
              onOpenInvoices={setInvoicesOrgId}
              onOpenManageAdmins={setManageAdminsOrgId}
              onOpenEdit={(targetOrg) => setFormModal({ isOpen: true, mode: 'edit', org: targetOrg })}
            />
          ))}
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
