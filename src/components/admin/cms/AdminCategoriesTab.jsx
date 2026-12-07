import React, { useState, useEffect } from 'react';
import {
  Layers, Plus, Search, Edit3, Trash2, Layout, ExternalLink, RotateCcw,
  Save, Home, Activity, Cloud, HelpCircle, School, Award, MessageSquare,
  Newspaper, Sparkles, Image, Globe, Tag, Mail, Phone, X,
  Percent, DollarSign, Calendar, Clock, ShieldCheck, Users, Crown, ShoppingCart,
  Code, Camera, Briefcase, TrendingUp, Terminal, Cpu, Database, Palette, Music, Video,
  BookOpen, PenTool, Upload, Loader2, Check, Gift
} from 'lucide-react';
import { api } from '../../../services/api';
import { defaultHomeContent, defaultAchievementRewards, useSettings } from '../../../context/SettingsContext';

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


export default AdminCategoriesTab;
