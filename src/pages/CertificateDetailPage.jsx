import React, { useState, useEffect } from 'react';
import { 
  Award, ArrowLeft, Printer, Copy, CheckCheck, Share2, 
  ShieldCheck, CheckCircle2, GraduationCap, Calendar, User, 
  BookOpen, ExternalLink, Sparkles, Download, Clock, Star,
  Lock, Globe
} from 'lucide-react';
import { api } from '../services/api';
import { buildPageSeoConfig, applyPageSeo } from '../utils/seo';

export default function CertificateDetailPage({ 
  certificateData, 
  certificateIdentifier, 
  setActivePage, 
  currentUser 
}) {
  const [cert, setCert] = useState(certificateData || null);
  const [loading, setLoading] = useState(!certificateData);
  const [error, setError] = useState('');
  const [isPrivateBlocked, setIsPrivateBlocked] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [updatingVisibility, setUpdatingVisibility] = useState(false);

  useEffect(() => {
    // If certificateData is already passed, use it
    if (certificateData) {
      setCert(certificateData);
      setLoading(false);
      return;
    }

    // Otherwise, fetch certificate by identifier (number, hash, or courseId)
    const identifier = certificateIdentifier || window.location.pathname.split('/').filter(Boolean).pop();
    if (!identifier) {
      setError('სერტიფიკატის იდენტიფიკატორი ვერ მოიძებნა.');
      setLoading(false);
      return;
    }

    const loadCert = async () => {
      try {
        setLoading(true);
        setError('');
        setIsPrivateBlocked(false);
        // Try public lookup endpoint
        let data = null;
        let privateBlocked = false;
        try {
          data = await api.certificates.getPublic(identifier);
        } catch (publicErr) {
          if (publicErr?.status === 403 || String(publicErr?.message || '').includes('პირადია')) {
            privateBlocked = true;
          } else {
            // If public failed, try verify endpoint
            try {
              const ver = await api.certificates.verify(identifier);
              if (ver && ver.isValid) {
                data = {
                  courseTitle: ver.courseTitle,
                  studentName: ver.studentName,
                  instructorName: ver.instructorName,
                  certificateNumber: ver.certificateNumber,
                  verificationHash: ver.verificationHash,
                  issuedAt: ver.issuedAt,
                  verificationUrl: `/verify/certificate/${ver.verificationHash}`,
                  isPublic: true
                };
              }
            } catch {
              data = null;
            }
          }
        }

        if (data) {
          setCert(data);
        } else if (privateBlocked) {
          setIsPrivateBlocked(true);
          setError('ეს სერტიფიკატი პირადია და საჯარო წვდომა გამორთულია მფლობელის მიერ.');
        } else {
          setError('მითითებული ნომრით ან ჰეშით ვერიფიცირებული სერტიფიკატი ვერ მოიძებნა.');
        }
      } catch (err) {
        console.warn('Certificate load error:', err.message);
        setError('სერტიფიკატის ჩატვირთვა ვერ მოხერხდა.');
      } finally {
        setLoading(false);
      }
    };

    loadCert();
  }, [certificateData, certificateIdentifier, currentUser]);

  useEffect(() => {
    if (!cert) return;
    applyPageSeo(buildPageSeoConfig({
      activePage: 'certificate-detail',
      selectedCertificateData: cert,
      certificateIdentifier: cert.certificateNumber || certificateIdentifier,
    }));
  }, [cert, certificateIdentifier]);

  const handleCopyLink = () => {
    if (!cert?.isPublic) return;
    const fullUrl = window.location.href;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handlePrintOrDownload = async () => {
    if (cert?.certificateNumber) {
      try {
        const html = await api.certificates.downloadHtml(cert.certificateNumber);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, '_blank');
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        return;
      } catch {
        // Fallback to browser print if download fails
      }
    }
    window.print();
  };

  const handleTogglePublic = async () => {
    if (!cert?.id || updatingVisibility) return;
    try {
      setUpdatingVisibility(true);
      const updated = await api.certificates.setVisibility(cert.id, !cert.isPublic);
      if (updated) {
        setCert(updated);
      }
    } catch (err) {
      console.warn('Visibility toggle error:', err.message);
    } finally {
      setUpdatingVisibility(false);
    }
  };

  const handleLinkedInShare = () => {
    if (!cert?.isPublic) return;
    const title = encodeURIComponent(`I earned a verified Certificate for ${cert?.courseTitle || 'Course'} from UnarAi Academy!`);
    const url = encodeURIComponent(window.location.href);
    window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${url}&title=${title}`, '_blank');
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-32 pb-24 bg-[#FAFAFB] flex flex-col items-center justify-center text-[#0B0719] space-y-4">
        <div className="w-12 h-12 border-4 border-[#6C2BFF] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-semibold text-zinc-600">იტვირთება ოფიციალური სერტიფიკატი...</p>
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="min-h-screen pt-32 pb-24 bg-[#FAFAFB] flex flex-col items-center justify-center text-[#0B0719] px-6">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-3xl p-8 text-center space-y-5 shadow-sm">
          <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
            isPrivateBlocked ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-500'
          }`}>
            {isPrivateBlocked ? <Lock className="w-8 h-8" /> : <Award className="w-8 h-8" />}
          </div>
          <h2 className="text-xl font-bold text-[#0B0719]">
            {isPrivateBlocked ? 'სერტიფიკატი პირადია' : 'სერტიფიკატი ვერ მოიძებნა'}
          </h2>
          <p className="text-sm text-zinc-500">{error || 'მითითებული ბმულით სერტიფიკატი არ არსებობს.'}</p>
          <button
            onClick={() => setActivePage(currentUser ? 'dashboard' : 'home')}
            className="w-full py-3 rounded-full bg-[#6C2BFF] hover:bg-[#5B1DF0] text-white font-semibold text-sm transition-all cursor-pointer"
          >
            {currentUser ? 'ჩემს სასწავლო სივრცეში დაბრუნება' : 'მთავარ გვერდზე დაბრუნება'}
          </button>
        </div>
      </div>
    );
  }

  const rawDate = new Date(cert.issuedAt || Date.now());
  const formatDotDate = (d) => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Tbilisi',
    }).formatToParts(d);
    const day = parts.find((p) => p.type === 'day')?.value || '01';
    const month = parts.find((p) => p.type === 'month')?.value || '01';
    const year = parts.find((p) => p.type === 'year')?.value || '2026';
    return `${day}.${month}.${year}`;
  };

  const issuedDateDot = formatDotDate(rawDate);
  const issuedDateFormatted = rawDate.toLocaleDateString('ka-GE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Tbilisi',
  });

  const displayStudentName = cert.studentName || currentUser?.fullName || 'სტუდენტი';
  const displayCourseTitle = cert.courseTitle || 'სასწავლო პროგრამა';
  const displayInstructorName = cert.instructorName || 'UnarAi';

  const isOwner = Boolean(
    currentUser && (
      (cert.userId && String(cert.userId).toLowerCase() === String(currentUser.id).toLowerCase()) ||
      (!cert.userId && certificateData)
    )
  );

  const handleViewCourse = () => {
    if (!cert.courseId) return;
    setActivePage('course-detail', { id: cert.courseId, title: displayCourseTitle });
  };

  return (
    <div className="min-h-screen pt-24 pb-24 bg-[#FAFAFB] text-[#0B0719]">
      {/* Top Navigation & Action Header */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 mb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
          {isOwner ? (
            <>
              {/* Owner Breadcrumb & Back */}
              <div className="space-y-1.5">
                <button
                  onClick={() => setActivePage('dashboard')}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-500 hover:text-[#0B0719] transition-colors cursor-pointer group"
                >
                  <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                  <span>ჩემს სასწავლო სივრცეში დაბრუნება</span>
                </button>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span>მთავარი</span>
                  <span>/</span>
                  <span>ჩემი სწავლა</span>
                  <span>/</span>
                  <span>სერტიფიკატები</span>
                  <span>/</span>
                  <span className="text-[#6C2BFF] font-mono font-bold">{cert.certificateNumber}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B0719]">
                  ოფიციალური სერტიფიკატი
                </h1>
              </div>

              {/* Owner Action Toolbar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={handleCopyLink}
                  disabled={!cert.isPublic}
                  className={`px-4 py-2.5 rounded-full text-xs font-bold transition-all flex items-center gap-2 border ${
                    !cert.isPublic
                      ? 'bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed'
                      : copiedLink
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-pointer active:scale-95'
                      : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700 cursor-pointer active:scale-95'
                  }`}
                  title={cert.isPublic ? 'დააკოპირეთ სერტიფიკატის უნიკალური ბმული' : 'ჯერ ჩართეთ საჯარო წვდომა ქვემოთ'}
                >
                  {copiedLink ? (
                    <>
                      <CheckCheck className="w-4 h-4 text-emerald-600" />
                      <span>ბმული დაკოპირდა!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>ბმულის კოპირება</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handlePrintOrDownload}
                  className="px-5 py-2.5 rounded-full text-xs font-extrabold bg-[#6C2BFF] hover:bg-[#5B1DF0] text-white shadow-md shadow-[#6C2BFF]/20 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                  title="სერტიფიკატის PDF ფორმატში ჩამოტვირთვა"
                >
                  <Printer className="w-4 h-4 text-white" />
                  <span>PDF / ბეჭდვა</span>
                </button>

                <button
                  onClick={handleLinkedInShare}
                  disabled={!cert.isPublic}
                  className={`px-4 py-2.5 rounded-full text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                    !cert.isPublic
                      ? 'bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed'
                      : 'bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-200 cursor-pointer'
                  }`}
                  title={cert.isPublic ? 'LinkedIn პროფილში გაზიარება' : 'ჯერ ჩართეთ საჯარო წვდომა'}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>LinkedIn</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Public Verifier Header */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>UnarAi Academy</span>
                  <span>•</span>
                  <span>სერტიფიკატის ვერიფიკაცია</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B0719]">
                  ოფიციალური სერტიფიკატი
                </h1>
              </div>

              {cert.courseId && (
                <button
                  onClick={handleViewCourse}
                  className="self-start md:self-auto px-4 py-2.5 rounded-full text-xs font-semibold bg-white hover:bg-zinc-50 text-[#0B0719] border border-zinc-200 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#6C2BFF]" />
                  <span>კურსის ნახვა</span>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Verification Status Pill */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-zinc-200/80 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#0B0719] flex items-center gap-1.5">
                <span>ოფიციალურად ვერიფიცირებული და გაცემული დოკუმენტი</span>
              </p>
              <p className="text-[11px] text-zinc-500">
                დამოწმებულია UnarAi-ს აკადემიური რეესტრის მიერ • კრიპტოგრაფიულად დაცული
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-700 bg-zinc-50 px-3 py-1.5 rounded-xl border border-zinc-200">
            <span className="text-zinc-400">ID:</span>
            <span className="text-[#0B0719] font-bold">{cert.certificateNumber}</span>
          </div>
        </div>
      </div>

      {/* Main Certificate Presentation — Exact UnarAi Landscape Template */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div
          id="certificate-print-area"
          className="w-full aspect-[1.414/1] bg-white text-[#111111] rounded-2xl border border-zinc-200/90 shadow-xl shadow-zinc-900/10 relative overflow-hidden select-none flex flex-col items-center justify-between px-[8%] py-[5.5%] text-center"
        >
          {/* Geometric Corner Triangles & Floating Rotated Diamond Accents */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none z-0"
            viewBox="0 0 1414 1000"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* Top-left vivid purple corner triangle */}
            <polygon points="0,0 232,0 0,232" fill="#5D13F7" />
            {/* Top-right bright violet corner triangle */}
            <polygon points="1182,0 1414,0 1414,232" fill="#9D44FF" />
            {/* Bottom-left pastel lavender corner triangle */}
            <polygon points="0,768 0,1000 232,1000" fill="#DFBCFF" />
            {/* Bottom-right deep indigo corner triangle */}
            <polygon points="1414,768 1414,1000 1182,1000" fill="#38099C" />

            {/* Top-right subtle rotated diamond accents */}
            <rect x="1112" y="128" width="40" height="40" transform="rotate(45 1132 148)" fill="#9D44FF" fillOpacity="0.14" />
            <rect x="1212" y="130" width="84" height="84" transform="rotate(45 1254 172)" fill="#9D44FF" fillOpacity="0.10" />
            <rect x="1164" y="244" width="42" height="42" transform="rotate(45 1185 265)" fill="#9D44FF" fillOpacity="0.09" />
            <rect x="1282" y="248" width="108" height="108" transform="rotate(45 1336 302)" fill="#9D44FF" fillOpacity="0.08" />
            <rect x="1272" y="392" width="46" height="46" transform="rotate(45 1295 415)" fill="#9D44FF" fillOpacity="0.12" />

            {/* Bottom-left subtle rotated diamond accents */}
            <rect x="126" y="568" width="44" height="44" transform="rotate(45 148 590)" fill="#9D44FF" fillOpacity="0.09" />
            <rect x="4" y="630" width="96" height="96" transform="rotate(45 52 678)" fill="#9D44FF" fillOpacity="0.08" />
            <rect x="205" y="708" width="38" height="38" transform="rotate(45 224 727)" fill="#9D44FF" fillOpacity="0.10" />
            <rect x="92" y="746" width="98" height="98" transform="rotate(45 141 795)" fill="#9D44FF" fillOpacity="0.09" />
            <rect x="298" y="798" width="36" height="36" transform="rotate(45 316 816)" fill="#9D44FF" fillOpacity="0.13" />
            <rect x="188" y="868" width="54" height="54" transform="rotate(45 215 895)" fill="#9D44FF" fillOpacity="0.11" />
          </svg>

          {/* Top Brand Logo */}
          <div className="relative z-10 flex items-center justify-center">
            <img
              src="/assets/unarai-logo-light.png"
              alt="UnarAi"
              className="h-6 sm:h-9 md:h-11 w-auto object-contain"
            />
          </div>

          {/* Center Certificate Body */}
          <div className="relative z-10 flex flex-col items-center w-full -mt-1 sm:-mt-2">
            <h2 className="font-black text-2xl sm:text-5xl md:text-[58px] text-[#5D13F7] leading-tight tracking-tight mb-1.5 sm:mb-3">
              სერტიფიკატი
            </h2>

            <p className="text-[11px] sm:text-base md:text-lg font-medium text-zinc-700 mb-1.5 sm:mb-3">
              გადაეცემა
            </p>

            <div className="inline-block min-w-[46%] max-w-[82%] border-b-[1.5px] border-zinc-700 px-4 sm:px-8 pb-1 sm:pb-2.5 mb-3 sm:mb-6">
              <h3 className="font-extrabold text-base sm:text-2xl md:text-[34px] text-[#111111] leading-snug break-words">
                {displayStudentName}
              </h3>
            </div>

            <p className="text-[10px] sm:text-base md:text-[19px] font-medium text-[#5D13F7] leading-snug mb-1">
              მასზედ, რომ წარმატებით დაასრულა UnarAi-ს ტრენინგი
            </p>

            <h4 className="font-extrabold text-xs sm:text-xl md:text-[25px] text-[#5D13F7] leading-snug max-w-[82%] mb-2 sm:mb-5">
              “{displayCourseTitle}”
            </h4>

            <p className="text-[10px] sm:text-sm md:text-base font-medium text-zinc-600 tracking-wide">
              {issuedDateDot}
            </p>
          </div>

          {/* Bottom Instructor Signature Block */}
          <div className="relative z-10 flex flex-col items-center gap-0.5 sm:gap-1">
            <span className="text-[10px] sm:text-sm md:text-[15px] font-medium text-zinc-700">
              ლექტორი
            </span>
            <span className="text-xs sm:text-base md:text-[18px] font-extrabold text-[#111111]">
              {displayInstructorName}
            </span>
          </div>
        </div>

        {/* Credential Details & Permanent Share Link Box */}
        {isOwner ? (
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Shareable Link & Privacy Control Box */}
            <div className="lg:col-span-2 bg-white border border-zinc-200/80 rounded-2xl p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {cert.isPublic ? (
                    <Globe className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Lock className="w-4 h-4 text-zinc-500" />
                  )}
                  <h3 className="font-bold text-sm text-[#0B0719]">სერტიფიკატის საჯარო ბმული</h3>
                </div>

                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    cert.isPublic
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : 'text-zinc-600 bg-zinc-100 border-zinc-200'
                  }`}>
                    {cert.isPublic ? 'საჯარო წვდომა ჩართულია' : 'პირადი (დაფარულია)'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(cert.isPublic)}
                    disabled={updatingVisibility}
                    onClick={handleTogglePublic}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                      cert.isPublic ? 'bg-[#6C2BFF]' : 'bg-zinc-300'
                    }`}
                    title={cert.isPublic ? 'საჯარო წვდომის გამორთვა' : 'საჯარო წვდომის ჩართვა'}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        cert.isPublic ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </label>
              </div>

              {cert.isPublic ? (
                <>
                  <p className="text-xs text-zinc-500">
                    ბმული საჯაროა — მისი გაზიარება შეგიძლიათ დამსაქმებლებთან, რეზიუმეში ან LinkedIn-ზე. ნებისმიერ დროს შეგიძლიათ კვლავ დახუროთ.
                  </p>
                  <div className="flex items-center gap-2 bg-zinc-50 p-2 rounded-xl border border-zinc-200">
                    <input
                      type="text"
                      readOnly
                      value={window.location.href}
                      className="flex-1 bg-transparent text-xs text-zinc-700 font-mono px-2 py-1 outline-none"
                    />
                    <button
                      onClick={handleCopyLink}
                      className="px-4 py-2 rounded-lg bg-[#0B0719] hover:bg-zinc-800 text-white text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5"
                    >
                      {copiedLink ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'დაკოპირდა!' : 'კოპირება'}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 text-xs text-zinc-600 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  <span>
                    ეს სერტიფიკატი ამჟამად <strong>პირადია</strong> — სხვა მომხმარებლები ამ ბმულით ვერ ნახავენ და ვერ ჩამოტვირთავენ. გასაზიარებლად ჩართეთ ზემოთ მოცემული გადამრთველი.
                  </span>
                </div>
              )}
            </div>

            {/* Verification Specs Card */}
            <div className="bg-white border border-zinc-200/80 rounded-2xl p-6 space-y-4 shadow-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-[#0B0719]">მონაცემთა ვალიდაცია</h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                  <span className="text-zinc-500">სტატუსი:</span>
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    მოქმედი და უვადო
                  </span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                  <span className="text-zinc-500">აკრედიტაცია:</span>
                  <span className="text-[#0B0719] font-medium">UnarAi Academy</span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                  <span className="text-zinc-500">ლექტორი:</span>
                  <span className="text-[#0B0719] font-semibold">{displayInstructorName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">გაცემის თარიღი:</span>
                  <span className="text-zinc-700 font-mono">{issuedDateFormatted}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-8 bg-white border border-zinc-200/80 rounded-2xl p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-zinc-100">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-[#0B0719]">ვერიფიკაციის დეტალები</h3>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                მოქმედი და უვადო
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
              <div className="space-y-1">
                <span className="text-zinc-400 block">მფლობელი</span>
                <span className="text-[#0B0719] font-bold text-sm block">{displayStudentName}</span>
              </div>
              <div className="space-y-1">
                <span className="text-zinc-400 block">პროგრამა</span>
                <span className="text-[#0B0719] font-semibold block">{displayCourseTitle}</span>
              </div>
              <div className="space-y-1">
                <span className="text-zinc-400 block">ლექტორი</span>
                <span className="text-[#0B0719] font-semibold block">{displayInstructorName}</span>
              </div>
              <div className="space-y-1">
                <span className="text-zinc-400 block">გაცემის თარიღი • გამცემი</span>
                <span className="text-zinc-700 font-medium block">{issuedDateFormatted} • UnarAi Academy</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
