import React, { useState, useEffect } from 'react';
import { 
  Layers, Plus, Search, Edit3, Trash2, Layout, ExternalLink, RotateCcw, 
  Save, Home, Activity, Cloud, HelpCircle, School, Award, MessageSquare, 
  Newspaper, Sparkles, Image, Globe, Tag, Mail, Phone, X,
  Percent, DollarSign, Calendar, Clock, ShieldCheck, Users, Crown, ShoppingCart,
  Code, Camera, Briefcase, TrendingUp, Terminal, Cpu, Database, Palette, Music, Video,
  BookOpen, PenTool, Upload, Loader2, Check, Gift
} from 'lucide-react';
import { api } from '../../services/api';
import { defaultHomeContent, defaultAchievementRewards, useSettings } from '../../context/SettingsContext';

// Preset icons for quick category selection
const PRESET_ICONS = [
  { key: 'code', label: 'პროგრამირება', icon: Code },
  { key: 'layout', label: 'დიზაინი', icon: Layout },
  { key: 'camera', label: 'ფოტოგრაფია', icon: Camera },
  { key: 'briefcase', label: 'ბიზნესი', icon: Briefcase },
  { key: 'trending-up', label: 'მარკეტინგი', icon: TrendingUp },
  { key: 'cpu', label: 'AI & ინტელექტი', icon: Cpu },
  { key: 'terminal', label: 'IT & DevOps', icon: Terminal },
  { key: 'database', label: 'მონაცემები', icon: Database },
  { key: 'palette', label: 'ხელოვნება & UI', icon: Palette },
  { key: 'music', label: 'აუდიო & მუსიკა', icon: Music },
  { key: 'video', label: 'ვიდეო მონტაჟი', icon: Video },
  { key: 'globe', label: 'ენები & გლობალური', icon: Globe },
];

// Renders an uploaded image, a preset Lucide SVG icon, or a fallback badge
export function CategoryIcon({ iconUrl, name, className = "w-9 h-9" }) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [iconUrl]);

  const iconMap = {
    'code': Code,
    'layout': Layout,
    'camera': Camera,
    'briefcase': Briefcase,
    'trending-up': TrendingUp,
    'trendingup': TrendingUp,
    'terminal': Terminal,
    'cpu': Cpu,
    'database': Database,
    'palette': Palette,
    'music': Music,
    'video': Video,
    'globe': Globe,
    'sparkles': Sparkles,
    'book-open': BookOpen,
    'book': BookOpen,
    'pen-tool': PenTool,
    'layers': Layers,
  };

  const isUrl = iconUrl && (
    iconUrl.startsWith('http://') || 
    iconUrl.startsWith('https://') || 
    iconUrl.startsWith('/uploads/') || 
    iconUrl.startsWith('/assets/') || 
    iconUrl.startsWith('data:image/')
  );

  if (isUrl && !hasError) {
    return (
      <img 
        src={iconUrl} 
        alt={name || 'Category'} 
        onError={() => setHasError(true)}
        className={`${className} rounded-xl object-contain bg-white border border-[#E2E8F0] p-1 shadow-xs shrink-0`} 
      />
    );
  }

  const normalizedKey = (iconUrl || '').toLowerCase().trim();
  const IconComponent = iconMap[normalizedKey];

  if (IconComponent) {
    return (
      <div className={`${className} rounded-xl bg-[#EEF2FF] border border-[#E2E8F0] flex items-center justify-center text-totc-teal shrink-0 shadow-xs`}>
        <IconComponent className="w-4 h-4" />
      </div>
    );
  }

  return (
    <div className={`${className} rounded-xl bg-[#EEF2FF] border border-[#E2E8F0] flex items-center justify-center text-totc-teal font-black text-xs shrink-0 shadow-xs`}>
      {name ? name.charAt(0).toUpperCase() : 'C'}
    </div>
  );
}

