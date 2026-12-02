import React, { useState, useMemo } from 'react';
import {
  Clock, CheckCircle2, XCircle, AlertTriangle,
  Award, FileDown, CheckSquare
} from 'lucide-react';
import { api } from '../../services/api';

function formatWatchedTime(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds || 0)));
  if (sec === 0) return '0 წთ';
  if (sec < 60) return `${sec} წმ`;
  if (sec < 3600) {
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    return remSec > 0 ? `${mins} წთ ${remSec} წმ` : `${mins} წთ`;
  }
  return `${(sec / 3600).toFixed(1)} სთ`;
}

export function AdminOrdersTab({ stats, ordersList = [], onRefresh, setActionMessage }) {
  const [statusFilter, setStatusFilter] = useState('Paid');
  const [adminNotes, setAdminNotes] = useState({});
  const [processingOrderId, setProcessingOrderId] = useState(null);

  const counts = useMemo(() => {
    const paid = ordersList.filter(o => String(o.paymentStatus).toLowerCase() === 'paid').length;
    const pendingRefund = ordersList.filter(o => String(o.refundStatus || '').toLowerCase() === 'pending').length;
    const refunded = ordersList.filter(o =>
      String(o.paymentStatus).toLowerCase() === 'refunded' ||
      String(o.refundStatus || '').toLowerCase() === 'approved'
    ).length;
    const pending = ordersList.filter(o => String(o.paymentStatus).toLowerCase() === 'pending').length;
    return { all: ordersList.length, paid, pendingRefund, refunded, pending };
  }, [ordersList]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return ordersList;
    if (statusFilter === 'Paid') {
      return ordersList.filter(o => String(o.paymentStatus).toLowerCase() === 'paid');
    }
    if (statusFilter === 'PendingRefund') {
      return ordersList.filter(o => String(o.refundStatus || '').toLowerCase() === 'pending');
    }
    if (statusFilter === 'Refunded') {
      return ordersList.filter(o =>
        String(o.paymentStatus).toLowerCase() === 'refunded' ||
        String(o.refundStatus || '').toLowerCase() === 'approved'
      );
    }
    if (statusFilter === 'Pending') {
      return ordersList.filter(o => String(o.paymentStatus).toLowerCase() === 'pending');
    }
    return ordersList;
  }, [ordersList, statusFilter]);

  const getStatusBadge = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'paid') {
      return { label: 'დადასტურებული', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (s === 'refunded') {
      return { label: 'დაბრუნებული', cls: 'bg-slate-100 text-rose-700 border-rose-200' };
    }
    if (s === 'pending') {
      return { label: 'მოლოდინში', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
    return { label: status || 'გაუქმებული', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  };

  const handleProcessRefund = async (order, approve) => {
    const orderId = order.id;
    const note = (adminNotes[orderId] || '').trim();
    setProcessingOrderId(orderId);
    try {
      await api.admin.processOrderRefund(orderId, approve, note);
      setAdminNotes(prev => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      setActionMessage?.({
        type: 'success',
        text: approve
          ? `✓ შეკვეთის (#${orderId.substring(0, 8)}) თანხის დაბრუნება დამტკიცდა.`
          : `შეკვეთის (#${orderId.substring(0, 8)}) თანხის დაბრუნების მოთხოვნა უარყოფილია.`
      });
      if (typeof onRefresh === 'function') {
        await onRefresh();
      }
    } catch (err) {
      setActionMessage?.({
        type: 'error',
        text: err?.message || 'თანხის დაბრუნების დამუშავება ვერ მოხერხდა.'
      });
    } finally {
      setProcessingOrderId(null);
    }
  };

  const filterTabs = [
    { id: 'Paid', label: `დადასტურებული (${counts.paid})` },
    {
      id: 'PendingRefund',
      label: `დაბრუნების მოთხოვნები (${counts.pendingRefund})`,
      isAlert: counts.pendingRefund > 0
    },
    { id: 'Refunded', label: `დაბრუნებული (${counts.refunded})` },
    { id: 'ALL', label: `ყველა (${counts.all})` },
    { id: 'Pending', label: `მოლოდინში (${counts.pending})` },
  ];

  return (
    <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-poppins font-bold text-xl text-totc-navy">ფინანსური რეესტრი და შეკვეთები</h3>
          <p className="text-xs text-totc-gray">დადასტურებული Pro გამოწერები, კურსების შესყიდვები და 14-დღიანი დაბრუნების ბუფერი.</p>
        </div>

        <div className="text-right">
          <span className="text-xs font-bold text-totc-gray">სულ დამუშავებული: </span>
          <span className="font-poppins font-black text-lg text-emerald-600">
            ₾{stats ? Number(stats.totalRevenue).toLocaleString() : '0'}
          </span>
        </div>
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        {filterTabs.map(tab => {
          const isActive = statusFilter === tab.id;
          let cls = 'bg-white text-totc-gray border-[#E2E8F0] hover:border-gray-300';
          if (isActive) {
            cls = tab.isAlert
              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
              : 'bg-totc-navy text-white border-totc-navy';
          } else if (tab.isAlert) {
            cls = 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 shadow-2xs';
          }

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${cls}`}
            >
              {tab.isAlert && (
                <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-white' : 'bg-amber-500 animate-pulse'}`} />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-totc-gray font-bold uppercase tracking-wider text-[10px]">
              <th className="py-3 px-4">ტრანზაქცია / თარიღი</th>
              <th className="py-3 px-4">მომხმარებელი</th>
              <th className="py-3 px-4">პროდუქტი / თანხა</th>
              <th className="py-3 px-4">სტატუსი</th>
              <th className="py-3 px-4 min-w-[210px]">მოხმარება & მტკიცებულება</th>
              <th className="py-3 px-4 min-w-[260px]">14-დღიანი დაბრუნების დაცვა / ბუფერი</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 align-top">
            {filteredOrders.map(order => {
              const badge = getStatusBadge(order.paymentStatus);
              const isSub = order.orderType === 'Subscription';
              const payLower = String(order.paymentStatus || '').toLowerCase();
              const refundStatusLower = String(order.refundStatus || 'None').toLowerCase();
              const isRefunded = payLower === 'refunded' || refundStatusLower === 'approved';
              const isPaid = payLower === 'paid';
              const consumption = Math.min(100, Math.max(0, Number(order.consumptionPercent || 0)));
              const isProcessing = processingOrderId === order.id;

              return (
                <tr key={order.id} className="hover:bg-[#F2F3FF]/60 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-mono text-[11px] text-totc-navy font-semibold">
                      {order.transactionId ? order.transactionId.substring(0, 14) + '...' : order.id.substring(0, 8)}
                    </div>
                    <div className="text-[10px] text-totc-gray mt-0.5">
                      {new Date(order.createdAt).toLocaleString('ka-GE')}
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <p className="font-bold text-totc-navy">{order.userFullName}</p>
                    <p className="text-[10px] text-totc-gray">{order.userEmail}</p>
                  </td>

                  <td className="py-3.5 px-4 max-w-[220px]">
                    <p className="font-semibold text-totc-navy truncate" title={isSub ? 'Pro სრული წვდომა' : order.itemTitle}>
                      {isSub ? '⭐ Pro სრული წვდომა' : order.itemTitle}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        isSub ? 'bg-amber-100 text-amber-800' : 'bg-indigo-50 text-indigo-700'
                      }`}>
                        {isSub ? 'Pro გამოწერა' : 'კურსის ყიდვა'}
                      </span>
                      <span className={`font-poppins font-black text-xs ${
                        isRefunded
                          ? 'text-rose-500 line-through'
                          : isPaid
                            ? 'text-emerald-600'
                            : 'text-slate-500'
                      }`}>
                        ₾{Number(order.amount).toFixed(2)}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <span className={`inline-block px-2.5 py-1 rounded-full border text-[10px] font-black uppercase ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </td>

                  {/* Usage & Evidence */}
                  <td className="py-3.5 px-4 space-y-2">
                    {!isSub ? (
                      <>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={`font-bold ${consumption >= 20 ? 'text-emerald-700' : 'text-totc-navy'}`}>
                              {consumption.toFixed(0)}% ნანახი
                            </span>
                            <span className="text-totc-gray inline-flex items-center gap-1 font-medium">
                              <Clock className="w-3 h-3 text-slate-400" />
                              ⏱️ {formatWatchedTime(order.watchedSeconds)}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                consumption >= 20 ? 'bg-emerald-500' : 'bg-totc-teal'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(consumption > 0 ? 4 : 0, consumption))}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {order.hasCertificate && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              <Award className="w-2.5 h-2.5" />
                              სერტიფიკატი
                            </span>
                          )}
                          {order.hasPassedQuiz && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                              <CheckSquare className="w-2.5 h-2.5" />
                              ტესტი ჩაბარებული
                            </span>
                          )}
                          {order.hasDownloadedResources && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                              <FileDown className="w-2.5 h-2.5" />
                              მასალა ჩამოტვირთული
                            </span>
                          )}
                          {order.refundPolicyAccepted && (
                            <span
                              title={
                                order.refundPolicyAcceptedAt
                                  ? `თანხმობა: ${new Date(order.refundPolicyAcceptedAt).toLocaleString('ka-GE')}`
                                  : 'დაბრუნების პოლიტიკაზე თანხმობა დაფიქსირებულია'
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold cursor-help"
                            >
                              ✓ პოლიტიკაზე თანხმობა
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-1">
                        <span className="text-[11px] text-slate-400">გამოწერის პაკეტი</span>
                        {order.refundPolicyAccepted && (
                          <div>
                            <span
                              title={
                                order.refundPolicyAcceptedAt
                                  ? `თანხმობა: ${new Date(order.refundPolicyAcceptedAt).toLocaleString('ka-GE')}`
                                  : 'დაბრუნების პოლიტიკაზე თანხმობა დაფიქსირებულია'
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold cursor-help"
                            >
                              ✓ პოლიტიკაზე თანხმობა
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </td>

                  {/* 14-Day Refund Protection / Buffer */}
                  <td className="py-3.5 px-4 space-y-2">
                    {isRefunded ? (
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                          დაბრუნებული (Approved)
                        </span>
                        {order.refundReason && (
                          <p className="text-[11px] text-slate-600">
                            <span className="font-semibold">მიზეზი:</span> {order.refundReason}
                          </p>
                        )}
                        {order.refundAdminNote && (
                          <p className="text-[10px] text-slate-500">
                            <span className="font-semibold">ადმინის შენიშვნა:</span> {order.refundAdminNote}
                          </p>
                        )}
                      </div>
                    ) : isSub ? (
                      <span className="text-[11px] text-slate-400">—</span>
                    ) : !isPaid ? (
                      <span className="text-[11px] text-slate-400">გადახდის მოლოდინში</span>
                    ) : (
                      <div className="space-y-2">
                        {/* Eligibility & Buffer badges */}
                        {!order.isRefundEligible ? (
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                                🔒 დაბრუნება დაბლოკილია
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                ✓ ბუფერი გახსნილია
                              </span>
                            </div>
                            {order.refundBlockReason && (
                              <p className="text-[10px] text-slate-500 leading-snug">
                                {order.refundBlockReason}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              🟢 დაბრუნება დაშვებულია ({order.bufferDaysRemaining ?? 0} დღე)
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                              ⏳ 14-დღ. ბუფერში
                            </span>
                          </div>
                        )}

                        {/* Rejected state */}
                        {refundStatusLower === 'rejected' && (
                          <div className="p-2 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700">
                              <XCircle className="w-3 h-3" />
                              მოთხოვნა უარყოფილია (Rejected)
                            </span>
                            {order.refundReason && (
                              <p className="text-[10px] text-slate-600">მიზეზი: {order.refundReason}</p>
                            )}
                            {order.refundAdminNote && (
                              <p className="text-[10px] text-rose-700 font-medium">შენიშვნა: {order.refundAdminNote}</p>
                            )}
                          </div>
                        )}

                        {/* Pending refund review panel */}
                        {refundStatusLower === 'pending' && (
                          <div className="p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 space-y-2">
                            <div className="flex items-center gap-1 text-[10px] font-black text-amber-900 uppercase">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>დაბრუნების მოთხოვნა განხილვაშია</span>
                            </div>

                            {order.refundReason && (
                              <p className="text-[11px] text-slate-700 bg-white/80 p-2 rounded-lg border border-amber-100 leading-snug">
                                „{order.refundReason}“
                              </p>
                            )}

                            <input
                              type="text"
                              value={adminNotes[order.id] || ''}
                              onChange={(e) => setAdminNotes(prev => ({ ...prev, [order.id]: e.target.value }))}
                              placeholder="ადმინის შენიშვნა (არასავალდებულო)..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-[11px] text-totc-navy focus:outline-none focus:border-totc-teal"
                            />

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleProcessRefund(order, true)}
                                className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>დამტკიცება</span>
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleProcessRefund(order, false)}
                                className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition-colors inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>უარყოფა</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredOrders.length === 0 && (
          <div className="py-12 text-center text-totc-gray text-xs">
            {statusFilter === 'Paid'
              ? 'დადასტურებული შეკვეთები ჯერ არ დაფიქსირებულა.'
              : statusFilter === 'PendingRefund'
                ? 'თანხის დაბრუნების მოლოდინე მოთხოვნები არ არის.'
                : statusFilter === 'Refunded'
                  ? 'დაბრუნებული შეკვეთები ჯერ არ დაფიქსირებულა.'
                  : 'შეკვეთები ჯერ არ დაფიქსირებულა.'}
          </div>
        )}
      </div>
    </div>
  );
}
export default AdminOrdersTab;
