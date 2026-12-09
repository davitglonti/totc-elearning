import React, { useState } from 'react';
import {
  Plus, Shield, UserPlus, Trash2, CheckCircle, AlertCircle, X, Mail
} from 'lucide-react';
import { adminOrganizationsApi } from '../../../services/api/organizationsApi';
import { EMAIL_REGEX, getAdminStatusMeta } from './organizationHelpers';

export function ManageOrgAdminsModal({ organization, onClose, onRefresh, setActionMessage }) {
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

export default ManageOrgAdminsModal;
