import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Sparkles, Send, FileText, Lock, ArrowRight, BookmarkPlus,
  AlertCircle, Video, Rocket, CheckCircle2, HelpCircle, Play,
  Edit3, Check, Copy, Cpu, Clock, Upload, X, Brain, RotateCw
} from 'lucide-react';
import { api } from '../../services/api';
import FlipFlashcardDeck from '../common/FlipFlashcardDeck';
import LessonStudyMaterialsCard from './LessonStudyMaterialsCard';

const QUICK_PROMPTS = [
  'ამიხსენი ეს ვიდეო მარტივი სიტყვებით',
  'მომეცი პრაქტიკული მაგალითი ჩემს პროექტზე',
  'რა არის მთავარი აზრი ამ მასალაში?',
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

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
  const [subTab, setSubTab] = useState('video'); // 'video' | 'project' | 'quiz' | 'chat'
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

  // Interactive AI Quiz state
  const [aiQuiz, setAiQuiz] = useState(null);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizChecked, setQuizChecked] = useState(false);

  // Lesson Flashcards (SM-2) state
  const [lessonFlashcards, setLessonFlashcards] = useState([]);
  const [generatingFlashcards, setGeneratingFlashcards] = useState(false);
  const [flippedCardIds, setFlippedCardIds] = useState({});
  const [reviewingCardId, setReviewingCardId] = useState(null);
  const [flashcardToast, setFlashcardToast] = useState('');

  // Chat state
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  const isGuid = (val) =>
    typeof val === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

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
    if (!status?.hasAccess || !isGuid(courseId)) return;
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
  }, [courseId, status?.hasAccess]);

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
    setFlippedCardIds({});
    setFlashcardToast('');
    setMessages([]);
    setError('');

    if (!status?.hasAccess || !isGuid(lessonId)) return;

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
  }, [lessonId, status?.hasAccess, hasVideo]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleAnalyzeVideo = async () => {
    if (!isGuid(lessonId) || analyzingVideo) return;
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
    if (!isGuid(lessonId) || generatingInstantNote || !onSaveSummaryToNotes) return;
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
    if (!isGuid(courseId) || suggestingProjects) return;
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
    if (!finalTitle || !isGuid(courseId) || savingProject) return;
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
    if (!isGuid(lessonId) || loadingCheatSheet) return;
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
    if (!isGuid(lessonId) || generatingTask) return;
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
    if (!submissionText.trim() || !isGuid(lessonId) || submittingTask) return;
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
    if (!isGuid(lessonId) || generatingQuiz) return;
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
      {/* Original AI Studio Hero Header */}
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

      {/* SUB-TAB 1: VIDEO ANALYSIS & SMART TIMESTAMP NOTES */}
      {subTab === 'video' && (
        <div className="space-y-4">
          {!hasVideo ? (
            <div className="p-7 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0] text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-[#EAEDFF] border border-[#E2E8F0] text-[#464555] flex items-center justify-center mx-auto">
                <Video className="w-6 h-6" />
              </div>
              <h5 className="font-bold text-sm text-[#131B2E]">ამ გაკვეთილზე ვიდეო არ არის ატვირთული</h5>
              <p className="text-xs text-[#464555] max-w-md mx-auto leading-relaxed">
                ვიდეო-ანალიზი, ტრანსკრიპტი და დროის ნიშნულები გამოჩნდება მას შემდეგ, რაც გაკვეთილს ვიდეო დაემატება.
              </p>
            </div>
          ) : !analysis ? (
            <div className="p-7 rounded-2xl bg-[#F2F3FF] border border-[#E2E8F0] text-center space-y-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] border border-[#4F46E5]/25 text-totc-cyan flex items-center justify-center mx-auto">
                <Video className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h5 className="font-bold text-sm text-[#131B2E]">ვიდეოს ანალიზი მზადდება / არ არის ჩატარებული</h5>
                <p className="text-xs text-[#464555] max-w-md mx-auto leading-relaxed">
                  გააანალიზეთ ვიდეო ერთხელ — ამოღებული ტექსტი შეინახება ფაილში და გამოიყოფა შეჯამება, დროის ნიშნულები და ჩანაწერები.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAnalyzeVideo}
                disabled={analyzingVideo || !isGuid(lessonId)}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-lg shadow-cyan-500/20"
              >
                <Sparkles className="w-4 h-4" />
                <span>{analyzingVideo ? 'მიმდინარეობს ვიდეოდან ტექსტის ამოღება...' : 'ვიდეოს ანალიზის დაწყება'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary & Extracted Transcript Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-[#F2F3FF] via-white to-[#EEF2FF]/60 border border-[#4F46E5]/20 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#EEF2FF] border border-[#4F46E5]/25 text-[11px] font-bold text-totc-cyan inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{analysis.sourceType === 'GeminiVideoFile' ? 'მულტიმოდალური ვიდეო-ანალიზი' : 'გაკვეთილის ანალიზი'}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCreateAiNoteAtCurrentTime}
                      disabled={generatingInstantNote}
                      className="px-3 py-1.5 rounded-full bg-[#EEF2FF] hover:bg-[#E2E7FF] border border-[#4F46E5]/25 text-[11px] font-bold text-[#3525CD] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                      title="AI კონსპექტის ჩანიშვნა ვიდეოს მიმდინარე წამზე"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {generatingInstantNote
                          ? 'იქმნება...'
                          : `AI ჩანაწერი • ${formatSeconds ? formatSeconds(Math.floor(currentVideoTime || 0)) : '00:00'}`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveNoteAtTimestamp('summary', `🤖 ვიდეოს შეჯამება:\n${analysis.summary}`, 0)}
                      disabled={savedTimestampMap['summary']}
                      className="px-3.5 py-1.5 rounded-full bg-[#EAEDFF] hover:bg-[#E2E7FF] border border-[#E2E8F0] text-[11px] font-bold text-[#131B2E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 text-totc-cyan" />
                      <span>{savedTimestampMap['summary'] ? 'შენახულია ჩანაწერებში ✓' : 'შეჯამების შენახვა'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs sm:text-[13px] text-[#131B2E] leading-relaxed whitespace-pre-wrap">
                  {analysis.summary}
                </p>

                {analysis.topicsAndKeyPoints && (
                  <div className="pt-3 border-t border-[#E2E8F0]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-totc-cyan mb-1.5">ძირითადი საკითხები</p>
                    <p className="text-xs text-[#464555] whitespace-pre-wrap leading-relaxed">{analysis.topicsAndKeyPoints}</p>
                  </div>
                )}

                {analysis.transcriptText && (
                  <details className="pt-3 border-t border-[#E2E8F0] group">
                    <summary className="text-[11px] font-bold text-totc-cyan cursor-pointer select-none flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5" />
                        <span>ვიდეოდან ამოღებული სრული ტექსტი (Transcript)</span>
                      </span>
                      <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F2F3FF] border border-[#E2E8F0] text-[#464555] group-open:bg-[#EEF2FF] group-open:text-[#3525CD]">
                        ტექსტის ნახვა / კოპირება
                      </span>
                    </summary>
                    <div className="mt-2.5 relative">
                      <button
                        type="button"
                        onClick={handleCopyTranscript}
                        className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-[#EAEDFF] hover:bg-[#E2E7FF] border border-[#E2E8F0] text-[10px] font-bold text-[#131B2E] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        {copiedTranscript ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedTranscript ? 'დაკოპირდა' : 'კოპირება'}</span>
                      </button>
                      <p className="p-3.5 pr-24 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] text-xs text-[#131B2E] whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto font-mono">
                        {analysis.transcriptText}
                      </p>
                    </div>
                  </details>
                )}
              </div>

              {/* Cached Lecture Cheat Sheet */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-3.5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h5 className="font-bold text-sm text-[#131B2E] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#4F46E5]" />
                      <span>{cheatSheet?.title || 'ლექციის კონსპექტი / Cheat Sheet'}</span>
                    </h5>
                    <p className="text-[11px] text-[#464555] mt-0.5">
                      მთავარი თეგები, ბრძანებები და მოკლე წესები ამ ლექციიდან (ქეშირებულია ყველასთვის).
                    </p>
                  </div>
                  {!cheatSheet && (
                    <button
                      type="button"
                      onClick={handleLoadCheatSheet}
                      disabled={loadingCheatSheet}
                      className="px-4 py-2 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{loadingCheatSheet ? 'იქმნება კონსპექტი...' : 'კონსპექტის ნახვა'}</span>
                    </button>
                  )}
                </div>

                {cheatSheet && (
                  <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                    {Array.isArray(cheatSheet.keyItems) && cheatSheet.keyItems.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {cheatSheet.keyItems.map((item, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-[#F2F3FF] border border-[#E2E8F0] space-y-1">
                            {item.label && (
                              <code className="inline-block px-2 py-0.5 rounded-md bg-white border border-[#4F46E5]/20 text-[11px] font-mono font-bold text-[#4F46E5]">
                                {item.label}
                              </code>
                            )}
                            <p className="text-xs text-[#131B2E] leading-relaxed">{item.description}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {Array.isArray(cheatSheet.quickRules) && cheatSheet.quickRules.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-[#ECFDF5]/60 border border-[#006C49]/20 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#006C49]">მოკლე წესები</p>
                        <ul className="space-y-1">
                          {cheatSheet.quickRules.map((rule, idx) => (
                            <li key={idx} className="text-xs text-[#131B2E] flex items-start gap-2 leading-relaxed">
                              <span className="text-[#006C49] font-bold">•</span>
                              <span>{rule}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Cached Adaptive Study Materials & Practical Examples */}
              <LessonStudyMaterialsCard
                lessonId={lessonId}
                initialMaterials={analysis?.studyMaterials || null}
                canRefresh={canRefreshMaterials}
              />

              {/* Collapsible Vertical Chapter Timeline for Key Timestamps */}
              {Array.isArray(analysis.keyTimestamps) && analysis.keyTimestamps.length > 0 && (
                <details className="rounded-2xl bg-[#FAF8FF] border border-[#E2E8F0] p-4 group">
                  <summary className="text-xs font-bold text-[#131B2E] cursor-pointer select-none flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#4F46E5]" />
                      <span>ვიდეოს მთავარი მომენტები ({analysis.keyTimestamps.length})</span>
                    </span>
                    <span className="text-[11px] font-semibold text-[#4F46E5] px-2.5 py-0.5 rounded-full bg-[#EEF2FF] border border-[#4F46E5]/20">
                      <span className="group-open:hidden">გაშლა</span>
                      <span className="hidden group-open:inline">ჩაკეცვა</span>
                    </span>
                  </summary>
                  <div className="mt-4 space-y-2.5 relative before:absolute before:left-[17px] before:top-4 before:bottom-4 before:w-[1px] before:bg-[#E2E8F0]">
                    {analysis.keyTimestamps.map((ts, idx) => (
                      <div
                        key={idx}
                        className="relative pl-10 group/ts"
                      >
                        <span className="absolute left-3 top-4 w-2.5 h-2.5 rounded-full bg-[#4F46E5] ring-4 ring-[#F2F3FF] group-hover/ts:scale-125 transition-transform" />
                        <div className="p-3.5 rounded-2xl bg-[#F2F3FF] hover:bg-white border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSeekToTime && handleSeekToTime(ts.seconds)}
                                className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 hover:bg-cyan-400 hover:text-[#131B2E] text-totc-cyan font-mono text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>{ts.timestamp}</span>
                              </button>
                              <span className="text-xs font-bold text-[#131B2E]">{ts.title}</span>
                            </div>
                            {ts.note && <p className="text-xs text-[#464555] leading-relaxed">{ts.note}</p>}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveNoteAtTimestamp(`ts_${idx}`, `⏱️ ${ts.title}: ${ts.note || ''}`, ts.seconds)}
                            disabled={savedTimestampMap[`ts_${idx}`]}
                            className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#EEF2FF] border border-[#E2E8F0] text-[11px] font-bold text-[#131B2E] inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5 text-totc-cyan" />
                            <span>{savedTimestampMap[`ts_${idx}`] ? 'ჩანაწერებშია ✓' : '+ ჩანაწერად შენახვა'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: PERSONAL PROJECT & TAILORED PRACTICAL TASK */}
      {subTab === 'project' && (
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
                  disabled={suggestingProjects || !isGuid(courseId)}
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
                    disabled={generatingTask || !isGuid(lessonId) || isQuotaExhausted}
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
                  disabled={generatingTask || !isGuid(lessonId) || isQuotaExhausted}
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
      )}

      {/* SUB-TAB 3: INTERACTIVE AI PRACTICE QUIZ FROM VIDEO */}
      {subTab === 'quiz' && (
        <div className="space-y-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h5 className="font-bold text-sm text-[#131B2E]">სავარჯიშო ტესტი ვიდეოდან</h5>
              <p className="text-[11px] text-[#464555] mt-0.5">
                კითხვები იქმნება ვიდეოდან ამოღებული რეალური ტრანსკრიპტის საფუძველზე.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={generatingQuiz || !isGuid(lessonId)}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-md shadow-cyan-500/15"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{generatingQuiz ? 'ტესტი იქმნება...' : (aiQuiz ? 'ახალი ტესტის გენერაცია' : 'ტესტის შექმნა')}</span>
            </button>
          </div>

          {aiQuiz?.questions && (
            <div className="space-y-4">
              {aiQuiz.questions.map((q, qIdx) => {
                const chosen = quizAnswers[qIdx];
                return (
                  <div key={qIdx} className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-3">
                    <p className="text-xs sm:text-sm font-bold text-[#131B2E] leading-relaxed">
                      <span className="text-totc-cyan mr-1.5">#{qIdx + 1}</span>
                      {q.questionText}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = chosen === oIdx;
                        const isCorrectOpt = oIdx === q.correctIndex;
                        let style = 'bg-[#F2F3FF] border-[#E2E8F0] text-[#131B2E] hover:border-[#4F46E5]/40 hover:bg-[#EAEDFF]';
                        let badgeStyle = 'bg-white text-[#464555] border-[#E2E8F0]';
                        if (quizChecked) {
                          if (isCorrectOpt) {
                            style = 'bg-[#ECFDF5] border-[#006C49] text-[#006C49] font-semibold';
                            badgeStyle = 'bg-[#006C49] text-white border-[#006C49] font-black';
                          } else if (isSelected) {
                            style = 'bg-red-50 border-red-400 text-[#93000A]';
                            badgeStyle = 'bg-red-600 text-white border-red-600 font-black';
                          }
                        } else if (isSelected) {
                          style = 'bg-[#EEF2FF] border-[#4F46E5] text-[#131B2E] font-semibold';
                          badgeStyle = 'bg-[#4F46E5] text-white border-[#4F46E5] font-black';
                        }

                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={quizChecked}
                            onClick={() => setQuizAnswers(prev => ({ ...prev, [qIdx]: oIdx }))}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-all flex items-center justify-between gap-3 cursor-pointer ${style}`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className={`w-6 h-6 rounded-lg border text-[11px] flex items-center justify-center shrink-0 ${badgeStyle}`}>
                                {OPTION_LETTERS[oIdx] || oIdx + 1}
                              </span>
                              <span className="leading-relaxed">{opt}</span>
                            </div>
                            {quizChecked && isCorrectOpt && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {quizChecked && q.explanation && (
                      <p className="text-[11px] text-[#3525CD] bg-[#EEF2FF] p-3 rounded-xl border border-[#4F46E5]/20 leading-relaxed">
                        💡 {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {quizChecked ? (
                  <span className="px-4 py-2 rounded-full bg-[#EEF2FF] border border-cyan-500/30 text-xs font-extrabold text-totc-cyan">
                    შედეგი: {aiQuizScore} / {aiQuiz.questions.length} სწორი პასუხი
                  </span>
                ) : (
                  <span className="text-xs text-[#464555]">აირჩიეთ ყველა კითხვის პასუხი</span>
                )}

                {!quizChecked && (
                  <button
                    type="button"
                    onClick={() => setQuizChecked(true)}
                    disabled={Object.keys(quizAnswers).length < aiQuiz.questions.length}
                    className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer shadow-lg"
                  >
                    პასუხების შემოწმება
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: CONTEXT-AWARE CHAT */}
      {subTab === 'chat' && (
        <div className="space-y-4">
          <div className="bg-[#F2F3FF] rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-3.5 max-h-[380px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="py-8 text-center space-y-4">
                <div className="w-11 h-11 rounded-2xl bg-white border border-[#4F46E5]/25 text-[#4F46E5] shadow-xs flex items-center justify-center mx-auto">
                  <Bot className="w-5 h-5" />
                </div>
                <p className="text-xs font-medium text-[#464555] max-w-md mx-auto leading-relaxed">
                  დაუსვით ნებისმიერი კითხვა ვიდეოზე, მის შინაარსზე ან თქვენს არჩეულ პროექტზე:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isQuotaExhausted}
                      onClick={() => sendMessage(q)}
                      className="px-3.5 py-2 rounded-full bg-white hover:bg-[#EAEDFF] border border-[#E2E8F0] hover:border-[#4F46E5]/40 text-[11px] font-semibold text-[#131B2E] shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div key={idx} className={`flex items-end gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {m.role !== 'user' && (
                    <div className="w-7 h-7 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[88%] sm:max-w-[82%] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#4F46E5] text-white rounded-br-sm shadow-sm font-medium'
                        : 'bg-white text-[#131B2E] border border-[#E2E8F0] rounded-bl-sm shadow-xs'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex items-end gap-2.5 justify-start">
                <div className="w-7 h-7 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="px-4 py-3 rounded-2xl bg-white border border-[#E2E8F0] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce [animation-delay:-0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce [animation-delay:-0.1s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {isQuotaExhausted && (
            <div className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              დღიური AI კვოტა ამოიწურა ({status.remainingToday}/{status.dailyLimitPerUser}). კვოტა განახლდება ღამის 12:00 საათზე.
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              disabled={isQuotaExhausted}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isQuotaExhausted ? 'დღიური კვოტა ამოიწურა — სცადეთ ხვალ' : 'დაწერეთ კითხვა ვიდეოს ან თქვენი პროექტის შესახებ...'}
              className="flex-1 min-w-0 px-3.5 sm:px-4 py-3 rounded-full bg-[#F2F3FF] border border-[#E2E8F0] text-xs text-[#131B2E] focus:outline-none focus:border-totc-cyan disabled:opacity-60 disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || isQuotaExhausted}
              className="px-4 sm:px-5 py-3 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#3525CD] hover:brightness-110 text-white text-xs font-extrabold disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0 cursor-pointer shadow-md"
            >
              <Send className="w-3.5 h-3.5" />
              <span>გაგზავნა</span>
            </button>
          </form>
        </div>
      )}

      {/* SUB-TAB 4: LESSON FLASHCARDS (SM-2 SPACED REPETITION) */}
      {subTab === 'flashcards' && (
        <div className="space-y-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF8FF] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#EEF2FF] border border-[#4F46E5]/20 text-[#4F46E5] flex items-center justify-center shrink-0">
                <Brain className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h5 className="font-bold text-sm text-[#131B2E]">
                  სასწავლო ბარათები (Flashcards)
                </h5>
                <p className="text-xs text-[#464555] leading-relaxed">
                  გადაიმეორე ლექციის მთავარი საკითხები მოკლე კითხვა-პასუხის ბარათებით და შეამოწმე ცოდნა.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={generatingFlashcards || !isGuid(lessonId)}
              onClick={async () => {
                if (!isGuid(lessonId) || generatingFlashcards) return;
                setGeneratingFlashcards(true);
                setError('');
                try {
                  const cards = await api.ai.generateLessonFlashcards(lessonId);
                  setLessonFlashcards(Array.isArray(cards) ? cards : []);
                  setFlashcardToast('✨ ლექციის Flashcard-ები განახლდა და სინქრონიზდა კაბინეტთან!');
                  setTimeout(() => setFlashcardToast(''), 3500);
                } catch (err) {
                  setError(err.message || 'Flashcard-ების გენერირება ვერ მოხერხდა.');
                } finally {
                  setGeneratingFlashcards(false);
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#3525CD] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50 shrink-0 cursor-pointer shadow-sm"
            >
              <Sparkles className={`w-3.5 h-3.5 ${generatingFlashcards ? 'animate-spin' : ''}`} />
              <span>{generatingFlashcards ? 'იქმნება...' : lessonFlashcards.length > 0 ? 'ბარათების განახლება' : 'ბარათების შექმნა'}</span>
            </button>
          </div>

          {flashcardToast && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#10B981]/30 text-[#006C49] text-xs font-semibold animate-in fade-in">
              {flashcardToast}
            </div>
          )}

          {lessonFlashcards.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#F2F3FF]/70 border border-[#E2E8F0] text-center space-y-2.5">
              <Brain className="w-8 h-8 text-[#4F46E5] mx-auto" />
              <h6 className="font-bold text-sm text-[#131B2E]">ამ ლექციაზე ბარათები ჯერ არ შექმნილა</h6>
              <p className="text-xs text-[#464555] max-w-md mx-auto leading-relaxed">
                დააჭირე „ბარათების შექმნა“-ს — AI შეადგენს მოკლე კითხვა-პასუხის ბარათებს ლექციის მასალიდან.
              </p>
            </div>
          ) : (
            <FlipFlashcardDeck
              cards={lessonFlashcards}
              formatSeconds={formatSeconds}
              onJumpToTimestamp={(card) => {
                if (handleSeekToTime && typeof card.timestampSeconds === 'number' && card.timestampSeconds >= 0) {
                  handleSeekToTime(card.timestampSeconds);
                }
              }}
              onReviewCard={async (card, quality) => {
                const res = await api.ai.reviewFlashcard(card.id, quality);
                if (res?.card) {
                  setLessonFlashcards(prev => prev.map(item => item.id === card.id ? res.card : item));
                }
                setFlashcardToast(`შენახულია — შემდეგი გამეორება ${res?.card?.intervalDays || 1} დღეში`);
                setTimeout(() => setFlashcardToast(''), 2500);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
export default LessonAiMentorTab;
