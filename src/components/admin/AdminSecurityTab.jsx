import React, { useState } from 'react';
import {
  ShieldAlert, ShieldCheck, AlertTriangle, RefreshCw, Search,
  Monitor, Smartphone, Tablet, Globe, Clock, LogOut, Ban,
  CheckCircle2, Eye, X, Loader2, Activity, Users
} from 'lucide-react';
import { adminApi } from '../../services/api/adminApi';

export function AdminSecurityTab({
  securityOverview,
  onReload,
  setActionMessage,
}) {
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [refreshing, setRefreshing] = useState(false);

  // User Inspection Modal state
  const [detailModal, setDetailModal] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Action busy state
  const [busyUserId, setBusyUserId] = useState(null);
  const [suspendDialog, setSuspendDialog] = useState(null);
  const [suspendReason, setSuspendReason] = useState('');

  const summary = securityOverview?.summary || {
    totalMonitoredAccounts: 0,
    highRiskUsersCount: 0,
    mediumRiskUsersCount: 0,
    concurrentBlocks7d: 0,
    takeovers7d: 0,
    deviceLimitBlocks7d: 0,
    suspendedAccountsCount: 0,
  };

  const accounts = securityOverview?.accounts || [];

  const filteredAccounts = accounts.filter((acc) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (acc.fullName || '').toLowerCase().includes(q) ||
      (acc.email || '').toLowerCase().includes(q) ||
      (acc.lastIpAddress || '').toLowerCase().includes(q);

    const matchesFilter =
      riskFilter === 'ALL' ||
      (riskFilter === 'HIGH' && acc.riskLevel === 'High') ||
      (riskFilter === 'MEDIUM' && acc.riskLevel === 'Medium') ||
      (riskFilter === 'SUSPENDED' && acc.isSuspended);

    return matchesSearch && matchesFilter;
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onReload?.();
    } finally {
      setRefreshing(false);
    }
  };

  const handleOpenDetail = async (userId) => {
    setLoadingDetail(true);
    setDetailModal({ loading: true, data: null });
    try {
      const detail = await adminApi.getUserSecurityDetail(userId);
      setDetailModal({ loading: false, data: detail });
    } catch (err) {
      setDetailModal(null);
      setActionMessage?.({ type: 'error', text: err?.message || 'დეტალების ჩატვირთვა ვერ მოხერხდა.' });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleRevokeSessions = async (account) => {
    setBusyUserId(account.userId);
    try {
      const res = await adminApi.revokeUserSessions(account.userId);
      setActionMessage?.({
        type: 'success',
        text: res?.message || `${account.fullName}-ის ყველა სესია და მოწყობილობა გაუქმდა.`,
      });
      await onReload?.();
      if (detailModal?.data?.userSummary?.userId === account.userId) {
        await handleOpenDetail(account.userId);
      }
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err?.message || 'სესიების გაუქმება ვერ მოხერხდა.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmSuspend = async (suspendFlag, targetUser, customReason = '') => {
    setBusyUserId(targetUser.userId);
    try {
      const res = await adminApi.setUserSuspension(targetUser.userId, suspendFlag, customReason);
      setActionMessage?.({
        type: 'success',
        text: res?.message || (suspendFlag ? 'ანგარიში დაიბლოკა.' : 'ანგარიში განიბლოკა.'),
      });
      setSuspendDialog(null);
      setSuspendReason('');
      await onReload?.();
      if (detailModal?.data?.userSummary?.userId === targetUser.userId) {
        await handleOpenDetail(targetUser.userId);
      }
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err?.message || 'სტატუსის შეცვლა ვერ მოხერხდა.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const getRiskBadge = (level, score, isSuspended) => {
    if (isSuspended) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-600 text-white">
          <Ban className="w-3 h-3" />
          დაბლოკილი ({score})
        </span>
      );
    }
    if (level === 'High') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">
          <ShieldAlert className="w-3 h-3" />
          მაღალი რისკი ({score})
        </span>
      );
    }
    if (level === 'Medium') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
          <AlertTriangle className="w-3 h-3" />
          საშუალო ({score})
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <ShieldCheck className="w-3 h-3" />
        ნორმალური ({score})
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-rose-100 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">მაღალი რისკის ექაუნთები</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black text-totc-navy">{summary.highRiskUsersCount}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            საშუალო რისკი: {summary.mediumRiskUsersCount}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">ერთდროული ყურების ბლოკი (7დ)</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black text-totc-navy">{summary.concurrentBlocks7d}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            მოწყობილობის გადმორთვა: {summary.takeovers7d}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">4-მოწყობილობის ლიმიტის ბლოკი</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
              <Monitor className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black text-totc-navy">{summary.deviceLimitBlocks7d}</div>
          <p className="text-[11px] text-slate-500 mt-1">მე-5+ მოწყობილობის მცდელობა (7დ)</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">დაბლოკილი ექაუნთები</span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Ban className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-black text-totc-navy">{summary.suspendedAccountsCount}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            სულ მონიტორინგში: {summary.totalMonitoredAccounts}
          </p>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ძებნა სახელით, ელ-ფოსტით ან IP-ით..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF8FF] border border-[#E2E8F0] text-xs sm:text-sm text-totc-navy outline-none focus:border-[#4F46E5]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL', label: 'ყველა' },
            { id: 'HIGH', label: 'მაღალი რისკი' },
            { id: 'MEDIUM', label: 'საშუალო' },
            { id: 'SUSPENDED', label: 'დაბლოკილები' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRiskFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                riskFilter === f.id
                  ? 'bg-totc-navy text-white'
                  : 'bg-[#FAF8FF] text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
              }`}
            >
              {f.label}
            </button>
          ))}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-3.5 py-1.5 rounded-xl bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#3525CD] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>განახლება</span>
          </button>
        </div>
      </div>

      {/* Monitored Accounts Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        {filteredAccounts.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-totc-navy">საეჭვო აქტივობა არ ფიქსირდება</p>
            <p className="text-xs text-slate-500">
              შერჩეული ფილტრით ან ბოლო 7 დღის განმავლობაში ანგარიშებზე ანომალია ვერ მოიძებნა.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8FF] border-b border-[#E2E8F0] text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">მომხმარებელი</th>
                  <th className="py-3.5 px-4">რისკი</th>
                  <th className="py-3.5 px-4">მიბმული მოწ.</th>
                  <th className="py-3.5 px-4">IP (24სთ / 7დ)</th>
                  <th className="py-3.5 px-4">ბლოკები (7დ)</th>
                  <th className="py-3.5 px-4">ინდიკატორები</th>
                  <th className="py-3.5 px-4 text-right">მოქმედება</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {filteredAccounts.map((acc) => {
                  const isBusy = busyUserId === acc.userId;
                  return (
                    <tr key={acc.userId} className="hover:bg-[#FAF8FF]/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-totc-navy">{acc.fullName}</div>
                        <div className="text-[11px] text-slate-500">{acc.email}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          ბოლო IP: {acc.lastIpAddress || '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {getRiskBadge(acc.riskLevel, acc.riskScore, acc.isSuspended)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-lg font-bold ${
                          acc.activeDevicesCount >= acc.maxDevices
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {acc.activeDevicesCount} / {acc.maxDevices}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-700">
                        <span className={acc.uniqueIps24h >= 3 ? 'text-rose-600 font-bold' : ''}>
                          {acc.uniqueIps24h}
                        </span>
                        {' / '}
                        <span>{acc.uniqueIps7d}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-[11px] text-slate-700">
                        <div>ვიდეო: <strong className={acc.concurrentBlocks7d > 0 ? 'text-rose-600' : ''}>{acc.concurrentBlocks7d}</strong></div>
                        <div>გადმორთვა: <strong>{acc.takeovers7d}</strong> | ლიმიტი: <strong className={acc.deviceLimitBlocks7d > 0 ? 'text-rose-600' : ''}>{acc.deviceLimitBlocks7d}</strong></div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        {acc.riskReasons && acc.riskReasons.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {acc.riskReasons.map((r, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-100 text-[10px] font-semibold"
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">ანომალია არ არის</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(acc.userId)}
                            className="p-2 rounded-lg bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#3525CD] cursor-pointer"
                            title="მოწყობილობები და ლოგები"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRevokeSessions(acc)}
                            className="p-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer disabled:opacity-50"
                            title="ყველა სესიის და მოწყობილობის გაუქმება"
                          >
                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                          </button>
                          {acc.isSuspended ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirmSuspend(false, acc)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              განბლოკვა
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setSuspendDialog(acc);
                                setSuspendReason('საეჭვო აქტივობა / ექაუნთის გაზიარება');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              დაბლოკვა
                            </button>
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

      {/* User Security Detail Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#E2E8F0] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between bg-[#FAF8FF]">
              <div>
                <h3 className="text-base font-extrabold text-totc-navy">
                  {detailModal.data?.userSummary?.fullName || 'უსაფრთხოების დეტალები'}
                </h3>
                <p className="text-xs text-slate-500">{detailModal.data?.userSummary?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {detailModal.loading || loadingDetail ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-[#4F46E5]" />
                  <span>იტვირთება...</span>
                </div>
              ) : (
                <>
                  {/* Devices List */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                      მიბმული და გათიშული მოწყობილობები ({detailModal.data?.devices?.length || 0})
                    </h4>
                    {(detailModal.data?.devices || []).length === 0 ? (
                      <p className="text-xs text-slate-500">მოწყობილობები არ ფიქსირდება.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {detailModal.data.devices.map((dev) => {
                          const DevIcon = dev.deviceType === 'Mobile'
                            ? Smartphone
                            : dev.deviceType === 'Tablet'
                              ? Tablet
                              : Monitor;
                          return (
                            <div
                              key={dev.id}
                              className={`p-3 rounded-xl border text-xs space-y-1 ${
                                dev.isRevoked
                                  ? 'bg-slate-50 border-slate-200 opacity-70'
                                  : 'bg-[#FAF8FF] border-indigo-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-totc-navy inline-flex items-center gap-1.5">
                                  <DevIcon className="w-4 h-4 text-[#4F46E5]" />
                                  {dev.deviceName}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  dev.isRevoked
                                    ? 'bg-slate-200 text-slate-600'
                                    : 'bg-emerald-100 text-emerald-700'
                                }`}>
                                  {dev.isRevoked ? 'გათიშული' : 'აქტიური'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-2">
                                <Globe className="w-3 h-3" /> {dev.lastIpAddress || '—'}
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-2">
                                <Clock className="w-3 h-3" /> ბოლო აქტივობა: {new Date(dev.lastActiveAt).toLocaleString('ka-GE')}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Security Event Timeline */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                      ბოლო უსაფრთხოების მოვლენები ({detailModal.data?.recentEvents?.length || 0})
                    </h4>
                    {(detailModal.data?.recentEvents || []).length === 0 ? (
                      <p className="text-xs text-slate-500">მოვლენები არ ფიქსირდება.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {detailModal.data.recentEvents.map((ev) => (
                          <div key={ev.id} className="p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
                            <div className="space-y-0.5">
                              <div className="font-bold text-totc-navy">{ev.eventLabel}</div>
                              {ev.details && <div className="text-[11px] text-slate-500">{ev.details}</div>}
                              <div className="text-[10px] text-slate-400">
                                {ev.deviceName || '—'} {ev.ipAddress ? `• IP: ${ev.ipAddress}` : ''}
                              </div>
                            </div>
                            <div className="text-[11px] text-slate-400 whitespace-nowrap">
                              {new Date(ev.createdAt).toLocaleString('ka-GE')}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Suspend Confirmation Modal */}
      {suspendDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Ban className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-totc-navy">ანგარიშის დროებითი დაბლოკვა</h3>
                  <p className="text-xs text-slate-500">{suspendDialog.fullName} ({suspendDialog.email})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSuspendDialog(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-totc-navy mb-1">დაბლოკვის მიზეზი</label>
              <input
                type="text"
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#FAF8FF] border border-[#E2E8F0] text-xs sm:text-sm outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendDialog(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                გაუქმება
              </button>
              <button
                type="button"
                disabled={busyUserId === suspendDialog.userId}
                onClick={() => handleConfirmSuspend(true, suspendDialog, suspendReason)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {busyUserId === suspendDialog.userId ? 'იბლოკება...' : 'დადასტურება და დაბლოკვა'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminSecurityTab;
