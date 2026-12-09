import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Handshake,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { api, resolveBackendUrl } from '../../services/api';

const GRADIENT_PRESETS = [
  { label: 'ინდიგო', from: '#6D28D9', to: '#6366F1' },
  { label: 'ზურმუხტი', from: '#0D9488', to: '#00C896' },
  { label: 'ნარინჯისფერი', from: '#FF6B00', to: '#FF9E2C' },
  { label: 'ლურჯი', from: '#00AEEF', to: '#2563EB' },
  { label: 'იისფერი', from: '#6D28D9', to: '#EC4899' },
  { label: 'ალისფერი', from: '#E11D48', to: '#F97316' },
];

const createEmptyPartner = () => ({
  id: '',
  name: '',
  monogram: '',
  logoUrl: '',
  categoryLabel: 'კორპორატიული პარტნიორი',
  since: String(new Date().getFullYear()),
  accentFrom: '#6D28D9',
  accentTo: '#6366F1',
  featured: false,
  isActive: true,
  metrics: [],
  quote: '',
  quoteAuthor: '',
});

export default function AdminPartnersTab({ setActivePage }) {
  const { settings, updatePartners } = useSettings();
  const [partners, setPartners] = useState(() =>
    Array.isArray(settings?.partners) ? settings.partners : []
  );
  const [editingIndex, setEditingIndex] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(createEmptyPartner);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (Array.isArray(settings?.partners)) {
      setPartners(settings.partners);
    }
  }, [settings?.partners]);

  const persistPartners = async (nextList, successMsg = 'პარტნიორების სია შენახულია.') => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updatePartners(nextList);
      setPartners(nextList);
      setNotice(successMsg);
      setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      setError(err?.message || 'პარტნიორების შენახვა ვერ მოხერხდა.');
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = () => {
    setEditingIndex(null);
    setForm(createEmptyPartner());
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (idx) => {
    const p = partners[idx];
    if (!p) return;
    setEditingIndex(idx);
    setForm({
      ...createEmptyPartner(),
      ...p,
    });
    setError('');
    setModalOpen(true);
  };

  const handleUploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setError('');
    try {
      const res = await api.categories.uploadIcon(file);
      const url = res?.url || res?.iconUrl || '';
      if (!url) throw new Error('სურათის მისამართი ვერ დაბრუნდა.');
      setForm((prev) => ({ ...prev, logoUrl: url }));
    } catch (err) {
      setError(err?.message || 'ლოგოს ატვირთვა ვერ მოხერხდა.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSavePartner = async (e) => {
    e.preventDefault();
    setError('');

    const cleanName = form.name.trim();
    if (!cleanName) {
      setError('გთხოვთ მიუთითოთ კომპანიის დასახელება.');
      return;
    }

    const fallbackMonogram = cleanName
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || cleanName.slice(0, 3).toUpperCase();

    const item = {
      ...form,
      id: form.id || `partner_${Date.now()}`,
      name: cleanName,
      monogram: (form.monogram || fallbackMonogram).trim().slice(0, 6).toUpperCase(),
      logoUrl: (form.logoUrl || '').trim(),
      categoryLabel: (form.categoryLabel || 'კორპორატიული პარტნიორი').trim(),
      since: (form.since || String(new Date().getFullYear())).trim(),
      quote: (form.quote || '').trim(),
      quoteAuthor: (form.quoteAuthor || '').trim(),
    };

    const nextList = [...partners];
    if (editingIndex !== null && editingIndex >= 0 && editingIndex < nextList.length) {
      nextList[editingIndex] = item;
    } else {
      nextList.push(item);
    }

    await persistPartners(
      nextList,
      editingIndex !== null ? 'პარტნიორი განახლდა.' : 'ახალი პარტნიორი დაემატა.'
    );
    setModalOpen(false);
  };

  const handleDelete = async (idx) => {
    const target = partners[idx];
    if (!target) return;
    if (!window.confirm(`წავშალოთ პარტნიორი „${target.name}“?`)) return;
    const nextList = partners.filter((_, i) => i !== idx);
    await persistPartners(nextList, 'პარტნიორი წაიშალა.');
  };

  const handleToggleActive = async (idx) => {
    const nextList = partners.map((p, i) =>
      i === idx ? { ...p, isActive: p.isActive === false } : p
    );
    await persistPartners(nextList, 'სტატუსი განახლდა.');
  };

  const handleMove = async (idx, dir) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= partners.length) return;
    const nextList = [...partners];
    const [moved] = nextList.splice(idx, 1);
    nextList.splice(targetIdx, 0, moved);
    await persistPartners(nextList, 'თანმიმდევრობა განახლდა.');
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-3xl border border-[#E2E8F0] p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#6D28D9]">
            <Handshake className="w-4 h-4" />
            <span>პარტნიორების მართვა (CMS)</span>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-[#0B0719]">
            პარტნიორი კომპანიების სია ({partners.length})
          </h3>
          <p className="text-xs text-[#464555]">
            აქ დამატებული ან შეცვლილი კომპანიები ინახება ბაზაში და ავტომატურად აისახება „პარტნიორების“ გვერდზე.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {typeof setActivePage === 'function' && (
            <button
              type="button"
              onClick={() => {
                setActivePage('partners');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-4 py-2.5 rounded-xl bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] text-xs font-bold transition-colors cursor-pointer"
            >
              გვერდის ნახვა
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#7C3AED] text-white text-xs font-bold shadow-sm transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>პარტნიორის დამატება</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && !modalOpen && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Partner Cards List */}
      {partners.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-[#CBD5E1] p-12 text-center space-y-3">
          <Handshake className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-[#0B0719]">პარტნიორები ჯერ არ არის დამატებული</p>
          <button
            type="button"
            onClick={openAddModal}
            className="px-5 py-2.5 rounded-xl bg-[#6D28D9] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>პირველი პარტნიორის დამატება</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {partners.map((partner, idx) => {
            const active = partner.isActive !== false;
            return (
              <div
                key={partner.id || `${partner.name}_${idx}`}
                className={`bg-white rounded-2xl border p-4 shadow-2xs flex flex-col justify-between gap-4 transition-all ${
                  active ? 'border-[#E2E8F0]' : 'border-slate-200 opacity-65 bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {partner.logoUrl ? (
                      <img
                        src={resolveBackendUrl(partner.logoUrl)}
                        alt={partner.name}
                        className="w-12 h-12 rounded-xl object-contain bg-white border border-[#E2E8F0] p-1.5 shrink-0"
                      />
                    ) : (
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-black text-xs tracking-wider shadow-sm shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${partner.accentFrom || '#6D28D9'}, ${partner.accentTo || '#6366F1'})`,
                        }}
                      >
                        {partner.monogram || partner.name.slice(0, 3).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-[#0B0719] truncate">{partner.name}</h4>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {partner.featured && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Hero</span>
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {active ? 'აქტიური' : 'დამალული'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0 || saving}
                      title="ზემოთ აწევა"
                      className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#464555] hover:bg-[#F4F4F6] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === partners.length - 1 || saving}
                      title="ქვემოთ ჩამოწევა"
                      className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#464555] hover:bg-[#F4F4F6] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(idx)}
                      disabled={saving}
                      title={active ? 'დამალვა' : 'გამოჩენა'}
                      className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#464555] hover:bg-[#F4F4F6] cursor-pointer"
                    >
                      {active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(idx)}
                      disabled={saving}
                      title="რედაქტირება"
                      className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#6D28D9] hover:bg-[#F4F4F6] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(idx)}
                      disabled={saving}
                      title="წაშლა"
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[90] bg-[#0B0719]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-3xl border border-[#E2E8F0] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h4 className="font-black text-base text-[#0B0719]">
                {editingIndex !== null ? 'პარტნიორის რედაქტირება' : 'ახალი პარტნიორის დამატება'}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#777587] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePartner} className="p-6 space-y-4 overflow-y-auto">
              {/* Live Preview */}
              <div className="p-4 rounded-2xl bg-[#FAFAFB] border border-[#E2E8F0] flex items-center gap-3.5">
                {form.logoUrl ? (
                  <img
                    src={resolveBackendUrl(form.logoUrl)}
                    alt={form.name || 'Preview'}
                    className="w-14 h-14 rounded-2xl object-contain bg-white border border-[#E2E8F0] p-1.5 shrink-0"
                  />
                ) : (
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-black text-sm tracking-wider shadow-md shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${form.accentFrom}, ${form.accentTo})`,
                    }}
                  >
                    {(form.monogram || form.name.slice(0, 3) || 'Unario').toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-[#777587]">ბარათის პრევიუ</p>
                  <p className="font-extrabold text-base text-[#0B0719]">
                    {form.name || 'კომპანიის დასახელება'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-bold text-[#0B0719]">
                    კომპანიის დასახელება *
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="მაგ: TBC ბანკი"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#7C3AED] text-sm outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0B0719]">
                    მონოგრამა (ლოგო)
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={form.monogram}
                    onChange={(e) => setForm((p) => ({ ...p, monogram: e.target.value.toUpperCase() }))}
                    placeholder="მაგ: TBC"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#7C3AED] text-sm uppercase outline-none"
                  />
                </div>
              </div>

              {/* Optional Image Logo Upload */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0B0719]">
                  ლოგოს სურათი (არასავალდებულო — თუ არ ატვირთავთ, გამოჩნდება მონოგრამა)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] hover:border-[#7C3AED] bg-[#FAFAFB] text-xs font-bold text-[#6D28D9] inline-flex items-center gap-1.5 cursor-pointer">
                    {uploadingLogo ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploadingLogo ? 'იტვირთება...' : 'სურათის ატვირთვა'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadLogo}
                      disabled={uploadingLogo}
                      className="hidden"
                    />
                  </label>
                  {form.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))}
                      className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>სურათის მოშორება</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Gradient Colors */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0B0719]">ფერის თემა</label>
                <div className="flex flex-wrap items-center gap-2">
                  {GRADIENT_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, accentFrom: preset.from, accentTo: preset.to }))
                      }
                      title={preset.label}
                      className={`w-7 h-7 rounded-lg border-2 transition-transform cursor-pointer ${
                        form.accentFrom === preset.from
                          ? 'border-[#0B0719] scale-110'
                          : 'border-white shadow-xs'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${preset.from}, ${preset.to})`,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Visibility & Hero Featured Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive !== false}
                    onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                    className="rounded text-[#6D28D9]"
                  />
                  <span className="text-xs font-bold text-[#0B0719]">გამოჩნდეს გვერდზე</span>
                </label>

                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.featured)}
                    onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))}
                    className="rounded text-[#6D28D9]"
                  />
                  <span className="text-xs font-bold text-[#0B0719]">Hero ბლოკში ჩვენება</span>
                </label>
              </div>

              {form.featured && (
                <div className="space-y-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={form.categoryLabel}
                      onChange={(e) => setForm((p) => ({ ...p, categoryLabel: e.target.value }))}
                      placeholder="სექტორი (მაგ: ბანკინგი)"
                      className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs outline-none bg-white"
                    />
                    <input
                      type="text"
                      value={form.since}
                      onChange={(e) => setForm((p) => ({ ...p, since: e.target.value }))}
                      placeholder="პარტნიორობის წელი"
                      className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs outline-none bg-white"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={form.quote}
                    onChange={(e) => setForm((p) => ({ ...p, quote: e.target.value }))}
                    placeholder="პარტნიორის შეფასება Hero ბლოკისთვის..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs outline-none bg-white resize-none"
                  />
                  <input
                    type="text"
                    value={form.quoteAuthor}
                    onChange={(e) => setForm((p) => ({ ...p, quoteAuthor: e.target.value }))}
                    placeholder="ავტორი / დეპარტამენტი"
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs outline-none bg-white"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-[#464555] text-xs font-bold cursor-pointer"
                >
                  გაუქმება
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingLogo}
                  className="px-5 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>შენახვა</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
