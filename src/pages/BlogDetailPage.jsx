import React, { useState, useEffect } from 'react';
import { Calendar, Clock, ArrowLeft, Share2, Bookmark, ThumbsUp, Check, Lock, Copy, ExternalLink } from 'lucide-react';
import { BLOG_POSTS } from '../data/blogPosts';
import { api, resolveBackendUrl } from '../services/api';
import { useSettings } from '../context/SettingsContext';

function copyTextFallback(text) {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function BlogDetailPage({ setActivePage, post, currentUser }) {
  const { settings } = useSettings();
  const dynamicList = Array.isArray(settings?.blogPosts) && settings.blogPosts.length > 0
    ? settings.blogPosts
    : BLOG_POSTS;
  const article = (post && dynamicList.find((p) => p.slug === post.slug || p.id === post.id)) || post || dynamicList[0];
  const resolvedUser = currentUser || api.auth.getCurrentUser();
  const isAuthenticated = Boolean(resolvedUser && api.auth.getToken());

  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [loadingLikes, setLoadingLikes] = useState(true);
  const [togglingLike, setTogglingLike] = useState(false);
  const [likeAuthNotice, setLikeAuthNotice] = useState('');

  const [bookmarked, setBookmarked] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/blog/${article.slug}`
      : '';

  // Load real likes from database
  useEffect(() => {
    let mounted = true;
    setLoadingLikes(true);
    setLikeAuthNotice('');
    api.blog
      .getPostLikes(article.slug)
      .then((res) => {
        if (!mounted) return;
        setLikesCount(Number(res?.likesCount ?? 0));
        setLiked(Boolean(res?.liked));
      })
      .catch(() => {
        if (!mounted) return;
        setLikesCount(0);
        setLiked(false);
      })
      .finally(() => {
        if (mounted) setLoadingLikes(false);
      });
    return () => {
      mounted = false;
    };
  }, [article.slug, resolvedUser?.id]);

  // Load per-user saved blog bookmarks
  useEffect(() => {
    if (!isAuthenticated || !resolvedUser?.id) {
      setBookmarked(false);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`totc_blog_bookmarks_${resolvedUser.id}`);
      const list = raw ? JSON.parse(raw) : [];
      setBookmarked(Array.isArray(list) && list.includes(article.slug));
    } catch {
      setBookmarked(false);
    }
  }, [article.slug, isAuthenticated, resolvedUser?.id]);

  const handleToggleLike = async () => {
    if (!isAuthenticated) {
      setLikeAuthNotice('სტატიის მოსაწონებლად საჭიროა ავტორიზაცია.');
      return;
    }
    if (togglingLike) return;
    setTogglingLike(true);
    setLikeAuthNotice('');
    try {
      const res = await api.blog.toggleLike(article.slug);
      setLiked(Boolean(res?.liked));
      setLikesCount(Number(res?.likesCount ?? 0));
    } catch (err) {
      setLikeAuthNotice(err?.message || 'მოწონების შენახვა ვერ მოხერხდა.');
    } finally {
      setTogglingLike(false);
    }
  };

  const handleToggleBookmark = () => {
    if (!isAuthenticated || !resolvedUser?.id) {
      setLikeAuthNotice('სტატიის შესანახად გაიარეთ ავტორიზაცია.');
      return;
    }
    try {
      const key = `totc_blog_bookmarks_${resolvedUser.id}`;
      const raw = window.localStorage.getItem(key);
      const list = Array.isArray(raw ? JSON.parse(raw) : []) ? JSON.parse(raw || '[]') : [];
      const next = list.includes(article.slug)
        ? list.filter((s) => s !== article.slug)
        : [...list, article.slug];
      window.localStorage.setItem(key, JSON.stringify(next));
      setBookmarked(next.includes(article.slug));
    } catch {
      setBookmarked((v) => !v);
    }
  };

  const handleCopyShareLink = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      copied = copyTextFallback(shareUrl);
    }
    if (copied) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleNativeOrCopyShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: article.title,
          text: article.desc,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    await handleCopyShareLink();
    setShowShareMenu((v) => !v);
  };

  return (
    <div className="pt-32 pb-24 bg-[#FAFAFB]">
      <div className="max-w-[960px] mx-auto px-6 md:px-12">

        {/* Back Button */}
        <button
          type="button"
          onClick={() => {
            setActivePage('blog');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 text-totc-teal hover:text-totc-navy transition-colors font-medium text-sm mb-8 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>ყველა სტატიაზე დაბრუნება</span>
        </button>

        {/* Article Header */}
        <div className="space-y-4 mb-8">
          <span className="px-3.5 py-1 rounded-full bg-totc-teal-light text-totc-teal font-semibold text-xs uppercase tracking-wider">
            {article.category}
          </span>

          <h1 className="font-poppins font-bold text-3xl sm:text-4xl md:text-5xl text-totc-navy leading-tight">
            {article.title}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-b border-[#E2E8F0] pb-6 text-sm text-totc-gray">
            <div className="flex items-center gap-3">
              <img
                src={article.authorAvatar}
                alt={article.author}
                className="w-10 h-10 rounded-full object-cover border border-totc-teal"
              />
              <div>
                <span className="font-semibold text-totc-navy block">{article.author}</span>
                <span className="text-xs text-totc-gray">{article.authorRole}</span>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" /> {article.date}</span>
              <span>•</span>
              <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {article.readTime}</span>
            </div>
          </div>
        </div>

        {/* Hero Photo */}
        <div className="rounded-[28px] overflow-hidden shadow-2xl mb-12 bg-slate-100">
          <img
            src={resolveBackendUrl(article.image)}
            alt={article.title}
            className="w-full h-[360px] sm:h-[480px] object-cover"
          />
        </div>

        {/* Article Body */}
        <div className="prose prose-lg max-w-none text-totc-gray space-y-6 leading-relaxed font-nunito text-base sm:text-lg">
          <p className="font-semibold text-totc-navy text-xl leading-relaxed">
            {article.desc}
          </p>

          {(article.paragraphs || []).map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}

          {article.quote && (
            <div className="my-8 p-8 rounded-2xl bg-totc-teal-light border-l-4 border-totc-teal text-totc-navy font-poppins font-medium text-lg sm:text-xl italic">
              {article.quote}
            </div>
          )}

          {article.highlights && article.highlights.length > 0 && (
            <>
              <h2 className="font-poppins font-bold text-2xl sm:text-3xl text-totc-navy pt-4">
                მთავარი აქცენტები
              </h2>
              <ul className="list-disc pl-6 space-y-2">
                {article.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* Share & Real Likes Footer */}
        <div className="mt-12 pt-8 border-t border-[#E2E8F0] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={togglingLike}
                className={`flex items-center gap-2 px-4 py-2 rounded-full transition-all text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                  !isAuthenticated
                    ? 'bg-slate-100 text-slate-600 hover:bg-[#F4F4F6] hover:text-[#6D28D9] border border-[#E2E8F0]'
                    : liked
                    ? 'bg-[#6C2BFF] text-white shadow-sm'
                    : 'bg-[#F4F4F6] text-[#3F3F46] hover:bg-[#E4E4E7] border border-[#E4E4E7]'
                }`}
                title={isAuthenticated ? (liked ? 'მოწონების გაუქმება' : 'სტატიის მოწონება') : 'მოსაწონებლად გაიარეთ ავტორიზაცია'}
              >
                {!isAuthenticated ? (
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                ) : (
                  <ThumbsUp className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                )}
                <span>{loadingLikes ? '...' : `${likesCount} მოწონება`}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`p-2.5 rounded-full transition-colors cursor-pointer ${
                  bookmarked ? 'bg-[#F4F4F6] text-[#7C3AED]' : 'hover:bg-gray-100 text-gray-500'
                }`}
                title={isAuthenticated ? 'სტატიის შენახვა' : 'შესანახად გაიარეთ ავტორიზაცია'}
              >
                <Bookmark className={`w-5 h-5 ${bookmarked ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  copiedLink
                    ? 'bg-[#ECFDF5] border-[#10B981]/40 text-[#006C49]'
                    : 'bg-white hover:bg-[#F4F4F6] border-[#E2E8F0] text-totc-navy'
                }`}
                title="სტატიის ბმულის კოპირება"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#006C49]" /> : <Copy className="w-3.5 h-3.5 text-totc-teal" />}
                <span>{copiedLink ? 'ბმული დაკოპირდა!' : 'ბმულის კოპირება'}</span>
              </button>

              <button
                type="button"
                onClick={handleNativeOrCopyShare}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] text-xs font-bold transition-colors cursor-pointer"
                title="სტატიის გაზიარება"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>გაზიარება</span>
              </button>

              {showShareMenu && (
                <div className="absolute right-0 bottom-12 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-2 min-w-[200px] z-20 space-y-1 animate-in fade-in zoom-in-95">
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowShareMenu(false)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-totc-navy hover:bg-[#F4F4F6]"
                  >
                    <span>Facebook-ზე გაზიარება</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowShareMenu(false)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-totc-navy hover:bg-[#F4F4F6]"
                  >
                    <span>LinkedIn-ზე გაზიარება</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(article.title)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowShareMenu(false)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-totc-navy hover:bg-[#F4F4F6]"
                  >
                    <span>Telegram-ზე გაზიარება</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                </div>
              )}
            </div>
          </div>

          {likeAuthNotice && (
            <div className="px-4 py-2.5 rounded-xl bg-[#F4F4F6] border border-[#7C3AED]/20 text-xs font-semibold text-[#0B0719] flex flex-wrap items-center justify-between gap-2 animate-in fade-in">
              <span>{likeAuthNotice}</span>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('auth');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3 py-1 rounded-full bg-[#6D28D9] text-white text-[11px] font-bold hover:bg-[#7C3AED] transition-colors cursor-pointer"
                >
                  შესვლა / რეგისტრაცია →
                </button>
              )}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
