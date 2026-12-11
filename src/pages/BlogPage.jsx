import React, { useState, useEffect } from 'react';
import { Calendar, Clock, ArrowRight, ThumbsUp } from 'lucide-react';
import { BLOG_POSTS } from '../data/blogPosts';
import { api, resolveBackendUrl } from '../services/api';
import { useSettings } from '../context/SettingsContext';

export default function BlogPage({ setActivePage }) {
  const { settings } = useSettings();
  const posts = Array.isArray(settings?.blogPosts) && settings.blogPosts.length > 0
    ? settings.blogPosts
    : BLOG_POSTS;
  const [likeCounts, setLikeCounts] = useState({});

  useEffect(() => {
    let mounted = true;
    api.blog
      .getLikesSummary()
      .then((res) => {
        if (mounted && res?.counts) {
          setLikeCounts(res.counts);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handlePostClick = (post) => {
    setActivePage('blog-detail', post);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="pt-32 pb-24 bg-[#FAFAFB]">
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        
        {/* Banner */}
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
          <span className="px-4 py-1.5 rounded-full bg-totc-teal-light text-totc-teal font-semibold text-xs tracking-wider uppercase">
            UnarAi ბლოგი და რესურსები
          </span>
          <h1 className="font-poppins font-bold text-3xl sm:text-5xl text-totc-navy leading-tight">
            უახლესი ამბები თანამედროვე განათლებაზე
          </h1>
          <p className="text-totc-gray text-base sm:text-lg">
            გაეცანით ტენდენციებს, პლატფორმის განახლებებს, პედაგოგიურ კვლევებსა და პრაქტიკულ რჩევებს.
          </p>
        </div>

        {/* Featured Top Post */}
        <div
          onClick={() => handlePostClick(posts[0])}
          className="bg-white rounded-[28px] overflow-hidden border border-[#E2E8F0] shadow-xl hover:shadow-2xl transition-all duration-300 group cursor-pointer mb-16 grid grid-cols-1 lg:grid-cols-12 items-center"
        >
          <div className="lg:col-span-7 h-[340px] sm:h-[440px] overflow-hidden">
            <img
              src={resolveBackendUrl(posts[0].image)}
              alt={posts[0].title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            />
          </div>
          <div className="lg:col-span-5 p-8 sm:p-12 space-y-4">
            <span className="px-3.5 py-1 rounded-full bg-totc-teal text-white font-medium text-xs uppercase tracking-wider">
              {posts[0].category}
            </span>
            <h2 className="font-poppins font-bold text-2xl sm:text-3xl text-totc-navy group-hover:text-totc-teal transition-colors leading-snug">
              {posts[0].title}
            </h2>
            <p className="text-totc-gray text-base leading-relaxed">
              {posts[0].desc}
            </p>
            <div className="flex items-center gap-4 text-xs text-totc-gray pt-2">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> {posts[0].date}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> {posts[0].readTime}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-totc-gray font-medium">
                <ThumbsUp className="w-3.5 h-3.5" /> {likeCounts[posts[0].slug] || 0}
              </span>
            </div>
            <div className="pt-2">
              <span className="inline-flex items-center gap-1.5 text-totc-teal font-semibold text-sm group-hover:translate-x-1 transition-transform">
                სრული სტატიის წაკითხვა <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </div>
        </div>

        {/* Blog Posts Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {posts.slice(1).map((p) => (
            <div
              key={p.id}
              onClick={() => handlePostClick(p)}
              className="bg-white rounded-[24px] overflow-hidden border border-[#E2E8F0] shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1.5 cursor-pointer flex flex-col justify-between group"
            >
              <div>
                <div className="h-56 overflow-hidden bg-gray-100">
                  <img
                    src={resolveBackendUrl(p.image)}
                    alt={p.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="p-6 space-y-3">
                  <span className="text-xs font-semibold text-totc-teal uppercase tracking-wider">
                    {p.category}
                  </span>
                  <h3 className="font-poppins font-semibold text-xl text-totc-navy group-hover:text-totc-teal transition-colors leading-snug line-clamp-2">
                    {p.title}
                  </h3>
                  <p className="text-totc-gray text-sm line-clamp-2 leading-relaxed">
                    {p.desc}
                  </p>
                </div>
              </div>

              <div className="p-6 pt-0 border-t border-[#E2E8F0] mt-4 flex items-center justify-between text-xs text-totc-gray">
                <div className="flex items-center gap-3 pt-4">
                  <span>{p.date}</span>
                  <span className="inline-flex items-center gap-1 text-totc-gray font-medium">
                    <ThumbsUp className="w-3 h-3" /> {likeCounts[p.slug] || 0}
                  </span>
                </div>
                <span className="font-semibold text-totc-teal flex items-center gap-1 pt-4">
                  ვრცლად <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
