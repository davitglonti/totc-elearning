import React from 'react';
import {
  Building2, Users, Edit3, Shield, Globe, Calendar, BookOpen,
  Sparkles, Clock, Receipt, Bot
} from 'lucide-react';
import {
  formatDateKa,
  formatWatchDuration,
  getOrganizationStatus,
  getAdminStatusMeta,
} from './organizationHelpers';

export function OrganizationCard({
  org,
  courseTitleMap,
  categoryNameMap,
  togglingAiOrgId,
  onToggleAiAccess,
  onOpenInvoices,
  onOpenManageAdmins,
  onOpenEdit,
}) {
  const statusMeta = getOrganizationStatus(org);
  const seatLimit = Math.max(0, org.seatLimit || 0);
  const usedSeats = Math.max(0, org.usedSeats || 0);
  const activeSeats = Math.max(0, org.activeSeats || 0);
  const pendingInvites = Math.max(0, org.pendingInvites || 0);
  const availableSeats = Math.max(0, seatLimit - usedSeats);
  const usagePct = seatLimit > 0 ? Math.min(100, Math.round((usedSeats / seatLimit) * 100)) : 0;
  const activePct = seatLimit > 0 ? Math.min(100, (activeSeats / seatLimit) * 100) : 0;
  const pendingPct = seatLimit > 0 ? Math.min(100 - activePct, (pendingInvites / seatLimit) * 100) : 0;
  const admins = Array.isArray(org.admins) ? org.admins : [];
  const selectedCourseIds = Array.isArray(org.courseIds) ? org.courseIds : [];
  const selectedCategoryIds = Array.isArray(org.categoryIds) ? org.categoryIds : [];

  return (
    <div className="bg-white rounded-[26px] p-6 border border-[#E2E8F0] shadow-sm hover:shadow-md transition-all space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-totc-navy text-totc-teal flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-poppins font-black text-lg text-totc-navy truncate">
                {org.name}
              </h3>

              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border inline-flex items-center gap-1.5 ${statusMeta.badgeClass}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>

              {org.accessType === 'SelectedCategories' ? (
                selectedCategoryIds.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCategoryIds.slice(0, 4).map(catId => (
                      <span
                        key={catId}
                        className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800 truncate max-w-[170px]"
                        title={categoryNameMap.get(catId) || catId}
                      >
                        {categoryNameMap.get(catId) || 'მიმართულება'}
                      </span>
                    ))}
                    {selectedCategoryIds.length > 4 && (
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                        +{selectedCategoryIds.length - 4} სხვა
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">მიმართულებები არჩეული არ არის</p>
                )
              ) : org.accessType === 'SelectedCourses' ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EEF2FF] text-totc-teal border border-[#C7C4D8]/60 inline-flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  <span>არჩეული კურსები ({selectedCourseIds.length})</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  <span>ყველა კურსი (AllCourses)</span>
                </span>
              )}

              {org.includesAiAccess ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-indigo-50 text-[#5218E5] border border-indigo-200 inline-flex items-center gap-1">
                  <Bot className="w-3 h-3" />
                  <span>AI Pro ჩართულია</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200 inline-flex items-center gap-1">
                  <Bot className="w-3 h-3" />
                  <span>AI Pro გამორთულია</span>
                </span>
              )}

              {org.allowedDomain ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 inline-flex items-center gap-1">
                  <Globe className="w-3 h-3 text-totc-teal" />
                  <span>{org.allowedDomain}</span>
                </span>
              ) : (
                <span className="text-[11px] text-slate-400 font-medium">
                  დომენის შეზღუდვის გარეშე
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-totc-gray">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  მოქმედების ვადა:{' '}
                  <strong className="text-totc-navy">
                    {formatDateKa(org.subscriptionStartAt)} — {formatDateKa(org.subscriptionEndAt)}
                  </strong>
                </span>
              </span>
              {org.createdAt && (
                <span className="text-slate-400">
                  შექმნილია: {formatDateKa(org.createdAt)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleAiAccess(org)}
            disabled={togglingAiOrgId === org.id}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              org.includesAiAccess
                ? 'bg-[#6C2BFF] text-white border-[#6C2BFF] hover:bg-[#5218E5]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#6C2BFF] hover:text-[#5218E5]'
            }`}
            title={org.includesAiAccess ? 'დააჭირეთ AI Pro წვდომის გამოსართავად' : 'დააჭირეთ AI Pro წვდომის გასახსნელად'}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>
              {togglingAiOrgId === org.id
                ? 'ინახება...'
                : org.includesAiAccess
                ? 'AI Pro: ჩართულია'
                : 'AI Pro ჩართვა'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenInvoices(org.id)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>
              ინვოისები ({org.billingModel === 'ActiveSeatMetered' ? `${org.billableSeatsCount ?? activeSeats} აქტ.` : 'Prepaid'})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenManageAdmins(org.id)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>HR ადმინების მართვა ({admins.filter(a => a.status !== 'Revoked').length})</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenEdit(org)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-totc-navy hover:bg-totc-teal hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>რედაქტირება</span>
          </button>
        </div>
      </div>

      {/* Seat Utilization & Selected Courses Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-center">
        {/* Seat Counter + Progress Bar */}
        <div className="lg:col-span-2 p-4 rounded-2xl bg-[#F3F0FF]/80 border border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
              <Users className="w-4 h-4 text-totc-teal" />
              <span>ადგილების გამოყენება (Seats)</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="font-poppins font-black text-sm text-totc-navy">
                {usedSeats} / {seatLimit}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                usagePct >= 100
                  ? 'bg-rose-100 text-rose-700'
                  : usagePct >= 80
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-teal-100 text-totc-teal'
              }`}>
                {usagePct}%
              </span>
            </div>
          </div>

          {/* Stacked Progress Bar */}
          <div className="h-2.5 w-full rounded-full bg-gray-200 overflow-hidden flex">
            {activePct > 0 && (
              <div
                className="h-full bg-totc-teal transition-all duration-300"
                style={{ width: `${activePct}%` }}
                title={`აქტიური ადგილები: ${activeSeats}`}
              />
            )}
            {pendingPct > 0 && (
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${pendingPct}%` }}
                title={`მოწვევის მოლოდინში: ${pendingInvites}`}
              />
            )}
          </div>

          {/* Breakdown */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-totc-teal" />
              აქტიური: <strong className="text-totc-navy">{activeSeats}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              მოწვეული: <strong className="text-amber-700">{pendingInvites}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <span className="w-2 h-2 rounded-full bg-gray-300" />
              თავისუფალი: <strong className="text-slate-700">{availableSeats}</strong>
            </span>
          </div>
        </div>

        {/* Selected Courses or AllCourses Preview */}
        <div className="p-4 rounded-2xl bg-[#F3F0FF]/80 border border-slate-100 space-y-2 h-full flex flex-col justify-center">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            კურსებზე წვდომა
          </span>
          {org.accessType === 'SelectedCategories' ? (
            selectedCategoryIds.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedCategoryIds.slice(0, 4).map(catId => (
                  <span
                    key={catId}
                    className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800 truncate max-w-[170px]"
                    title={categoryNameMap.get(catId) || catId}
                  >
                    {categoryNameMap.get(catId) || 'მიმართულება'}
                  </span>
                ))}
                {selectedCategoryIds.length > 4 && (
                  <span className="px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                    +{selectedCategoryIds.length - 4} სხვა
                  </span>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">მიმართულებები არჩეული არ არის</p>
            )
          ) : org.accessType === 'SelectedCourses' ? (
            selectedCourseIds.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedCourseIds.slice(0, 3).map(courseId => (
                  <span
                    key={courseId}
                    className="px-2 py-0.5 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-bold text-totc-navy truncate max-w-[170px]"
                    title={courseTitleMap.get(courseId) || courseId}
                  >
                    {courseTitleMap.get(courseId) || courseId}
                  </span>
                ))}
                {selectedCourseIds.length > 3 && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#EEF2FF] text-totc-teal text-[10px] font-black">
                    +{selectedCourseIds.length - 3} კურსი
                  </span>
                )}
              </div>
            ) : (
              <p className="text-xs text-rose-600 font-semibold">კურსები არ არის მონიშნული</p>
            )
          ) : (
            <p className="text-xs font-bold text-totc-navy">
              კატალოგის ყველა გამოქვეყნებული კურსი ჩართულია
            </p>
          )}
        </div>
      </div>

      {/* Organization Watch Time & Popular Courses Strip */}
      <div className="px-4 py-3 rounded-2xl bg-gradient-to-r from-teal-50/70 via-white to-indigo-50/60 border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-100/80 text-totc-teal text-[11px] font-black border border-[#C7C4D8]/60/80">
            <Clock className="w-3.5 h-3.5" />
            <span>ჯამური ყურება: {formatWatchDuration(org.totalWatchedSeconds)}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-bold text-slate-500 mr-1">პოპულარული კურსები:</span>
          {Array.isArray(org.topWatchedCourses) && org.topWatchedCourses.length > 0 ? (
            org.topWatchedCourses.map((tc, idx) => (
              <span
                key={tc.courseId || idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-indigo-200/80 text-[11px] font-bold text-totc-navy shadow-2xs max-w-[240px]"
                title={`${tc.courseTitle} — ${formatWatchDuration(tc.watchedSeconds)}`}
              >
                <span className="text-indigo-600 font-black">#{idx + 1}</span>
                <span className="truncate">{tc.courseTitle}</span>
                <span className="text-[10px] font-extrabold text-totc-teal shrink-0">
                  ({formatWatchDuration(tc.watchedSeconds)})
                </span>
              </span>
            ))
          ) : (
            <span className="text-[11px] text-slate-400">ჯერ ყურება არ დაფიქსირებულა</span>
          )}
        </div>
      </div>

      {/* HR OrgAdmin Pills */}
      <div className="pt-2 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
          HR ადმინები:
        </span>
        {admins.length === 0 ? (
          <span className="text-xs text-slate-400 italic">
            HR ადმინისტრატორი დანიშნული არ არის
          </span>
        ) : (
          admins.map((admin, idx) => {
            const adminStatus = getAdminStatusMeta(admin.status);
            return (
              <span
                key={admin.memberId || `${admin.email}-${idx}`}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${adminStatus.badgeClass}`}
                title={`${admin.email} • ${adminStatus.label}${admin.consumesSeat ? ' • იკავებს ადგილს' : ''}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${adminStatus.dotClass}`} />
                <span>{admin.fullName || admin.email}</span>
                {admin.fullName && (
                  <span className="opacity-75 font-medium hidden sm:inline">({admin.email})</span>
                )}
                {admin.consumesSeat && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-white/70 text-[9px] font-black">
                    Seat
                  </span>
                )}
              </span>
            );
          })
        )}
      </div>
    </div>
  );
}

export default OrganizationCard;
