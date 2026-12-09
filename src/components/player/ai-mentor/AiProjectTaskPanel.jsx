import React from 'react';
import {
  Bot, Sparkles, FileText, Lock, Rocket, CheckCircle2, Edit3, Upload, X, RotateCw
} from 'lucide-react';

export function AiProjectTaskPanel({
  lessonTitle,
  isValidCourseId,
  isValidLessonId,
  isQuotaExhausted,
  project,
  editingProject,
  setEditingProject,
  projectTitleInput,
  setProjectTitleInput,
  projectDescInput,
  setProjectDescInput,
  projectSuggestions,
  suggestingProjects,
  savingProject,
  handleSuggestProjects,
  handleSaveProject,
  task,
  isTaskLocked,
  generatingTask,
  handleGenerateTask,
  submissionText,
  setSubmissionText,
  submittingTask,
  handleSubmitTask,
  uploadedTaskFile,
  setUploadedTaskFile,
  taskFileInputRef,
  handleTaskFileUpload,
}) {
  return (
    <div className="space-y-5">
      {/* Personal Course Project Card */}
      <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-700 flex items-center justify-center">
              <Rocket className="w-4 h-4" />
            </div>
            <h5 className="font-bold text-sm text-[#131B2E]">ჩემი ინდივიდუალური პროექტი</h5>
          </div>
          {project && !editingProject && (
            <button
              type="button"
              onClick={() => setEditingProject(true)}
              className="px-3 py-1 rounded-full bg-[#F2F3FF] hover:bg-white/10 border border-[#E2E8F0] text-xs text-totc-cyan inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              <span>პროექტის შეცვლა</span>
            </button>
          )}
        </div>

        {(!project || editingProject) ? (
          <div className="space-y-3.5">
            <p className="text-xs text-[#464555] leading-relaxed">
              აირჩიეთ თქვენთვის საინტერესო რეალური პროექტი (ბანალური Todo აპის ნაცვლად!) — კურსის ყოველი გაკვეთილის პრაქტიკული დავალება სწორედ ამ პროექტს მოერგება:
            </p>

            <button
              type="button"
              onClick={handleSuggestProjects}
              disabled={suggestingProjects || !isValidCourseId}
              className="px-4 py-2 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{suggestingProjects ? 'AI ფიქრობს იდეებზე...' : 'AI-ს პროექტის იდეების შემოთავაზება'}</span>
            </button>

            {projectSuggestions.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {projectSuggestions.map((idea, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSaveProject(idea.title, idea.description)}
                    className="p-4 rounded-xl bg-[#F2F3FF] hover:bg-white border border-[#E2E8F0] hover:border-[#4F46E5]/50 text-left space-y-1.5 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#131B2E] group-hover:text-totc-cyan transition-colors">{idea.title}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EEF2FF] text-totc-cyan border border-cyan-500/30 shrink-0">
                        {idea.difficulty}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#464555] leading-relaxed">{idea.description}</p>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
              <input
                type="text"
                value={projectTitleInput}
                onChange={(e) => setProjectTitleInput(e.target.value)}
                placeholder="ან ჩაწერეთ თქვენი პროექტის იდეა (მაგ: მუსიკალური სტრიმინგ აპი)"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-xs text-[#131B2E] focus:outline-none focus:border-totc-cyan"
              />
              <textarea
                rows={2}
                value={projectDescInput}
                onChange={(e) => setProjectDescInput(e.target.value)}
                placeholder="მოკლე აღწერა: რა ფუნქციები უნდა ჰქონდეს..."
                className="w-full px-4 py-2.5 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-xs text-[#131B2E] focus:outline-none focus:border-totc-cyan"
              />
              <div className="flex justify-end gap-2">
                {editingProject && (
                  <button
                    type="button"
                    onClick={() => setEditingProject(false)}
                    className="px-4 py-2 rounded-full bg-[#EAEDFF] hover:bg-[#E2E7FF] text-xs text-[#131B2E] font-bold cursor-pointer"
                  >
                    გაუქმება
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSaveProject()}
                  disabled={savingProject || !projectTitleInput.trim()}
                  className="px-5 py-2 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  {savingProject ? 'ინახება...' : 'პროექტის შენახვა'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] space-y-1">
            <p className="text-sm font-bold text-amber-700">{project.projectTitle}</p>
            {project.projectDescription && (
              <p className="text-xs text-[#464555] leading-relaxed">{project.projectDescription}</p>
            )}
          </div>
        )}
      </div>

      {/* Lesson Practical Assignment tailored to Project + Video */}
      <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h5 className="font-bold text-sm text-[#131B2E]">გაკვეთილის პრაქტიკული დავალება</h5>
            <p className="text-[11px] text-[#464555] mt-0.5">
              აგებულია ვიდეოდან ამოღებული ტექსტისა და თქვენი არჩეული პროექტის მიხედვით.
            </p>
          </div>
          {task && (task.taskTitle || task.taskInstructions) ? (
            !isTaskLocked ? (
              <button
                type="button"
                onClick={handleGenerateTask}
                disabled={generatingTask || !isValidLessonId || isQuotaExhausted}
                className="px-3.5 py-1.5 rounded-full bg-[#F2F3FF] hover:bg-[#E2E7FF] text-[#3525CD] text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                title="დავალების ხელახლა აწყობა ამ გაკვეთილისა და პროექტისთვის"
              >
                <RotateCw className={`w-3 h-3 ${generatingTask ? 'animate-spin' : ''}`} />
                <span>{generatingTask ? 'იქმნება...' : 'თავიდან მიღება'}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold">
                <Lock className="w-3 h-3" />
                <span>ერთჯერადი ჩაბარება (დახურულია)</span>
              </span>
            )
          ) : (
            <button
              type="button"
              onClick={handleGenerateTask}
              disabled={generatingTask || !isValidLessonId || isQuotaExhausted}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md shadow-cyan-500/15"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{generatingTask ? 'იქმნება დავალება...' : 'დავალების მიღება (პროექტის გაგრძელება)'}</span>
            </button>
          )}
        </div>

        {!task && (
          <div className="p-4 rounded-xl bg-[#FAF8FF] border border-dashed border-[#C7C4D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#464555] leading-relaxed">
              {project?.projectTitle
                ? `ამ გაკვეთილისთვის («${lessonTitle || 'მიმდინარე ლექცია'}») ჯერ არ გაქვს მიღებული დავალება. დააჭირე „დავალების მიღებას“ და AI გააგრძელებს შენს პროექტს («${project.projectTitle}») ახალი ვიდეოს ცოდნით.`
                : `აირჩიე ან შეიყვანე შენთვის საინტერესო პროექტი და დააჭირე „დავალების მიღებას“, რომ კურსის ყოველ გაკვეთილზე სწორედ ეგ პროექტი ააწყო ეტაპობრივად.`}
            </p>
          </div>
        )}

        {task && (task.taskTitle || task.taskInstructions) && (
          <div className="space-y-4 pt-3 border-t border-[#E2E8F0]">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h6 className="font-bold text-sm text-totc-cyan">{task.taskTitle}</h6>
                <div className="flex flex-wrap items-center gap-2">
                  {typeof task.scoreOutOf10 === 'number' && (
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black border inline-flex items-center gap-1 ${
                        task.scoreOutOf10 >= 8
                          ? 'bg-emerald-50 text-[#006C49] border-emerald-200'
                          : task.scoreOutOf10 >= 6
                          ? 'bg-indigo-50 text-[#3525CD] border-indigo-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      <span>შეფასება: {task.scoreOutOf10} / 10 ქულა</span>
                    </span>
                  )}
                  {task.isCompleted && (
                    <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-[#006C49] border border-emerald-500/40 text-[11px] font-bold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>შესრულებულია</span>
                    </span>
                  )}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-xs text-[#131B2E] whitespace-pre-wrap leading-relaxed">
                {task.taskInstructions}
              </div>
            </div>

            {isTaskLocked ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>თქვენი ჩაბარებული ნამუშევარი (ხელახლა ატვირთვა აღარ არის შესაძლებელი)</span>
                  </span>
                </div>
                {task.studentSubmission && (
                  <pre className="p-3 rounded-lg bg-white border border-slate-200 text-xs font-mono text-[#131B2E] whitespace-pre-wrap overflow-x-auto max-h-48 leading-relaxed">
                    {task.studentSubmission}
                  </pre>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmitTask} className="space-y-2.5">
                <input
                  ref={taskFileInputRef}
                  type="file"
                  accept=".html,.htm,.css,.js,.jsx,.ts,.tsx,.json,.txt,.md,.py,.cs,.java,.xml,.svg,.sql"
                  onChange={handleTaskFileUpload}
                  className="hidden"
                />
                <textarea
                  rows={4}
                  value={submissionText}
                  disabled={isQuotaExhausted}
                  onChange={(e) => setSubmissionText(e.target.value)}
                  placeholder="ჩასვით თქვენი კოდი, პასუხი ან ატვირთეთ ფაილი AI მენტორის შესაფასებლად (შესაძლებელია მხოლოდ ერთხელ ჩაბარება)..."
                  className="w-full px-4 py-3 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-xs text-[#131B2E] font-mono focus:outline-none focus:border-totc-cyan disabled:opacity-60"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isQuotaExhausted || submittingTask}
                      onClick={() => taskFileInputRef.current?.click()}
                      className="px-4 py-2 rounded-full bg-[#F2F3FF] hover:bg-[#EAEDFF] border border-[#E2E8F0] text-[#131B2E] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#4F46E5]" />
                      <span>ფაილის ატვირთვა</span>
                    </button>
                    {uploadedTaskFile && (
                      <span className="px-3 py-1.5 rounded-full bg-[#EEF2FF] border border-[#4F46E5]/25 text-[11px] font-semibold text-[#131B2E] inline-flex items-center gap-1.5">
                        <FileText className="w-3 h-3 text-[#4F46E5]" />
                        <span className="truncate max-w-[160px]">{uploadedTaskFile.name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedTaskFile(null);
                            setSubmissionText('');
                          }}
                          className="text-[#464555] hover:text-rose-600 cursor-pointer"
                          title="ფაილის წაშლა"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={submittingTask || !submissionText.trim() || isQuotaExhausted}
                    className="px-5 py-2.5 rounded-full bg-gradient-to-r from-totc-teal to-emerald-500 hover:brightness-110 text-[#131B2E] text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md"
                  >
                    {submittingTask ? 'AI აფასებს...' : 'ჩაბარება და შეფასება AI-ით (1 მცდელობა)'}
                  </button>
                </div>
              </form>
            )}

            {task.aiFeedback && (
              <div className={`p-4 rounded-xl border space-y-2.5 ${
                task.isCompleted
                  ? 'bg-[#ECFDF5] border-[#006C49]/30'
                  : 'bg-amber-50 border-amber-300'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#131B2E] flex items-center gap-2">
                    <Bot className="w-4 h-4 text-totc-cyan" />
                    <span>AI მენტორის შეფასება</span>
                  </p>
                  {typeof task.scoreOutOf10 === 'number' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-current/20 text-xs font-black text-[#131B2E]">
                      {task.scoreOutOf10} / 10 ქულა
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#131B2E] whitespace-pre-wrap leading-relaxed">{task.aiFeedback}</p>

                {task.aiImprovementSuggestions && (
                  <div className="p-3 rounded-lg bg-white/85 border border-indigo-200/80 space-y-1">
                    <p className="text-[11px] font-extrabold text-[#3525CD]">
                      💡 რა იქნებოდა კარგი (გასაუმჯობესებელი რჩევები):
                    </p>
                    <p className="text-xs text-[#131B2E] whitespace-pre-wrap leading-relaxed">
                      {task.aiImprovementSuggestions}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default AiProjectTaskPanel;
