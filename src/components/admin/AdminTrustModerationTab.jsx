import React, { useState, useEffect } from 'react';
import {
  Award, Star, Search, Trash2, ExternalLink, Loader2, RefreshCw, ShieldCheck
} from 'lucide-react';
import { adminApi } from '../../services/api/adminApi';

export function AdminTrustModerationTab({ setActionMessage, setActivePage }) {
  const [subTab, setSubTab] = useState('certificates'); // 'certificates' | 'reviews'
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [certificates, setCertificates] = useState([]);
  const [reviews, setReviews] = useState([]);

  const loadData = async (q = search) => {
    setLoading(true);
    try {
      const [certsRes, revRes] = await Promise.all([
        adminApi.getCertificates(q),
        adminApi.getReviews(q),
      ]);
      setCertificates(Array.isArray(certsRes) ? certsRes : []);
      setReviews(Array.isArray(revRes) ? revRes : []);
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'მონაცემების ჩატვირთვა ვერ მოხერხდა.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData('');
  }, []);

  const handleRevokeCertificate = async (cert) => {
    if (!window.confirm(`დარწმუნებული ხართ, რომ გსურთ სერტიფიკატის (${cert.certificateNumber}) გაუქმება?`)) return;
    try {
      await adminApi.revokeCertificate(cert.id);
      setCertificates((prev) => prev.filter((c) => c.id !== cert.id));
      setActionMessage?.({ type: 'success', text: `✓ სერტიფიკატი ${cert.certificateNumber} გაუქმდა.` });
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'სერტიფიკატის გაუქმება ვერ მოხერხდა.' });
    }
  };

  const handleDeleteReview = async (rev) => {
    if (!window.confirm(`წავშალოთ მომხმარებლის (${rev.userName}) შეფასება?`)) return;
    try {
      await adminApi.deleteReview(rev.id);
      setReviews((prev) => prev.filter((r) => r.id !== rev.id));
      setActionMessage?.({ type: 'success', text: '✓ შეფასება წაიშალა და კურსის რეიტინგი განახლდა.' });
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'შეფასების წაშლა ვერ მოხერხდა.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search Controls */}
      <div className="bg-white rounded-[26px] border border-[#E2E8F0] p-6 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('certificates')}
              className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all ${
                subTab === 'certificates'
                  ? 'bg-[#0B0719] text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>გაცემული სერტიფიკატები ({certificates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('reviews')}
              className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all ${
                subTab === 'reviews'
                  ? 'bg-[#0B0719] text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              <Star className="w-4 h-4" />
              <span>კურსის შეფასებები ({reviews.length})</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadData(search);
            }}
            className="flex items-center gap-2 w-full lg:w-auto"
          >
            <div className="relative flex-1 lg:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="სერიული #, სტუდენტი ან კურსი..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E8F0] text-xs outline-none focus:border-[#6C2BFF]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-[#6C2BFF] hover:bg-[#5B1DF0] text-white text-xs font-bold cursor-pointer"
            >
              ძებნა
            </button>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                loadData('');
              }}
              className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer"
              title="განახლება"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </form>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#6C2BFF]" />
            <span>იტვირთება...</span>
          </div>
        ) : subTab === 'certificates' ? (
          certificates.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">სერტიფიკატები ვერ მოიძებნა.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500 uppercase text-[11px]">
                    <th className="py-3 pr-3">სერიული #</th>
                    <th className="py-3 pr-3">სტუდენტი</th>
                    <th className="py-3 pr-3">კურსი</th>
                    <th className="py-3 pr-3">ლექტორი</th>
                    <th className="py-3 pr-3">გაცემის თარიღი</th>
                    <th className="py-3 text-right">მოქმედება</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {certificates.map((cert) => (
                    <tr key={cert.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-3 font-mono font-bold text-[#0B0719]">
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          {cert.certificateNumber}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#0B0719]">{cert.StudentName || cert.studentName}</div>
                        <div className="text-[11px] text-zinc-500">{cert.studentEmail}</div>
                      </td>
                      <td className="py-3 pr-3 font-medium text-[#0B0719]">{cert.courseTitle}</td>
                      <td className="py-3 pr-3 text-zinc-600">{cert.instructorName}</td>
                      <td className="py-3 pr-3 text-zinc-500 font-mono">
                        {new Date(cert.issuedAt).toLocaleDateString('ka-GE')}
                      </td>
                      <td className="py-3 text-right space-x-2 whitespace-nowrap">
                        {setActivePage && (
                          <button
                            type="button"
                            onClick={() => setActivePage('certificate-detail', cert)}
                            className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-[#0B0719] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>ნახვა</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRevokeCertificate(cert)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                          title="სერტიფიკატის გაუქმება"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : reviews.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">კურსის შეფასებები ვერ მოიძებნა.</div>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl border border-zinc-200 bg-[#FAFAFB] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#0B0719]">{rev.userName}</span>
                    <span className="text-zinc-400">({rev.userEmail})</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                      {rev.rating} ★
                    </span>
                    <span className="text-zinc-500 text-[11px]">• {rev.courseTitle}</span>
                    <span className="text-zinc-400 text-[11px]">
                      • {new Date(rev.createdAt).toLocaleDateString('ka-GE')}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-700 leading-relaxed">{rev.comment}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteReview(rev)}
                  className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>წაშლა</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default AdminTrustModerationTab;
