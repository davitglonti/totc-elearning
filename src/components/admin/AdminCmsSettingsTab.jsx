import React, { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';

const LazyAdminCategoriesTab = lazy(() => import('./cms/AdminCategoriesTab'));
const LazyAdminHomeCmsTab = lazy(() => import('./cms/AdminHomeCmsTab'));
const LazyAdminSettingsTab = lazy(() => import('./cms/AdminSettingsTab'));
const LazyAdminAchievementRewardsTab = lazy(() => import('./cms/AdminAchievementRewardsTab'));

function CmsTabFallback() {
  return (
    <div className="bg-white rounded-3xl border border-[#E2E8F0] p-12 flex items-center justify-center gap-3 text-xs font-bold text-[#464555]">
      <Loader2 className="w-4 h-4 animate-spin text-[#3525CD]" />
      <span>იტვირთება...</span>
    </div>
  );
}

export function AdminCmsSettingsTab({
  activeTab,
  categoriesProps,
  homeCmsProps,
  settingsProps,
}) {
  return (
    <Suspense fallback={<CmsTabFallback />}>
      {activeTab === 'categories' && <LazyAdminCategoriesTab {...categoriesProps} />}
      {activeTab === 'home_cms' && <LazyAdminHomeCmsTab {...homeCmsProps} />}
      {activeTab === 'achievement_rewards' && (
        <LazyAdminAchievementRewardsTab setActivePage={homeCmsProps?.setActivePage} />
      )}
      {activeTab === 'branding_settings' && (
        <LazyAdminSettingsTab {...settingsProps} mode="branding" />
      )}
      {activeTab === 'revenue_rules' && (
        <LazyAdminSettingsTab {...settingsProps} mode="revenue" />
      )}
      {activeTab === 'settings' && <LazyAdminSettingsTab {...settingsProps} mode="all" />}
    </Suspense>
  );
}

export default AdminCmsSettingsTab;
