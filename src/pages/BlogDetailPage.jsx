import React, { useState } from 'react';
import { Calendar, Clock, ArrowLeft, Share2, Bookmark, ThumbsUp, Check } from 'lucide-react';
import { BLOG_POSTS } from '../data/blogPosts';

export default function BlogDetailPage({ setActivePage, post }) {
  const article = post || BLOG_POSTS[0];
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="pt-32 pb-24 bg-[#FAF8FF]">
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
            src={article.image}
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

        {/* Share & Clap Footer */}
        <div className="mt-12 pt-8 border-t border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLiked((v) => !v)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full transition-colors text-sm font-semibold cursor-pointer ${
                liked
                  ? 'bg-[#4F46E5] text-white'
                  : 'bg-totc-teal/10 text-totc-teal hover:bg-totc-teal/20'
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
              <span>{(article.likes || 120) + (liked ? 1 : 0)} მოწონება</span>
            </button>
            <button
              type="button"
              onClick={() => setBookmarked((v) => !v)}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                bookmarked ? 'bg-[#EEF2FF] text-[#4F46E5]' : 'hover:bg-gray-100 text-gray-500'
              }`}
              title="შენახვა"
            >
              <Bookmark className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-totc-gray font-medium">
              {copiedLink ? 'ბმული დაკოპირდა!' : 'გაზიარება:'}
            </span>
            <button
              type="button"
              onClick={handleShare}
              className="p-2 rounded-full hover:bg-gray-100 text-totc-teal transition-colors cursor-pointer"
              title="ბმულის კოპირება"
            >
              {copiedLink ? <Check className="w-5 h-5 text-[#006C49]" /> : <Share2 className="w-5 h-5" />}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
