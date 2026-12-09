import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Sparkles, Send, Lock, ArrowRight, AlertCircle, Video, Rocket, Cpu, Brain
} from 'lucide-react';
import { api } from '../../services/api';
import { isGuid } from '../../utils/formatters';
import AiVideoAnalysisPanel from './ai-mentor/AiVideoAnalysisPanel';
import AiProjectTaskPanel from './ai-mentor/AiProjectTaskPanel';
import AiPracticeQuizPanel from './ai-mentor/AiPracticeQuizPanel';
import AiFlashcardsPanel from './ai-mentor/AiFlashcardsPanel';
import AiMentorChatPanel from './ai-mentor/AiMentorChatPanel';

export function LessonAiMentorTab({
  courseId,
  lessonId,
  lessonTitle,
  hasVideo = true,
  canRefreshMaterials = false,
  currentVideoTime = 0,
  handleSeekToTime,
  formatSeconds,
  setActivePage,
  onSaveSummaryToNotes,
}) {
  const [status, setStatus] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [subTab, setSubTab] = useState('video'); // 'video' | 'project' | 'flashcards' | 'chat' | 'quiz'
  const [error, setError] = useState('');

  // Video Analysis & Smart Notes state
  const [analysis, setAnalysis] = useState(null);
  const [analyzingVideo, setAnalyzingVideo] = useState(false);
  const [savedTimestampMap, setSavedTimestampMap] = useState({});
  const [generatingInstantNote, setGeneratingInstantNote] = useState(false);
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  // Personal Project & Tailored Task state
  const [project, setProject] = useState(null);
  const [editingProject, setEditingProject] = useState(false);
  const [projectTitleInput, setProjectTitleInput] = useState('');
  const [projectDescInput, setProjectDescInput] = useState('');
  const [projectSuggestions, setProjectSuggestions] = useState([]);
  const [suggestingProjects, setSuggestingProjects] = useState(false);
  const [savingProject, setSavingProject] = useState(false);

  const [task, setTask] = useState(null);
  const [generatingTask, setGeneratingTask] = useState(false);
  const [cheatSheet, setCheatSheet] = useState(null);
  const [loadingCheatSheet, setLoadingCheatSheet] = useState(false);
  const [submissionText, setSubmissionText] = useState('');
  const [submittingTask, setSubmittingTask] = useState(false);
  const [uploadedTaskFile, setUploadedTaskFile] = useState(null);
  const taskFileInputRef = useRef(null);

  // Interactive AI Quiz state
  const [aiQuiz, setAiQuiz] = useState(null);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizChecked, setQuizChecked] = useState(false);

  // Lesson Flashcards (SM-2) state
  const [lessonFlashcards, setLessonFlashcards] = useState([]);
  const [generatingFlashcards, setGeneratingFlashcards] = useState(false);
  const [flashcardToast, setFlashcardToast] = useState('');

  // Chat state
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  const isValidCourseId = isGuid(courseId);
  const isValidLessonId = isGuid(lessonId);

  const handleTaskFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 150 * 1024) {
      setError('ატვირთული ფაილი არ უნდა აღემატებოდეს 150 KB-ს.');
      e.target.value = '';
      return;
    }
    try {
      const content = await file.text();
      if (!content.trim()) {
        setError('არჩეული ფაილი ცარიელია.');
        e.target.value = '';
        return;
      }
      const header = `// ფაილი: ${file.name}\n`;
      const formatted = (header + content.trim()).slice(0, 8000);
      setSubmissionText(formatted);
      setUploadedTaskFile({ name: file.name, size: file.size });
    } catch {
      setError('ფაილის წაკითხვა ვერ მოხერხდა.');
    } finally {
      e.target.value = '';
    }
  };

  useEffect(() => {
    let cancelled = false;
    const loadStatus = async () => {
      try {
        const res = await api.ai.getStatus();
        if (!cancelled) setStatus(res);
      } catch (err) {
        if (!cancelled) setError(err.message || 'AI სტატუსის შემოწმება ვერ მოხერხდა.');
      } finally {
        if (!cancelled) setLoadingStatus(false);
      }
    };
    loadStatus();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!status?.hasAccess || !isValidCourseId) return;
    api.ai.getCourseProject(courseId)
      .then((proj) => {
        if (!cancelled && proj && proj.projectTitle) {
          setProject(proj);
          setProjectTitleInput(proj.projectTitle || '');
          setProjectDescInput(proj.projectDescription || '');
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [courseId, isValidCourseId, status?.hasAccess]);

  useEffect(() => {
    let cancelled = false;
    setAnalysis(null);
    setCheatSheet(null);
    setSavedTimestampMap({});
    setCopiedTranscript(false);
    setTask(null);
    setSubmissionText('');
    setAiQuiz(null);
    setQuizAnswers({});
    setQuizChecked(false);
    setLessonFlashcards([]);
    setFlashcardToast('');
    setMessages([]);
    setError('');

    if (!status?.hasAccess || !isValidLessonId) return;

    Promise.allSettled([
      hasVideo ? api.ai.getLessonAnalysis(lessonId) : Promise.resolve(null),
      api.ai.getLessonTask(lessonId),
      api.ai.getLessonFlashcards(lessonId),
    ]).then(([analysisRes, taskRes, flashcardsRes]) => {
      if (cancelled) return;
      if (analysisRes.status === 'fulfilled' && analysisRes.value && (analysisRes.value.summary || analysisRes.value.transcriptText) && hasVideo) {
        setAnalysis(analysisRes.value);
        setCheatSheet(analysisRes.value.cheatSheet || null);
      }
      if (taskRes.status === 'fulfilled' && taskRes.value && (taskRes.value.taskTitle || taskRes.value.taskInstructions)) {
        setTask(taskRes.value);
        setSubmissionText(taskRes.value.studentSubmission || '');
      }
      if (flashcardsRes.status === 'fulfilled' && Array.isArray(flashcardsRes.value)) {
        setLessonFlashcards(flashcardsRes.value);
      }
    });

    return () => { cancelled = true; };
  }, [lessonId, isValidLessonId, status?.hasAccess, hasVideo]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleAnalyzeVideo = async () => {
    if (!isValidLessonId || analyzingVideo) return;
    setError('');
    setAnalyzingVideo(true);
    try {
      const res = await api.ai.analyzeLessonVideo(lessonId, false);
      setAnalysis(res);
      window.dispatchEvent(new CustomEvent('totc-lesson-analysis-updated', { detail: { lessonId, analysis: res } }));
    } catch (err) {
      setError(err.message || 'ვიდეოს AI ანალიზი ვერ მოხერხდა.');
    } finally {
      setAnalyzingVideo(false);
    }
  };

  const handleCopyTranscript = async () => {
    if (!analysis?.transcriptText) return;
    try {
      await navigator.clipboard.writeText(analysis.transcriptText);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 2000);
    } catch {}
  };

  const handleSaveNoteAtTimestamp = async (key, text, seconds) => {
    if (!onSaveSummaryToNotes || !text) return;
    const ok = await onSaveSummaryToNotes(text, seconds);
    if (ok) {
      setSavedTimestampMap(prev => ({ ...prev, [key]: true }));
    }
  };

  const handleCreateAiNoteAtCurrentTime = async () => {
    if (!isValidLessonId || generatingInstantNote || !onSaveSummaryToNotes) return;
    setError('');
    setGeneratingInstantNote(true);
    try {
      const secs = Math.max(0, Math.floor(currentVideoTime || 0));
      const res = await api.ai.generateTimestampNote(lessonId, secs);
      const ok = await onSaveSummaryToNotes(`🤖 AI ჩანაწერი: ${res.reply}`, secs);
      if (ok) {
        setSavedTimestampMap(prev => ({ ...prev, [`instant_${secs}`]: true }));
      }
    } catch (err) {
      setError(err.message || 'ჩანაწერის გენერაცია ვერ მოხერხდა.');
    } finally {
      setGeneratingInstantNote(false);
    }
  };

  const handleSuggestProjects = async () => {
    if (!isValidCourseId || suggestingProjects) return;
    setError('');
    setSuggestingProjects(true);
    try {
      const ideas = await api.ai.suggestCourseProjects(courseId);
      setProjectSuggestions(Array.isArray(ideas) ? ideas : []);
    } catch (err) {
      setError(err.message || 'პროექტების შემოთავაზება ვერ მოხერხდა.');
    } finally {
      setSuggestingProjects(false);
    }
  };

  const handleSaveProject = async (titleArg, descArg) => {
    const finalTitle = (titleArg ?? projectTitleInput).trim();
    const finalDesc = (descArg ?? projectDescInput).trim();
    if (!finalTitle || !isValidCourseId || savingProject) return;
    setError('');
    setSavingProject(true);
    try {
      const saved = await api.ai.saveCourseProject(courseId, finalTitle, finalDesc);
      setProject(saved);
      setProjectTitleInput(saved.projectTitle);
      setProjectDescInput(saved.projectDescription || '');
      setEditingProject(false);
      if (task && saved.projectTitle !== task.projectTitleSnapshot) {
        setTask(null);
        setSubmissionText('');
      }
    } catch (err) {
      setError(err.message || 'პროექტის შენახვა ვერ მოხერხდა.');
    } finally {
      setSavingProject(false);
    }
  };

  const handleLoadCheatSheet = async () => {
    if (!isValidLessonId || loadingCheatSheet) return;
    setError('');
    setLoadingCheatSheet(true);
    try {
      const res = await api.ai.getLessonCheatSheet(lessonId);
      setCheatSheet(res);
      if (res && !res.isCached) {
        const refreshedStatus = await api.ai.getStatus().catch(() => null);
        if (refreshedStatus) setStatus(refreshedStatus);
      }
    } catch (err) {
      setError(err.message || 'კონსპექტის ჩატვირთვა ვერ მოხერხდა.');
    } finally {
      setLoadingCheatSheet(false);
    }
  };

  const handleGenerateTask = async () => {
    if (!isValidLessonId || generatingTask) return;
    setError('');
    setGeneratingTask(true);
    try {
      const generated = await api.ai.generateLessonTask(lessonId);
      setTask(generated);
      setSubmissionText(generated.studentSubmission || '');
    } catch (err) {
      setError(err.message || 'დავალების გენერაცია ვერ მოხერხდა.');
    } finally {
      setGeneratingTask(false);
    }
  };

  const isTaskLocked = Boolean(
    task && (task.isLocked || task.isCompleted || task.aiFeedback || task.studentSubmission)
  );

  const handleSubmitTask = async (e) => {
    e.preventDefault();
    if (!submissionText.trim() || !isValidLessonId || submittingTask) return;
    setError('');
    setSubmittingTask(true);
    try {
      const reviewed = await api.ai.submitLessonTask(lessonId, submissionText.trim());
      setTask(reviewed);
    } catch (err) {
      setError(err.message || 'დავალების შემოწმება ვერ მოხერხდა.');
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleGenerateQuiz = async () => {
    if (!isValidLessonId || generatingQuiz) return;
    setError('');
    setGeneratingQuiz(true);
    setQuizAnswers({});
    setQuizChecked(false);
    try {
      const generated = await api.ai.generateLessonQuiz(lessonId, 4);
      setAiQuiz(generated);
    } catch (err) {
      setError(err.message || 'AI ტესტის გენერაცია ვერ მოხერხდა.');
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const isQuotaExhausted = Boolean(status && status.dailyLimitPerUser > 0 && status.remainingToday <= 0);

  const sendMessage = async (textToSend) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || sending || isQuotaExhausted) return;

    setError('');
    const userMsg = { role: 'user', text: clean };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (textToSend === undefined) setInput('');
    setSending(true);

    try {
      const res = await api.ai.chat(courseId, lessonId, clean, messages);
      setMessages(prev => [...prev, { role: 'model', text: res.reply }]);
      setStatus(prev => prev ? {
        ...prev,
        usedToday: res.usedToday,
        remainingToday: res.remainingToday,
        dailyLimitPerUser: res.dailyLimitPerUser,
      } : prev);
    } catch (err) {
      setError(err.message || 'AI პასუხის მიღება ვერ მოხერხდა.');
    } finally {
      setSending(false);
    }
  };

  if (loadingStatus) {
    return (
      <div className="p-10 text-center space-y-3">
        <div className="w-10 h-10 rounded-2xl bg-[#EEF2FF] border border-[#4F46E5]/25 flex items-center justify-center mx-auto animate-pulse">
          <Bot className="w-5 h-5 text-totc-cyan" />
        </div>
        <p className="text-xs text-[#464555]">იტვირთება AI სასწავლო სტუდია...</p>
      </div>
    );
  }

  if (status && !status.hasAccess && status.requiresAiSubscription) {
    return (
      <div className="relative overflow-hidden p-8 rounded-3xl bg-gradient-to-br from-[#F2F3FF] via-white to-[#EEF2FF] border border-[#4F46E5]/25 text-center space-y-5 shadow-sm">
        <div className="absolute -top-16 -right-16 w-48 h-48 bg-[#4F46E5]/10 blur-3xl rounded-full pointer-events-none" />
        <div className="w-14 h-14 rounded-2xl bg-[#EEF2FF] border border-[#4F46E5]/25 text-[#4F46E5] flex items-center justify-center mx-auto shadow-xs">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-2 max-w-md mx-auto">
          <span className="px-3 py-1 rounded-full bg-[#EEF2FF] border border-[#4F46E5]/25 text-[10px] font-black uppercase tracking-widest text-[#4F46E5]">
            AI PRO სტუდია
          </span>
          <h4 className="font-bold text-lg text-[#131B2E]">გახსენი შენი პერსონალური AI მენტორი</h4>
          <p className="text-xs text-[#464555] leading-relaxed">
            უბრალო Pro პაკეტი ხსნის კურსებს, ხოლო AI სტუდია (ვიდეოს ანალიზი, ტრანსკრიპტი, შენს პროექტზე მორგებული დავალებები, AI ტესტები და სმარტ ჩანაწერები) იხსნება <strong>With AI / AI Add-on</strong> პაკეტით.
          </p>
        </div>
        {setActivePage && (
          <button
            type="button"
            onClick={() => {
              setActivePage('membership');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="px-7 py-3 rounded-full bg-gradient-to-r from-cyan-400 to-teal-400 hover:brightness-110 text-[#131B2E] font-extrabold text-xs shadow-lg shadow-cyan-500/25 inline-flex items-center gap-2 cursor-pointer transition-all"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI პაკეტის გააქტიურება</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  if (status && (!status.isEnabled || !status.isConfigured)) {
    return (
      <div className="p-8 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0] text-center space-y-2">
        <Bot className="w-8 h-8 text-[#464555] mx-auto" />
        <p className="text-sm font-bold text-[#131B2E]">AI ასისტენტი დროებით მიუწვდომელია</p>
        <p className="text-xs text-[#464555]">
          {!status.isEnabled
            ? 'ადმინისტრატორს დროებით გამორთული აქვს AI სერვისი.'
            : 'ადმინ პანელში ჯერ არ არის მითითებული Gemini API გასაღები.'}
        </p>
      </div>
    );
  }

  const aiQuizScore = aiQuiz?.questions
    ? aiQuiz.questions.filter((q, idx) => quizAnswers[idx] === q.correctIndex).length
    : 0;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* AI Studio Hero Header */}
      <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-r from-[#EEF2FF] via-[#F2F3FF] to-[#EAEDFF] border border-[#4F46E5]/20">
        <div className="absolute -right-12 -top-12 w-36 h-36 bg-cyan-400/15 blur-2xl rounded-full pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 via-teal-400 to-indigo-500 p-[1px] shrink-0 shadow-lg shadow-cyan-500/20">
              <div className="w-full h-full rounded-[15px] bg-white flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-[#4F46E5]" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm sm:text-base text-[#131B2E] tracking-tight truncate">
                  სასწავლო სტუდია
                </h4>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-[#006C49] text-[9px] font-extrabold uppercase tracking-wider">
                  LIVE
                </span>
              </div>
              <p className="text-xs text-[#464555] truncate mt-0.5">{lessonTitle || 'მიმდინარე გაკვეთილი'}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {project?.projectTitle ? (
              <button
                type="button"
                onClick={() => setSubTab('project')}
                className="px-3 py-1.5 rounded-full bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 text-[11px] font-bold text-amber-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="პროექტის შეცვლა ან ნახვა"
              >
                <Rocket className="w-3 h-3 text-amber-700 shrink-0" />
                <span className="truncate max-w-[260px]">{project.projectTitle}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSubTab('project')}
                className="px-3 py-1.5 rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-[11px] font-bold text-amber-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Rocket className="w-3 h-3 text-amber-700" />
                <span>პროექტის არჩევა</span>
              </button>
            )}

            {status && (
              <div className={`px-3 py-1.5 rounded-full border text-[11px] inline-flex items-center gap-2 ${
                isQuotaExhausted
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-[#F2F3FF] border-[#E2E8F0] text-[#464555]'
              }`}>
                <Cpu className={`w-3 h-3 ${isQuotaExhausted ? 'text-rose-600' : 'text-totc-cyan'}`} />
                <span>
                  კვოტა: <strong className={isQuotaExhausted ? 'text-rose-700' : 'text-totc-cyan'}>{status.remainingToday}/{status.dailyLimitPerUser}</strong>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Segmented AI Studio Mode Bar */}
      <div className="p-1.5 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {[
          { id: 'video', label: 'ვიდეოს ანალიზი', icon: Video },
          { id: 'project', label: 'პროექტი & დავალება', icon: Rocket },
          { id: 'flashcards', label: `Flashcards${lessonFlashcards.length > 0 ? ` (${lessonFlashcards.length})` : ''}`, icon: Brain },
          { id: 'chat', label: 'მენტორის ჩატი', icon: Send },
        ].map(item => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#4F46E5] to-[#3525CD] text-white shadow-lg shadow-cyan-500/20'
                  : 'text-[#464555] hover:text-[#131B2E] hover:bg-white'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#4F46E5]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-[#93000A] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {subTab === 'video' && (
        <AiVideoAnalysisPanel
          lessonId={lessonId}
          hasVideo={hasVideo}
          isValidLessonId={isValidLessonId}
          analysis={analysis}
          analyzingVideo={analyzingVideo}
          handleAnalyzeVideo={handleAnalyzeVideo}
          currentVideoTime={currentVideoTime}
          formatSeconds={formatSeconds}
          generatingInstantNote={generatingInstantNote}
          handleCreateAiNoteAtCurrentTime={handleCreateAiNoteAtCurrentTime}
          savedTimestampMap={savedTimestampMap}
          handleSaveNoteAtTimestamp={handleSaveNoteAtTimestamp}
          copiedTranscript={copiedTranscript}
          handleCopyTranscript={handleCopyTranscript}
          cheatSheet={cheatSheet}
          loadingCheatSheet={loadingCheatSheet}
          handleLoadCheatSheet={handleLoadCheatSheet}
          canRefreshMaterials={canRefreshMaterials}
          handleSeekToTime={handleSeekToTime}
        />
      )}

      {subTab === 'project' && (
        <AiProjectTaskPanel
          lessonTitle={lessonTitle}
          isValidCourseId={isValidCourseId}
          isValidLessonId={isValidLessonId}
          isQuotaExhausted={isQuotaExhausted}
          project={project}
          editingProject={editingProject}
          setEditingProject={setEditingProject}
          projectTitleInput={projectTitleInput}
          setProjectTitleInput={setProjectTitleInput}
          projectDescInput={projectDescInput}
          setProjectDescInput={setProjectDescInput}
          projectSuggestions={projectSuggestions}
          suggestingProjects={suggestingProjects}
          savingProject={savingProject}
          handleSuggestProjects={handleSuggestProjects}
          handleSaveProject={handleSaveProject}
          task={task}
          isTaskLocked={isTaskLocked}
          generatingTask={generatingTask}
          handleGenerateTask={handleGenerateTask}
          submissionText={submissionText}
          setSubmissionText={setSubmissionText}
          submittingTask={submittingTask}
          handleSubmitTask={handleSubmitTask}
          uploadedTaskFile={uploadedTaskFile}
          setUploadedTaskFile={setUploadedTaskFile}
          taskFileInputRef={taskFileInputRef}
          handleTaskFileUpload={handleTaskFileUpload}
        />
      )}

      {subTab === 'quiz' && (
        <AiPracticeQuizPanel
          isValidLessonId={isValidLessonId}
          aiQuiz={aiQuiz}
          generatingQuiz={generatingQuiz}
          handleGenerateQuiz={handleGenerateQuiz}
          quizAnswers={quizAnswers}
          setQuizAnswers={setQuizAnswers}
          quizChecked={quizChecked}
          setQuizChecked={setQuizChecked}
          aiQuizScore={aiQuizScore}
        />
      )}

      {subTab === 'chat' && (
        <AiMentorChatPanel
          messages={messages}
          sending={sending}
          input={input}
          setInput={setInput}
          sendMessage={sendMessage}
          isQuotaExhausted={isQuotaExhausted}
          status={status}
          endRef={endRef}
        />
      )}

      {subTab === 'flashcards' && (
        <AiFlashcardsPanel
          lessonId={lessonId}
          isValidLessonId={isValidLessonId}
          lessonFlashcards={lessonFlashcards}
          setLessonFlashcards={setLessonFlashcards}
          generatingFlashcards={generatingFlashcards}
          setGeneratingFlashcards={setGeneratingFlashcards}
          flashcardToast={flashcardToast}
          setFlashcardToast={setFlashcardToast}
          setError={setError}
          formatSeconds={formatSeconds}
          handleSeekToTime={handleSeekToTime}
        />
      )}
    </div>
  );
}

export default LessonAiMentorTab;
