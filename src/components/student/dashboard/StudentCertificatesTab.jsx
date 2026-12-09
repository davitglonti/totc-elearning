import React from 'react';
import { Award, CheckCircle, Printer, Copy, BookOpen } from 'lucide-react';
import { getCertificateDownloadUrl } from '../../../services/api';

export function StudentCertificatesTab({
  filteredCertificates,
  currentUser,
  copiedCertLink,
  setCopiedCertLink,
  setActivePage,
  setActiveTab,
}) {
  if (filteredCertificates.length === 0) {
    return (
      <div className="bg-white rounded-[28px] p-12 text-center border border-[#E2E8F0] shadow-sm space-y-6 max-w-2xl mx-auto my-8 animate-in fade-in">
        <div className="w-20 h-20 rounded-full bg-amber-50 text-amber-500 mx-auto flex items-center justify-center">
          <Award className="w-10 h-10 stroke-[1.5]" />
        </div>
        <div className="space-y-2">
          <h3 className="font-poppins font-bold text-2xl text-totc-navy">
            თქვენ ჯერ არ გაქვთ მიღებული სერტიფიკატები
          </h3>
          <p className="font-poppins text-totc-gray text-base max-w-md mx-auto">
            დაასრულეთ თქვენი სასწავლო კურსები 100%-ით, ჩააბარეთ ფინალური გამოცდები და მიიღეთ ოფიციალური აკრედიტებული სერტიფიკატები.
          </p>
        </div>
        <div className="pt-2">
          <button
            onClick={() => setActiveTab('all')}
            className="px-8 py-3.5 rounded-full font-bold text-sm bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-md flex items-center justify-center gap-2 mx-auto cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>ჩემი კურსების ნახვა</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-in fade-in">
      {filteredCertificates.map((cert) => (
        <div
          key={cert.id || cert.certificateNumber}
          className="bg-white rounded-[24px] overflow-hidden border border-amber-200/70 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between group"
        >
          {/* Certificate Card Header */}
          <div className="p-6 bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0D9488] text-white relative overflow-hidden">
            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1">
                  <Award className="w-3 h-3" />
                  აკრედიტებული
                </span>
                <span className="text-[11px] font-mono text-slate-300 font-bold bg-white/10 px-2 py-0.5 rounded-md">
                  № {cert.certificateNumber}
                </span>
              </div>
              <h4 className="font-poppins font-bold text-lg text-white line-clamp-2 leading-snug">
                {cert.courseTitle}
              </h4>
              <p className="text-xs text-teal-200/90">
                ინსტრუქტორი: <span className="font-semibold text-white">{cert.instructorName}</span>
              </p>
            </div>
            <div className="absolute -bottom-6 -right-6 w-28 h-28 rounded-full bg-amber-400/10 pointer-events-none blur-xl" />
          </div>

          {/* Certificate Body Details */}
          <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5 text-xs text-totc-gray">
              <div className="flex items-center justify-between">
                <span>მფლობელი:</span>
                <strong className="text-totc-navy">{cert.studentName || currentUser?.fullName || 'Gloria Rose'}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>გაცემის თარიღი:</span>
                <span className="text-totc-navy font-medium">
                  {new Date(cert.issuedAt).toLocaleDateString('ka-GE', { year: 'numeric', month: 'short', day: 'numeric' })}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-[#E2E8F0]">
                <span>სტატუსი:</span>
                <span className="text-emerald-600 font-bold flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  ვერიფიცირებული (100%)
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-gray-50">
              <button
                onClick={() => setActivePage('certificate-detail', cert)}
                className="w-full py-3 rounded-full font-bold text-xs bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-98"
              >
                <Award className="w-4 h-4 text-slate-950" />
                <span>სერტიფიკატის ნახვა</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    window.open(getCertificateDownloadUrl(cert.certificateNumber), '_blank');
                  }}
                  className="py-2.5 px-3 rounded-full font-semibold text-xs bg-slate-100 text-totc-navy hover:bg-slate-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  title="სერტიფიკატის ბეჭდვა ან PDF ფაილად ჩამოტვირთვა"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF / ბეჭდვა</span>
                </button>
                <button
                  onClick={() => {
                    const num = cert.certificateNumber || cert.verificationHash || cert.id;
                    const url = `${window.location.origin}/certificates/${num}`;
                    navigator.clipboard.writeText(url);
                    setCopiedCertLink(true);
                    setTimeout(() => setCopiedCertLink(false), 2500);
                  }}
                  className="py-2.5 px-3 rounded-full font-semibold text-xs bg-slate-100 text-totc-navy hover:bg-slate-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  title="სერტიფიკატის გვერდის ბმულის კოპირება"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedCertLink ? 'დაკოპირდა!' : 'ბმული'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default StudentCertificatesTab;
