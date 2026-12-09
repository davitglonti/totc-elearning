import React from 'react';
import {
  CheckCircle, Clock, Award, AlertCircle, Compass, X,
  Receipt, ShieldCheck, FileDown, CheckSquare, XCircle
} from 'lucide-react';
import { formatWatchedTime } from '../../../utils/formatters';

export function StudentOrdersTab({
  orders,
  filteredOrders,
  ordersLoading,
  refundOrderId,
  setRefundOrderId,
  refundReasonText,
  setRefundReasonText,
  refundSubmitting,
  refundNotice,
  setRefundNotice,
  handleSubmitRefund,
  setActivePage,
}) {
  return (
    <div className="space-y-6 animate-in fade-in">
      {refundNotice && (
        <div className={`p-4 rounded-2xl flex items-center justify-between border ${
          refundNotice.type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-rose-50 text-rose-800 border-rose-200'
        }`}>
          <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
            {refundNotice.type === 'success'
              ? <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              : <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />}
            <span>{refundNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setRefundNotice(null)}
            className="text-gray-400 hover:text-gray-600 ml-4"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {ordersLoading && orders.length === 0 ? (
        <div className="py-20 text-center space-y-4">
          <div className="w-10 h-10 border-4 border-totc-teal border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-totc-gray text-sm">იტვირთება თქვენი შესყიდვების ისტორია...</p>
        </div>
      ) : filteredOrders.length > 0 ? (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const refundStatus = String(order.refundStatus || 'None').toLowerCase();
            const paymentStatus = String(order.paymentStatus || '').toLowerCase();
            const isSub = order.orderType === 'Subscription';
            const el = order.eligibility;
            const consumption = Math.min(100, Math.max(0, Number(el?.consumptionPercent ?? 0)));
            const maxAllowed = Number(el?.maxAllowedConsumptionPercent ?? 20);
            const isRefundFormOpen = refundOrderId === order.orderId;

            return (
              <div
                key={order.orderId}
                className="bg-white rounded-[24px] p-6 border border-[#E2E8F0] shadow-sm hover:shadow-md transition-all space-y-5"
              >
                {/* Top row: Title, Type, Price, Date, Policy consent */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        isSub ? 'bg-amber-100 text-amber-800' : 'bg-indigo-50 text-indigo-700'
                      }`}>
                        {isSub ? 'Pro გამოწერა' : 'კურსის შეძენა'}
                      </span>
                      {order.refundPolicyAccepted && (
                        <span
                          title={
                            order.refundPolicyAcceptedAt
                              ? `თანხმობის დრო: ${new Date(order.refundPolicyAcceptedAt).toLocaleString('ka-GE')}`
                              : 'დაბრუნების პოლიტიკაზე თანხმობა დადასტურებულია'
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          ✓ დაბრუნების პოლიტიკაზე თანხმობა
                        </span>
                      )}
                      {order.transactionId && (
                        <span className="font-mono text-[11px] text-totc-gray bg-[#F2F3FF] px-2 py-0.5 rounded border border-slate-200">
                          {order.transactionId}
                        </span>
                      )}
                    </div>

                    <h3 className="font-poppins font-bold text-lg text-totc-navy">
                      {isSub ? '⭐ Pro სრული წვდომა' : order.itemTitle}
                    </h3>
                    <p className="text-xs text-totc-gray">
                      შეძენის თარიღი: {new Date(order.createdAt).toLocaleString('ka-GE')}
                    </p>
                  </div>

                  <div className="flex items-center lg:flex-col lg:items-end justify-between gap-2 shrink-0">
                    <span className={`font-poppins font-black text-2xl ${
                      paymentStatus === 'refunded' || refundStatus === 'approved'
                        ? 'text-slate-400 line-through'
                        : 'text-totc-navy'
                    }`}>
                      {order.currency && order.currency !== 'GEL' ? `${order.currency} ` : '₾'}
                      {Number(order.amount || 0).toFixed(2)}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase ${
                      paymentStatus === 'paid'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : paymentStatus === 'refunded'
                          ? 'bg-slate-100 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {paymentStatus === 'paid'
                        ? 'გადახდილია'
                        : paymentStatus === 'refunded'
                          ? 'თანხა დაბრუნებულია'
                          : order.paymentStatus}
                    </span>
                  </div>
                </div>

                {/* Middle: Real-time consumption & evidence */}
                {el && !isSub && (
                  <div className="p-4 rounded-2xl bg-[#F2F3FF]/80 border border-slate-100 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-bold text-totc-navy">
                        <span>კურსის მოხმარება:</span>
                        <span className={consumption >= maxAllowed ? 'text-amber-700' : 'text-totc-teal'}>
                          {consumption.toFixed(0)}%
                        </span>
                        <span className="text-[11px] font-medium text-totc-gray">
                          (დასაშვები ზღვარი: &lt;{maxAllowed}%)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-totc-gray font-medium">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-totc-teal" />
                          ⏱️ {formatWatchedTime(el.watchedSeconds)}
                        </span>
                        {el.totalLessonsCount != null && (
                          <span>
                            {el.completedLessonsCount || 0} / {el.totalLessonsCount} ლექცია
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="w-full h-2 bg-gray-200/70 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          consumption >= maxAllowed ? 'bg-amber-500' : 'bg-totc-teal'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(consumption > 0 ? 3 : 0, consumption))}%` }}
                      />
                    </div>

                    {(el.hasCertificate || el.hasPassedQuiz || el.hasDownloadedResources) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {el.hasCertificate && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            <Award className="w-3 h-3" />
                            სერტიფიკატი გაცემულია
                          </span>
                        )}
                        {el.hasPassedQuiz && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                            <CheckSquare className="w-3 h-3" />
                            ტესტი ჩაბარებულია
                          </span>
                        )}
                        {el.hasDownloadedResources && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                            <FileDown className="w-3 h-3" />
                            მასალები ჩამოტვირთულია
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom: Refund Status / Eligibility / Request Form */}
                <div className="space-y-3">
                  {refundStatus === 'pending' ? (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold">
                          <Clock className="w-3.5 h-3.5" />
                          მოთხოვნა განხილვაშია
                        </span>
                        {order.refundRequestedAt && (
                          <span className="text-[11px] text-amber-800">
                            გაგზავნილია: {new Date(order.refundRequestedAt).toLocaleString('ka-GE')}
                          </span>
                        )}
                      </div>
                      {order.refundReason && (
                        <p className="text-xs text-amber-950 pt-1">
                          <span className="font-semibold">თქვენი მიზეზი:</span> {order.refundReason}
                        </p>
                      )}
                    </div>
                  ) : refundStatus === 'approved' || paymentStatus === 'refunded' ? (
                    <div className="p-4 rounded-2xl bg-[#F2F3FF] border border-slate-200 space-y-1.5">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                        <CheckCircle className="w-3.5 h-3.5" />
                        თანხა დაბრუნებულია
                      </span>
                      {order.refundAdminNote && (
                        <p className="text-xs text-slate-600 pt-1">
                          <span className="font-semibold">ადმინისტრაციის შენიშვნა:</span> {order.refundAdminNote}
                        </p>
                      )}
                    </div>
                  ) : refundStatus === 'rejected' ? (
                    <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold">
                        <XCircle className="w-3.5 h-3.5" />
                        მოთხოვნა უარყოფილია
                      </span>
                      {order.refundAdminNote && (
                        <p className="text-xs text-rose-900 pt-1">
                          <span className="font-semibold">ადმინისტრაციის კომენტარი:</span> {order.refundAdminNote}
                        </p>
                      )}
                      {order.refundReason && (
                        <p className="text-[11px] text-rose-700/80">
                          გაგზავნილი მიზეზი: {order.refundReason}
                        </p>
                      )}
                    </div>
                  ) : el?.isEligible ? (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                            🟢 დაბრუნება ხელმისაწვდომია
                          </span>
                          <span className="text-totc-gray font-medium">
                            დარჩენილი ვადა: <strong className="text-totc-navy">{el.daysRemaining ?? el.refundBufferDays ?? 14} დღე</strong>
                          </span>
                        </div>

                        {!isRefundFormOpen && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundOrderId(order.orderId);
                              setRefundReasonText('');
                              setRefundNotice(null);
                            }}
                            className="px-5 py-2.5 rounded-full bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 font-bold text-xs transition-all cursor-pointer shrink-0"
                          >
                            თანხის დაბრუნების მოთხოვნა
                          </button>
                        )}
                      </div>

                      {isRefundFormOpen && (
                        <form
                          onSubmit={(e) => handleSubmitRefund(e, order.orderId)}
                          className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-3"
                        >
                          <label className="block text-xs font-bold text-totc-navy">
                            გთხოვთ მიუთითოთ თანხის დაბრუნების მიზეზი:
                          </label>
                          <textarea
                            rows={3}
                            required
                            value={refundReasonText}
                            onChange={(e) => setRefundReasonText(e.target.value)}
                            placeholder="მაგ: კურსის შინაარსი არ შეესაბამება ჩემს მიმდინარე დონეს..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy focus:outline-none focus:border-totc-teal"
                          />
                          <div className="flex flex-wrap items-center gap-2 justify-end">
                            <button
                              type="button"
                              disabled={refundSubmitting}
                              onClick={() => {
                                setRefundOrderId(null);
                                setRefundReasonText('');
                              }}
                              className="px-4 py-2 rounded-full bg-white border border-[#E2E8F0] text-totc-gray hover:text-totc-navy text-xs font-semibold transition-colors cursor-pointer"
                            >
                              გაუქმება
                            </button>
                            <button
                              type="submit"
                              disabled={refundSubmitting}
                              className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              {refundSubmitting ? 'იგზავნება...' : 'მოთხოვნის გაგზავნა'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-[#F2F3FF] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/70 text-slate-700 text-xs font-bold self-start">
                        🔒 დაბრუნება დაბლოკილია
                      </span>
                      {el?.blockReason && (
                        <span className="text-xs text-slate-600 font-medium">
                          {el.blockReason}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-10 sm:p-12 text-center border border-[#E2E8F0] shadow-xs space-y-4">
          <div className="w-20 h-20 rounded-full bg-slate-100 text-totc-navy mx-auto flex items-center justify-center">
            <Receipt className="w-10 h-10 stroke-[1.5]" />
          </div>
          <div className="space-y-2">
            <h3 className="font-poppins font-bold text-2xl text-totc-navy">
              შესყიდვები ჯერ არ ფიქსირდება
            </h3>
            <p className="font-poppins text-totc-gray text-sm max-w-md mx-auto">
              აქ გამოჩნდება თქვენი შეძენილი კურსები, გამოწერები, 14-დღიანი დაბრუნების სტატუსი და მოხმარების პროგრესი.
            </p>
          </div>
          <button
            onClick={() => setActivePage('courses')}
            className="px-8 py-3.5 rounded-full font-bold text-sm bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-md inline-flex items-center gap-2 cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>კურსების დათვალიერება</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default StudentOrdersTab;
