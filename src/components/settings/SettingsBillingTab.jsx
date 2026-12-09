import React, { useState, useEffect } from 'react';
import {
  CreditCard, Plus, Trash2, Star, Receipt, RotateCcw,
  Loader2, X, ShieldCheck, Copy, Check, CheckCircle2, AlertCircle
} from 'lucide-react';
import { api } from '../../services/api';

const BANK_PRESETS = ['TBC Bank', 'Bank of Georgia', 'Liberty Bank', 'სხვა ბანკი'];

function formatCardDigits(raw) {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

function formatExpiryInput(raw) {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function formatDateTimeKa(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ka-GE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatCurrencyAmount(amount, currency) {
  const num = Number(amount || 0).toFixed(2);
  return (currency || '').toUpperCase() === 'USD' ? `$${num}` : `₾${num}`;
}

export default function SettingsBillingTab({ currentUser, setNotice }) {
  const [methods, setMethods] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [orderFilter, setOrderFilter] = useState('all');
  const [copiedTx, setCopiedTx] = useState('');

  // Add card modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [cardNumber, setCardNumber] = useState('');
  const [expiryStr, setExpiryStr] = useState('');
  const [cardholderName, setCardholderName] = useState(currentUser?.fullName || '');
  const [bankLabel, setBankLabel] = useState('TBC Bank');
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [savingCard, setSavingCard] = useState(false);
  const [cardError, setCardError] = useState('');

  // Card action loading
  const [busyMethodId, setBusyMethodId] = useState(null);

  // Refund modal
  const [refundOrder, setRefundOrder] = useState(null);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  const loadBillingData = async () => {
    setLoading(true);
    try {
      const [methodsRes, ordersRes] = await Promise.all([
        api.payments.getMethods().catch(() => []),
        api.payments.getMyOrders().catch(() => []),
      ]);
      setMethods(Array.isArray(methodsRes) ? methodsRes : []);
      setOrders(Array.isArray(ordersRes) ? ordersRes : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBillingData();
  }, []);

  const handleAddCard = async (e) => {
    e.preventDefault();
    setCardError('');

    const cleanDigits = cardNumber.replace(/\D/g, '');
    if (cleanDigits.length < 13 || cleanDigits.length > 19) {
      setCardError('შეიყვანეთ ბარათის ვალიდური ნომერი (13–19 ციფრი).');
      return;
    }

    const expParts = expiryStr.split('/');
    const expMonth = parseInt(expParts[0], 10);
    const expYear = parseInt(expParts[1], 10);
    if (!expMonth || expMonth < 1 || expMonth > 12 || Number.isNaN(expYear)) {
      setCardError('მიუთითეთ მოქმედების ვადა ფორმატში MM/YY.');
      return;
    }

    if (!cardholderName.trim()) {
      setCardError('მიუთითეთ ბარათის მფლობელის სახელი და გვარი.');
      return;
    }

    setSavingCard(true);
    try {
      await api.payments.addMethod({
        cardNumber: cleanDigits,
        expiryMonth: expMonth,
        expiryYear: expYear,
        cardholderName: cardholderName.trim(),
        bankLabel,
        setAsDefault,
      });
      setShowAddModal(false);
      setCardNumber('');
      setExpiryStr('');
      setCardError('');
      await loadBillingData();
      setNotice?.({ type: 'success', text: 'გადახდის ბარათი წარმატებით დაემატა.' });
    } catch (err) {
      setCardError(err?.message || 'ბარათის შენახვა ვერ მოხერხდა.');
    } finally {
      setSavingCard(false);
    }
  };

  const handleSetDefault = async (methodId) => {
    setBusyMethodId(methodId);
    try {
      const updated = await api.payments.setDefaultMethod(methodId);
      setMethods(Array.isArray(updated) ? updated : []);
      setNotice?.({ type: 'success', text: 'ძირითადი გადახდის ბარათი განახლდა.' });
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'განახლება ვერ მოხერხდა.' });
    } finally {
      setBusyMethodId(null);
    }
  };

  const handleDeleteMethod = async (methodId) => {
    setBusyMethodId(methodId);
    try {
      await api.payments.deleteMethod(methodId);
      await loadBillingData();
      setNotice?.({ type: 'success', text: 'გადახდის ბარათი წაიშალა.' });
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'ბარათის წაშლა ვერ მოხერხდა.' });
    } finally {
      setBusyMethodId(null);
    }
  };

  const handleSubmitRefund = async (e) => {
    e.preventDefault();
    if (!refundOrder) return;
    if (!refundReason.trim()) {
      setNotice?.({ type: 'error', text: 'გთხოვთ მიუთითოთ თანხის დაბრუნების მიზეზი.' });
      return;
    }

    setSubmittingRefund(true);
    try {
      await api.payments.requestRefund(refundOrder.orderId, refundReason.trim());
      setRefundOrder(null);
      setRefundReason('');
      await loadBillingData();
      setNotice?.({ type: 'success', text: 'დაბრუნების მოთხოვნა გაიგზავნა ადმინისტრაციასთან.' });
    } catch (err) {
      setNotice?.({ type: 'error', text: err?.message || 'მოთხოვნის გაგზავნა ვერ მოხერხდა.' });
    } finally {
      setSubmittingRefund(false);
    }
  };

  const handleCopyTx = async (tx) => {
    if (!tx) return;
    try {
      await navigator.clipboard.writeText(tx);
      setCopiedTx(tx);
      setTimeout(() => setCopiedTx(''), 1800);
    } catch {
      // ignore
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (orderFilter === 'courses') return (o.orderType || '').toLowerCase() !== 'subscription';
    if (orderFilter === 'subscriptions') return (o.orderType || '').toLowerCase() === 'subscription';
    if (orderFilter === 'refunded') return o.paymentStatus === 'Refunded' || o.refundStatus === 'Pending';
    return true;
  });

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-10 border border-[#E2E8F0] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-[#6C2BFF] animate-spin" />
        <span className="text-xs text-[#777587]">იტვირთება ბარათები და გადახდების ისტორია...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Saved Payment Methods */}
      <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#6C2BFF] flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0B0719]">გადახდის მეთოდები</h2>
              <p className="text-xs text-[#777587]">დამატებული ბარათები კურსებისა და გამოწერის გადახდებისთვის.</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setCardError('');
              setShowAddModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#6C2BFF] hover:bg-[#5218E5] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ბარათის დამატება</span>
          </button>
        </div>

        {methods.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#F8F7FC] border border-dashed border-[#C7C4D8] text-center space-y-2">
            <p className="text-xs font-bold text-[#0B0719]">შენახული გადახდის ბარათი ჯერ არ გაქვთ</p>
            <p className="text-[11px] text-[#777587]">
              დაამატეთ Visa ან Mastercard ბარათი სწრაფი და მოსახერხებელი ანგარიშსწორებისთვის.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {methods.map((m) => (
              <div
                key={m.id}
                className={`p-3.5 sm:px-4 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                  m.isDefault ? 'bg-[#F8F7FC] border-indigo-300' : 'bg-white border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-8 rounded-lg bg-[#0B0719] text-white text-[10px] font-black tracking-wider flex items-center justify-center shrink-0 uppercase">
                    {m.brand}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-mono font-bold text-[#0B0719]">
                        •••• •••• •••• {m.last4}
                      </span>
                      {m.isDefault && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[#006C49] border border-emerald-200 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          ძირითადი
                        </span>
                      )}
                      {m.bankLabel && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[#464555] text-[10px] font-semibold">
                          {m.bankLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#777587] truncate">
                      {m.cardholderName} • მოქმედებს: {String(m.expiryMonth).padStart(2, '0')}/{String(m.expiryYear).slice(-2)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto shrink-0">
                  {!m.isDefault && (
                    <button
                      type="button"
                      disabled={busyMethodId === m.id}
                      onClick={() => handleSetDefault(m.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#F3F0FF] hover:bg-[#E2D9FF] text-[#5218E5] text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Star className="w-3 h-3" />
                      <span>ძირითადად</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyMethodId === m.id}
                    onClick={() => handleDeleteMethod(m.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                    title="ბარათის წაშლა"
                  >
                    {busyMethodId === m.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Payment History & Refunds */}
      <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#006C49] flex items-center justify-center">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0B0719]">გადახდების ისტორია</h2>
              <p className="text-xs text-[#777587]">ყველა ტრანზაქცია, ჩეკი და 14-დღიანი დაბრუნების სტატუსი.</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `ყველა (${orders.length})` },
              { id: 'courses', label: 'კურსები' },
              { id: 'subscriptions', label: 'გამოწერები' },
              { id: 'refunded', label: 'დაბრუნებული' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  orderFilter === f.id
                    ? 'bg-[#6C2BFF] text-white'
                    : 'bg-[#F3F0FF] text-[#464555] hover:bg-[#E2D9FF]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#F8F7FC] border border-[#E2E8F0] text-center space-y-1.5">
            <p className="text-xs font-bold text-[#0B0719]">ამ კატეგორიაში გადახდები არ მოიძებნა</p>
            <p className="text-[11px] text-[#777587]">კურსის ან გამოწერის შეძენის შემდეგ ჩეკები აქ გამოჩნდება.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((o) => {
              const isSub = (o.orderType || '').toLowerCase() === 'subscription';
              const isRefunded = o.paymentStatus === 'Refunded' || o.refundStatus === 'Approved';
              const isPendingRefund = o.refundStatus === 'Pending';
              const canRequestRefund = !isRefunded && !isPendingRefund && Boolean(o.eligibility?.isEligible);

              return (
                <div
                  key={o.orderId}
                  className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8F7FC]/60 hover:bg-white transition-colors space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          isSub ? 'bg-indigo-50 text-[#5218E5]' : 'bg-teal-50 text-[#006C49]'
                        }`}>
                          {isSub ? 'გამოწერა' : 'კურსი'}
                        </span>
                        <span className="text-xs text-[#777587] font-medium">
                          {formatDateTimeKa(o.createdAt)}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#0B0719] truncate">{o.itemTitle}</h4>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-black text-[#0B0719]">
                        {formatCurrencyAmount(o.amount, o.currency)}
                      </p>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isRefunded
                          ? 'bg-rose-50 text-rose-700'
                          : isPendingRefund
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-[#006C49]'
                      }`}>
                        {isRefunded ? 'დაბრუნებულია' : isPendingRefund ? 'მოთხოვნა განხილვაშია' : 'გადახდილია'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]/80 text-[11px]">
                    <div className="flex items-center gap-2 text-[#777587] min-w-0">
                      <span className="font-mono truncate max-w-[200px] sm:max-w-xs">
                        TX: {o.transactionId || o.orderId}
                      </span>
                      {(o.transactionId || o.orderId) && (
                        <button
                          type="button"
                          onClick={() => handleCopyTx(o.transactionId || o.orderId)}
                          className="p-1 rounded hover:bg-[#F3F0FF] text-[#6C2BFF] cursor-pointer"
                          title="ID-ის კოპირება"
                        >
                          {copiedTx === (o.transactionId || o.orderId) ? (
                            <Check className="w-3 h-3 text-[#006C49]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {canRequestRefund && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundReason('');
                            setRefundOrder(o);
                          }}
                          className="px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>თანხის დაბრუნება ({o.eligibility.daysRemaining} დღე)</span>
                        </button>
                      )}
                      {!canRequestRefund && !isRefunded && !isPendingRefund && o.eligibility?.blockReason && (
                        <span className="text-[11px] text-[#777587]">{o.eligibility.blockReason}</span>
                      )}
                      {o.refundStatus === 'Rejected' && o.refundAdminNote && (
                        <span className="text-[11px] text-rose-700 font-medium">
                          უარყოფა: {o.refundAdminNote}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Card Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddCard}
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E8F0] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B0719] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#6C2BFF]" />
                <span>ახალი ბარათის დამატება</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cardError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{cardError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#0B0719] mb-1">ბარათის ნომერი</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardDigits(e.target.value))}
                  placeholder="4242 4242 4242 4242"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] text-sm font-mono text-[#0B0719] outline-none focus:border-[#6C2BFF]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0B0719] mb-1">მოქმედების ვადა</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={expiryStr}
                    onChange={(e) => setExpiryStr(formatExpiryInput(e.target.value))}
                    placeholder="MM/YY"
                    maxLength={5}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] text-sm font-mono text-[#0B0719] outline-none focus:border-[#6C2BFF]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0B0719] mb-1">ბანკი (არასავალდებულო)</label>
                  <select
                    value={bankLabel}
                    onChange={(e) => setBankLabel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] text-xs font-semibold text-[#0B0719] outline-none focus:border-[#6C2BFF]"
                  >
                    {BANK_PRESETS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B0719] mb-1">ბარათის მფლობელი</label>
                <input
                  type="text"
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  placeholder="DAVIT BERIDZE"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] text-sm text-[#0B0719] outline-none focus:border-[#6C2BFF]"
                  required
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#0B0719] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={setAsDefault}
                  onChange={(e) => setSetAsDefault(e.target.checked)}
                  className="w-4 h-4 accent-[#6C2BFF]"
                />
                <span>დაყენდეს ძირითად გადახდის ბარათად</span>
              </label>

              <p className="text-[11px] text-[#777587] flex items-center gap-1.5 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#006C49] shrink-0" />
                <span>სრული ნომერი და CVV კოდი სერვერზე არ ინახება (ინახება მხოლოდ ბოლო 4 ციფრი).</span>
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0B0719] cursor-pointer"
              >
                გაუქმება
              </button>
              <button
                type="submit"
                disabled={savingCard}
                className="px-5 py-2 rounded-xl bg-[#6C2BFF] hover:bg-[#5218E5] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingCard && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>ბარათის შენახვა</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Request Modal */}
      {refundOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitRefund}
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E8F0] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B0719]">თანხის დაბრუნების მოთხოვნა</h3>
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#F8F7FC] border border-[#E2E8F0] text-xs space-y-1">
              <p className="font-bold text-[#0B0719]">{refundOrder.itemTitle}</p>
              <p className="text-[#777587]">
                თანხა: <strong className="text-[#0B0719]">{formatCurrencyAmount(refundOrder.amount, refundOrder.currency)}</strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B0719] mb-1">მიზეზი</label>
              <textarea
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="მოკლედ მიუთითეთ თანხის დაბრუნების მიზეზი..."
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F0FF] border border-[#E2E8F0] text-xs text-[#0B0719] outline-none focus:border-[#6C2BFF]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0B0719] cursor-pointer"
              >
                გაუქმება
              </button>
              <button
                type="submit"
                disabled={submittingRefund}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submittingRefund && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>მოთხოვნის გაგზავნა</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
