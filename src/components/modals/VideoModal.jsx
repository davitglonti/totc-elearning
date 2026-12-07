import React, { useEffect } from 'react';
import { X, Play, Video, Sparkles } from 'lucide-react';
import BunnyPlayer from '../BunnyPlayer';

export function VideoModal({ 
  isOpen, 
  onClose, 
  videoUrl, 
  title, 
  courseTitle, 
  poster,
  currentUser 
}) {
  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-5xl bg-slate-950 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-white/10 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-5 py-3.5 bg-slate-900 border-b border-white/10 flex items-center justify-between text-white z-20">
          <div className="flex items-center gap-2.5 min-w-0 pr-4">
            <span className="w-8 h-8 rounded-xl bg-teal-500/20 text-totc-teal flex items-center justify-center shrink-0">
              <Video className="w-4 h-4 text-totc-teal" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                {title || 'კურსის გაცნობითი ვიდეო ლექცია'}
              </h3>
              {courseTitle && (
                <p className="text-[11px] text-gray-400 truncate">
                  {courseTitle}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0"
            title="დახურვა (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Player Container */}
        <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden">
          {videoUrl ? (
            <BunnyPlayer
              src={videoUrl}
              poster={poster || '/assets/classroom_feature.png'}
              title={title || 'კურსის გაცნობითი ვიდეო'}
              moduleTitle={courseTitle || 'TOTC E-Learning'}
              autoPlay={true}
              currentUser={currentUser}
              hasAiAccess={Boolean(currentUser?.hasAiAccess || (currentUser?.role || '').toLowerCase() === 'admin')}
            />
          ) : (
            <div className="flex flex-col items-center justify-center p-8 text-center text-white/80 space-y-3">
              <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center">
                <Play className="w-7 h-7 text-totc-teal fill-totc-teal ml-1" />
              </div>
              <p className="font-semibold text-base">
                ამ კურსზე საცდელი ვიდეო ჯერ არ არის ატვირთული
              </p>
              <p className="text-xs text-gray-400 max-w-sm">
                ინსტრუქტორი უახლოეს პერიოდში განათავსებს შესავალ ვიდეო ლექციას.
              </p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export default VideoModal;
