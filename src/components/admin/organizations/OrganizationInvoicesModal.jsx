import React, { useState, useEffect } from 'react';
import {
  AlertCircle, X, Receipt, CreditCard, RefreshCw
} from 'lucide-react';
import { adminOrganizationsApi } from '../../../services/api/organizationsApi';
import {
  formatDateKa,
  formatGel,
  getInvoiceStatusBadge,
} from './organizationHelpers';

export function OrganizationInvoicesModal({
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

export default OrganizationInvoicesModal;