export function AdminCategoriesTab({
  categoriesList,
  categorySearch,
  setCategorySearch,
  handleOpenCategoryModal,
  handleDeleteCategory,
  categoryModal,
  setCategoryModal,
  categoryForm,
  setCategoryForm,
  handleSaveCategory,
  savingCategory,
}) {
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [iconUploadError, setIconUploadError] = useState('');

  const handleIconFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setIconUploadError('ფაილის ზომა არ უნდა აღემატებოდეს 10MB-ს.');
      return;
    }

    try {
      setUploadingIcon(true);
      setIconUploadError('');
      const res = await api.categories.uploadIcon(file);
      if (res && res.url) {
        setCategoryForm(prev => ({ ...prev, iconUrl: res.url }));
      }
    } catch (err) {
      console.error('Failed to upload category icon:', err);
      setIconUploadError(err.message || 'სურათის ატვირთვა ვერ მოხერხდა.');
    } finally {
      setUploadingIcon(false);
      // Reset input value to allow selecting the same file again if needed
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-poppins font-bold text-xl text-totc-navy flex items-center gap-2">
              <Layers className="w-5 h-5 text-totc-teal" />
              <span>კურსების კატეგორიების მართვა</span>
            </h3>
            <p className="text-xs text-totc-gray mt-1">
              დაამატეთ ახალი მიმართულებები, ატვირთეთ ფოტოები/ხატულები, დაარედაქტირეთ ან წაშალეთ არსებული კატეგორიები.
            </p>
          </div>

          <button
            onClick={() => {
              setIconUploadError('');
              handleOpenCategoryModal();
            }}
            className="px-5 py-2.5 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-all shadow-md flex items-center gap-2 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>ახალი კატეგორიის დამატება</span>
          </button>
        </div>

        {/* Search filter for categories */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="მოძებნეთ კატეგორია სახელით ან სლაგით..."
            value={categorySearch}
            onChange={(e) => setCategorySearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal"
          />
        </div>

        {/* Categories Table */}
        <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F3FF] text-totc-gray font-bold border-b border-[#E2E8F0]">
                <th className="py-3 px-4">ხატულა / ლოგო</th>
                <th className="py-3 px-4">დასახელება</th>
                <th className="py-3 px-4">Slug (იდენტიფიკატორი)</th>
                <th className="py-3 px-4">აქტიური კურსები</th>
                <th className="py-3 px-4 text-right">მოქმედება</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categoriesList
                .filter(cat => 
                  cat.name.toLowerCase().includes(categorySearch.toLowerCase()) || 
                  cat.slug.toLowerCase().includes(categorySearch.toLowerCase())
                )
                .map(cat => (
                  <tr key={cat.id} className="hover:bg-[#F2F3FF]/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <CategoryIcon iconUrl={cat.iconUrl} name={cat.name} className="w-9 h-9" />
                    </td>
                    <td className="py-3.5 px-4 font-bold text-totc-navy">
                      {cat.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-totc-gray">
                      {cat.slug}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-full bg-[#EEF2FF] text-totc-teal font-bold text-[11px]">
                        {cat.coursesCount || 0} კურსი
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => {
                            setIconUploadError('');
                            handleOpenCategoryModal(cat);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors flex items-center gap-1"
                          title="რედაქტირება"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>რედაქტირება</span>
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat.id, cat.name)}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                          title="წაშლა"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {categoriesList.length === 0 && (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-totc-gray">
                    კატეგორიები არ მოიძებნა. დააჭირეთ „ახალი კატეგორიის დამატება“-ს დასაწყებად.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Create/Edit Modal with Photo Upload */}
      {categoryModal?.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[28px] max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 shadow-2xl border border-[#E2E8F0] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-poppins font-bold text-lg text-totc-navy flex items-center gap-2">
                <Layers className="w-5 h-5 text-totc-teal" />
                <span>{categoryModal.mode === 'create' ? 'ახალი კატეგორიის დამატება' : 'კატეგორიის რედაქტირება'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCategoryModal({ isOpen: false, mode: 'create', category: null })}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-5">
              {/* Category Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">კატეგორიის დასახელება *</label>
                <input
                  type="text"
                  required
                  placeholder="მაგ: ხელოვნური ინტელექტი, მარკეტინგი, პროგრამირება..."
                  value={categoryForm.name}
                  onChange={(e) => {
                    const newName = e.target.value;
                    const autoSlug = !categoryForm.slug || categoryForm.slug === categoryForm.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-')
                      ? newName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-')
                      : categoryForm.slug;
                    setCategoryForm({ ...categoryForm, name: newName, slug: autoSlug });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal"
                />
              </div>

              {/* Slug */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">Slug (იდენტიფიკატორი URL-ისთვის)</label>
                <input
                  type="text"
                  placeholder="მაგ: artificial-intelligence"
                  value={categoryForm.slug}
                  onChange={(e) => setCategoryForm({ ...categoryForm, slug: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal font-mono"
                />
              </div>

              {/* Live Preview Box */}
              <div className="p-3.5 rounded-2xl bg-[#F2F3FF] border border-slate-200 flex items-center gap-3">
                <CategoryIcon iconUrl={categoryForm.iconUrl} name={categoryForm.name || 'კატეგორია'} className="w-12 h-12" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">ვიზუალური გადახედვა</div>
                  <div className="font-bold text-totc-navy text-sm truncate">{categoryForm.name || 'კატეგორიის სახელი'}</div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {categoryForm.iconUrl 
                      ? (categoryForm.iconUrl.startsWith('/') ? 'ატვირთული ფაილი' : categoryForm.iconUrl) 
                      : 'ხატულა/ფოტო არ არის არჩეული'}
                  </div>
                </div>
                {categoryForm.iconUrl && (
                  <button
                    type="button"
                    onClick={() => setCategoryForm({ ...categoryForm, iconUrl: '' })}
                    className="px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 rounded-lg transition-colors font-bold"
                  >
                    გასუფთავება
                  </button>
                )}
              </div>

              {/* Photo Upload Area */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy flex items-center justify-between">
                  <span>ფოტოს / ლოგოს ატვირთვა კომპიუტერიდან</span>
                  <span className="text-[11px] text-slate-400 font-normal">PNG, JPG, WEBP, GIF (მაქს. 10MB)</span>
                </label>
                <label className={`w-full p-5 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-all ${
                  uploadingIcon ? 'border-totc-teal bg-[#EEF2FF]/20' : 'border-[#E2E8F0] hover:border-totc-teal hover:bg-[#F2F3FF]'
                }`}>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={uploadingIcon}
                    onChange={handleIconFileUpload}
                    className="hidden"
                  />
                  {uploadingIcon ? (
                    <div className="flex items-center gap-2 text-totc-teal text-xs font-bold py-2">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>სურათი იტვირთება სერვერზე...</span>
                    </div>
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-totc-teal flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="text-center">
                        <span className="text-xs font-bold text-totc-navy">დააჭირეთ ფოტოს ასატვირთად</span>
                        <p className="text-[11px] text-slate-400">ან გადმოიტანეთ ფაილი აქ</p>
                      </div>
                    </>
                  )}
                </label>
                {iconUploadError && (
                  <p className="text-[11px] text-red-600 font-medium">{iconUploadError}</p>
                )}
              </div>

              {/* Preset Icons Selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">ან აირჩიეთ მზა თემატური ხატულა</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {PRESET_ICONS.map((preset) => {
                    const IconComp = preset.icon;
                    const isSelected = categoryForm.iconUrl === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => {
                          setIconUploadError('');
                          setCategoryForm({ ...categoryForm, iconUrl: preset.key });
                        }}
                        className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-center ${
                          isSelected
                            ? 'bg-totc-teal text-white border-totc-teal shadow-xs'
                            : 'bg-white hover:bg-[#F2F3FF] text-slate-600 border-[#E2E8F0]'
                        }`}
                        title={preset.label}
                      >
                        <IconComp className="w-4 h-4" />
                        <span className="text-[9px] font-medium truncate w-full leading-tight">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Direct URL input option */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-bold text-slate-500">ან ჩასვით სურათის პირდაპირი ბმული (URL)</label>
                <input
                  type="url"
                  placeholder="https://example.com/icon.png"
                  value={categoryForm.iconUrl && categoryForm.iconUrl.startsWith('http') ? categoryForm.iconUrl : ''}
                  onChange={(e) => setCategoryForm({ ...categoryForm, iconUrl: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] text-xs text-totc-navy focus:outline-none focus:border-totc-teal"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setCategoryModal({ isOpen: false, mode: 'create', category: null })}
                  className="px-5 py-2.5 rounded-full font-bold text-xs bg-gray-100 text-totc-navy hover:bg-gray-200 transition-colors"
                >
                  გაუქმება
                </button>
                <button
                  type="submit"
                  disabled={savingCategory || uploadingIcon}
                  className="px-6 py-2.5 rounded-full font-bold text-xs bg-totc-teal text-white hover:bg-totc-teal-dark transition-all shadow-md disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{savingCategory ? 'ინახება...' : categoryModal.mode === 'create' ? 'დამატება' : 'განახლება'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminHomeCmsTab({
  homeCmsForm,
  savingHomeCms,
  cmsSection,
  setCmsSection,
  handleSaveHomeCms,
  handleResetHomeCms,
  updateNestedCms,
  updateDeepCms,
  updateArrayCms,
  updateBulletCms,
  setActivePage,
}) {
  const { settings, updateAchievementRewards } = useSettings();
  const [rewardsForm, setRewardsForm] = useState(() => settings?.achievementRewards || defaultAchievementRewards);
  const [savingRewards, setSavingRewards] = useState(false);
  const [rewardsNotice, setRewardsNotice] = useState(null);

  useEffect(() => {
    if (Array.isArray(settings?.achievementRewards) && settings.achievementRewards.length > 0) {
      setRewardsForm(settings.achievementRewards);
    }
  }, [settings?.achievementRewards]);

  const handleSaveRewards = async () => {
    setSavingRewards(true);
    setRewardsNotice(null);
    try {
      await updateAchievementRewards(rewardsForm);
      setRewardsNotice({ type: 'success', text: 'დონეების ჯილდოები წარმატებით შეინახა და გააქტიურდა.' });
    } catch (err) {
      setRewardsNotice({ type: 'error', text: err?.message || 'შენახვა ვერ მოხერხდა.' });
    } finally {
      setSavingRewards(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
        
        {/* Top Controls Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div>
            <h3 className="font-poppins font-bold text-xl text-totc-navy flex items-center gap-2">
              <Layout className="w-5 h-5 text-totc-teal" />
              <span>მთავარი გვერდის მართვა (Landing Page CMS)</span>
            </h3>
            <p className="text-xs text-totc-gray mt-1">
              მართეთ Landing Page-ის ყველა სექცია, სათაური, ტექსტი, ღილაკი, სტატისტიკა და ილუსტრაცია ერთ სივრცეში. ცვლილებები მომენტალურად აისახება საიტზე.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActivePage && setActivePage('home')}
              className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-totc-navy font-bold text-xs transition-all flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-totc-teal" />
              <span>მთავარი გვერდის ნახვა</span>
            </button>

            <button
              type="button"
              onClick={handleResetHomeCms}
              className="px-4 py-2.5 rounded-full bg-gray-100 hover:bg-rose-50 hover:text-rose-600 text-gray-600 font-bold text-xs transition-all flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>სტანდარტულზე დაბრუნება</span>
            </button>

            <button
              type="button"
              onClick={handleSaveHomeCms}
              disabled={savingHomeCms}
              className="px-6 py-2.5 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingHomeCms ? 'ინახება...' : 'შენახვა და გააქტიურება'}</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Pills for CMS Sections */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {[
            { id: 'hero', label: '1. Hero ბანერი', icon: Home },
            { id: 'stats', label: '2. წარმატების სტატისტიკა', icon: Activity },
            { id: 'cloudSoftware', label: '3. ღრუბლოვანი პროგრამა', icon: Cloud },
            { id: 'whatIsTotc', label: '4. რა არის TOTC?', icon: HelpCircle },
            { id: 'classroom', label: '5. ფიზიკური აუდიტორია', icon: School },
            { id: 'features', label: '6. შესაძლებლობები', icon: Award },
            { id: 'testimonials', label: '7. შეფასებები', icon: MessageSquare },
            { id: 'news', label: '8. სიახლეების ბლოკი', icon: Newspaper },
            { id: 'learningPaths', label: '9. მიმართულებები', icon: Layers },
            { id: 'mentors', label: '10. ინსტრუქტორები', icon: Users },
            { id: 'faq', label: '11. FAQ კითხვები', icon: HelpCircle },
            { id: 'achievementRewards', label: '12. მიღწევების ჯილდოები', icon: Gift },
          ].map(sec => {
            const SecIcon = sec.icon;
            const isCurrent = cmsSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setCmsSection(sec.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
                  isCurrent
                    ? 'bg-totc-teal text-white shadow-sm'
                    : 'bg-[#F2F3FF] text-totc-gray hover:text-totc-navy hover:bg-slate-100 border border-slate-200/60'
                }`}
              >
                <SecIcon className="w-3.5 h-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Content per Sub-section */}
        <form onSubmit={handleSaveHomeCms} className="space-y-6 pt-2">
          
          {/* 1. HERO SECTION */}
          {cmsSection === 'hero' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Home className="w-4 h-4 text-totc-teal" />
                  <span>Hero ბანერის პარამეტრები (მთავარი ეკრანი)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 1</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის 1-ლი ნაწილი (მუქი ლურჯი)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.titlePart1 || ''}
                    onChange={(e) => updateNestedCms('hero', 'titlePart1', e.target.value)}
                    placeholder="ონლაინ სწავლა"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                  <p className="text-[10px] text-totc-gray">გამოჩნდება მუქი ლურჯი შრიფტით.</p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის მე-2 ნაწილი (ნარინჯისფერი / ხაზგასმული)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.titlePart2 || ''}
                    onChange={(e) => updateNestedCms('hero', 'titlePart2', e.target.value)}
                    placeholder="ახლა ბევრად მარტივია"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                  <p className="text-[10px] text-totc-gray">გამოჩნდება ნარინჯისფერი აქცენტით.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">Hero ქვესათაური / სრული აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.hero?.description || ''}
                  onChange={(e) => updateNestedCms('hero', 'description', e.target.value)}
                  placeholder="TOTC არის თანამედროვე საგანმანათლებლო პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">მთავარი ღილაკის ტექსტი (CTA 1)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.button1Text || ''}
                    onChange={(e) => updateNestedCms('hero', 'button1Text', e.target.value)}
                    placeholder="შეუერთდი უფასოდ"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">მეორე ღილაკის ტექსტი (ვიდეო/ინსტრუქცია CTA 2)</label>
                  <input
                    type="text"
                    value={homeCmsForm.hero?.button2Text || ''}
                    onChange={(e) => updateNestedCms('hero', 'button2Text', e.target.value)}
                    placeholder="ნახე როგორ მუშაობს"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">Hero სურათის ბმული (URL)</label>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <input
                    type="text"
                    value={homeCmsForm.hero?.imageUrl || ''}
                    onChange={(e) => updateNestedCms('hero', 'imageUrl', e.target.value)}
                    placeholder="/assets/hero_student_cards.png"
                    className="flex-1 w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                  <div className="w-16 h-12 rounded-lg bg-white border border-[#E2E8F0] overflow-hidden flex items-center justify-center shrink-0">
                    <img
                      src={homeCmsForm.hero?.imageUrl || '/assets/hero_student_cards.png'}
                      alt="Preview"
                      className="w-full h-full object-cover"
                      onError={(e) => { e.target.src = '/assets/hero_student_cards.png'; }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[10px] text-totc-gray">სწრაფი არჩევანი:</span>
                  <button
                    type="button"
                    onClick={() => updateNestedCms('hero', 'imageUrl', '/assets/hero_student_cards.png')}
                    className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-[10px] font-bold text-totc-navy hover:bg-gray-100"
                  >
                    სტანდარტული TOTC გრაფიკა
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. SUCCESS STATS SECTION */}
          {cmsSection === 'stats' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Activity className="w-4 h-4 text-totc-teal" />
                  <span>წარმატების სტატისტიკა (Success Stats)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 2</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.stats?.title || ''}
                    onChange={(e) => updateNestedCms('stats', 'title', e.target.value)}
                    placeholder="ჩვენი წარმატება"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის აღწერა</label>
                  <textarea
                    rows={2}
                    value={homeCmsForm.stats?.description || ''}
                    onChange={(e) => updateNestedCms('stats', 'description', e.target.value)}
                    placeholder="ათასობით სტუდენტმა უკვე გაიუმჯობესა კარიერა..."
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                </div>
              </div>

              <div className="space-y-4 pt-2 border-t border-[#E2E8F0]/60">
                <h5 className="font-poppins font-bold text-xs uppercase tracking-wider text-totc-navy">
                  5 სტატისტიკური ბლოკი (რიცხვი და წარწერა)
                </h5>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {(homeCmsForm.stats?.items || defaultHomeContent.stats.items).map((item, idx) => (
                    <div key={idx} className="bg-white p-4 rounded-xl border border-[#E2E8F0] space-y-3 shadow-xs">
                      <span className="text-[10px] font-bold text-totc-teal uppercase">ბლოკი #{idx + 1}</span>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">რიცხვი</label>
                        <input
                          type="text"
                          value={item.number || ''}
                          onChange={(e) => updateArrayCms('stats', 'items', idx, 'number', e.target.value)}
                          placeholder="15K+"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-black text-totc-navy focus:border-totc-teal outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">წარწერა</label>
                        <input
                          type="text"
                          value={item.label || ''}
                          onChange={(e) => updateArrayCms('stats', 'items', idx, 'label', e.target.value)}
                          placeholder="აქტიური სტუდენტი"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] font-medium text-totc-gray focus:border-totc-teal outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. CLOUD SOFTWARE SECTION */}
          {cmsSection === 'cloudSoftware' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-totc-teal" />
                  <span>ღრუბლოვანი სასწავლო პროგრამა (All-in-One Cloud Software)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 3</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის 1-ლი ნაწილი (მუქი ლურჯი)</label>
                  <input
                    type="text"
                    value={homeCmsForm.cloudSoftware?.titlePart1 || ''}
                    onChange={(e) => updateNestedCms('cloudSoftware', 'titlePart1', e.target.value)}
                    placeholder="ყველაფერი ერთ"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სათაურის მე-2 ნაწილი (ფირუზისფერი)</label>
                  <input
                    type="text"
                    value={homeCmsForm.cloudSoftware?.titlePart2 || ''}
                    onChange={(e) => updateNestedCms('cloudSoftware', 'titlePart2', e.target.value)}
                    placeholder="ღრუბლოვან პროგრამაში"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.cloudSoftware?.description || ''}
                  onChange={(e) => updateNestedCms('cloudSoftware', 'description', e.target.value)}
                  placeholder="TOTC არის ერთიანი პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>

              <div className="space-y-4 pt-2 border-t border-[#E2E8F0]/60">
                <h5 className="font-poppins font-bold text-xs uppercase tracking-wider text-totc-navy">
                  3 ფუნქციური ბარათი (Features Grid)
                </h5>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(homeCmsForm.cloudSoftware?.cards || defaultHomeContent.cloudSoftware.cards || []).map((feat, idx) => (
                    <div key={idx} className="bg-white p-4 rounded-xl border border-[#E2E8F0] space-y-3 shadow-xs">
                      <span className="text-[10px] font-bold text-totc-teal uppercase">ბარათი #{idx + 1}</span>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">სათაური</label>
                        <input
                          type="text"
                          value={feat.title || ''}
                          onChange={(e) => updateArrayCms('cloudSoftware', 'cards', idx, 'title', e.target.value)}
                          placeholder="ბარათის სათაური"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">აღწერა</label>
                        <textarea
                          rows={3}
                          value={feat.desc || ''}
                          onChange={(e) => updateArrayCms('cloudSoftware', 'cards', idx, 'desc', e.target.value)}
                          placeholder="დეტალური აღწერა..."
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-gray focus:border-totc-teal outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ხატულის / სურათის URL</label>
                        <input
                          type="text"
                          value={feat.icon || ''}
                          onChange={(e) => updateArrayCms('cloudSoftware', 'cards', idx, 'icon', e.target.value)}
                          placeholder="/assets/all_in_one_billing.png"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] text-totc-navy focus:border-totc-teal outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. WHAT IS TOTC SECTION */}
          {cmsSection === 'whatIsTotc' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-totc-teal" />
                  <span>რა არის TOTC? (What is TOTC Section)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 4</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.whatIsTotc?.title || ''}
                  onChange={(e) => updateNestedCms('whatIsTotc', 'title', e.target.value)}
                  placeholder="რა არის TOTC?"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის სრული აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.whatIsTotc?.description || ''}
                  onChange={(e) => updateNestedCms('whatIsTotc', 'description', e.target.value)}
                  placeholder="TOTC არის ინოვაციური საგანმანათლებლო პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#E2E8F0]/60">
                {/* Instructor Card */}
                <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-totc-navy uppercase">1. ინსტრუქტორების ბარათი</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">ლექტორები</span>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ბარათის სათაური</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.instructorCard?.title || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'instructorCard', 'title', e.target.value)}
                      placeholder="ინსტრუქტორებისთვის"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ღილაკის ტექსტი</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.instructorCard?.buttonText || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'instructorCard', 'buttonText', e.target.value)}
                      placeholder="დაიწყე სწავლება დღესვე"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">სურათის URL</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.instructorCard?.image || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'instructorCard', 'image', e.target.value)}
                      placeholder="/assets/instructor_card.png"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                </div>

                {/* Student Card */}
                <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-totc-navy uppercase">2. სტუდენტების ბარათი</span>
                    <span className="px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 text-[10px] font-bold">სტუდენტები</span>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ბარათის სათაური</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.studentCard?.title || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'studentCard', 'title', e.target.value)}
                      placeholder="სტუდენტებისთვის"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">ღილაკის ტექსტი</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.studentCard?.buttonText || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'studentCard', 'buttonText', e.target.value)}
                      placeholder="დაიწყე სწავლა ახლავე"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-totc-navy">სურათის URL</label>
                    <input
                      type="text"
                      value={homeCmsForm.whatIsTotc?.studentCard?.image || ''}
                      onChange={(e) => updateDeepCms('whatIsTotc', 'studentCard', 'image', e.target.value)}
                      placeholder="/assets/student_card.png"
                      className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] text-totc-navy focus:border-totc-teal outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. PHYSICAL CLASSROOM SECTION */}
          {cmsSection === 'classroom' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <School className="w-4 h-4 text-totc-teal" />
                  <span>ფიზიკური აუდიტორიის ფუნქციონალი (Classroom Feature)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 5</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის მთავარი სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.classroom?.title || ''}
                  onChange={(e) => updateNestedCms('classroom', 'title', e.target.value)}
                  placeholder="ყველაფერი, რაც ფიზიკურ აუდიტორიაშია შესაძლებელი, ხელმისაწვდომია TOTC-ში"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სრული აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.classroom?.description || ''}
                  onChange={(e) => updateNestedCms('classroom', 'description', e.target.value)}
                  placeholder="TOTC-ის სასწავლო მართვის სისტემა ეხმარება ტრადიციულ და ონლაინ სკოლებს..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">ღილაკის წარწერა (CTA)</label>
                  <input
                    type="text"
                    value={homeCmsForm.classroom?.buttonText || ''}
                    onChange={(e) => updateNestedCms('classroom', 'buttonText', e.target.value)}
                    placeholder="გაიგეთ მეტი"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">ილუსტრაციის / სურათის ბმული</label>
                  <input
                    type="text"
                    value={homeCmsForm.classroom?.image || ''}
                    onChange={(e) => updateNestedCms('classroom', 'image', e.target.value)}
                    placeholder="/assets/classroom_feature.png"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. FEATURES SECTION */}
          {cmsSection === 'features' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Award className="w-4 h-4 text-totc-teal" />
                  <span>შესაძლებლობები და უპირატესობები (Features Showcase)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 6</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.title || ''}
                    onChange={(e) => updateNestedCms('features', 'title', e.target.value)}
                    placeholder="ჩვენი შესაძლებლობები"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">სექციის ქვესათაური / აღწერა</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.description || ''}
                    onChange={(e) => updateNestedCms('features', 'description', e.target.value)}
                    placeholder="უნიკალური ფუნქციონალი, რომელიც სასწავლო პროცესს..."
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                  />
                </div>
              </div>

              {/* Feature 1 Details & Bullets */}
              <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                <span className="text-xs font-bold text-totc-teal uppercase">1. ინტერფეისის ფუნქციონალი & Bullet პუნქტები</span>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-totc-navy">პირველი ფუნქციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.feature1Title || ''}
                    onChange={(e) => updateNestedCms('features', 'feature1Title', e.target.value)}
                    placeholder="საკლასო ოთახზე მორგებული ინტერფეისი"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <label className="text-[11px] font-bold text-totc-navy">3 პუნქტი (Bullet Points):</label>
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-totc-gray shrink-0">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={homeCmsForm.features?.feature1Bullets?.[idx] || ''}
                        onChange={(e) => updateBulletCms('features', 'feature1Bullets', idx, e.target.value)}
                        placeholder={`პუნქტი ${idx + 1}`}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Feature 2 Details */}
              <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] space-y-4 shadow-xs">
                <span className="text-xs font-bold text-totc-teal uppercase">2. სასწავლო ინსტრუმენტების ფუნქციონალი</span>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-totc-navy">მეორე ფუნქციის სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.features?.feature2Title || ''}
                    onChange={(e) => updateNestedCms('features', 'feature2Title', e.target.value)}
                    placeholder="ინსტრუმენტები ლექტორებისა და სტუდენტებისთვის"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy focus:border-totc-teal outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-totc-navy">დეტალური აღწერა</label>
                  <textarea
                    rows={3}
                    value={homeCmsForm.features?.feature2Description || ''}
                    onChange={(e) => updateNestedCms('features', 'feature2Description', e.target.value)}
                    placeholder="სისტემა გთავაზობთ სასწავლო ინსტრუმენტების დინამიურ ნაკრებს..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs text-totc-navy focus:border-totc-teal outline-none leading-relaxed"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. TESTIMONIALS SECTION */}
          {cmsSection === 'testimonials' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-totc-teal" />
                  <span>შეფასებების სექცია (Testimonials)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 7</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">ბეიჯის წარწერა (მცირე სათაური)</label>
                  <input
                    type="text"
                    value={homeCmsForm.testimonials?.badge || ''}
                    onChange={(e) => updateNestedCms('testimonials', 'badge', e.target.value)}
                    placeholder="შეფასებები"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold uppercase tracking-wider"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-totc-navy">მთავარი სათაური</label>
                  <input
                    type="text"
                    value={homeCmsForm.testimonials?.title || ''}
                    onChange={(e) => updateNestedCms('testimonials', 'title', e.target.value)}
                    placeholder="რას ამბობენ ჩვენზე?"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">ტექსტი / აღწერა</label>
                <textarea
                  rows={3}
                  value={homeCmsForm.testimonials?.description || ''}
                  onChange={(e) => updateNestedCms('testimonials', 'description', e.target.value)}
                  placeholder="TOTC-ს უკვე 100,000-ზე მეტი დადებითი შეფასება აქვს მთელი მსოფლიოდან..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy leading-relaxed"
                />
              </div>

              <div className="space-y-2 max-w-sm">
                <label className="text-xs font-bold text-totc-navy">ღილაკის წარწერა (CTA)</label>
                <input
                  type="text"
                  value={homeCmsForm.testimonials?.buttonText || ''}
                  onChange={(e) => updateNestedCms('testimonials', 'buttonText', e.target.value)}
                  placeholder="დაწერეთ შეფასება"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-totc-navy">
                    კურსდამთავრებულთა შეფასებები ({(homeCmsForm.testimonials?.items || defaultHomeContent.testimonials.items).length} / 10)
                  </span>
                  <button
                    type="button"
                    disabled={(homeCmsForm.testimonials?.items || defaultHomeContent.testimonials.items).length >= 10}
                    onClick={() => {
                      const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                        ? homeCmsForm.testimonials.items
                        : defaultHomeContent.testimonials.items;
                      if (base.length >= 10) return;
                      updateNestedCms('testimonials', 'items', [
                        ...base,
                        {
                          name: 'ახალი სტუდენტი',
                          role: 'Developer @ Company',
                          initials: 'ას',
                          badge: 'ვერიფიცირებული',
                          quote: '„შეფასების ტექსტი...“',
                        },
                      ]);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-totc-teal text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>შეფასების დამატება</span>
                  </button>
                </div>

                {(homeCmsForm.testimonials?.items || defaultHomeContent.testimonials.items).map((rev, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-totc-navy">შეფასება #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? homeCmsForm.testimonials.items
                            : defaultHomeContent.testimonials.items;
                          updateNestedCms('testimonials', 'items', base.filter((_, i) => i !== idx));
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        placeholder="სახელი და გვარი"
                        value={rev.name || ''}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? [...homeCmsForm.testimonials.items]
                            : [...defaultHomeContent.testimonials.items];
                          const val = e.target.value;
                          const initials = val.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('');
                          base[idx] = { ...base[idx], name: val, initials: initials || base[idx].initials };
                          updateNestedCms('testimonials', 'items', base);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                      />
                      <input
                        type="text"
                        placeholder="პოზიცია / კომპანია"
                        value={rev.role || ''}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? [...homeCmsForm.testimonials.items]
                            : [...defaultHomeContent.testimonials.items];
                          base[idx] = { ...base[idx], role: e.target.value };
                          updateNestedCms('testimonials', 'items', base);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <input
                        type="text"
                        placeholder="ბეჯი (მაგ. ვერიფიცირებული)"
                        value={rev.badge || ''}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                            ? [...homeCmsForm.testimonials.items]
                            : [...defaultHomeContent.testimonials.items];
                          base[idx] = { ...base[idx], badge: e.target.value };
                          updateNestedCms('testimonials', 'items', base);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="შეფასების ტექსტი"
                      value={rev.quote || ''}
                      onChange={(e) => {
                        const base = Array.isArray(homeCmsForm.testimonials?.items) && homeCmsForm.testimonials.items.length > 0
                          ? [...homeCmsForm.testimonials.items]
                          : [...defaultHomeContent.testimonials.items];
                        base[idx] = { ...base[idx], quote: e.target.value };
                        updateNestedCms('testimonials', 'items', base);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs text-totc-gray"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. LATEST NEWS SECTION */}
          {cmsSection === 'news' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Newspaper className="w-4 h-4 text-totc-teal" />
                  <span>სიახლეების ბლოკი (Latest News & Resources)</span>
                </h4>
                <span className="text-[11px] font-semibold text-totc-gray">სექცია 8</span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.news?.title || ''}
                  onChange={(e) => updateNestedCms('news', 'title', e.target.value)}
                  placeholder="ბოლო სიახლეები და რესურსები"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">ქვესათაური / აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.news?.description || ''}
                  onChange={(e) => updateNestedCms('news', 'description', e.target.value)}
                  placeholder="გაეცანით TOTC-ის განვითარებას და სიახლეებს საგანმანათლებლო ტექნოლოგიებში"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. LEARNING PATHS / CATEGORIES SECTION */}
          {cmsSection === 'learningPaths' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Layers className="w-4 h-4 text-totc-teal" />
                  <span>სასწავლო მიმართულებები (4 ბარათი)</span>
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={homeCmsForm.learningPaths?.enabled !== false}
                    onChange={(e) => updateNestedCms('learningPaths', 'enabled', e.target.checked)}
                    className="accent-totc-teal"
                  />
                  <span>მთავარ გვერდზე ჩვენება</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ზედა ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.learningPaths?.badge ?? defaultHomeContent.learningPaths.badge}
                    onChange={(e) => updateNestedCms('learningPaths', 'badge', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ღილაკის ტექსტი</label>
                  <input
                    type="text"
                    value={homeCmsForm.learningPaths?.buttonText ?? defaultHomeContent.learningPaths.buttonText}
                    onChange={(e) => updateNestedCms('learningPaths', 'buttonText', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.learningPaths?.title ?? defaultHomeContent.learningPaths.title}
                  onChange={(e) => updateNestedCms('learningPaths', 'title', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.learningPaths?.subtitle ?? defaultHomeContent.learningPaths.subtitle}
                  onChange={(e) => updateNestedCms('learningPaths', 'subtitle', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy outline-none focus:border-totc-teal"
                />
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-totc-navy">ხელით მართული ბარათები (არასავალდებულო)</p>
                    <p className="text-[11px] text-totc-gray">
                      თუ ცარიელია, ავტომატურად აიღებს ბაზიდან 4 ყველაზე აქტიურ კატეგორიას. დამატების შემთხვევაში გამოჩნდება თქვენი ჩაწერილი ბარათები.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const prevCards = Array.isArray(homeCmsForm.learningPaths?.customCards)
                        ? homeCmsForm.learningPaths.customCards
                        : [];
                      if (prevCards.length >= 4) return;
                      updateNestedCms('learningPaths', 'customCards', [
                        ...prevCards,
                        {
                          id: `path-${Date.now()}`,
                          title: 'ახალი მიმართულება',
                          categoryQuery: 'Development',
                          subtitle: 'პრაქტიკული კურსები და სერტიფიკაცია',
                          tagsText: 'React, Cloud, AI',
                          colorKey: 'development',
                        },
                      ]);
                    }}
                    disabled={(homeCmsForm.learningPaths?.customCards?.length || 0) >= 4}
                    className="px-3.5 py-2 rounded-xl bg-totc-teal text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ბარათის დამატება ({homeCmsForm.learningPaths?.customCards?.length || 0}/4)</span>
                  </button>
                </div>

                {(homeCmsForm.learningPaths?.customCards || []).map((card, idx) => (
                  <div key={card.id || idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-totc-navy">ბარათი #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (homeCmsForm.learningPaths?.customCards || []).filter((_, i) => i !== idx);
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="სათაური (მაგ. პროგრამირება & IT)"
                        value={card.title || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], title: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                      />
                      <input
                        type="text"
                        placeholder="კატეგორიის ფილტრი (მაგ. Development)"
                        value={card.categoryQuery || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], categoryQuery: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <select
                        value={card.colorKey || 'development'}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], colorKey: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs bg-white"
                      >
                        <option value="development">იისფერი (Development)</option>
                        <option value="design">ვარდისფერი (Design)</option>
                        <option value="business">მწვანე (Business)</option>
                        <option value="marketing">ნარინჯისფერი (Marketing)</option>
                        <option value="photography">ცისფერი (Photo/Video)</option>
                        <option value="data">მეწამული (Data & AI)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="მოკლე აღწერა"
                        value={card.subtitle || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], subtitle: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                      <input
                        type="text"
                        placeholder="ტეგები მძიმით (მაგ. React, Node, Cloud)"
                        value={card.tagsText || ''}
                        onChange={(e) => {
                          const next = [...(homeCmsForm.learningPaths?.customCards || [])];
                          next[idx] = { ...next[idx], tagsText: e.target.value };
                          updateNestedCms('learningPaths', 'customCards', next);
                        }}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. FEATURED MENTORS SECTION */}
          {cmsSection === 'mentors' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Users className="w-4 h-4 text-totc-teal" />
                  <span>ტოპ ინსტრუქტორების სექცია (Featured Mentors)</span>
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={homeCmsForm.mentors?.enabled !== false}
                    onChange={(e) => updateNestedCms('mentors', 'enabled', e.target.checked)}
                    className="accent-totc-teal"
                  />
                  <span>მთავარ გვერდზე ჩვენება</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ზედა ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.mentors?.badge ?? defaultHomeContent.mentors.badge}
                    onChange={(e) => updateNestedCms('mentors', 'badge', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ვერიფიკაციის ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.mentors?.verificationText ?? defaultHomeContent.mentors.verificationText}
                    onChange={(e) => updateNestedCms('mentors', 'verificationText', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">სექციის სათაური</label>
                <input
                  type="text"
                  value={homeCmsForm.mentors?.title ?? defaultHomeContent.mentors.title}
                  onChange={(e) => updateNestedCms('mentors', 'title', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy font-semibold outline-none focus:border-totc-teal"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">აღწერა</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.mentors?.subtitle ?? defaultHomeContent.mentors.subtitle}
                  onChange={(e) => updateNestedCms('mentors', 'subtitle', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-totc-navy outline-none focus:border-totc-teal"
                />
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateNestedCms('mentors', 'mode', 'auto')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        (homeCmsForm.mentors?.mode || 'auto') === 'auto'
                          ? 'bg-totc-teal text-white'
                          : 'bg-white text-totc-gray border border-[#E2E8F0]'
                      }`}
                    >
                      ავტომატური (კურსებიდან)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateNestedCms('mentors', 'mode', 'custom')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        homeCmsForm.mentors?.mode === 'custom'
                          ? 'bg-totc-teal text-white'
                          : 'bg-white text-totc-gray border border-[#E2E8F0]'
                      }`}
                    >
                      ხელით არჩეული სია
                    </button>
                  </div>

                  {homeCmsForm.mentors?.mode === 'custom' && (
                    <button
                      type="button"
                      onClick={() => {
                        const prev = Array.isArray(homeCmsForm.mentors?.customMentors)
                          ? homeCmsForm.mentors.customMentors
                          : [];
                        if (prev.length >= 4) return;
                        updateNestedCms('mentors', 'customMentors', [
                          ...prev,
                          {
                            id: `mentor-${Date.now()}`,
                            fullName: 'ახალი მენტორი',
                            headline: 'Senior Industry Expert',
                            avatarUrl: '',
                            coursesCount: 1,
                            studentsCount: 0,
                            averageRating: 5.0,
                          },
                        ]);
                      }}
                      disabled={(homeCmsForm.mentors?.customMentors?.length || 0) >= 4}
                      className="px-3.5 py-2 rounded-xl bg-totc-navy text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>მენტორის დამატება ({homeCmsForm.mentors?.customMentors?.length || 0}/4)</span>
                    </button>
                  )}
                </div>

                {homeCmsForm.mentors?.mode === 'custom' &&
                  (homeCmsForm.mentors?.customMentors || []).map((m, idx) => (
                    <div key={m.id || idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-totc-navy">მენტორი #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (homeCmsForm.mentors?.customMentors || []).filter((_, i) => i !== idx);
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="სახელი და გვარი (პროფილზე გადასასვლელად)"
                          value={m.fullName || ''}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], fullName: e.target.value };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="პოზიცია / სპეციალიზაცია"
                          value={m.headline || ''}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], headline: e.target.value };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          placeholder="ავატარის URL (არასავალდებულო)"
                          value={m.avatarUrl || ''}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], avatarUrl: e.target.value };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="კურსები"
                          value={m.coursesCount ?? 1}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], coursesCount: Number(e.target.value) };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          max="5"
                          placeholder="რეიტინგი"
                          value={m.averageRating ?? 5}
                          onChange={(e) => {
                            const next = [...(homeCmsForm.mentors?.customMentors || [])];
                            next[idx] = { ...next[idx], averageRating: Number(e.target.value) };
                            updateNestedCms('mentors', 'customMentors', next);
                          }}
                          className="px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 11. FAQ ACCORDION SECTION */}
          {cmsSection === 'faq' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-totc-teal" />
                  <span>ხშირი კითხვები (FAQ აკორდეონი)</span>
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={homeCmsForm.faq?.enabled !== false}
                    onChange={(e) => updateNestedCms('faq', 'enabled', e.target.checked)}
                    className="accent-totc-teal"
                  />
                  <span>მთავარ გვერდზე ჩვენება</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">ზედა ბეჯი</label>
                  <input
                    type="text"
                    value={homeCmsForm.faq?.badge ?? defaultHomeContent.faq.badge}
                    onChange={(e) => updateNestedCms('faq', 'badge', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">სათაურის ნაწილი 1</label>
                  <input
                    type="text"
                    value={homeCmsForm.faq?.title ?? defaultHomeContent.faq.title}
                    onChange={(e) => updateNestedCms('faq', 'title', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-totc-navy">გამოკვეთილი ნაწილი</label>
                  <input
                    type="text"
                    value={homeCmsForm.faq?.highlightTitle ?? defaultHomeContent.faq.highlightTitle}
                    onChange={(e) => updateNestedCms('faq', 'highlightTitle', e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold outline-none focus:border-totc-teal"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-totc-navy">ქვესათაური</label>
                <textarea
                  rows={2}
                  value={homeCmsForm.faq?.subtitle ?? defaultHomeContent.faq.subtitle}
                  onChange={(e) => updateNestedCms('faq', 'subtitle', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs outline-none focus:border-totc-teal"
                />
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-totc-navy">
                    კითხვების სია ({(homeCmsForm.faq?.items || defaultHomeContent.faq.items).length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const prev = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                        ? homeCmsForm.faq.items
                        : defaultHomeContent.faq.items;
                      updateNestedCms('faq', 'items', [
                        ...prev,
                        {
                          id: `faq-${Date.now()}`,
                          category: 'სწავლა & სერტიფიკატი',
                          question: 'ახალი კითხვა?',
                          answer: 'პასუხის ტექსტი...',
                        },
                      ]);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-totc-teal text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>კითხვის დამატება</span>
                  </button>
                </div>

                {(homeCmsForm.faq?.items || defaultHomeContent.faq.items).map((item, idx) => (
                  <div key={item.id || idx} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={item.category || 'სწავლა & სერტიფიკატი'}
                        onChange={(e) => {
                          const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                            ? [...homeCmsForm.faq.items]
                            : [...defaultHomeContent.faq.items];
                          base[idx] = { ...base[idx], category: e.target.value };
                          updateNestedCms('faq', 'items', base);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold bg-[#FAF8FF]"
                      >
                        <option value="სწავლა & სერტიფიკატი">სწავლა & სერტიფიკატი</option>
                        <option value="ფასები & Pro">ფასები & Pro</option>
                        <option value="B2B გუნდები">B2B გუნდები</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                            ? homeCmsForm.faq.items
                            : defaultHomeContent.faq.items;
                          updateNestedCms('faq', 'items', base.filter((_, i) => i !== idx));
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                        title="კითხვის წაშლა"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      placeholder="კითხვა"
                      value={item.question || ''}
                      onChange={(e) => {
                        const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                          ? [...homeCmsForm.faq.items]
                          : [...defaultHomeContent.faq.items];
                        base[idx] = { ...base[idx], question: e.target.value };
                        updateNestedCms('faq', 'items', base);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-bold text-totc-navy"
                    />

                    <textarea
                      rows={2}
                      placeholder="პასუხი"
                      value={item.answer || ''}
                      onChange={(e) => {
                        const base = Array.isArray(homeCmsForm.faq?.items) && homeCmsForm.faq.items.length > 0
                          ? [...homeCmsForm.faq.items]
                          : [...defaultHomeContent.faq.items];
                        base[idx] = { ...base[idx], answer: e.target.value };
                        updateNestedCms('faq', 'items', base);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs text-totc-gray"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. ACHIEVEMENT LEVEL REWARDS */}
          {cmsSection === 'achievementRewards' && (
            <div className="p-6 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                    <Gift className="w-4 h-4 text-totc-teal" />
                    <span>მიღწევების დონეების ჯილდოები (Levels 1–5)</span>
                  </h4>
                  <p className="text-xs text-totc-gray mt-1">
                    მართეთ თითოეული დონის დახურვის შემდეგ გასაცემი წამახალისებელი ჯილდო (ღია/მზადდება, AI Pro დღიური ლიმიტის გაზრდა, ან თავისუფალი ბონუსი).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRewards}
                  disabled={savingRewards}
                  className="px-5 py-2.5 rounded-xl bg-totc-teal hover:bg-totc-teal-dark text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRewards ? 'ინახება...' : 'ჯილდოების შენახვა'}</span>
                </button>
              </div>

              {rewardsNotice && (
                <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                  rewardsNotice.type === 'success'
                    ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {rewardsNotice.text}
                </div>
              )}

              <div className="space-y-4">
                {rewardsForm.map((lvl, idx) => (
                  <div key={lvl.levelNumber} className="p-4 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#3525CD] text-white text-xs font-extrabold">
                          დონე {lvl.levelNumber}
                        </span>
                        <span className="text-sm font-bold text-totc-navy">{lvl.levelTitle}</span>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-totc-navy cursor-pointer bg-[#FAF8FF] px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                        <input
                          type="checkbox"
                          checked={Boolean(lvl.rewardEnabled)}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardEnabled: e.target.checked };
                            setRewardsForm(next);
                          }}
                          className="accent-totc-teal"
                        />
                        <span>ჯილდო გააქტიურებულია</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს ტიპი</label>
                        <select
                          value={lvl.rewardType || 'open'}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const next = [...rewardsForm];
                            const defaultsByType = {
                              open: { title: 'ჯილდო მალე დაემატება', desc: `დონე ${lvl.levelNumber}-ის დახურვის ჯილდოს ადმინისტრატორი განსაზღვრავს`, val: 0 },
                              ai_limit: { title: `AI Pro +${next[idx].rewardValue || 5} მოთხოვნა დღეში`, desc: 'გაზრდილი დღიური AI ლიმიტი ავტომატურად მოქმედებს დონის დახურვისთანავე', val: next[idx].rewardValue || 5 },
                              custom: { title: next[idx].rewardTitle || 'სპეციალური ბონუსი', desc: next[idx].rewardDescription || 'პერსონალური წამახალისებელი ჯილდო', val: next[idx].rewardValue || 0 },
                            };
                            const d = defaultsByType[nextType] || defaultsByType.open;
                            next[idx] = {
                              ...next[idx],
                              rewardType: nextType,
                              rewardEnabled: nextType !== 'open' ? true : next[idx].rewardEnabled,
                              rewardTitle: d.title,
                              rewardDescription: d.desc,
                              rewardValue: d.val,
                            };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#FAF8FF]"
                        >
                          <option value="open">ღია / მალე დაემატება</option>
                          <option value="ai_limit">AI Pro დღიური ლიმიტის გაზრდა (+X/დღეში)</option>
                          <option value="custom">თავისუფალი ჯილდო / პრომო / ბონუსი</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">ჯილდოს სათაური</label>
                        <input
                          type="text"
                          value={lvl.rewardTitle || ''}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardTitle: e.target.value };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-totc-navy">
                          {lvl.rewardType === 'ai_limit' ? 'დამატებითი AI მოთხოვნა/დღეში' : 'რიცხვითი მნიშვნელობა (არასავალდებულო)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={lvl.rewardValue ?? 0}
                          onChange={(e) => {
                            const next = [...rewardsForm];
                            next[idx] = { ...next[idx], rewardValue: Number(e.target.value) };
                            setRewardsForm(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-totc-navy">აღწერა სტუდენტისთვის</label>
                      <input
                        type="text"
                        value={lvl.rewardDescription || ''}
                        onChange={(e) => {
                          const next = [...rewardsForm];
                          next[idx] = { ...next[idx], rewardDescription: e.target.value };
                          setRewardsForm(next);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Global Save Action */}
          <div className="pt-4 flex items-center justify-between border-t border-[#E2E8F0]">
            <div className="text-xs text-totc-gray font-medium">
              ცვლილებების შენახვის შემდეგ ახალი კონტენტი მყისიერად გააქტიურდება Landing Page-ზე.
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResetHomeCms}
                className="px-4 py-2.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition-all flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>საწყისზე დაბრუნება</span>
              </button>

              <button
                type="submit"
                disabled={savingHomeCms}
                className="px-8 py-3 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingHomeCms ? 'ინახება...' : 'მთავარი გვერდის შენახვა და გააქტიურება'}</span>
              </button>
            </div>
          </div>

        </form>
      </div>
    </div>
  );
}

export function AdminSettingsTab({
  settingsForm,
  setSettingsForm,
  handleSaveSettings,
  savingSettings,
}) {
  return (
    <div className="space-y-8">
      <div className="bg-white rounded-[28px] p-6 sm:p-8 border border-[#E2E8F0] shadow-sm space-y-6">
        <div>
          <h3 className="font-poppins font-bold text-xl text-totc-navy flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <span>საიტის პარამეტრები, ლოგო და ბრენდინგი</span>
          </h3>
          <p className="text-xs text-totc-gray mt-1">
            მართეთ პლატფორმის ლოგო, საიტის დასახელება, მთავარი გვერდის სათაურები და საკონტაქტო მონაცემები. ცვლილებები მომენტალურად აისახება ნავბარში, ფუტერსა და მთელ საიტზე.
          </p>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-8">
          {/* 1. Logo Branding Section */}
          <div className="p-5 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0]/80 space-y-4">
            <h4 className="font-poppins font-bold text-sm text-totc-navy flex items-center gap-2">
              <Image className="w-4 h-4 text-totc-teal" />
              <span>პლატფორმის ლოგო (Logo Management)</span>
            </h4>

            <div className="flex flex-col sm:flex-row items-center gap-6">
              {/* Live Preview */}
              <div className="w-48 h-20 rounded-2xl bg-white border-2 border-dashed border-[#E2E8F0] p-2 flex items-center justify-center shadow-inner shrink-0">
                {settingsForm.logoUrl ? (
                  <img
                    src={settingsForm.logoUrl}
                    alt="Logo Preview"
                    className="max-h-full max-w-full object-contain"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                ) : (
                  <div className="flex items-center gap-2 text-totc-gray text-xs">
                    <div className="w-8 h-8 rounded-lg bg-totc-teal flex items-center justify-center text-white font-black text-xs">
                      {(settingsForm.siteName || 'T').charAt(0)}
                    </div>
                    <span className="font-bold text-totc-navy">{settingsForm.siteName || 'TOTC'}</span>
                  </div>
                )}
              </div>

              {/* Logo URL Input */}
              <div className="flex-1 space-y-2 w-full">
                <label className="text-xs font-bold text-totc-navy">ლოგოს სურათის ბმული (Image URL)</label>
                <input
                  type="url"
                  placeholder="https://example.com/logo.png ან SVG ბმული"
                  value={settingsForm.logoUrl}
                  onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
                <p className="text-[11px] text-totc-gray">
                  მიუთითეთ პირდაპირი ბმული გამჭვირვალე PNG ან SVG ლოგოზე. თუ ველი ცარიელია, გამოიყენება სტანდარტული TOTC ემბლემა.
                </p>
                
                {/* Presets */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[10px] font-semibold text-totc-gray">სწრაფი ნიმუშები:</span>
                  <button
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, logoUrl: '' })}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-bold text-totc-navy hover:bg-gray-100"
                  >
                    სტანდარტული ემბლემა
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, logoUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80' })}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] text-[10px] font-bold text-indigo-600 hover:bg-indigo-50"
                  >
                    Modern Geometric
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Brand & Platform Identity */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-totc-teal" />
                <span>საიტის დასახელება (Brand / Site Name)</span>
              </label>
              <input
                type="text"
                required
                value={settingsForm.siteName}
                onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                placeholder="მაგ: TOTC E-Learning"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy font-semibold"
              />
              <p className="text-[10px] text-totc-gray">ჩნდება ნავბარში, ფუტერში და ბრაუზერის სათაურში.</p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-totc-teal" />
                <span>ფუტერის ქვესათაური / აღწერა</span>
              </label>
              <input
                type="text"
                value={settingsForm.footerText}
                onChange={(e) => setSettingsForm({ ...settingsForm, footerText: e.target.value })}
                placeholder="მაგ: ვირტუალური საკლასო ოთახი და ონლაინ განათლების სისტემა"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
              />
            </div>
          </div>

          {/* 3. Hero Headlines */}
          <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
            <h4 className="font-poppins font-bold text-sm text-totc-navy">მთავარი გვერდის სათაურები</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">მთავარი სარეკლამო სათაური (Hero Title)</label>
                <input
                  type="text"
                  value={settingsForm.heroTitle}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroTitle: e.target.value })}
                  placeholder="მაგ: ისწავლეთ ონლაინ შეუზღუდავად"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy">ქვესათაური / აღწერა (Hero Subtitle)</label>
                <input
                  type="text"
                  value={settingsForm.heroSubtitle}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })}
                  placeholder="მაგ: თანამედროვე საგანმანათლებლო პლატფორმა..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>
            </div>
          </div>

          {/* 4. Support Contacts */}
          <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
            <h4 className="font-poppins font-bold text-sm text-totc-navy">საკონტაქტო ინფორმაცია</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-totc-teal" />
                  <span>მხარდაჭერის ელ-ფოსტა</span>
                </label>
                <input
                  type="email"
                  value={settingsForm.contactEmail}
                  onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                  placeholder="support@totc.edu.ge"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-totc-navy flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-totc-teal" />
                  <span>მხარდაჭერის ტელეფონი</span>
                </label>
                <input
                  type="text"
                  value={settingsForm.contactPhone}
                  onChange={(e) => setSettingsForm({ ...settingsForm, contactPhone: e.target.value })}
                  placeholder="+995 32 200 00 00"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-totc-teal outline-none text-xs text-totc-navy"
                />
              </div>
            </div>
          </div>

          {/* 5. Revenue Sharing & Financial Policy Controls */}
          <div className="space-y-6 pt-4 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-poppins font-bold text-base text-totc-navy flex items-center gap-2">
                  <Percent className="w-4 h-4 text-totc-teal" />
                  <span>ფინანსური წესები და შემოსავლის გაყოფა (Revenue Share)</span>
                </h4>
                <p className="text-xs text-totc-gray mt-0.5">
                  მართეთ ინსტრუქტორთა ანაზღაურების პროცენტები, გაყოფის წესები და გატანის პირობები.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-100">
                ადმინისტრაციული კონტროლი
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Option A: Instructor Referral (ლექტორის მოყვანილი) */}
              <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-150 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>როცა ლექტორმა მოიყვანა სტუდენტი (რეფერალი)</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-900">
                    {settingsForm.instructorReferralShare || 80} / {100 - (settingsForm.instructorReferralShare || 80)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">ინსტრუქტორის წილი (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={settingsForm.instructorReferralShare ?? 80}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, parseInt(e.target.value) || 0));
                        setSettingsForm({
                          ...settingsForm,
                          instructorReferralShare: val,
                          platformReferralShare: 100 - val
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs font-black text-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">პლატფორმის წილი (%)</label>
                    <input
                      type="number"
                      disabled
                      value={100 - (settingsForm.instructorReferralShare ?? 80)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-gray-100 text-xs font-bold text-gray-500 cursor-not-allowed"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მოქმედებს, როცა სტუდენტი ყიდულობს კურსს ინსტრუქტორის პირადი რეფერალური ბმულით.
                </p>
              </div>

              {/* Option B: Organic Platform Discovery (პლატფორმაზე ნაპოვნი) */}
              <div className="p-5 rounded-2xl bg-blue-50/50 border border-blue-150 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-600" />
                    <span>როცა სტუდენტმა პლატფორმაზე ნახა (ორგანული)</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-200/70 text-blue-900">
                    {settingsForm.instructorOrganicShare || 60} / {100 - (settingsForm.instructorOrganicShare || 60)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">ინსტრუქტორის წილი (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={settingsForm.instructorOrganicShare ?? 60}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, parseInt(e.target.value) || 0));
                        setSettingsForm({
                          ...settingsForm,
                          instructorOrganicShare: val,
                          platformOrganicShare: 100 - val
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-black text-blue-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">პლატფორმის წილი (%)</label>
                    <input
                      type="number"
                      disabled
                      value={100 - (settingsForm.instructorOrganicShare ?? 60)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-gray-100 text-xs font-bold text-gray-500 cursor-not-allowed"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მოქმედებს, როცა სტუდენტი პოულობს კურსს TOTC-ის კატალოგიდან, რეკლამიდან ან ძიებიდან (ნაგულისხმევი 60/40).
                </p>
              </div>

              {/* Option C: Subscription Pool Share */}
              <div className="p-5 rounded-2xl bg-indigo-50/50 border border-indigo-150 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-800 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-indigo-600" />
                    <span>საერთო გამოწერის ფონდის წილი (Subscription Pool)</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-200/70 text-indigo-900">
                    {settingsForm.subscriptionPoolShare || 80}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">საინსტრუქტორო ფონდი (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={settingsForm.subscriptionPoolShare ?? 80}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, parseInt(e.target.value) || 0));
                        setSettingsForm({
                          ...settingsForm,
                          subscriptionPoolShare: val,
                          platformSubscriptionShare: 100 - val
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-black text-indigo-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">პლატფორმის საკომისიო (%)</label>
                    <input
                      type="number"
                      disabled
                      value={100 - (settingsForm.subscriptionPoolShare ?? 80)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-gray-100 text-xs font-bold text-gray-500 cursor-not-allowed"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მთლიანი გამოწერებიდან რა წილი განაწილდება ინსტრუქტორებზე Watch-Time პროპორციით.
                </p>
              </div>

              {/* Option D: Payout Parameters */}
              <div className="p-5 rounded-2xl bg-amber-50/50 border border-amber-150 space-y-3">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-amber-600" />
                  <span>გატანის ზღვარი და განრიგი</span>
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-1">მინ. ზღვარი (₾)</label>
                    <input
                      type="number"
                      min="1"
                      value={settingsForm.minimumPayoutThreshold ?? 50}
                      onChange={(e) => setSettingsForm({ ...settingsForm, minimumPayoutThreshold: Number(e.target.value) || 50 })}
                      className="w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold text-amber-800"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-1">ჩარიცხვის დღეები</label>
                    <input
                      type="text"
                      value={settingsForm.payoutScheduleDays || '5-10'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, payoutScheduleDays: e.target.value })}
                      placeholder="5-10"
                      className="w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold text-amber-800 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-700 block mb-1">Refund ბუფერი (დღე)</label>
                    <input
                      type="number"
                      min="0"
                      value={settingsForm.refundBufferDays ?? 14}
                      onChange={(e) => setSettingsForm({ ...settingsForm, refundBufferDays: Number(e.target.value) || 14 })}
                      className="w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold text-amber-800 text-center"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  მინიმალური თანხა გატანისთვის, ყოველთვიური ჩარიცხვის ფანჯარა და თანხის დაბრუნების ბუფერი.
                </p>
              </div>

            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-4 flex items-center justify-end border-t border-[#E2E8F0]">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-8 py-3 rounded-full bg-totc-teal hover:bg-totc-teal-dark text-white font-bold text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'ინახება...' : 'პარამეტრების შენახვა და გააქტიურება'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminCmsSettingsTab({
  activeTab,
  categoriesProps,
  homeCmsProps,
  settingsProps,
}) {
  if (activeTab === 'categories') {
    return <AdminCategoriesTab {...categoriesProps} />;
  }
  if (activeTab === 'home_cms') {
    return <AdminHomeCmsTab {...homeCmsProps} />;
  }
  if (activeTab === 'settings') {
    return <AdminSettingsTab {...settingsProps} />;
  }
  return null;
}

export default AdminCmsSettingsTab;
