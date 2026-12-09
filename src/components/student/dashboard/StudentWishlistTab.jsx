import React from 'react';
import { Heart } from 'lucide-react';
import { resolveBackendUrl } from '../../../services/api';
import { toggleWishlistCourse } from '../../../utils/wishlist';

export function StudentWishlistTab({ wishlistCourses, searchTerm, currentUser, setActivePage }) {
  if (wishlistCourses.length === 0) {
    return (
      <div className="bg-white rounded-3xl p-12 text-center border border-[#E2E8F0] shadow-xs space-y-4">
        <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
          <Heart className="w-8 h-8" />
        </div>
        <h3 className="font-poppins font-bold text-xl text-totc-navy">შენახული კურსები ჯერ არ გაქვთ</h3>
        <p className="text-sm text-[#464555] max-w-md mx-auto">
          დააჭირეთ გულის იკონკას ნებისმიერ კურსზე კატალოგში, რომ მოგვიანებით მარტივად დაუბრუნდეთ.
        </p>
        <button
          type="button"
          onClick={() => setActivePage('courses')}
          className="px-6 py-3 rounded-full bg-[#4F46E5] hover:bg-[#3525CD] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          კურსების დათვალიერება
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in">
      {wishlistCourses
        .filter((wc) => !searchTerm || (wc.title || '').toLowerCase().includes(searchTerm.toLowerCase()))
        .map((wc) => (
          <div
            key={wc.id}
            className="bg-white rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div className="relative h-44 bg-[#EAEDFF]">
              <img
                src={resolveBackendUrl(wc.image)}
                alt={wc.title}
                onError={(e) => {
                  e.currentTarget.src = '/assets/course_placeholder.png';
                }}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => toggleWishlistCourse(wc, currentUser)}
                title="სურვილების სიიდან ამოშლა"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 shadow-sm flex items-center justify-center cursor-pointer"
              >
                <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
              </button>
            </div>
            <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
              <div>
                <span className="text-[11px] font-bold text-[#3525CD] bg-[#EEF2FF] px-2.5 py-0.5 rounded-full">
                  {wc.category || 'კურსი'}
                </span>
                <h3 className="font-poppins font-bold text-base text-[#131B2E] mt-2 line-clamp-2">
                  {wc.title}
                </h3>
                <p className="text-xs text-[#777587] mt-1">{wc.instructor}</p>
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#131B2E]">
                  {Number(wc.price || 0) === 0 ? 'უფასო' : `${wc.price} ₾`}
                </span>
                <button
                  type="button"
                  onClick={() => setActivePage('course-detail', wc)}
                  className="px-4 py-2 rounded-xl bg-[#3525CD] hover:bg-[#4F46E5] text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  კურსის ნახვა →
                </button>
              </div>
            </div>
          </div>
        ))}
    </div>
  );
}

export default StudentWishlistTab;
