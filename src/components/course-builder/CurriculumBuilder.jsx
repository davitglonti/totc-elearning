import React, { useState, useEffect } from 'react';
import {
  Layers, Plus, Trash2, HelpCircle, Save, Sparkles,
  ChevronDown, ChevronUp, ArrowUp, ArrowDown, Video, CheckCircle2, Eye
} from 'lucide-react';
import { LessonMediaUploader } from './LessonMediaUploader';
import { QuizBuilderModal } from './QuizBuilderModal';

export function CurriculumBuilder({
  sections,
  setSections,
  handleAddSection,
  handleRemoveSection,
  handleMoveSection,
  handleSectionTitleChange,
  handleAddLesson,
  handleAddFinalExam,
  handleRemoveLesson,
  handleMoveLesson,
  handleLessonChange,
  handleBackToDetails,
  // LessonMediaUploader props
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
  // QuizBuilderModal props
  expandedQuizKey,
  setExpandedQuizKey,
  handleToggleQuiz,
  handleAddQuizQuestion,
  handleRemoveQuizQuestion,
  handleQuizQuestionChange,
  handleAddQuizOption,
  handleRemoveQuizOption,
  handleQuizOptionChange,
  handleSetCorrectOption,
  // Submit actions
  handleSubmitCourse,
  submitting,
  loadingCourse,
  isEditing,
  currentUser,
  searchQuery = '',
  validationErrors = {},
  validationFocusTarget = null,
}) {
  const [expandedLessons, setExpandedLessons] = useState({ '0-0': true });
  const [collapsedSections, setCollapsedSections] = useState({});

  useEffect(() => {
    if (!validationFocusTarget) return;
    const { sIdx, lIdx } = validationFocusTarget;
    if (sIdx !== undefined) {
      setCollapsedSections((prev) => ({ ...prev, [sIdx]: false }));
      if (lIdx !== undefined) {
        setExpandedLessons((prev) => ({ ...prev, [`${sIdx}-${lIdx}`]: true }));
      }
    }
  }, [validationFocusTarget]);

  const toggleLesson = (key) => {
    setExpandedLessons((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const toggleSection = (sIdx) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [sIdx]: !prev[sIdx],
    }));
  };

  const expandAll = () => {
    const next = {};
    sections.forEach((sec, sIdx) => {
      sec.lessons.forEach((_, lIdx) => {
        next[`${sIdx}-${lIdx}`] = true;
      });
    });
    setCollapsedSections({});
    setExpandedLessons(next);
  };

  const collapseAll = () => {
    setExpandedLessons({});
  };

  const onAddLessonAndExpand = (sIdx) => {
    const nextIdx = sections[sIdx]?.lessons?.length || 0;
    handleAddLesson(sIdx);
    setCollapsedSections((prev) => ({ ...prev, [sIdx]: false }));
    setExpandedLessons((prev) => ({ ...prev, [`${sIdx}-${nextIdx}`]: true }));
  };

  const onAddFinalExamAndExpand = (sIdx) => {
    const nextIdx = sections[sIdx]?.lessons?.length || 0;
    handleAddFinalExam(sIdx);
    setCollapsedSections((prev) => ({ ...prev, [sIdx]: false }));
    setExpandedLessons((prev) => ({ ...prev, [`${sIdx}-${nextIdx}`]: true }));
    if (setExpandedQuizKey) {
      setExpandedQuizKey(`${sIdx}-${nextIdx}`);
    }
  };

  const query = (searchQuery || '').trim().toLowerCase();

  return (
    <div className="bg-white p-5 sm:p-7 rounded-2xl border border-[#E2E8F0] shadow-xs space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h3 className="font-poppins font-bold text-lg sm:text-xl text-totc-navy flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#7C3AED]" />
            <span>სასწავლო გეგმა და ვიდეო ლექციები</span>
          </h3>
          <p className="text-xs text-totc-gray mt-0.5">
            დააკლიკეთ ლექციას ვიდეოს, მასალებისა და ტესტის რედაქტირებისთვის.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="px-3 py-1.5 rounded-lg bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#464555] text-[11px] font-bold transition-colors cursor-pointer"
          >
            ყველას გაშლა
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="px-3 py-1.5 rounded-lg bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#464555] text-[11px] font-bold transition-colors cursor-pointer"
          >
            ჩაკეცვა
          </button>
          <button
            type="button"
            onClick={() => {
              const nextSecIdx = sections.length;
              handleAddSection();
              setExpandedLessons((prev) => ({ ...prev, [`${nextSecIdx}-0`]: true }));
            }}
            className="px-4 py-2 rounded-full bg-[#F4F4F6] hover:bg-[#E4E4E9] text-[#6D28D9] font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>მოდულის დამატება</span>
          </button>
        </div>
      </div>

      {/* Sections List */}
      <div className="space-y-5">
        {sections.map((section, sIdx) => {
          const isSecCollapsed = Boolean(collapsedSections[sIdx]) && !query;
          const secMinutes = (section.lessons || []).reduce(
            (sum, l) => sum + (parseInt(l.durationMinutes, 10) || 0),
            0
          );

          const matchingLessons = section.lessons.filter(
            (l) => !query || (l.title || '').toLowerCase().includes(query) || (section.title || '').toLowerCase().includes(query)
          );
          if (query && matchingLessons.length === 0) return null;

          return (
            <div
              key={section.id || sIdx}
              className="p-4 sm:p-5 rounded-2xl bg-[#F4F4F6]/70 border border-[#E2E8F0] space-y-4"
            >
              {/* Module Header */}
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleSection(sIdx)}
                    className="w-7 h-7 rounded-lg bg-white border border-[#E2E8F0] text-[#464555] hover:text-[#6D28D9] flex items-center justify-center shrink-0 cursor-pointer"
                    title={isSecCollapsed ? 'მოდულის გაშლა' : 'მოდულის ჩაკეცვა'}
                  >
                    {isSecCollapsed ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                  <span className="w-7 h-7 rounded-lg bg-[#7C3AED] text-white font-black text-xs flex items-center justify-center shrink-0">
                    {sIdx + 1}
                  </span>
                  <input
                    type="text"
                    value={section.title}
                    onChange={(e) => handleSectionTitleChange(sIdx, e.target.value)}
                    placeholder={`მოდული ${sIdx + 1}-ის სათაური *`}
                    required
                    className={`flex-1 min-w-0 px-3 py-2 bg-white rounded-xl border focus:border-[#7C3AED] outline-none text-sm font-bold text-totc-navy transition-all ${
                      validationErrors[`section-${sIdx}-title`]
                        ? 'border-rose-400 bg-rose-50/40 ring-2 ring-rose-200'
                        : 'border-[#E2E8F0]'
                    }`}
                  />
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <span className="hidden sm:inline text-[11px] font-semibold text-[#464555] bg-white px-2.5 py-1 rounded-lg border border-[#E2E8F0]">
                    {section.lessons?.length || 0} ლექცია • {secMinutes} წთ
                  </span>
                  {handleMoveSection && (
                    <>
                      <button
                        type="button"
                        disabled={sIdx === 0}
                        onClick={() => handleMoveSection(sIdx, -1)}
                        className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#464555] hover:text-[#6D28D9] disabled:opacity-35 cursor-pointer"
                        title="ზემოთ აწევა"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={sIdx === sections.length - 1}
                        onClick={() => handleMoveSection(sIdx, 1)}
                        className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#464555] hover:text-[#6D28D9] disabled:opacity-35 cursor-pointer"
                        title="ქვემოთ ჩამოწევა"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveSection(sIdx)}
                    className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                    title="მოდულის წაშლა"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Lessons List inside Module */}
              {!isSecCollapsed && (
                <div className="space-y-2.5 sm:pl-3 sm:border-l-2 sm:border-indigo-200/70">
                  {section.lessons.map((lesson, lIdx) => {
                    if (
                      query &&
                      !(lesson.title || '').toLowerCase().includes(query) &&
                      !(section.title || '').toLowerCase().includes(query)
                    ) {
                      return null;
                    }

                    const lessonKey = `${sIdx}-${lIdx}`;
                    const isOpen = Boolean(expandedLessons[lessonKey] || uploadingProgressMap?.[lessonKey] !== undefined);
                    const hasVideo = Boolean(lesson.videoUrl && lesson.videoUrl.trim());
                    const isQuizOnly = lesson.lessonType === 'Quiz';
                    const quizCount = lesson.quiz?.questions?.length || 0;

                    return (
                      <div
                        key={lesson.id || lIdx}
                        className="bg-white rounded-xl border border-[#E2E8F0] shadow-2xs overflow-hidden"
                      >
                        {/* Compact 1-Line Lesson Accordion Header */}
                        <div className="p-3 sm:px-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 hover:bg-[#FAFAFB] transition-colors">
                          <button
                            type="button"
                            onClick={() => toggleLesson(lessonKey)}
                            className="flex-1 flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                          >
                            <span className="px-2 py-0.5 rounded-md bg-[#F4F4F6] text-[#6D28D9] text-[11px] font-bold shrink-0">
                              {sIdx + 1}.{lIdx + 1}
                            </span>
                            {isQuizOnly ? (
                              <HelpCircle className="w-4 h-4 text-purple-600 shrink-0" />
                            ) : (
                              <Video
                                className={`w-4 h-4 shrink-0 ${
                                  hasVideo ? 'text-[#006C49]' : 'text-amber-500'
                                }`}
                              />
                            )}
                            <span
                              className={`text-xs sm:text-sm font-bold truncate ${
                                lesson.title ? 'text-[#0B0719]' : 'text-[#777587] font-semibold'
                              }`}
                            >
                              {lesson.title || (isQuizOnly ? 'უსათაურო გამოცდა *' : 'უსათაურო ლექცია *')}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
                            {/* Quick Status Badges */}
                            {!isQuizOnly && (
                              <span
                                className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  hasVideo
                                    ? 'bg-emerald-50 text-[#006C49]'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {hasVideo ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>ვიდეო</span>
                                  </>
                                ) : (
                                  <span>ვიდეოს გარეშე</span>
                                )}
                              </span>
                            )}
                            {quizCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 text-[10px] font-bold">
                                ტესტი ({quizCount})
                              </span>
                            )}
                            {lesson.isFreePreview && !isQuizOnly && (
                              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F4F4F6] text-[#6D28D9] text-[10px] font-bold">
                                <Eye className="w-3 h-3" />
                                <span>უფასო</span>
                              </span>
                            )}
                            {!isQuizOnly && hasVideo && Number(lesson.durationMinutes) > 0 && (
                              <span className="text-[11px] font-semibold text-[#777587] px-1">
                                {lesson.durationMinutes} წთ
                              </span>
                            )}

                            {/* Reorder / Delete / Expand Controls */}
                            {handleMoveLesson && (
                              <>
                                <button
                                  type="button"
                                  disabled={lIdx === 0}
                                  onClick={() => handleMoveLesson(sIdx, lIdx, -1)}
                                  className="p-1 text-gray-400 hover:text-[#6D28D9] disabled:opacity-30 cursor-pointer"
                                  title="ზემოთ აწევა"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={lIdx === section.lessons.length - 1}
                                  onClick={() => handleMoveLesson(sIdx, lIdx, 1)}
                                  className="p-1 text-gray-400 hover:text-[#6D28D9] disabled:opacity-30 cursor-pointer"
                                  title="ქვემოთ ჩამოწევა"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveLesson(sIdx, lIdx)}
                              className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors cursor-pointer"
                              title="ლექციის წაშლა"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleLesson(lessonKey)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isOpen
                                  ? 'bg-[#7C3AED] text-white'
                                  : 'bg-[#F4F4F6] text-[#464555] hover:bg-[#E4E4E9]'
                              }`}
                              aria-label={isOpen ? 'ჩაკეცვა' : 'გახსნა'}
                            >
                              {isOpen ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Collapsible Lesson Editor Body (Simplified & Clean) */}
                        {isOpen && (
                          <div className="p-4 pt-3 border-t border-[#E2E8F0] space-y-3.5 bg-white">
                            {/* Title + Free Preview Toggle on ONE line */}
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                              <input
                                type="text"
                                value={lesson.title}
                                onChange={(e) => handleLessonChange(sIdx, lIdx, 'title', e.target.value)}
                                placeholder={isQuizOnly ? 'ფინალური გამოცდის სათაური *' : 'ლექციის სათაური *'}
                                required
                                className={`flex-1 px-3.5 py-2 rounded-xl border focus:border-[#7C3AED] outline-none text-xs sm:text-sm font-semibold text-totc-navy ${
                                  validationErrors[`lesson-${sIdx}-${lIdx}-title`]
                                    ? 'border-rose-400 bg-rose-50/40 ring-2 ring-rose-200'
                                    : 'border-[#E2E8F0]'
                                }`}
                              />

                              {!isQuizOnly && (
                                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FAFAFB] border border-[#E2E8F0] cursor-pointer text-xs text-totc-navy font-semibold shrink-0 select-none">
                                  <input
                                    type="checkbox"
                                    checked={lesson.isFreePreview}
                                    onChange={(e) =>
                                      handleLessonChange(sIdx, lIdx, 'isFreePreview', e.target.checked)
                                    }
                                    className="w-4 h-4 rounded accent-[#7C3AED]"
                                  />
                                  <span>უფასო ნახვა</span>
                                </label>
                              )}
                            </div>

                            <input
                              type="text"
                              value={lesson.contentText || ''}
                              onChange={(e) =>
                                handleLessonChange(sIdx, lIdx, 'contentText', e.target.value)
                              }
                              placeholder={
                                isQuizOnly
                                  ? 'გამოცდის ინსტრუქცია სტუდენტისთვის *'
                                  : 'ლექციის მოკლე აღწერა *'
                              }
                              required
                              className={`w-full px-3.5 py-2 rounded-xl border focus:bg-white focus:border-[#7C3AED] outline-none text-xs text-totc-gray transition-colors ${
                                validationErrors[`lesson-${sIdx}-${lIdx}-content`]
                                  ? 'border-rose-400 bg-rose-50/40 ring-2 ring-rose-200'
                                  : 'border-[#E2E8F0] bg-[#FAFAFB]'
                              }`}
                            />

                            <LessonMediaUploader
                              sIdx={sIdx}
                              lIdx={lIdx}
                              lesson={lesson}
                              handleLessonChange={handleLessonChange}
                              uploadingKey={uploadingKey}
                              uploadProgress={uploadProgress}
                              uploadNotice={uploadNotice}
                              setUploadNotice={setUploadNotice}
                              uploadingProgressMap={uploadingProgressMap}
                              analyzingAiMap={analyzingAiMap}
                              uploadNotices={uploadNotices}
                              setUploadNotices={setUploadNotices}
                              handleVideoUpload={handleVideoUpload}
                              handleRetryAiAnalysis={handleRetryAiAnalysis}
                              uploadingResourceKey={uploadingResourceKey}
                              handleResourceUpload={handleResourceUpload}
                              handleRemoveResource={handleRemoveResource}
                              videoHasError={Boolean(validationErrors[`lesson-${sIdx}-${lIdx}-video`])}
                            />

                            <QuizBuilderModal
                              sIdx={sIdx}
                              lIdx={lIdx}
                              lesson={lesson}
                              sections={sections}
                              setSections={setSections}
                              expandedQuizKey={expandedQuizKey}
                              setExpandedQuizKey={setExpandedQuizKey}
                              handleToggleQuiz={handleToggleQuiz}
                              handleAddQuizQuestion={handleAddQuizQuestion}
                              handleRemoveQuizQuestion={handleRemoveQuizQuestion}
                              handleQuizQuestionChange={handleQuizQuestionChange}
                              handleAddQuizOption={handleAddQuizOption}
                              handleRemoveQuizOption={handleRemoveQuizOption}
                              handleQuizOptionChange={handleQuizOptionChange}
                              handleSetCorrectOption={handleSetCorrectOption}
                              isAiAnalyzing={Boolean(analyzingAiMap?.[`${sIdx}-${lIdx}`])}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Add Lesson & Add Final Exam Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onAddLessonAndExpand(sIdx)}
                      className="py-2.5 px-4 rounded-xl border border-dashed border-indigo-300 hover:border-indigo-500 bg-white hover:bg-indigo-50/50 text-indigo-700 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>ლექციის დამატება</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddFinalExamAndExpand(sIdx)}
                      className="py-2.5 px-4 rounded-xl border border-dashed border-purple-300 hover:border-purple-500 bg-purple-50/40 hover:bg-purple-100/50 text-purple-700 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-purple-600" />
                      <span>მოდულის ფინალური გამოცდა</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Action Footer */}
      <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {handleBackToDetails && (
            <button
              type="button"
              onClick={handleBackToDetails}
              className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#0B0719] font-bold text-xs transition-colors cursor-pointer"
            >
              ← ძირითადი მონაცემები
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const nextSecIdx = sections.length;
              handleAddSection();
              setExpandedLessons((prev) => ({ ...prev, [`${nextSecIdx}-0`]: true }));
            }}
            className="px-5 py-2.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ახალი მოდულის დამატება</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handleSubmitCourse(false)}
            disabled={submitting || loadingCourse}
            className="px-5 py-2.5 rounded-full font-bold text-xs bg-gray-100 text-totc-navy hover:bg-gray-200 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>მონახაზად შენახვა</span>
          </button>

          <button
            type="button"
            onClick={() => handleSubmitCourse(true)}
            disabled={submitting || loadingCourse}
            className="px-6 py-2.5 rounded-full font-bold text-xs bg-[#7C3AED] text-white hover:bg-[#6D28D9] transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {submitting
                ? 'ინახება...'
                : isEditing
                  ? currentUser?.role === 'Admin'
                    ? 'შენახვა და განახლება'
                    : 'შენახვა და განხილვაზე გაგზავნა'
                  : currentUser?.role === 'Admin'
                    ? 'შენახვა და გამოქვეყნება'
                    : 'განხილვაზე გაგზავნა'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
export default CurriculumBuilder;
