import React from 'react';
import {
  UploadCloud, Loader2, Video, Trash2,
  Paperclip, FileText, CheckCircle2, ExternalLink, Sparkles, RefreshCw
} from 'lucide-react';
import { resolveAuthorizedMediaUrl } from '../../services/api';

export function LessonMediaUploader({
  sIdx,
  lIdx,
  lesson,
  handleLessonChange,
  uploadingKey,
  uploadProgress,
  uploadNotice,
  setUploadNotice,
  uploadingProgressMap,
  analyzingAiMap = {},
  uploadNotices,
  setUploadNotices,
  handleVideoUpload,
  handleRetryAiAnalysis,
  uploadingResourceKey,
  handleResourceUpload,
  handleRemoveResource,
  videoHasError = false,
}) {
  const itemKey = `${sIdx}-${lIdx}`;
  const isQuizOnly = lesson.lessonType === 'Quiz';

  const isVideoUploading =
    (uploadingProgressMap && uploadingProgressMap[itemKey] !== undefined) || uploadingKey === itemKey;
  const isAiAnalyzing = Boolean(analyzingAiMap && analyzingAiMap[itemKey]);
  const hasTranscriptReady = Boolean(lesson?.aiTranscript && lesson.aiTranscript.trim().length > 0);
  const currentUploadProgress =
    uploadingProgressMap && uploadingProgressMap[itemKey] !== undefined
      ? uploadingProgressMap[itemKey]
      : uploadProgress || 0;

  const currentNotice =
    (uploadNotices && uploadNotices[itemKey]) ||
    (uploadNotice?.key === itemKey ? uploadNotice : null);

  const handleDismissNotice = () => {
    if (setUploadNotices) {
      setUploadNotices((prev) => {
        const copy = { ...prev };
        delete copy[itemKey];
        return copy;
      });
    }
    if (setUploadNotice) {
      setUploadNotice(null);
    }
  };

  const isResourceUploading = uploadingResourceKey === itemKey;

  return (
    <div className="space-y-3">
      {/* Side-by-side clean 2-card media row for Video lessons; clean attachments-only card for Quiz exams */}
      <div className={`grid grid-cols-1 ${isQuizOnly ? '' : 'md:grid-cols-2'} gap-3`}>
        {!isQuizOnly && (
          <div
            className={`p-3.5 rounded-xl bg-[#FAF8FF] border flex flex-col justify-between gap-3 ${
              videoHasError ? 'border-rose-400 ring-2 ring-rose-200' : 'border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#131B2E]">
                <Video className="w-4 h-4 text-[#4F46E5]" />
                <span>ლექციის ვიდეო <span className="text-red-500">*</span></span>
              </div>
              {lesson.videoUrl && !isVideoUploading && (
                <div className="flex items-center gap-1.5">
                  {isAiAnalyzing ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-[#3525CD] text-[10px] font-bold">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>AI ამუშავებს...</span>
                    </span>
                  ) : hasTranscriptReady ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[#006C49] text-[10px] font-bold">
                      <Sparkles className="w-3 h-3" />
                      <span>AI მზადაა</span>
                    </span>
                  ) : handleRetryAiAnalysis ? (
                    <button
                      type="button"
                      onClick={() => handleRetryAiAnalysis(sIdx, lIdx)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-[#3525CD] text-[10px] font-bold transition-colors cursor-pointer"
                      title="ვიდეოდან ტექსტის ამოღება და AI ანალიზის გაშვება"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>AI ანალიზი</span>
                    </button>
                  ) : null}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[#006C49] text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{lesson.durationMinutes ? `${lesson.durationMinutes} წთ` : 'ატვირთულია'}</span>
                  </span>
                </div>
              )}
            </div>

            {isVideoUploading ? (
              <div className="space-y-2 py-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#3525CD]">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    იტვირთება...
                  </span>
                  <span className="font-mono">{currentUploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-[#E2E7FF] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#4F46E5] transition-all duration-200 rounded-full"
                    style={{ width: `${currentUploadProgress}%` }}
                  />
                </div>
              </div>
            ) : !lesson.videoUrl ? (
              <label
                htmlFor={`lesson-video-input-${sIdx}-${lIdx}`}
                className={`cursor-pointer flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-dashed transition-colors ${
                  videoHasError
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-[#C7C4D8] hover:border-[#4F46E5] hover:bg-[#F2F3FF]/60'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#131B2E]">აირჩიეთ ვიდეო ფაილი</p>
                  <p className="text-[10px] text-[#777587] truncate">MP4, MOV, WebM • მაქს. 2GB</p>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-[#4F46E5] text-white text-[11px] font-bold shrink-0">
                  ატვირთვა
                </span>
                <input
                  id={`lesson-video-input-${sIdx}-${lIdx}`}
                  type="file"
                  accept="video/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleVideoUpload(sIdx, lIdx, file, lesson.title);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E2E8F0]">
                <span className="text-[11px] font-mono text-[#464555] truncate flex-1">
                  {lesson.videoUrl.split('/').pop()}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={resolveAuthorizedMediaUrl(lesson.videoUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-[#4F46E5] hover:bg-[#F2F3FF] transition-colors"
                    title="ვიდეოს ნახვა"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <label
                    htmlFor={`lesson-video-replace-${sIdx}-${lIdx}`}
                    className="cursor-pointer px-2.5 py-1 rounded-lg bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#3525CD] text-[11px] font-bold transition-colors"
                  >
                    შეცვლა
                    <input
                      id={`lesson-video-replace-${sIdx}-${lIdx}`}
                      type="file"
                      accept="video/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleVideoUpload(sIdx, lIdx, file, lesson.title);
                        }
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      handleLessonChange(sIdx, lIdx, 'videoUrl', '');
                      handleLessonChange(sIdx, lIdx, 'aiTranscript', '');
                      handleLessonChange(sIdx, lIdx, 'aiTranscriptFile', '');
                    }}
                    className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                    title="ვიდეოს წაშლა"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Downloadable Resources Card */}
        <div className="p-3.5 rounded-xl bg-[#FAF8FF] border border-[#E2E8F0] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#131B2E]">
              <Paperclip className="w-4 h-4 text-[#4F46E5]" />
              <span>დამატებითი მასალები ({lesson.resources?.length || 0})</span>
            </div>

            <label
              htmlFor={`lesson-resource-input-${sIdx}-${lIdx}`}
              className={`cursor-pointer px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 border ${
                isResourceUploading
                  ? 'bg-amber-50 text-amber-700 border-amber-300 pointer-events-none'
                  : 'bg-white hover:bg-[#F2F3FF] text-[#3525CD] border-[#E2E8F0]'
              }`}
            >
              {isResourceUploading ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>იტვირთება...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="w-3 h-3" />
                  <span>+ ფაილი</span>
                </>
              )}
              <input
                id={`lesson-resource-input-${sIdx}-${lIdx}`}
                type="file"
                disabled={isResourceUploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleResourceUpload(sIdx, lIdx, file);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          {lesson.resources && lesson.resources.length > 0 ? (
            <div className="space-y-1.5 max-h-24 overflow-y-auto">
              {lesson.resources.map((res, rIdx) => (
                <div
                  key={res.id || rIdx}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                    <span className="font-semibold text-[#131B2E] truncate">{res.name}</span>
                    <span className="text-[10px] text-[#777587] font-mono shrink-0">
                      {res.size || res.fileSize}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveResource(sIdx, lIdx, rIdx)}
                    className="text-gray-400 hover:text-red-500 p-1 rounded transition-colors shrink-0 cursor-pointer"
                    title="ფაილის წაშლა"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[#777587] py-1">PDF, ZIP ან კოდის ფაილები (არასავალდებულო)</p>
          )}
        </div>
      </div>

      {/* Status Notice / AI Transcript */}
      {!isQuizOnly && currentNotice && (
        <div
          className={`px-3 py-2 rounded-xl text-[11px] font-semibold flex items-center justify-between gap-2 ${
            currentNotice.status === 'analyzing'
              ? 'bg-indigo-50 border border-indigo-200 text-indigo-900'
              : currentNotice.status === 'warning'
              ? 'bg-amber-50 border border-amber-200 text-amber-900'
              : currentNotice.isSuccess
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {currentNotice.status === 'analyzing' && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4F46E5] shrink-0" />
            )}
            <span>{currentNotice.message}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {currentNotice.status === 'warning' && handleRetryAiAnalysis && lesson?.videoUrl && !isAiAnalyzing && (
              <button
                type="button"
                onClick={() => handleRetryAiAnalysis(sIdx, lIdx)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-[10px] font-bold hover:bg-amber-100 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>თავიდან</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDismissNotice}
              className="text-gray-400 hover:text-gray-600 text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {!isQuizOnly && lesson.aiTranscript && (
        <details className="p-2.5 rounded-xl bg-[#EEF2FF]/60 border border-[#C7C4D8]/60 text-[11px]">
          <summary className="font-bold text-[#3525CD] cursor-pointer select-none flex items-center justify-between">
            <span>📄 ვიდეოს ტრანსკრიპტი მზადაა AI-სთვის</span>
            {lesson.aiTranscriptFile && (
              <span className="font-mono text-[10px] text-[#4F46E5]">{lesson.aiTranscriptFile}</span>
            )}
          </summary>
          <p className="mt-2 p-2.5 rounded-lg bg-white border border-[#E2E8F0] text-totc-navy whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed">
            {lesson.aiTranscript}
          </p>
        </details>
      )}
    </div>
  );
}
export default LessonMediaUploader;
