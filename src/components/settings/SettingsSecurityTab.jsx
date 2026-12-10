import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck, Lock, LogOut, Download, Trash2,
  AlertTriangle, Loader2, X, Monitor, Smartphone, Tablet,
  RefreshCw, Globe, Clock
} from 'lucide-react';
import { api } from '../../services/api';

export default function SettingsSecurityTab({
  currentUser,
  onUserUpdated,
  onLogout,
  setNotice,
}) {
  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Sessions & Data Export state
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [devicesOverview, setDevicesOverview] = useState({ maxDevices: 4, activeCount: 0, devices: [] });
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [revokingDeviceId, setRevokingDeviceId] = useState(null);

  const loadDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const res = await api.users.getDevices();
      if (res) {
        setDevicesOverview({
          maxDevices: res.maxDevices ?? 4,
          activeCount: res.activeCount ?? (res.devices?.length || 0),
          devices: res.devices || [],
        });
      }
    } catch {
      // ignore initial error
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const handleRevokeSingleDevice = async (device) => {
    setRevokingDeviceId(device.id);
    setNotice?.(null);
    try {
      const updated = await api.users.revokeDevice(device.id);
      if (updated) {
        setDevicesOverview({
          maxDevices: updated.maxDevices ?? 4,
          activeCount: updated.activeCount ?? (updated.devices?.length || 0),
          devices: updated.devices || [],
        });
      }
      setNotice?.({
        type: 'success',
        text: `მოწყობილობა „${device.deviceName}“ გათიშულია და სლოტი თავისუფალია.`,
      });
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'მოწყობილობის გათიშვა ვერ მოხერხდა.' });
    } finally {
      setRevokingDeviceId(null);
    }
  };

  // Account Deletion state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setNotice?.(null);

    if (!currentPassword || !newPassword) {
      setNotice?.({ type: 'error', text: 'გთხოვთ შეავსოთ მიმდინარე და ახალი პაროლის ველები.' });
      return;
    }
    if (newPassword.length < 6) {
      setNotice?.({ type: 'error', text: 'ახალი პაროლი უნდა შედგებოდეს მინიმუმ 6 სიმბოლოსგან.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice?.({ type: 'error', text: 'ახალი პაროლი და დადასტურება ერთმანეთს არ ემთხვევა.' });
      return;
    }

    setSavingPassword(true);
    try {
      const updated = await api.users.updateProfile({
        currentPassword,
        newPassword,
      });
      if (onUserUpdated && updated) onUserUpdated(updated);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice?.({ type: 'success', text: 'პაროლი წარმატებით შეიცვალა.' });
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'პაროლის შეცვლა ვერ მოხერხდა.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    setRevokingSessions(true);
    try {
      const res = await api.users.logoutAll();
      setNotice?.({
        type: 'success',
        text: res?.message || 'ყველა სხვა სესია და მოწყობილობა გამოეთიშა.',
      });
      await loadDevices();
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'სესიების გაუქმება ვერ მოხერხდა.' });
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    try {
      const data = await api.users.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `unarai-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice?.({ type: 'success', text: 'თქვენი მონაცემების არქივი (JSON) ჩამოიტვირთა.' });
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'მონაცემების ექსპორტი ვერ მოხერხდა.' });
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!deleteEmail.trim()) {
      setNotice?.({ type: 'error', text: 'გთხოვთ შეიყვანოთ თქვენი ელ-ფოსტა დასადასტურებლად.' });
      return;
    }

    setDeletingAccount(true);
    try {
      await api.users.deleteAccount({
        confirmEmail: deleteEmail.trim(),
        currentPassword: deletePassword || undefined,
        reason: deleteReason.trim() || undefined,
      });
      setShowDeleteModal(false);
      if (onLogout) {
        onLogout();
      } else {
        api.auth.logout();
        window.location.href = '/';
      }
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'ანგარიშის წაშლა ვერ მოხერხდა.' });
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Password Update Card */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-5"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#7C3AED] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0B0719]">პაროლის შეცვლა</h2>
            <p className="text-xs text-[#777587]">
              გამოიყენეთ ძლიერი პაროლი (მინიმუმ 6 სიმბოლო) ანგარიშის დასაცავად.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#0B0719] mb-1">მიმდინარე პაროლი</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] border border-[#E2E8F0] text-sm text-[#0B0719] outline-none focus:border-[#7C3AED]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0B0719] mb-1">ახალი პაროლი</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] border border-[#E2E8F0] text-sm text-[#0B0719] outline-none focus:border-[#7C3AED]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0B0719] mb-1">გაიმეორეთ პაროლი</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] border border-[#E2E8F0] text-sm text-[#0B0719] outline-none focus:border-[#7C3AED]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="px-6 py-2.5 rounded-full bg-[#0B0719] hover:bg-[#1e293b] text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Lock className="w-4 h-4" />
            <span>{savingPassword ? 'იცვლება...' : 'პაროლის განახლება'}</span>
          </button>
        </div>
      </form>

      {/* 2. Active & Bound Devices (Max 4) */}
      <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[#0B0719]">აქტიური და მიბმული მოწყობილობები</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                  devicesOverview.activeCount >= devicesOverview.maxDevices
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-[#F4F4F6] text-[#6D28D9] border-indigo-200'
                }`}>
                  {devicesOverview.activeCount} / {devicesOverview.maxDevices}
                </span>
              </div>
              <p className="text-xs text-[#777587]">
                ერთ ანგარიშზე დაშვებულია მაქსიმუმ {devicesOverview.maxDevices} მოწყობილობა. ძველი მოწყობილობის წაშლით შეგიძლიათ გაათავისუფლოთ სლოტი.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadDevices}
            disabled={loadingDevices}
            className="px-3 py-1.5 rounded-xl bg-[#FAFAFB] hover:bg-[#F4F4F6] border border-[#E2E8F0] text-xs font-bold text-[#0B0719] flex items-center gap-1.5 self-start sm:self-center cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
            <span>განახლება</span>
          </button>
        </div>

        {loadingDevices && devicesOverview.devices.length === 0 ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#777587]">
            <Loader2 className="w-4 h-4 animate-spin text-[#7C3AED]" />
            <span>მოწყობილობები იტვირთება...</span>
          </div>
        ) : devicesOverview.devices.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#FAFAFB] border border-[#E2E8F0] text-xs text-[#777587] text-center">
            აქტიური მოწყობილობები ვერ მოიძებნა.
          </div>
        ) : (
          <div className="space-y-2.5">
            {devicesOverview.devices.map((dev) => {
              const DeviceIcon = dev.deviceType === 'Mobile'
                ? Smartphone
                : dev.deviceType === 'Tablet'
                  ? Tablet
                  : Monitor;
              const isRemoving = revokingDeviceId === dev.id;
              const formattedLastActive = dev.lastActiveAt
                ? new Date(dev.lastActiveAt).toLocaleString('ka-GE', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '—';

              return (
                <div
                  key={dev.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                    dev.isCurrentDevice
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-[#FAFAFB] border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      dev.isCurrentDevice
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-white border border-[#E2E8F0] text-[#7C3AED]'
                    }`}>
                      <DeviceIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs sm:text-sm font-bold text-[#0B0719] truncate">
                          {dev.deviceName}
                        </p>
                        {dev.isCurrentDevice && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                            ეს მოწყობილობა
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#777587]">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="w-3 h-3" />
                          IP: {dev.lastIpAddress || 'უცნობი'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          ბოლო აქტივობა: {formattedLastActive}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!dev.isCurrentDevice && (
                    <button
                      type="button"
                      disabled={isRemoving}
                      onClick={() => handleRevokeSingleDevice(dev)}
                      className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 self-start sm:self-center"
                    >
                      {isRemoving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      <span>გათიშვა</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Sessions & Privacy / Data Export */}
      <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-[#0B0719] pb-2 border-b border-[#E2E8F0]">
          სესიები და პირადი მონაცემები
        </h3>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAFAFB] border border-[#E2E8F0]">
          <div>
            <p className="text-xs sm:text-sm font-bold text-[#0B0719]">ყველა სხვა მოწყობილობიდან გამოსვლა</p>
            <p className="text-[11px] text-[#777587]">
              გააუქმეთ წვდომა ყველა სხვა ბრაუზერსა და მოწყობილობაზე, მიმდინარე სესიის შენარჩუნებით.
            </p>
          </div>
          <button
            type="button"
            disabled={revokingSessions}
            onClick={handleLogoutAllDevices}
            className="px-4 py-2 rounded-xl bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 self-start sm:self-center"
          >
            {revokingSessions ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
            <span>სესიების გაუქმება</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FAFAFB] border border-[#E2E8F0]">
          <div>
            <p className="text-xs sm:text-sm font-bold text-[#0B0719]">პირადი მონაცემების ექსპორტი (JSON)</p>
            <p className="text-[11px] text-[#777587]">
              ჩამოტვირთეთ თქვენი პროფილის, კურსების, სერტიფიკატებისა და გადახდების ასლი.
            </p>
          </div>
          <button
            type="button"
            disabled={exportingData}
            onClick={handleExportData}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#0B0719] border border-[#E2E8F0] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 self-start sm:self-center"
          >
            {exportingData ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>ჩამოტვირთვა</span>
          </button>
        </div>
      </div>

      {/* 3. Danger Zone — Account Deletion */}
      <div className="bg-rose-50/60 rounded-2xl p-6 border border-rose-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-rose-900">საშიში ზონა — ექაუნთის წაშლა</h3>
              <p className="text-xs text-rose-800/90 leading-relaxed">
                ანგარიშის წაშლის შემდეგ გაუქმდება ყველა აქტიური გამოწერა, შენახული ბარათი და წვდომა შეძენილ კურსებსა და სერტიფიკატებზე. მოქმედება შეუქცევადია.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDeleteEmail('');
              setDeletePassword('');
              setDeleteReason('');
              setShowDeleteModal(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-center"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>ექაუნთის წაშლა</span>
          </button>
        </div>
      </div>

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleDeleteAccount}
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-rose-200 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-rose-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold">ექაუნთის სამუდამოდ წაშლა</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#464555] leading-relaxed">
              დასადასტურებლად შეიყვანეთ თქვენი ანგარიშის ელ-ფოსტა (<strong className="text-[#0B0719]">{currentUser?.email}</strong>):
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#0B0719] mb-1">
                  თქვენი ელ-ფოსტა <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={deleteEmail}
                  onChange={(e) => setDeleteEmail(e.target.value)}
                  placeholder={currentUser?.email || 'you@example.com'}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-rose-50/40 border border-rose-200 text-sm text-[#0B0719] outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B0719] mb-1">
                  პაროლი (სურვილისამებრ, თუ პაროლით ხართ რეგისტრირებული)
                </label>
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] border border-[#E2E8F0] text-sm text-[#0B0719] outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B0719] mb-1">
                  წაშლის მიზეზი (არასავალდებულო)
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="მოკლე კომენტარი..."
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F4F4F6] border border-[#E2E8F0] text-xs text-[#0B0719] outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={deletingAccount}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0B0719] cursor-pointer"
              >
                გაუქმება
              </button>
              <button
                type="submit"
                disabled={deletingAccount}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>სამუდამოდ წაშლა</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
