import React, { useState, useEffect } from 'react';
import {
  Newspaper, Plus, Trash2, Edit3, Save, Upload, Loader2, ExternalLink, X
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { BLOG_POSTS } from '../../data/blogPosts';
import { adminApi } from '../../services/api/adminApi';
import { resolveBackendUrl } from '../../services/api';

function buildSlug(title) {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80) || `post-${Date.now()}`;
}

const EMPTY_FORM = {
  id: null,
  slug: '',
  title: '',
  category: 'EdTech და AI',
  date: new Date().toLocaleDateString('ka-GE', { day: 'numeric', month: 'long', year: 'numeric' }),
  readTime: '4 წთ საკითხავი',
  author: 'UnarAi რედაქცია',
  authorRole: 'საგანმანათლებლო გუნდი',
  authorAvatar: '',
  image: '/assets/news_laptop.png',
  desc: '',
  quote: '',
  paragraphsText: '',
  highlightsText: '',
};

export function AdminBlogTab({ setActionMessage, setActivePage }) {
  const { settings, updateBlogPosts } = useSettings();
  const [posts, setPosts] = useState(
    Array.isArray(settings?.blogPosts) && settings.blogPosts.length > 0 ? settings.blogPosts : BLOG_POSTS
  );
  const [editingForm, setEditingForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  useEffect(() => {
    if (Array.isArray(settings?.blogPosts) && settings.blogPosts.length > 0) {
      setPosts(settings.blogPosts);
    }
  }, [settings?.blogPosts]);

  const startCreate = () => {
    setEditingForm({ ...EMPTY_FORM, id: Date.now() });
  };

  const startEdit = (post) => {
    setEditingForm({
      ...EMPTY_FORM,
      ...post,
      paragraphsText: Array.isArray(post.paragraphs) ? post.paragraphs.join('\n\n') : '',
      highlightsText: Array.isArray(post.highlights) ? post.highlights.join('\n') : '',
    });
  };

  const persistPosts = async (nextList, message) => {
    setSaving(true);
    try {
      await updateBlogPosts(nextList);
      setPosts(nextList);
      setActionMessage?.({ type: 'success', text: message });
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'ბლოგის შენახვა ვერ მოხერხდა.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePost = async (e) => {
    e.preventDefault();
    if (!editingForm?.title?.trim()) return;

    const normalized = {
      id: editingForm.id || Date.now(),
      slug: (editingForm.slug || '').trim() || buildSlug(editingForm.title),
      title: editingForm.title.trim(),
      category: (editingForm.category || 'ბლოგი').trim(),
      date: (editingForm.date || '').trim() || new Date().toLocaleDateString('ka-GE'),
      readTime: (editingForm.readTime || '4 წთ საკითხავი').trim(),
      author: (editingForm.author || 'UnarAi').trim(),
      authorRole: (editingForm.authorRole || 'ავტორი').trim(),
      authorAvatar: (editingForm.authorAvatar || '').trim(),
      image: (editingForm.image || '/assets/news_laptop.png').trim(),
      desc: (editingForm.desc || '').trim(),
      quote: (editingForm.quote || '').trim(),
      paragraphs: String(editingForm.paragraphsText || '')
        .split(/\n{2,}|\r\n\r\n/)
        .map((p) => p.trim())
        .filter(Boolean),
      highlights: String(editingForm.highlightsText || '')
        .split(/\r?\n/)
        .map((h) => h.trim())
        .filter(Boolean),
      likes: editingForm.likes || 0,
    };

    const existsIdx = posts.findIndex((p) => p.id === normalized.id || p.slug === normalized.slug);
    const nextList = existsIdx >= 0
      ? posts.map((p, idx) => (idx === existsIdx ? normalized : p))
      : [normalized, ...posts];

    await persistPosts(nextList, `✓ სტატია „${normalized.title}“ გამოქვეყნდა ბლოგზე.`);
    setEditingForm(null);
  };

  const handleDeletePost = async (post) => {
    if (posts.length <= 1) {
      alert('მინიმუმ 1 სტატია უნდა დარჩეს ბლოგზე.');
      return;
    }
    if (!window.confirm(`წავშალოთ სტატია „${post.title}“?`)) return;
    const nextList = posts.filter((p) => p.id !== post.id);
    await persistPosts(nextList, `✓ სტატია წაიშალა.`);
  };

  const handleCoverUpload = async (file) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      const res = await adminApi.uploadAsset(file);
      if (res?.url) {
        setEditingForm((prev) => ({ ...prev, image: res.url }));
      }
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'სურათის ატვირთვა ვერ მოხერხდა.' });
    } finally {
      setUploadingCover(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-[26px] border border-[#E2E8F0] p-6 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-poppins font-bold text-lg text-[#0B0719] flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-[#6C2BFF]" />
            <span>ბლოგისა და სტატიების მართვა ({posts.length})</span>
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            დაამატეთ, შეცვალეთ ან წაშალეთ სტატიები — ცვლილებები მომენტალურად აისახება საჯარო ბლოგზე.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {setActivePage && (
            <button
              type="button"
              onClick={() => setActivePage('blog')}
              className="px-4 py-2.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-[#0B0719] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>ბლოგის ნახვა</span>
            </button>
          )}
          <button
            type="button"
            onClick={startCreate}
            className="px-5 py-2.5 rounded-full bg-[#6C2BFF] hover:bg-[#5B1DF0] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ახალი სტატია</span>
          </button>
        </div>
      </div>

      {/* Article Editor Form */}
      {editingForm && (
        <form
          onSubmit={handleSavePost}
          className="bg-white rounded-[26px] border border-[#6C2BFF]/30 p-6 sm:p-7 shadow-md space-y-5"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <h4 className="font-bold text-base text-[#0B0719]">
              {posts.some((p) => p.id === editingForm.id) ? 'სტატიის რედაქტირება' : 'ახალი სტატიის შექმნა'}
            </h4>
            <button
              type="button"
              onClick={() => setEditingForm(null)}
              className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#0B0719]">სათაური *</label>
              <input
                type="text"
                required
                value={editingForm.title}
                onChange={(e) => setEditingForm({ ...editingForm, title: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs font-semibold text-[#0B0719]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#0B0719]">URL Slug (არასავალდებულო)</label>
              <input
                type="text"
                value={editingForm.slug}
                onChange={(e) => setEditingForm({ ...editingForm, slug: e.target.value })}
                placeholder="მაგ: unarai-new-release"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs font-mono text-[#0B0719]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#0B0719]">კატეგორია</label>
              <input
                type="text"
                value={editingForm.category}
                onChange={(e) => setEditingForm({ ...editingForm, category: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs text-[#0B0719]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0B0719]">თარიღი</label>
                <input
                  type="text"
                  value={editingForm.date}
                  onChange={(e) => setEditingForm({ ...editingForm, date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] outline-none text-xs text-[#0B0719]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0B0719]">წაკითხვის დრო</label>
                <input
                  type="text"
                  value={editingForm.readTime}
                  onChange={(e) => setEditingForm({ ...editingForm, readTime: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] outline-none text-xs text-[#0B0719]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#0B0719]">ავტორი</label>
              <input
                type="text"
                value={editingForm.author}
                onChange={(e) => setEditingForm({ ...editingForm, author: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] outline-none text-xs text-[#0B0719]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#0B0719]">გარეკანის სურათი (URL ან Upload)</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editingForm.image}
                  onChange={(e) => setEditingForm({ ...editingForm, image: e.target.value })}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] outline-none text-xs text-[#0B0719]"
                />
                <label className="px-3.5 py-2.5 rounded-xl bg-[#0B0719] hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                  {uploadingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>ატვირთვა</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleCoverUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">მოკლე აღწერა (ბარათის ტექსტი) *</label>
            <textarea
              required
              rows={2}
              value={editingForm.desc}
              onChange={(e) => setEditingForm({ ...editingForm, desc: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs text-[#0B0719]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">სტატიის აბზაცები (ცარიელი ხაზით გამოყოფილი)</label>
            <textarea
              rows={5}
              value={editingForm.paragraphsText}
              onChange={(e) => setEditingForm({ ...editingForm, paragraphsText: e.target.value })}
              placeholder="პირველი აბზაცი...&#10;&#10;მეორე აბზაცი..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs text-[#0B0719]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#0B0719]">გამოკვეთილი ციტატა</label>
              <textarea
                rows={2}
                value={editingForm.quote}
                onChange={(e) => setEditingForm({ ...editingForm, quote: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] outline-none text-xs text-[#0B0719]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#0B0719]">მთავარი თეზისები (თითო ხაზზე თითო)</label>
              <textarea
                rows={2}
                value={editingForm.highlightsText}
                onChange={(e) => setEditingForm({ ...editingForm, highlightsText: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] outline-none text-xs text-[#0B0719]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingForm(null)}
              className="px-4 py-2 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-700 cursor-pointer"
            >
              გაუქმება
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2 rounded-full bg-[#6C2BFF] hover:bg-[#5B1DF0] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'ინახება...' : 'სტატიის შენახვა'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Articles List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {posts.map((post) => (
          <div
            key={post.id || post.slug}
            className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="h-40 bg-zinc-100 overflow-hidden">
                <img
                  src={resolveBackendUrl(post.image)}
                  alt={post.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span className="font-bold text-[#6C2BFF]">{post.category}</span>
                  <span>{post.date}</span>
                </div>
                <h4 className="font-bold text-sm text-[#0B0719] line-clamp-2 leading-snug">{post.title}</h4>
                <p className="text-xs text-zinc-500 line-clamp-2">{post.desc}</p>
              </div>
            </div>
            <div className="p-4 pt-2 border-t border-zinc-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => startEdit(post)}
                className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-[#0B0719] inline-flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>შეცვლა</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeletePost(post)}
                className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                title="წაშლა"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default AdminBlogTab;
