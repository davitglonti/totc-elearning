import React, { useState, useEffect } from 'react';
import { Users, DollarSign, ArrowUpRight, Clock, Award, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import { request } from '../../services/api/httpClient';

export function AdminOverviewTab({ stats, ordersList = [], watchTimeOverview: initialOverview, setActiveTab }) {
  const [watchTimeOverview, setWatchTimeOverview] = useState(initialOverview || null);

  useEffect(() => {
    if (initialOverview) {
      setWatchTimeOverview(initialOverview);
      return;
    }

    const fetchWatchOverview = async () => {
      try {
        const data = typeof api?.admin?.getWatchTimeOverview === 'function'
          ? await api.admin.getWatchTimeOverview()
          : await request('/admin/watch-time/overview').catch(() => null);
        if (data) {
          setWatchTimeOverview(data);
        }
      } catch (err) {
        console.warn('Could not load watch time overview in AdminOverviewTab:', err);
      }
    };

    fetchWatchOverview();
  }, [initialOverview]);

  const formatDuration = (seconds, fallbackHours = 0) => {
    const sec = Number(seconds ?? 0);
    if (sec > 0) {
      if (sec >= 3600) return `${(sec / 3600).toFixed(1)} სთ`;
      const mins = Math.floor(sec / 60);
      const rem = sec % 60;
      if (mins > 0) return rem > 0 ? `${mins} წთ ${rem} წმ` : `${mins} წთ`;
      return `${sec} წმ`;
    }
    return `${Number(fallbackHours ?? 0).toFixed(1)} სთ`;
  };

  const topCourses = watchTimeOverview?.topCoursesByWatchTime || watchTimeOverview?.TopCoursesByWatchTime || [];
  const instructorShares = watchTimeOverview?.instructorPayoutShares || watchTimeOverview?.InstructorPayoutShares || [];
  const totalPlatformSeconds = Number(watchTimeOverview?.totalPlatformWatchSeconds ?? watchTimeOverview?.TotalPlatformWatchSeconds ?? 0);
  const totalPlatformHours = Number(watchTimeOverview?.totalPlatformWatchHours ?? watchTimeOverview?.TotalPlatformWatchHours ?? 0);
  const activeWatchers = watchTimeOverview?.activeWatchersCount ?? watchTimeOverview?.ActiveWatchersCount ?? topCourses.reduce((sum, c) => sum + Number(c.studentsCount ?? c.StudentsCount ?? 0), 0);

  return (
    <div className="space-y-8">
      {/* Demographic and Transactions Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Role Distribution breakdown */}
        <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-5">
          <h3 className="font-poppins font-bold text-lg text-totc-navy flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <span>პლატფორმის დემოგრაფია</span>
          </h3>

          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100/60 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-indigo-900">ჩარიცხული სტუდენტები</p>
                <p className="text-[11px] text-indigo-600">აქტიური მსმენელები კურსებზე წვდომით</p>
              </div>
              <span className="font-poppins font-black text-xl text-indigo-700">{stats?.totalStudents || 0}</span>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-100/60 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-amber-900">⭐ Pro სრული წვდომის წევრები</p>
                <p className="text-[11px] text-amber-700">გამომწერები უნივერსალური წვდომით</p>
              </div>
              <span className="font-poppins font-black text-xl text-amber-700">{stats?.proSubscribers || 0}</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#EEF2FF]/60 border border-[#E2E8F0]/60 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-teal-900">🏢 B2B ორგანიზაციები & სტუდენტები</p>
                <p className="text-[11px] text-teal-700">{stats?.totalOrganizations || 0} ორგანიზაცია • აქტიური ადგილებით</p>
              </div>
              <span className="font-poppins font-black text-xl text-totc-teal">{stats?.organizationStudentsCount || 0}</span>
            </div>

            <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-100/60 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-purple-900">სერტიფიცირებული ინსტრუქტორები</p>
                <p className="text-[11px] text-purple-600">კურსების ავტორები სტუდიის უფლებით</p>
              </div>
              <span className="font-poppins font-black text-xl text-purple-700">{stats?.totalInstructors || 0}</span>
            </div>
          </div>
        </div>

        {/* Recent Orders Overview */}
        <div className="lg:col-span-2 bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-poppins font-bold text-lg text-totc-navy flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              <span>ბოლო ფინანსური ტრანზაქციები</span>
            </h3>
            <button 
              onClick={() => setActiveTab('orders')}
              className="text-xs font-bold text-totc-teal hover:underline flex items-center gap-1"
            >
              <span>ყველას ნახვა ({ordersList.length})</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {(() => {
              const paidOrders = ordersList.filter(o => String(o.paymentStatus).toLowerCase() === 'paid');
              if (paidOrders.length === 0) {
                return (
                  <div className="p-8 text-center text-totc-gray text-xs bg-[#F3F0FF]/50 rounded-2xl border border-dashed border-[#E2E8F0]">
                    დადასტურებული ფინანსური ტრანზაქციები ჯერ არ არის.
                  </div>
                );
              }
              return paidOrders.slice(0, 4).map(order => (
                <div key={order.id} className="p-4 bg-[#F3F0FF]/80 rounded-2xl border border-[#E2E8F0] flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-totc-navy truncate">
                      {order.orderType === 'Subscription' ? '⭐ Pro გამოწერა' : order.itemTitle}
                    </p>
                    <p className="text-[11px] text-totc-gray truncate">
                      მყიდველი: <span className="text-totc-navy font-semibold">{order.userEmail}</span> • {new Date(order.createdAt).toLocaleDateString('ka-GE')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-poppins font-black text-sm text-emerald-600">
                      ₾{Number(order.amount).toFixed(2)}
                    </span>
                    <div className="text-[10px] font-bold text-emerald-700 uppercase">
                      დადასტურებული
                    </div>
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>

      </div>

      {/* Watch Time & Subscription Pool Analytics Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Widget 1: ტოპ კურსები ყურების დროის მიხედვით */}
        <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-poppins font-bold text-lg text-totc-navy flex items-center gap-2">
              <Clock className="w-5 h-5 text-totc-teal shrink-0" />
              <span>ტოპ კურსები ყურების დროის მიხედვით</span>
            </h3>
            <span className="self-start sm:self-auto text-xs font-bold text-totc-teal bg-[#EEF2FF] px-2.5 py-1 rounded-full border border-[#E2E8F0]">
              ჯამში ⏱️ {formatDuration(totalPlatformSeconds, totalPlatformHours)}
            </span>
          </div>
          <p className="text-xs text-totc-gray">
            სტუდენტების რეალური აქტივობა და ნანახი ვიდეოების საერთო ხანგრძლივობა კურსებზე ({activeWatchers} აქტიური მსმენელი).
          </p>

          <div className="space-y-3 pt-1">
            {topCourses.map((c, idx) => {
              const courseTitle = c.title || c.Title || c.courseTitle || c.CourseTitle || 'უსათაურო კურსი';
              const instructorName = c.instructor || c.Instructor || c.instructorName || c.InstructorName || 'ინსტრუქტორი';
              const watchedSeconds = Number(c.watchedSeconds ?? c.WatchedSeconds ?? 0);
              const watchHours = Number(c.watchHours ?? c.WatchHours ?? 0);
              const studentsCount = c.studentsCount ?? c.StudentsCount ?? 0;
              const maxMetric = Math.max(
                ...topCourses.map(item => Number(item.watchedSeconds ?? item.WatchedSeconds ?? item.watchHours ?? item.WatchHours ?? 0)),
                1
              );
              const currentMetric = watchedSeconds > 0 ? watchedSeconds : watchHours;
              const percent = Math.min(100, Math.round((currentMetric / maxMetric) * 100));

              return (
                <div key={c.courseId || c.CourseId || idx} className="p-4 bg-[#F3F0FF]/80 rounded-2xl border border-[#E2E8F0]/80 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                        idx === 0 ? 'bg-amber-100 text-amber-800' :
                        idx === 1 ? 'bg-slate-200 text-slate-700' :
                        idx === 2 ? 'bg-orange-100 text-orange-800' : 'bg-gray-100 text-totc-gray'
                      }`}>
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-totc-navy truncate" title={courseTitle}>
                          {courseTitle}
                        </p>
                        <p className="text-[11px] text-totc-gray truncate">
                          ავტორი: <span className="font-medium text-totc-navy">{instructorName}</span> • {studentsCount} მსმენელი
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-[#EEF2FF] text-totc-teal border border-[#C7C4D8]/60">
                        ⏱️ {formatDuration(watchedSeconds, watchHours)}
                      </span>
                    </div>
                  </div>
                  {/* Visual watch time bar */}
                  <div className="w-full bg-gray-200/70 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-totc-teal h-full rounded-full transition-all duration-500" 
                      style={{ width: `${Math.max(5, percent)}%` }}
                    />
                  </div>
                </div>
              );
            })}

            {topCourses.length === 0 && (
              <div className="p-8 text-center text-totc-gray text-xs bg-[#F3F0FF]/50 rounded-2xl border border-dashed border-[#E2E8F0]">
                ყურების დროის მონაცემები ჯერ არ არის დაფიქსირებული.
              </div>
            )}
          </div>
        </div>

        {/* Widget 2: ლექტორების საათობრივი სააბონენტო ფონდი */}
        <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-poppins font-bold text-lg text-totc-navy flex items-center gap-2">
              <Award className="w-5 h-5 text-purple-600 shrink-0" />
              <span>ლექტორების საათობრივი სააბონენტო ფონდი</span>
            </h3>
            <span className="self-start sm:self-auto text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full border border-purple-100">
              PRO სააბონენტო აუზი
            </span>
          </div>
          <p className="text-xs text-totc-gray">
            სააბონენტო შემოსავლის განაწილება ინსტრუქტორებზე მათი კურსების ყურების საათების პროპორციულად.
          </p>

          <div className="space-y-3 pt-1">
            {instructorShares.map((inst, idx) => {
              const name = inst.instructorName || inst.InstructorName || 'ინსტრუქტორი';
              const email = inst.instructorEmail || inst.InstructorEmail || '';
              const watchedSeconds = Number(inst.watchedSeconds ?? inst.WatchedSeconds ?? 0);
              const watchHours = Number(inst.watchHours ?? inst.WatchHours ?? 0);
              const percentageShare = Number(inst.percentageShare ?? inst.PercentageShare ?? 0).toFixed(1);
              const payout = Number(inst.estimatedPayoutFromPool ?? inst.EstimatedPayoutFromPool ?? 0).toFixed(2);

              return (
                <div key={inst.instructorId || inst.InstructorId || idx} className="p-4 bg-[#F3F0FF]/80 rounded-2xl border border-[#E2E8F0]/80 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-totc-navy truncate">
                        {name}
                      </p>
                      <p className="text-[11px] text-totc-gray truncate">
                        {email} • <span className="font-semibold text-purple-700">⏱️ {formatDuration(watchedSeconds, watchHours)}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-poppins font-black text-sm text-emerald-600">
                        ₾{payout}
                      </span>
                      <div className="text-[10px] font-bold text-purple-700">
                        წილი: {percentageShare}%
                      </div>
                    </div>
                  </div>
                  {/* Share percentage bar */}
                  <div className="w-full bg-gray-200/70 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-purple-600 h-full rounded-full transition-all duration-500" 
                      style={{ width: `${Math.max(3, Number(percentageShare))}%` }}
                    />
                  </div>
                </div>
              );
            })}

            {instructorShares.length === 0 && (
              <div className="p-8 text-center text-totc-gray text-xs bg-[#F3F0FF]/50 rounded-2xl border border-dashed border-[#E2E8F0]">
                სააბონენტო ფონდის განაწილების მონაცემები ჯერ არ არის დაფიქსირებული.
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

export default AdminOverviewTab;
