import React, { useState, useEffect } from 'react';
import {
  Tag, Plus, Trash2, Power, Copy, Check, Percent, Calendar,
  Users, Search, Loader2, RefreshCw
} from 'lucide-react';
import { adminApi } from '../../services/api/adminApi';

export function AdminPromoCodesTab({ setActionMessage }) {
  const [promoCodes, setPromoCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [form, setForm] = useState({
    code: '',
    discountPercentage: 20,
    maxDiscountAmount: '',
    maxUsageCount: 500,
    validUntil: '',
  });

  const loadCodes = async () => {
    setLoading(true);
    try {
      const list = await adminApi.getPromoCodes();
      setPromoCodes(Array.isArray(list) ? list : []);
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'პრომო კოდების ჩატვირთვა ვერ მოხერხდა.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCodes();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    const cleanCode = form.code.trim().toUpperCase();
    if (!cleanCode) return;

    setCreating(true);
    try {
      const created = await adminApi.createPromoCode({
        code: cleanCode,
        discountPercentage: Number(form.discountPercentage) || 10,
        maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : null,
        maxUsageCount: Number(form.maxUsageCount) || 500,
        validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59Z`).toISOString() : null,
      });
      setPromoCodes((prev) => [created, ...prev]);
      setForm({ code: '', discountPercentage: 20, maxDiscountAmount: '', maxUsageCount: 500, validUntil: '' });
      setActionMessage?.({ type: 'success', text: `✓ პრომო კოდი „${created.code}“ (${created.discountPercentage}%) შეიქმნა.` });
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'პრომო კოდის შექმნა ვერ მოხერხდა.' });
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (promo) => {
    try {
      const updated = await adminApi.togglePromoCode(promo.id);
      setPromoCodes((prev) => prev.map((p) => (p.id === promo.id ? updated : p)));
      setActionMessage?.({
        type: 'success',
        text: updated.isActive ? `✓ კოდი ${updated.code} გააქტიურდა.` : `კოდი ${updated.code} დროებით გაითიშა.`,
      });
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'სტატუსის შეცვლა ვერ მოხერხდა.' });
    }
  };

  const handleDelete = async (promo) => {
    if (!window.confirm(`დარწმუნებული ხართ, რომ გსურთ პრომო კოდის „${promo.code}“ წაშლა?`)) return;
    try {
      await adminApi.deletePromoCode(promo.id);
      setPromoCodes((prev) => prev.filter((p) => p.id !== promo.id));
      setActionMessage?.({ type: 'success', text: `✓ კოდი „${promo.code}“ წაიშალა.` });
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'პრომო კოდის წაშლა ვერ მოხერხდა.' });
    }
  };

  const filtered = promoCodes.filter((p) =>
    !search.trim() || String(p.code || '').toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Create Promo Code Card */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-[26px] border border-[#E2E8F0] p-6 sm:p-7 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-poppins font-bold text-lg text-[#0B0719] flex items-center gap-2">
              <Tag className="w-5 h-5 text-[#6C2BFF]" />
              <span>ახალი პრომო კოდის შექმნა</span>
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              კოდი ავტომატურად ამოქმედდება გადახდის გვერდზე (`Checkout`).
            </p>
          </div>
          <button
            type="button"
            onClick={loadCodes}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-[#0B0719] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>განახლება</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">პრომო კოდი *</label>
            <input
              type="text"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="მაგ: UNARAI25"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs font-mono font-bold uppercase text-[#0B0719]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">ფასდაკლება (%) *</label>
            <div className="relative">
              <input
                type="number"
                min={1}
                max={100}
                required
                value={form.discountPercentage}
                onChange={(e) => setForm({ ...form, discountPercentage: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs font-bold text-[#0B0719]"
              />
              <Percent className="w-3.5 h-3.5 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">მაქს. ფასდაკლება (₾)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.maxDiscountAmount}
              onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
              placeholder="ულიმიტო"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs text-[#0B0719]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">გამოყენების ლიმიტი</label>
            <input
              type="number"
              min={1}
              value={form.maxUsageCount}
              onChange={(e) => setForm({ ...form, maxUsageCount: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs text-[#0B0719]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">მოქმედების ვადა</label>
            <input
              type="date"
              value={form.validUntil}
              onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs text-[#0B0719]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="px-6 py-2.5 rounded-full bg-[#6C2BFF] hover:bg-[#5B1DF0] text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{creating ? 'იქმნება...' : 'კოდის დამატება'}</span>
          </button>
        </div>
      </form>

      {/* Existing Promo Codes Table */}
      <div className="bg-white rounded-[26px] border border-[#E2E8F0] p-6 sm:p-7 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="font-poppins font-bold text-base text-[#0B0719]">
            აქტიური და არქივირებული კოდები ({filtered.length})
          </h4>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="კოდის ძებნა..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E8F0] text-xs outline-none focus:border-[#6C2BFF]"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#6C2BFF]" />
            <span>იტვირთება...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            პრომო კოდები ჯერ არ არის შექმნილი.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((promo) => {
              const expired = promo.validUntil && new Date(promo.validUntil) < new Date();
              const pctUsed = promo.maxUsageCount > 0
                ? Math.min(100, Math.round((promo.currentUsageCount / promo.maxUsageCount) * 100))
                : 0;
              return (
                <div
                  key={promo.id}
                  className={`rounded-2xl border p-4 space-y-3 transition-all ${
                    promo.isActive && !expired
                      ? 'bg-[#FAFAFB] border-zinc-200'
                      : 'bg-zinc-100/60 border-zinc-200/70 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-base text-[#0B0719] tracking-wide">
                          {promo.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(promo.code);
                            setCopiedId(promo.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="text-zinc-400 hover:text-[#6C2BFF] cursor-pointer"
                          title="კოპირება"
                        >
                          {copiedId === promo.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <p className="text-xs font-bold text-[#6C2BFF] mt-0.5">
                        -{promo.discountPercentage}% ფასდაკლება
                        {promo.maxDiscountAmount ? ` (მაქს. ₾${promo.maxDiscountAmount})` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        expired
                          ? 'bg-amber-100 text-amber-800'
                          : promo.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-zinc-200 text-zinc-700'
                      }`}
                    >
                      {expired ? 'ვადაგასული' : promo.isActive ? 'აქტიური' : 'გათიშული'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" /> გამოყენება: {promo.currentUsageCount} / {promo.maxUsageCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {promo.validUntil
                          ? new Date(promo.validUntil).toLocaleDateString('ka-GE')
                          : 'უვადო'}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-zinc-200 overflow-hidden">
                      <div className="h-full bg-[#6C2BFF] rounded-full" style={{ width: `${pctUsed}%` }} />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-zinc-200/70">
                    <button
                      type="button"
                      onClick={() => handleToggle(promo)}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-[11px] font-bold text-[#0B0719] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Power className="w-3 h-3" />
                      <span>{promo.isActive ? 'გათიშვა' : 'ჩართვა'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(promo)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="წაშლა"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default AdminPromoCodesTab;
