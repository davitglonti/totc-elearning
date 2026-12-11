import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { 
  ArrowLeft, CheckCircle, Award, Lock, Check, BookOpen, 
  HelpCircle, Download, MessageSquare, FileText, Sparkles, 
  Trophy, ArrowRight, Timer, ShieldCheck, Bot, Search, X, Play,
  LayoutDashboard, GraduationCap, Building2, Tag, SkipBack, BadgeCheck, Star, Loader2
} from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import NotificationBell from '../components/common/NotificationBell';
import UserAccountMenu from '../components/common/UserAccountMenu';
import { api, resolveAuthorizedMediaUrl, getCertificateDownloadUrl } from '../services/api';
import BunnyPlayer from '../components/BunnyPlayer';
import { useExamProctoring } from '../components/player/useExamProctoring';
import { LessonOverviewTab } from '../components/player/LessonOverviewTab';
import { LessonResourcesTab } from '../components/player/LessonResourcesTab';
import { LessonQaTab } from '../components/player/LessonQaTab';
import { LessonNotesTab } from '../components/player/LessonNotesTab';
import { ExamEnvironmentView } from '../components/player/ExamEnvironmentView';
import { PlayerCurriculumSidebar } from '../components/player/PlayerCurriculumSidebar';
import { CourseCompletionModal } from '../components/player/CourseCompletionModal';
import { LessonRatingWidget } from '../components/player/LessonRatingWidget';
import PlayerStatusHeader from '../components/player/PlayerStatusHeader';
import CourseSearchBar from '../components/player/CourseSearchBar';
import PlayerExamHeroView from '../components/player/PlayerExamHeroView';
import {
  INITIAL_QA_QUESTIONS,
  buildDefaultCourse,
  FALLBACK_QUIZ,
  FALLBACK_EXAM_QUIZ,
} from '../components/player/playerFallbackData';
import { isGuid, formatSeconds } from '../utils/formatters';
import { useSettings } from '../context/SettingsContext';

const LessonAiMentorTab = lazy(() =>
  import('../components/player/LessonAiMentorTab').then((m) => ({ default: m.LessonAiMentorTab || m.default }))
);
import { useLessonRatingsLive, getLiveLessonRating, isGuidValue } from '../hooks/useLessonRatingsLive';

export default function CoursePlayerPage({ activeCourse, setActivePage, currentUser, onLogout }) {
  const { settings } = useSettings();
  const [courseContent, setCourseContent] = useState(null);
  const [activeLesson, setActiveLesson] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentVideoTime, setCurrentVideoTime] = useState(255); // 04:15 in seconds
  const [seekRequest, setSeekRequest] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // 'ai', 'overview', 'quiz', 'resources', 'qa', 'notes'
  const [hasAiAccess, setHasAiAccess] = useState(false);
  const [aiStatus, setAiStatus] = useState(null);
  const hasAppliedDefaultAiTabRef = useRef(false);
  const videoSectionRef = useRef(null);
  const [courseSearchQuery, setCourseSearchQuery] = useState('');
  const [courseSearchResults, setCourseSearchResults] = useState([]);
  const [isSearchingCourse, setIsSearchingCourse] = useState(false);
  const [hasSearchedCourse, setHasSearchedCourse] = useState(false);
  const [loading, setLoading] = useState(true);
  const [completedLessonIds, setCompletedLessonIds] = useState(new Set());
  const [justFinishedLesson, setJustFinishedLesson] = useState(null);
  const [successNotice, setSuccessNotice] = useState('');
  const [lessonChapters, setLessonChapters] = useState([]);
  const [generatingChapters, setGeneratingChapters] = useState(false);

  // Course Completion & Certificate State
  const [showCompletionCelebration, setShowCompletionCelebration] = useState(false);
  const [earnedCertificate, setEarnedCertificate] = useState(null);
  const [isLoadingCertificate, setIsLoadingCertificate] = useState(false);
  const [copiedCertLink, setCopiedCertLink] = useState(false);

  // Module Progression Gating State
  const [passedQuizIds, setPassedQuizIds] = useState(new Set());
  const [moduleUnlockNotice, setModuleUnlockNotice] = useState(null);

  // Quiz State
  const [quizData, setQuizData] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);
  const [isExamStarted, setIsExamStarted] = useState(false);
  const [examExpiresAtMs, setExamExpiresAtMs] = useState(null);
  const [examQuestionIdx, setExamQuestionIdx] = useState(0);
  const isSubmittingQuizRef = useRef(false);
  const isExamStartedRef = useRef(false);
  const progressSyncTimeoutRef = useRef(null);

  // Q&A Discussion State
  const [questionsList, setQuestionsList] = useState(INITIAL_QA_QUESTIONS);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [includeTimestampInQuestion, setIncludeTimestampInQuestion] = useState(true);

  // Personal Notes State
  const [notesList, setNotesList] = useState([]);
  const [newNoteText, setNewNoteText] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteError, setNoteError] = useState('');

  // Resolve current user & progression gating permissions
  const resolvedUser = currentUser || api.auth.getCurrentUser();
  const userEmail = (resolvedUser?.email || '').toLowerCase().trim();
  const authorEmail = (courseContent?.instructorEmail || activeCourse?.instructorEmail || '').toLowerCase().trim();
  const currentUserId = (resolvedUser?.id || '').toString().toLowerCase().trim();
  const authorId = (courseContent?.instructorId || activeCourse?.instructorId || '').toString().toLowerCase().trim();
  const userFullName = (resolvedUser?.fullName || '').toLowerCase().trim();
  const authorName = (courseContent?.instructorName || activeCourse?.instructorName || '').toLowerCase().trim();
  const targetCourseId = activeCourse?.courseId || activeCourse?.id;
  const courseId = targetCourseId;
  const courseData = courseContent;

  const userStorageKey = currentUserId || userEmail || 'student';
  const getExamSessionStorageKey = (lessonId) => `totc_exam_session_${userStorageKey}_${lessonId || 'default'}`;
  const getLastLessonStorageKey = (cId) => `totc_last_lesson_${userStorageKey}_${cId || 'default'}`;

  const readLocalExamSession = (lessonId) => {
    try {
      const raw = localStorage.getItem(getExamSessionStorageKey(lessonId));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const writeLocalExamSession = (lessonId, payload) => {
    if (!lessonId) return;
    try {
      localStorage.setItem(getExamSessionStorageKey(lessonId), JSON.stringify(payload));
    } catch {}
  };

  const clearLocalExamSession = (lessonId) => {
    if (!lessonId) return;
    try {
      localStorage.removeItem(getExamSessionStorageKey(lessonId));
    } catch {}
  };
  const liveStreamCourseId = courseContent?.id || targetCourseId || null;
  const { ratingsByLesson: liveRatingsByLesson, sseStatus: ratingSseStatus } = useLessonRatingsLive({
    courseId: liveStreamCourseId,
    enabled: Boolean(liveStreamCourseId && isGuidValue(String(liveStreamCourseId))),
  });
  const activeLessonLiveRating = getLiveLessonRating(activeLesson, liveRatingsByLesson);
  const hasRatedActiveLesson = Boolean(activeLessonLiveRating?.myRating || activeLesson?.myRating);

  // Helper to ensure local uploaded videos resolve cleanly across environments with JWT token if protected
  const resolveVideoUrl = (url) => {
    if (!url) return '';
    return resolveAuthorizedMediaUrl(url);
  };

  const shuffleArray = (arr) => {
    if (!arr || !Array.isArray(arr)) return [];
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const randomizeQuizOptions = (quiz) => {
    if (!quiz || !quiz.questions) return quiz;
    return {
      ...quiz,
      questions: quiz.questions.map(q => ({
        ...q,
        options: shuffleArray(q.options || [])
      }))
    };
  };

  // Fallback static course content if API fails
  const defaultCourse = buildDefaultCourse(activeCourse);
  const fallbackQuiz = FALLBACK_QUIZ;
  const fallbackExamQuiz = FALLBACK_EXAM_QUIZ;

  // Submit Quiz for evaluation
  const handleSubmitQuiz = async ({ isTimedOut = false, overrideAnswers = null, overrideStrikes = null } = {}) => {
    if (!quizData || isSubmittingQuizRef.current) return;
    isSubmittingQuizRef.current = true;
    setIsSubmittingQuiz(true);

    if (progressSyncTimeoutRef.current) {
      clearTimeout(progressSyncTimeoutRef.current);
      progressSyncTimeoutRef.current = null;
    }

    const answersToSubmit = overrideAnswers || selectedAnswers;
    const strikesToSubmit = overrideStrikes !== null ? overrideStrikes : examStrikes;

    try {
      let res = null;
      try {
        res = await api.quizzes.submit(quizData.id, answersToSubmit, {
          isTimedOut,
          strikeCount: strikesToSubmit,
        });
      } catch (e) {
        if (e?.status === 429 || e?.data?.error === 'CooldownActive') {
          const rem = Number(e?.data?.remainingSeconds || e?.data?.retryAfter || 3600);
          setCooldownRemainingSeconds(rem);
          setIsExamStarted(false);
          isExamStartedRef.current = false;
          setExamExpiresAtMs(null);
          clearLocalExamSession(activeLesson?.id);
          return;
        }
        if (isGuidValue(String(quizData.id)) && e?.status === 400) {
          triggerProctorToast(e.message || 'გთხოვთ უპასუხოთ ყველა შეკითხვას გაგზავნამდე.');
          return;
        }
        // Local evaluation fallback (for demo/offline courses without GUID quiz)
        const questions = quizData.questions || [];
        let correct = 0;
        const feedbacks = questions.map(q => {
          const selected = answersToSubmit[q.id];
          const isRight = selected === q.correctOptionId;
          if (isRight) correct++;
          return {
            questionId: q.id,
            selectedOptionId: selected,
            correctOptionId: q.correctOptionId,
            isCorrect: isRight,
            explanation: q.explanation || 'Verified architectural best practice.'
          };
        });

        const pct = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;
        const passed = pct >= (quizData.passingScorePercentage || 70);

        res = {
          totalQuestions: questions.length,
          correctAnswersCount: correct,
          scorePercentage: pct,
          passed,
          feedbackMessage: passed
            ? `🎉 გილოცავთ! თქვენ წარმატებით ჩააბარეთ გამოცდა ${pct}%-ით!`
            : `თქვენი შედეგია ${pct}%. გამსვლელი ქულაა ${quizData.passingScorePercentage || 70}%. გაიმეორეთ მასალა და სცადეთ ხელახლა!`,
          questionFeedbacks: feedbacks
        };
      }

      clearLocalExamSession(activeLesson?.id);
      setExamExpiresAtMs(null);
      setIsExamStarted(false);
      isExamStartedRef.current = false;
      setQuizResult(res);

      if (res && res.passed) {
        setPassedQuizIds(prev => new Set(prev).add(activeLesson.id));
        setCompletedLessonIds(prev => new Set(prev).add(activeLesson.id));
        window.dispatchEvent(new CustomEvent('totc-lesson-completed', { detail: { lessonId: activeLesson.id } }));
        try {
          await api.learning.completeLesson(activeLesson.id, 0, true);
        } catch (e) {
          console.warn('Completed quiz lesson:', e.message);
        }

        // Clear any previous cooldown
        if (activeLesson) {
          const cooldownKey = getCooldownStorageKey(activeLesson.id);
          localStorage.removeItem(cooldownKey);
          setCooldownRemainingSeconds(0);
        }

        const sections = courseContent?.sections || [];
        const currentSecIdx = sections.findIndex(s => s.lessons?.some(l => l.id === activeLesson.id));
        const nextSec = currentSecIdx >= 0 && currentSecIdx < sections.length - 1 ? sections[currentSecIdx + 1] : null;

        const isLastLessonOverall = allLessons.length > 0 && allLessons[allLessons.length - 1]?.id === activeLesson.id;
        const newCompletedCount = completedLessonIds.has(activeLesson.id) ? completedLessonIds.size : completedLessonIds.size + 1;
        const isAllLessonsCompleted = (allLessons.length > 0 && newCompletedCount >= allLessons.length) || isLastLessonOverall;

        if (nextSec && !isAllLessonsCompleted) {
          setModuleUnlockNotice({
            currentModuleTitle: sections[currentSecIdx]?.title || `Module ${currentSecIdx + 1}`,
            nextModuleTitle: nextSec.title,
            nextLesson: nextSec.lessons?.[0],
            score: res.scorePercentage
          });
        } else {
          setModuleUnlockNotice(null);
        }

        if (isAllLessonsCompleted) {
          loadEarnedCertificate();
          setShowCompletionCelebration(true);
        }

        setSuccessNotice(`🎉 გამოცდა წარმატებით ჩაბარებულია (${res.scorePercentage}%)! ${isAllLessonsCompleted ? 'კურსი წარმატებით დასრულდა! 🎉' : 'შემდეგი ეტაპი განბლოკილია!'}`);
        setTimeout(() => setSuccessNotice(''), 6000);
      } else {
        // Failed: apply 1 hour cooldown lockout on local backup when server cooldown applies
        if (activeLesson) {
          const cooldownKey = getCooldownStorageKey(activeLesson.id);
          const oneHourSeconds = 60 * 60;
          const unlockTimestamp = Date.now() + oneHourSeconds * 1000;
          localStorage.setItem(cooldownKey, unlockTimestamp.toString());
          setCooldownRemainingSeconds(oneHourSeconds);
          clearLocalExamSession(activeLesson.id);
        }
        setExamExpiresAtMs(null);
        setIsExamStarted(false);
        isExamStartedRef.current = false;
      }
    } finally {
      isSubmittingQuizRef.current = false;
      setIsSubmittingQuiz(false);
    }
  };

  const syncExamProgress = (nextAnswers, nextQuestionIdx, nextStrikes, { immediate = false } = {}) => {
    if (!activeLesson?.id || !isExamStartedRef.current) return;

    writeLocalExamSession(activeLesson.id, {
      quizId: quizData?.id || null,
      lessonId: activeLesson.id,
      expiresAtMs: examExpiresAtMs,
      selectedAnswers: nextAnswers,
      currentQuestionIndex: nextQuestionIdx,
      strikeCount: nextStrikes,
      questionOrderIds: (quizData?.questions || []).map(q => q.id),
    });

    if (!quizData?.id || !isGuidValue(String(quizData.id))) return;

    const sendProgress = () => {
      api.quizzes.saveSessionProgress(quizData.id, {
        answers: nextAnswers,
        currentQuestionIndex: nextQuestionIdx,
        strikeCount: nextStrikes,
      }).catch(() => {});
    };

    if (progressSyncTimeoutRef.current) {
      clearTimeout(progressSyncTimeoutRef.current);
      progressSyncTimeoutRef.current = null;
    }

    if (immediate) {
      sendProgress();
    } else {
      progressSyncTimeoutRef.current = setTimeout(sendProgress, 350);
    }
  };

  // Exam Proctoring Hook
  const {
    examStrikes,
    setExamStrikes,
    examTerminated,
    setExamTerminated,
    strikeModal,
    setStrikeModal,
    examTimerSeconds,
    setExamTimerSeconds,
    proctorToast,
    triggerProctorToast,
    isFullscreenExam,
    toggleFullscreenExam,
    cooldownRemainingSeconds,
    setCooldownRemainingSeconds,
    getCooldownStorageKey,
    formatExamTime,
    formatCooldownTime,
  } = useExamProctoring({
    activeTab,
    isExamStarted,
    setIsExamStarted,
    quizResult,
    setQuizResult,
    quizData,
    activeLesson,
    currentUserId,
    userEmail,
    handleSubmitQuiz,
    examExpiresAtMs,
    onStrikeChange: (nextStrikes) => {
      if (nextStrikes >= 3 && activeLesson?.id) {
        clearLocalExamSession(activeLesson.id);
        setExamExpiresAtMs(null);
        isExamStartedRef.current = false;
      } else {
        writeLocalExamSession(activeLesson?.id, {
          quizId: quizData?.id || null,
          lessonId: activeLesson?.id,
          expiresAtMs: examExpiresAtMs,
          selectedAnswers,
          currentQuestionIndex: examQuestionIdx,
          strikeCount: nextStrikes,
          questionOrderIds: (quizData?.questions || []).map(q => q.id),
        });
      }
      if (quizData?.id && isGuidValue(String(quizData.id))) {
        api.quizzes.saveSessionProgress(quizData.id, {
          answers: selectedAnswers,
          currentQuestionIndex: examQuestionIdx,
          strikeCount: nextStrikes,
        }).catch(() => {});
      }
    },
    onExamTimeExpired: () => {
      handleSubmitQuiz({ isTimedOut: true });
    },
  });

  useEffect(() => {
    isExamStartedRef.current = isExamStarted;
  }, [isExamStarted]);

  // Load Course Content and Curriculum
  useEffect(() => {
    async function fetchCourseDetails() {
      setLoading(true);
      const targetCourseId = activeCourse?.courseId || activeCourse?.id;
      if (targetCourseId) {
        try {
          let data = null;
          try {
            data = await api.learning.getContent(targetCourseId);
          } catch (e) {
            console.warn('api.learning.getContent failed, attempting api.courses.getById:', e.message);
            data = await api.courses.getById(targetCourseId);
          }

          if (data && data.sections && data.sections.length > 0) {
            setCourseContent(data);
            const initialCompleted = new Set();
            data.sections.forEach(sec => {
              sec.lessons?.forEach(les => {
                if (les.isCompleted) initialCompleted.add(les.id);
              });
            });
            setCompletedLessonIds(initialCompleted);

            const allLessonsList = data.sections.flatMap(s => s.lessons);
            let targetLesson = null;
            let savedTab = null;
            if (activeCourse?.targetLessonId) {
              targetLesson = allLessonsList.find(l => l.id === activeCourse.targetLessonId);
            }
            if (!targetLesson) {
              try {
                const rawLast = localStorage.getItem(getLastLessonStorageKey(targetCourseId));
                if (rawLast) {
                  const parsed = JSON.parse(rawLast);
                  if (parsed?.lessonId) {
                    const matched = allLessonsList.find(l => l.id === parsed.lessonId);
                    if (matched) {
                      targetLesson = matched;
                      savedTab = parsed.activeTab || null;
                    }
                  }
                }
              } catch {}
            }
            if (!targetLesson) {
              const firstIncomplete = allLessonsList.find(l => !l.isCompleted);
              targetLesson = firstIncomplete || allLessonsList[0];
            }

            if (targetLesson) {
              const requestedSeconds = Number(activeCourse?.targetSeconds || 0);
              if (requestedSeconds > 0 && activeCourse?.targetLessonId === targetLesson.id) {
                targetLesson = { ...targetLesson, lastWatchedPositionSeconds: requestedSeconds };
                setSeekRequest({ time: requestedSeconds, id: Date.now() });
              }
              setActiveLesson(targetLesson);
              const localBackup = readLocalExamSession(targetLesson.id);
              const hasActiveBackup = Boolean(localBackup && localBackup.expiresAtMs && localBackup.expiresAtMs > Date.now());
              if (
                hasActiveBackup ||
                savedTab === 'quiz' ||
                targetLesson.lessonType === 'Quiz' ||
                !targetLesson.videoUrl ||
                targetLesson.title?.toLowerCase().includes('exam') ||
                targetLesson.title?.toLowerCase().includes('quiz') ||
                targetLesson.title?.toLowerCase().includes('გამოცდა')
              ) {
                setActiveTab('quiz');
              } else if (savedTab) {
                setActiveTab(savedTab);
              }
              loadQuizForLesson(targetLesson.id, targetLesson);
            }
            setLoading(false);
            return;
          }
        } catch (err) {
          console.warn('Using local fallback curriculum:', err.message);
        }
      }

      // Fallback
      setCourseContent(defaultCourse);
      const setIds = new Set(['les-1']);
      setCompletedLessonIds(setIds);
      const defaultActive = defaultCourse.sections[0].lessons[0];
      setActiveLesson(defaultActive);
      setQuizData(fallbackQuiz);
      setLoading(false);
    }

    fetchCourseDetails();
  }, [activeCourse]);

  // Check AI Mentor access and make AI Mentor the primary/default tab when available
  useEffect(() => {
    let cancelled = false;
    api.ai.getStatus()
      .then((res) => {
        if (cancelled) return;
        setAiStatus(res || null);
        const allowed = Boolean(res?.hasAccess);
        setHasAiAccess(allowed);
        if (allowed && !hasAppliedDefaultAiTabRef.current) {
          hasAppliedDefaultAiTabRef.current = true;
          const isPureQuizLesson = activeLesson && (
            activeLesson.lessonType === 'Quiz' ||
            !activeLesson.videoUrl ||
            activeLesson.title?.toLowerCase().includes('exam') ||
            activeLesson.title?.toLowerCase().includes('quiz') ||
            activeLesson.title?.toLowerCase().includes('გამოცდა')
          );
          if (!isPureQuizLesson && !isExamStartedRef.current) {
            setActiveTab(prev => (prev === 'quiz' ? prev : 'ai'));
          }
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeLesson?.id]);

  // Persist current lesson & active tab across page reload
  useEffect(() => {
    const cId = courseContent?.id || targetCourseId;
    if (!cId || !activeLesson?.id) return;
    try {
      localStorage.setItem(getLastLessonStorageKey(cId), JSON.stringify({
        lessonId: activeLesson.id,
        activeTab,
      }));
    } catch {}
  }, [courseContent?.id, targetCourseId, activeLesson?.id, activeTab]);

  // Refresh quiz data when user switches to the Exam/Quiz tab if not yet loaded
  useEffect(() => {
    if (activeTab === 'quiz' && activeLesson?.id && !quizData) {
      loadQuizForLesson(activeLesson.id, activeLesson);
    }
  }, [activeTab, activeLesson?.id]);

  // All lessons in sequential order for progress & locking
  const allLessons = courseContent?.sections?.flatMap(s => s.lessons) || [];
  const completedCount = allLessons.filter(l => completedLessonIds.has(l.id)).length;
  const currentProgressPercent = allLessons.length > 0 ? Math.round((completedCount / allLessons.length) * 100) : 0;

  // Permissions & Gating
  const isCourseAuthor = Boolean(
    resolvedUser && (
      (authorId && currentUserId && authorId === currentUserId) ||
      (authorEmail && userEmail && authorEmail === userEmail) ||
      (!authorId && !authorEmail && authorName && userFullName && authorName === userFullName)
    )
  );

  const isAdmin = resolvedUser?.role === 'Admin';
  const isAuthorOrAdmin = isCourseAuthor || isAdmin;

  const isOpenAccessCourse = Boolean(
    courseContent?.isOpenAccess ?? 
    activeCourse?.isOpenAccess ?? 
    false
  );

  // Check if an entire module/section is unlocked for the student
  const isSectionUnlocked = (sectionIndex) => {
    if (isAuthorOrAdmin || isOpenAccessCourse) return true;
    if (sectionIndex <= 0) return true;

    const sections = courseContent?.sections || [];
    for (let i = 0; i < sectionIndex; i++) {
      const prevSec = sections[i];
      if (!prevSec || !prevSec.lessons || prevSec.lessons.length === 0) continue;

      const allPrevLessonsCompleted = prevSec.lessons.every(l => completedLessonIds.has(l.id));
      if (!allPrevLessonsCompleted) return false;

      const quizLessons = prevSec.lessons.filter(l => l.lessonType === 'Quiz' || l.hasQuiz || l.quiz);
      for (const ql of quizLessons) {
        if (!completedLessonIds.has(ql.id) && !passedQuizIds.has(ql.id)) {
          return false;
        }
      }
    }
    return true;
  };

  // Check if a specific lesson is unlocked for the current student
  const isLessonUnlocked = (lessonId) => {
    if (isAuthorOrAdmin || isOpenAccessCourse) return true;
    const sections = courseContent?.sections || [];
    const secIdx = sections.findIndex(s => s.lessons?.some(l => l.id === lessonId));

    if (secIdx > 0 && !isSectionUnlocked(secIdx)) {
      return false;
    }

    const idx = allLessons.findIndex(l => l.id === lessonId);
    if (idx <= 0) return true;
    const previousLesson = allLessons[idx - 1];
    return completedLessonIds.has(previousLesson?.id);
  };

  const isCurrentLessonLocked = activeLesson ? !isLessonUnlocked(activeLesson.id) : false;
  const isCourseFullyCompleted = allLessons.length > 0 && completedCount === allLessons.length;

  // Fetch or issue certificate for this course
  const loadEarnedCertificate = async () => {
    const courseId = activeCourse?.id || courseContent?.id;
    if (!courseId) return null;

    setIsLoadingCertificate(true);
    try {
      const cert = await api.certificates.getByCourse(courseId);
      if (cert) {
        setEarnedCertificate(cert);
        return cert;
      }
    } catch {
      try {
        const claimed = await api.certificates.claim(courseId);
        if (claimed) {
          setEarnedCertificate(claimed);
          return claimed;
        }
      } catch (err) {
        console.warn('Could not claim certificate from server:', err?.message);
      }
    } finally {
      setIsLoadingCertificate(false);
    }

    return null;
  };

  // Auto-fetch certificate once 100% completed
  useEffect(() => {
    if (isCourseFullyCompleted && !earnedCertificate) {
      loadEarnedCertificate();
    }
  }, [isCourseFullyCompleted]);

  // Global listener from other pages (e.g. Student Dashboard)
  useEffect(() => {
    const handleOpenCertEvent = () => {
      loadEarnedCertificate();
      setShowCompletionCelebration(true);
    };
    window.addEventListener('totc-open-certificate', handleOpenCertEvent);
    return () => window.removeEventListener('totc-open-certificate', handleOpenCertEvent);
  }, [courseContent, activeCourse]);

  const handleDownloadPdf = () => {
    if (earnedCertificate?.certificateNumber) {
      window.open(getCertificateDownloadUrl(earnedCertificate.certificateNumber), '_blank');
    } else {
      window.print();
    }
  };

  const handleCopyCertLink = () => {
    const num = earnedCertificate?.certificateNumber || earnedCertificate?.verificationHash || 'UNARAI-2026-ARCH';
    const url = `${window.location.origin}/certificates/${num}`;
    navigator.clipboard.writeText(url);
    setCopiedCertLink(true);
    setTimeout(() => setCopiedCertLink(false), 3000);
  };

  // Load Quiz when lesson changes (resumes persisted active exam session on F5 if present)
  const loadQuizForLesson = async (lessonId, lessonObj = null) => {
    setSelectedAnswers({});
    setQuizResult(null);
    setIsExamStarted(false);
    isExamStartedRef.current = false;
    setExamExpiresAtMs(null);
    setExamQuestionIdx(0);
    setExamStrikes(0);
    setExamTerminated(false);
    setStrikeModal({ isOpen: false, strikes: 0, message: '' });
    setExamTimerSeconds((lessonObj?.durationMinutes || 20) * 60);

    const cooldownKey = getCooldownStorageKey(lessonId);
    const savedCooldown = localStorage.getItem(cooldownKey);
    let localCooldownDiff = 0;
    if (savedCooldown) {
      localCooldownDiff = Math.max(0, Math.floor((parseInt(savedCooldown, 10) - Date.now()) / 1000));
    }

    const restoreSessionState = (resolvedQuiz, sessionLike, { isFromServer = false } = {}) => {
      if (!sessionLike) return false;
      const expiresAtMs = sessionLike.expiresAt
        ? new Date(sessionLike.expiresAt).getTime()
        : (sessionLike.expiresAtMs || 0);
      const savedAnswers = sessionLike.answers || sessionLike.selectedAnswers || {};
      const strikes = Number(sessionLike.strikeCount || 0);
      const qIdx = Number(sessionLike.currentQuestionIndex || 0);

      if (strikes >= 3 || sessionLike.status === 'Terminated') {
        setExamStrikes(3);
        setExamTerminated(true);
        setIsExamStarted(false);
        isExamStartedRef.current = false;
        clearLocalExamSession(lessonId);
        return false;
      }

      if (expiresAtMs > Date.now()) {
        const remaining = Math.max(1, Math.ceil((expiresAtMs - Date.now()) / 1000));
        setQuizData(resolvedQuiz);
        setSelectedAnswers(savedAnswers);
        setExamStrikes(strikes);
        setExamQuestionIdx(Math.min(Math.max(0, qIdx), Math.max(0, (resolvedQuiz?.questions?.length || 1) - 1)));
        setExamExpiresAtMs(expiresAtMs);
        setExamTimerSeconds(remaining);
        setIsExamStarted(true);
        isExamStartedRef.current = true;
        setActiveTab('quiz');
        writeLocalExamSession(lessonId, {
          quizId: resolvedQuiz?.id || null,
          lessonId,
          expiresAtMs,
          selectedAnswers: savedAnswers,
          currentQuestionIndex: qIdx,
          strikeCount: strikes,
          questionOrderIds: (resolvedQuiz?.questions || []).map(q => q.id),
        });
        setSuccessNotice('🔄 გაგრძელებულია მიმდინარე გამოცდის სესია (დარჩენილი დრო და პასუხები აღდგენილია)');
        setTimeout(() => setSuccessNotice(''), 4500);
        return true;
      }

      // Expired while student closed or refreshed the page -> auto-submit saved answers
      if (isFromServer) {
        clearLocalExamSession(lessonId);
        setQuizData(resolvedQuiz);
        api.quizzes.submit(resolvedQuiz.id, savedAnswers, { isTimedOut: true, strikeCount: strikes })
          .then((res) => {
            setQuizResult(res);
            setIsExamStarted(false);
            isExamStartedRef.current = false;
            setActiveTab('quiz');
            setSuccessNotice('⏱️ გამოცდის დრო ამოიწურა — შენახული პასუხები ავტომატურად გაიგზავნა');
            setTimeout(() => setSuccessNotice(''), 5000);
          })
          .catch(() => {});
        return true;
      }

      clearLocalExamSession(lessonId);
      return false;
    };

    try {
      const q = await api.quizzes.getByLesson(lessonId);
      if (q && q.questions && q.questions.length > 0) {
        const effectiveCooldown = Math.max(localCooldownDiff, Number(q.remainingCooldownSeconds || 0));
        setCooldownRemainingSeconds(effectiveCooldown);

        if (effectiveCooldown <= 0 && q.activeSession) {
          if (restoreSessionState(q, q.activeSession, { isFromServer: true })) {
            return;
          }
        }

        const localBackup = readLocalExamSession(lessonId);
        if (effectiveCooldown <= 0 && localBackup && localBackup.quizId === q.id && localBackup.expiresAtMs > Date.now()) {
          if (restoreSessionState(q, localBackup)) {
            return;
          }
        }

        setQuizData(randomizeQuizOptions(q));
        return;
      }
    } catch (e) {
      console.warn('API quiz fetch note:', e.message);
    }

    setCooldownRemainingSeconds(localCooldownDiff);

    if (lessonObj?.quiz && lessonObj.quiz.questions && lessonObj.quiz.questions.length > 0) {
      const localBackup = readLocalExamSession(lessonId);
      if (localCooldownDiff <= 0 && restoreSessionState(lessonObj.quiz, localBackup)) return;
      setQuizData(randomizeQuizOptions(lessonObj.quiz));
      return;
    }

    const isExam = lessonObj?.title?.toLowerCase().includes('exam') || lessonId === 'les-exam-1';
    if (isExam) {
      const localBackup = readLocalExamSession(lessonId);
      if (localCooldownDiff <= 0 && restoreSessionState(fallbackExamQuiz, localBackup)) return;
      setQuizData(randomizeQuizOptions(fallbackExamQuiz));
    } else if (lessonId === 'les-1' || !activeCourse?.id || activeCourse?.id === 'demo') {
      const localBackup = readLocalExamSession(lessonId);
      if (localCooldownDiff <= 0 && restoreSessionState(fallbackQuiz, localBackup)) return;
      setQuizData(randomizeQuizOptions(fallbackQuiz));
    } else {
      setQuizData(null);
    }
  };

  const handleLessonSwitch = (lesson) => {
    if (isExamFocusActive && lesson?.id !== activeLesson?.id) {
      triggerProctorToast('🔒 გამოცდის მიმდინარეობისას სხვა ლექციაზე გადასვლა დაბლოკილია დასრულებამდე');
      return;
    }
    const sections = courseContent?.sections || [];
    const secIdx = sections.findIndex(s => s.lessons?.some(l => l.id === lesson.id));

    if (secIdx > 0 && !isSectionUnlocked(secIdx)) {
      const prevSec = sections[secIdx - 1];
      setSuccessNotice(`🔒 ეს მოდული ჩაკეტილია! შემდეგ მოდულზე გადასასვლელად ჯერ წარმატებით უნდა ჩააბაროთ წინა მოდულის ("${prevSec?.title || 'Module'}") ფინალური გამოცდა (მინიმუმ 70%).`);
      setTimeout(() => setSuccessNotice(''), 5500);
      return;
    }

    if (!isLessonUnlocked(lesson.id)) {
      const idx = allLessons.findIndex(l => l.id === lesson.id);
      const prevLesson = idx > 0 ? allLessons[idx - 1] : null;
      setSuccessNotice(`🔒 გთხოვთ გაიაროთ წინა გაკვეთილი ("${prevLesson?.title || 'Preceding lesson'}"), რათა გაიხსნას ეს მასალა.`);
      setTimeout(() => setSuccessNotice(''), 4500);
      return;
    }

    setActiveLesson(lesson);
    setJustFinishedLesson(null);
    setIsPlaying(false);
    setCurrentVideoTime(0);

    setIsExamStarted(false);
    setExamStrikes(0);
    setExamTerminated(false);
    setStrikeModal({ isOpen: false, strikes: 0, message: '' });
    setExamTimerSeconds((lesson.durationMinutes || 20) * 60);

    if (lesson.lessonType === 'Quiz' || !lesson.videoUrl || lesson.title?.toLowerCase().includes('exam') || lesson.title?.toLowerCase().includes('quiz') || lesson.title?.toLowerCase().includes('გამოცდა')) {
      setActiveTab('quiz');
    } else if (hasAiAccess) {
      setActiveTab('ai');
    } else {
      setActiveTab('overview');
    }

    loadQuizForLesson(lesson.id, lesson);
  };

  const handleStartExam = async () => {
    if (cooldownRemainingSeconds > 0 || !quizData) return;

    const durationMins = activeLesson?.durationMinutes || 20;
    let resolvedQuiz = quizData;
    let initialAnswers = {};
    let initialStrikes = 0;
    let initialQIdx = 0;
    let expiresAtMs = Date.now() + durationMins * 60 * 1000;
    let initialRemainingSeconds = durationMins * 60;

    if (isGuidValue(String(quizData.id))) {
      try {
        const session = await api.quizzes.startSession(quizData.id, durationMins);
        if (session) {
          if (Array.isArray(session.questions) && session.questions.length > 0) {
            resolvedQuiz = { ...quizData, questions: session.questions };
            setQuizData(resolvedQuiz);
          }
          if (session.expiresAt) {
            expiresAtMs = new Date(session.expiresAt).getTime();
            initialRemainingSeconds = Math.max(1, Number(session.remainingSeconds || Math.ceil((expiresAtMs - Date.now()) / 1000)));
          }
          initialAnswers = session.answers || {};
          initialStrikes = Number(session.strikeCount || 0);
          initialQIdx = Number(session.currentQuestionIndex || 0);
        }
      } catch (e) {
        if (e?.status === 429 || e?.data?.error === 'CooldownActive') {
          const rem = Number(e?.data?.remainingSeconds || e?.data?.retryAfter || 3600);
          setCooldownRemainingSeconds(rem);
          return;
        }
      }
    } else {
      resolvedQuiz = randomizeQuizOptions(quizData);
      setQuizData(resolvedQuiz);
    }

    setIsPlaying(false);
    setSelectedAnswers(initialAnswers);
    setQuizResult(null);
    setExamStrikes(initialStrikes);
    setExamTerminated(false);
    setStrikeModal({ isOpen: false, strikes: 0, message: '' });
    setExamQuestionIdx(initialQIdx);
    setExamExpiresAtMs(expiresAtMs);
    setExamTimerSeconds(initialRemainingSeconds);
    setIsExamStarted(true);
    isExamStartedRef.current = true;
    setActiveTab('quiz');

    writeLocalExamSession(activeLesson?.id, {
      quizId: resolvedQuiz.id || null,
      lessonId: activeLesson?.id,
      expiresAtMs,
      selectedAnswers: initialAnswers,
      currentQuestionIndex: initialQIdx,
      strikeCount: initialStrikes,
      questionOrderIds: (resolvedQuiz?.questions || []).map(q => q.id),
    });
  };

  const handleCompleteCurrentLesson = async ({ autoAdvance = true, showRatingPrompt = false } = {}) => {
    if (!activeLesson) return;

    const alreadyCompleted = completedLessonIds.has(activeLesson.id);

    if (!alreadyCompleted) {
      if (activeLesson.lessonType === 'Quiz' || activeLesson.quiz) {
        if (!passedQuizIds.has(activeLesson.id)) {
          alert('ამ ლექციის დასასრულებლად აუცილებელია თანდართული ტესტის წარმატებით ჩაბარება.');
          return;
        }
      }

      if (isGuidValue(String(activeLesson.id))) {
        try {
          await api.learning.completeLesson(activeLesson.id, currentVideoTime, true);
        } catch (e) {
          console.warn('Could not complete lesson on server:', e.message);
          alert(e.message || 'ლექციის დასრულება ვერ მოხერხდა.');
          return;
        }
      }

      setCompletedLessonIds(prev => new Set(prev).add(activeLesson.id));
      window.dispatchEvent(new CustomEvent('totc-lesson-completed', { detail: { lessonId: activeLesson.id } }));
    }

    const allLessonsList = courseContent?.sections?.flatMap(s => s.lessons) || [];
    const currentIndex = allLessonsList.findIndex(l => l.id === activeLesson.id);
    const nextLesson = currentIndex >= 0 && currentIndex < allLessonsList.length - 1
      ? allLessonsList[currentIndex + 1]
      : null;
    const newCompletedCount = alreadyCompleted ? completedLessonIds.size : completedLessonIds.size + 1;
    const isAllComplete = (allLessonsList.length > 0 && newCompletedCount >= allLessonsList.length) || (currentIndex === allLessonsList.length - 1);

    if (showRatingPrompt) {
      setJustFinishedLesson({
        lesson: activeLesson,
        nextLesson,
        isLastLesson: isAllComplete,
      });
      if (isAllComplete) {
        loadEarnedCertificate();
      }
      if (!alreadyCompleted) {
        setSuccessNotice('ლექცია მონიშნულია როგორც დასრულებული! შეაფასეთ ეს ლექცია ★ 1–5 🎉');
        setTimeout(() => setSuccessNotice(''), 4000);
      }
      return;
    }

    if (!alreadyCompleted) {
      setSuccessNotice('ლექცია მონიშნულია როგორც დასრულებული! 🎉');
      setTimeout(() => setSuccessNotice(''), 3500);
    }

    if (isAllComplete) {
      loadEarnedCertificate();
      setShowCompletionCelebration(true);
    } else if (autoAdvance && nextLesson) {
      handleLessonSwitch(nextLesson);
    }
  };

  const handleSelectOption = (questionId, optionId) => {
    if (quizResult || examTerminated) return;
    setSelectedAnswers(prev => {
      const next = {
        ...prev,
        [questionId]: optionId
      };
      syncExamProgress(next, examQuestionIdx, examStrikes);
      return next;
    });
  };

  const handleExamQuestionIdxChange = (updater) => {
    setExamQuestionIdx(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      syncExamProgress(selectedAnswers, next, examStrikes);
      return next;
    });
  };

  const handleRetakeQuiz = () => {
    if (cooldownRemainingSeconds > 0) {
      triggerProctorToast(`⏳ შემდეგი ცდა შესაძლებელი იქნება ${formatCooldownTime(cooldownRemainingSeconds)}-ში`);
      return;
    }
    clearLocalExamSession(activeLesson?.id);
    setIsExamStarted(false);
    isExamStartedRef.current = false;
    setExamExpiresAtMs(null);
    setExamQuestionIdx(0);
    setSelectedAnswers({});
    setQuizResult(null);
    setExamStrikes(0);
    setExamTerminated(false);
    setStrikeModal({ isOpen: false, strikes: 0, message: '' });
    setExamTimerSeconds((activeLesson?.durationMinutes || 20) * 60);
    if (quizData) {
      setQuizData(randomizeQuizOptions(quizData));
    }
  };

  const handleAddQuestion = (e) => {
    e.preventDefault();
    if (!newQuestionText.trim()) return;

    const mins = Math.floor(currentVideoTime / 60);
    const secs = currentVideoTime % 60;
    const timeFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const newQ = {
      id: Date.now(),
      author: 'You (Davit Glonti)',
      avatar: '/assets/testimonial_avatar.png',
      timestamp: includeTimestampInQuestion ? timeFormatted : 'General',
      timeSeconds: currentVideoTime,
      question: newQuestionText.trim(),
      date: 'Just now',
      upvotes: 0,
      isUpvoted: false,
      replies: []
    };

    setQuestionsList([newQ, ...questionsList]);
    setNewQuestionText('');
  };

  const mapNoteDto = (n) => {
    const secs = Math.max(0, Math.floor(n.videoTimestampSeconds ?? n.seconds ?? 0));
    return {
      id: n.id,
      timestamp: formatSeconds(secs),
      seconds: secs,
      text: n.content ?? n.text ?? '',
    };
  };

  // Load persisted notes whenever the active lesson changes
  useEffect(() => {
    let cancelled = false;
    const lessonId = activeLesson?.id;
    setNoteError('');

    if (!lessonId) {
      setNotesList([]);
      return;
    }

    const loadNotes = async () => {
      if (isGuid(lessonId) && api.auth.getToken()) {
        try {
          const data = await api.learning.getLessonNotes(lessonId);
          if (!cancelled) {
            setNotesList(Array.isArray(data) ? data.map(mapNoteDto) : []);
          }
          return;
        } catch (err) {
          console.warn('Failed to fetch lesson notes from API:', err.message);
        }
      }

      try {
        const cached = localStorage.getItem(`totc_lesson_notes_${lessonId}`);
        if (!cancelled) {
          setNotesList(cached ? JSON.parse(cached) : []);
        }
      } catch {
        if (!cancelled) setNotesList([]);
      }
    };

    loadNotes();
    return () => { cancelled = true; };
  }, [activeLesson?.id]);

  const handleAddNote = async (e) => {
    e.preventDefault();
    const trimmed = newNoteText.trim();
    if (!trimmed || isSavingNote) return;

    const lessonId = activeLesson?.id;
    const secs = Math.max(0, Math.floor(currentVideoTime || 0));
    setNoteError('');
    setIsSavingNote(true);

    try {
      if (isGuid(lessonId) && api.auth.getToken()) {
        const saved = await api.learning.addLessonNote(lessonId, secs, trimmed);
        setNotesList(prev => [mapNoteDto(saved), ...prev]);
        setNewNoteText('');
      } else {
        const localNote = {
          id: Date.now(),
          timestamp: formatSeconds(secs),
          seconds: secs,
          text: trimmed,
        };
        setNotesList(prev => {
          const next = [localNote, ...prev];
          if (lessonId) {
            try { localStorage.setItem(`totc_lesson_notes_${lessonId}`, JSON.stringify(next)); } catch {}
          }
          return next;
        });
        setNewNoteText('');
      }
    } catch (err) {
      setNoteError(err.message || 'ჩანაწერის შენახვა ვერ მოხერხდა.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    const lessonId = activeLesson?.id;
    setNoteError('');

    if (isGuid(lessonId) && isGuid(String(noteId)) && api.auth.getToken()) {
      try {
        await api.learning.deleteLessonNote(lessonId, noteId);
        setNotesList(prev => prev.filter(n => n.id !== noteId));
      } catch (err) {
        setNoteError(err.message || 'ჩანაწერის წაშლა ვერ მოხერხდა.');
      }
      return;
    }

    setNotesList(prev => {
      const next = prev.filter(n => n.id !== noteId);
      if (lessonId) {
        try { localStorage.setItem(`totc_lesson_notes_${lessonId}`, JSON.stringify(next)); } catch {}
      }
      return next;
    });
  };

  const handleSeekToTime = (seconds) => {
    const cleanSeconds = Math.max(0, Number(seconds || 0));
    setCurrentVideoTime(cleanSeconds);
    setSeekRequest({ seconds: cleanSeconds, nonce: Date.now() });
    setIsPlaying(true);
    videoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  useEffect(() => {
    const lessonId = activeLesson?.id;
    setCurrentVideoTime(Number(activeLesson?.lastWatchedPositionSeconds || 0));
    if (!lessonId || !activeLesson?.videoUrl || !isGuid(lessonId) || !api.auth.getToken()) {
      setLessonChapters([]);
      return;
    }
    let mounted = true;
    api.ai
      .getLessonAnalysis(lessonId)
      .then((res) => {
        if (mounted) {
          setLessonChapters(Array.isArray(res?.keyTimestamps) ? res.keyTimestamps : []);
        }
      })
      .catch(() => {
        if (mounted) setLessonChapters([]);
      });
    const handleAnalysisUpdated = (ev) => {
      if (ev?.detail?.lessonId === lessonId && Array.isArray(ev?.detail?.analysis?.keyTimestamps)) {
        setLessonChapters(ev.detail.analysis.keyTimestamps);
      }
    };
    window.addEventListener('totc-lesson-analysis-updated', handleAnalysisUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('totc-lesson-analysis-updated', handleAnalysisUpdated);
    };
  }, [activeLesson?.id, activeLesson?.videoUrl]);

  const handleGenerateChapters = async () => {
    const lessonId = activeLesson?.id;
    if (!lessonId || !isGuid(lessonId) || generatingChapters) return;
    if (!hasAiAccess) {
      setActiveTab('ai');
      return;
    }
    setGeneratingChapters(true);
    try {
      const res = await api.ai.analyzeLessonVideo(lessonId);
      setLessonChapters(Array.isArray(res?.keyTimestamps) ? res.keyTimestamps : []);
    } catch {
      setActiveTab('ai');
    } finally {
      setGeneratingChapters(false);
    }
  };

  const handleQuickBookmark = async (customText = '') => {
    const lessonId = activeLesson?.id;
    const secs = Math.max(0, Math.floor(currentVideoTime || 0));
    const tsLabel = formatSeconds(secs);
    const noteText = (customText || '').trim() || `📌 სწრაფი ჩანიშვნა (${tsLabel}-ზე)`;

    if (isGuid(lessonId) && api.auth.getToken()) {
      const saved = await api.learning.addLessonNote(lessonId, secs, noteText);
      setNotesList((prev) => [mapNoteDto(saved), ...prev]);
    } else {
      const localNote = {
        id: Date.now(),
        timestamp: tsLabel,
        seconds: secs,
        text: noteText,
      };
      setNotesList((prev) => {
        const next = [localNote, ...prev];
        if (lessonId) {
          try {
            localStorage.setItem(`totc_lesson_notes_${lessonId}`, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
    }
    return true;
  };

  const activeSecIdx = courseContent?.sections?.findIndex(s => s.lessons?.some(l => l.id === activeLesson?.id)) ?? -1;
  const isCurrentSectionLocked = activeSecIdx > 0 && !isSectionUnlocked(activeSecIdx);
  const prevSection = activeSecIdx > 0 ? courseContent?.sections?.[activeSecIdx - 1] : null;
  const prevSectionExam = prevSection?.lessons?.slice().reverse().find(l => l.lessonType === 'Quiz' || l.hasQuiz || l.title?.toLowerCase().includes('exam') || l.title?.toLowerCase().includes('quiz') || l.title?.toLowerCase().includes('გამოცდა'));

  const isExamLesson = Boolean(
    activeLesson?.lessonType === 'Quiz' || 
    (!activeLesson?.videoUrl && (activeLesson?.hasQuiz || activeLesson?.quiz)) ||
    activeLesson?.title?.toLowerCase().includes('exam') ||
    activeLesson?.title?.toLowerCase().includes('quiz') ||
    activeLesson?.title?.toLowerCase().includes('გამოცდა')
  );

  const isExamFocusActive = Boolean(
    activeTab === 'quiz' &&
    isExamStarted &&
    !quizResult &&
    !examTerminated &&
    cooldownRemainingSeconds <= 0
  );

  return (
    <div className="bg-[#FAFAFB] text-[#0B0719] min-h-screen font-sans antialiased">
      {/* Main Content Shell (full width without left sidebar) */}
      <div>
        {/* Top Header Bar */}
        <header className="fixed top-0 left-0 right-0 h-16 bg-[#FAFAFB]/95 backdrop-blur-xl shadow-[0_1px_10px_rgba(11,7,25,0.05)] border-b border-[#E4E4E7]/80 z-40 flex items-center justify-between px-3.5 sm:px-8 gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="flex items-center gap-2 text-left cursor-pointer shrink-0"
          >
            <BrandLogo
              variant="light"
              size="sm"
              customLogoUrl={settings?.logoUrl}
              siteName={settings?.siteName || 'UnarAi'}
              badgeLabel="PRO"
            />
          </button>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <NotificationBell currentUser={resolvedUser} setActivePage={setActivePage} />

            <UserAccountMenu
              currentUser={resolvedUser}
              activePage="course-player"
              setActivePage={setActivePage}
              onLogout={onLogout}
            />
          </div>
        </header>

        {/* Main Classroom Area */}
        <main className="relative pt-20 w-full px-3 sm:px-6 lg:px-8 bg-[#FAFAFB] min-h-screen overflow-x-clip">
          <div className="flex flex-col w-full pb-14 sm:pb-16">
            {/* Compact Classroom Status & Navigation Bar */}
            <PlayerStatusHeader
              isExamFocusActive={isExamFocusActive}
              triggerProctorToast={triggerProctorToast}
              setActivePage={setActivePage}
              activeSecIdx={activeSecIdx}
              courseContent={courseContent}
              activeCourse={activeCourse}
              activeLesson={activeLesson}
              authorName={authorName}
              currentProgressPercent={currentProgressPercent}
              completedCount={completedCount}
              allLessons={allLessons}
              completedLessonIds={completedLessonIds}
              isCourseFullyCompleted={isCourseFullyCompleted}
              handleLessonSwitch={handleLessonSwitch}
              loadEarnedCertificate={loadEarnedCertificate}
              setShowCompletionCelebration={setShowCompletionCelebration}
              handleCompleteCurrentLesson={handleCompleteCurrentLesson}
            />

            {/* Main Split Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Player & Interactive Tabs OR Dedicated Exam Environment (8 Cols) */}
              <div className="lg:col-span-8 flex flex-col gap-6">

          {/* Section Lock Barrier */}
          {isCurrentSectionLocked ? (
            <div className="rounded-[24px] overflow-hidden bg-slate-900 shadow-2xl p-8 lg:p-12 flex items-center justify-center border border-slate-800 text-center animate-in fade-in">
              <div className="space-y-4 max-w-lg">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mx-auto shadow-xl animate-pulse">
                  <Lock className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold uppercase tracking-wider inline-block">
                    🔒 მოდული ჩაკეტილია (Module Locked)
                  </span>
                  <h3 className="font-bold text-xl text-white">
                    {courseContent?.sections?.[activeSecIdx]?.title || 'Module Locked'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
                    შემდეგ მოდულზე წვდომის მისაღებად აუცილებელია წინა მოდულის ("{prevSection?.title || 'Preceding Module'}") ყველა გაკვეთილის გავლა და ფინალური გამოცდის ჩაბარება (მინიმუმ 70%).
                  </p>
                </div>
                {prevSectionExam && (
                  <button
                    onClick={() => handleLessonSwitch(prevSectionExam)}
                    className="px-6 py-3 rounded-full bg-totc-teal text-white hover:bg-totc-teal-dark font-bold text-xs shadow-lg transition-all inline-flex items-center gap-2 mt-2"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span>გადადით წინა მოდულის ფინალურ გამოცდაზე</span>
                  </button>
                )}
              </div>
            </div>
          ) : isCurrentLessonLocked ? (
            /* Lesson Lock Barrier */
            <div className="rounded-[24px] overflow-hidden bg-slate-900 shadow-2xl p-8 lg:p-12 flex items-center justify-center border border-slate-800 text-center animate-in fade-in">
              <div className="space-y-4 max-w-md">
                <div className="w-16 h-16 rounded-2xl bg-slate-800 text-slate-400 border border-slate-700 flex items-center justify-center mx-auto shadow-lg">
                  <Lock className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-xl text-white">ლექცია დაბლოკილია</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    თქვენ ჯერ არ გაგივლიათ წინა ლექცია. წინა მასალების (ვიდეო, ქვიზი) გავლის შემდეგ ეს გაკვეთილი გაიხსნება.
                  </p>
                </div>
                {allLessons.findIndex(l => l.id === activeLesson?.id) > 0 && (
                  <button
                    onClick={() => {
                      const idx = allLessons.findIndex(l => l.id === activeLesson?.id);
                      handleLessonSwitch(allLessons[idx - 1]);
                    }}
                    className="px-5 py-2.5 rounded-full bg-totc-teal text-white hover:bg-totc-teal-dark font-bold text-xs shadow-md transition-all inline-flex items-center gap-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>გადასვლა წინა ლექციაზე</span>
                  </button>
                )}
              </div>
            </div>
          ) : isExamLesson ? (
            <PlayerExamHeroView
              courseContent={courseContent}
              activeSecIdx={activeSecIdx}
              activeLesson={activeLesson}
              quizData={quizData}
              quizResult={quizResult}
              completedLessonIds={completedLessonIds}
              cooldownRemainingSeconds={cooldownRemainingSeconds}
              formatCooldownTime={formatCooldownTime}
              allLessons={allLessons}
              handleLessonSwitch={handleLessonSwitch}
              moduleUnlockNotice={moduleUnlockNotice}
              setModuleUnlockNotice={setModuleUnlockNotice}
              successNotice={successNotice}
              setActiveTab={setActiveTab}
              isExamStarted={isExamStarted}
              handleStartExam={handleStartExam}
              examStrikes={examStrikes}
              examTimerSeconds={examTimerSeconds}
              formatExamTime={formatExamTime}
              isFullscreenExam={isFullscreenExam}
              toggleFullscreenExam={toggleFullscreenExam}
              proctorToast={proctorToast}
              triggerProctorToast={triggerProctorToast}
              selectedAnswers={selectedAnswers}
              handleSelectOption={handleSelectOption}
              examTerminated={examTerminated}
              handleSubmitQuiz={handleSubmitQuiz}
              isSubmittingQuiz={isSubmittingQuiz}
              handleRetakeQuiz={handleRetakeQuiz}
              examQuestionIdx={examQuestionIdx}
              handleExamQuestionIdxChange={handleExamQuestionIdxChange}
              loadEarnedCertificate={loadEarnedCertificate}
              setShowCompletionCelebration={setShowCompletionCelebration}
              hasRatedActiveLesson={hasRatedActiveLesson}
              activeLessonLiveRating={activeLessonLiveRating}
              ratingSseStatus={ratingSseStatus}
            />
          ) : (
            /* Standard Video Lecture / Lab Environment */
            <>
              {/* Video Container OR Exam Focus Mode Lock Banner */}
              {isExamFocusActive ? (
                <div className="rounded-2xl bg-gradient-to-r from-[#F4F4F6] via-white to-[#F4F4F6] border border-[#7C3AED]/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-sm">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0B0719]">
                        🔒 საგამოცდო ფოკუს-რეჟიმი აქტიურია
                      </p>
                      <p className="text-xs text-[#464555] leading-relaxed">
                        გამოცდის მსვლელობისას ლექციის ვიდეო, AI სტუდია, კონსპექტი და კურსში ძებნა დროებით დაბლოკილია.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-3 py-1.5 rounded-xl bg-[#E4E4E9] text-[#6D28D9] text-xs font-mono font-bold">
                      ⏱️ {formatExamTime(examTimerSeconds)}
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                      {examStrikes}/3
                    </span>
                  </div>
                </div>
              ) : (
                <div ref={videoSectionRef} className="relative group">
                  <div className="absolute -inset-1 rounded-[28px] bg-gradient-to-r from-totc-teal/20 via-cyan-500/10 to-indigo-500/20 blur-xl opacity-60 pointer-events-none" />
                  <div
                    onContextMenu={(e) => e.preventDefault()}
                    className="relative w-full rounded-2xl sm:rounded-[24px] overflow-hidden bg-black shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)] aspect-video flex items-center justify-center border border-white/10 ring-1 ring-white/5"
                  >
                    <BunnyPlayer
                      key={activeLesson?.id || activeLesson?.videoUrl || 'no-lesson'}
                      src={resolveVideoUrl(activeLesson?.videoUrl)}
                      title={activeLesson?.title}
                      moduleTitle={courseContent?.sections?.find(s => s.lessons?.some(l => l.id === activeLesson?.id))?.title}
                      currentUser={currentUser}
                      courseId={courseData?.id || targetCourseId || courseId}
                      lessonId={activeLesson?.id}
                      initialTime={activeLesson?.lastWatchedPositionSeconds || 0}
                      seekTo={seekRequest}
                      hasAiAccess={hasAiAccess}
                      forcePause={isExamFocusActive}
                      chapters={lessonChapters}
                      onGenerateChapters={handleGenerateChapters}
                      generatingChapters={generatingChapters}
                      onRequireAiPro={() => {
                        setActivePage('membership');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      onTimeUpdate={(seconds) => {
                        setCurrentVideoTime(seconds);
                        if (activeLesson?.id) {
                          activeLesson.lastWatchedPositionSeconds = seconds;
                        }
                      }}
                      onEnded={() => {
                        if (activeLesson?.id) {
                          handleCompleteCurrentLesson({
                            autoAdvance: Boolean(currentUser?.autoPlayNextLesson),
                            showRatingPrompt: !currentUser?.autoPlayNextLesson,
                          });
                        }
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Active Lecture Info & Completion Bar (Hidden during Exam Focus Mode) */}
              {!isExamFocusActive && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white p-3.5 sm:p-5 rounded-2xl border border-[#E2E8F0] shadow-totc-card">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold text-[#7C3AED] uppercase tracking-wider bg-[#F4F4F6] px-2.5 py-0.5 rounded-full border border-[#7C3AED]/25">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#7C3AED]" />
                        აქტიური გაკვეთილი
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F4F4F6] border border-[#E2E8F0] text-[#464555] text-[10px] font-semibold">
                        {activeLesson?.lessonType === 'Assignment' ? 'დავალება' : 'ვიდეო ლექცია'}
                      </span>
                      {activeLessonLiveRating.ratingsCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 text-[#B45309] text-[10px] font-bold">
                          <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                          <span>{activeLessonLiveRating.averageRating.toFixed(1)}</span>
                          <span>({activeLessonLiveRating.ratingsCount})</span>
                        </span>
                      )}
                    </div>
                    <h1 className="font-bold text-base sm:text-xl text-[#0B0719] tracking-tight leading-snug">
                      {activeLesson?.title || 'ლექცია'}
                    </h1>
                  </div>

                  <div className="flex items-center shrink-0">
                    {completedLessonIds.has(activeLesson?.id) ? (
                      <div className="w-full sm:w-auto justify-center px-4 py-2 sm:py-2.5 rounded-xl bg-[#ECFDF5] text-[#006C49] border border-[#10B981]/30 text-xs font-bold flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#10B981]" />
                        <span>დასრულებულია</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleCompleteCurrentLesson({ autoAdvance: false, showRatingPrompt: true })}
                        className="w-full sm:w-auto justify-center px-4 sm:px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold transition-all shadow-totc-float flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle className="w-4 h-4" />
                        <span>დასრულებულად მონიშვნა</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Completion-Gated Celebratory Prompt OR Persistent Interactive 5-Star Lesson Rating Card */}
              {justFinishedLesson && justFinishedLesson.lesson?.id === activeLesson?.id ? (
                <LessonRatingWidget
                  lesson={justFinishedLesson.lesson}
                  liveRating={activeLessonLiveRating}
                  isCompleted={true}
                  variant="celebration"
                  sseStatus={ratingSseStatus}
                  nextLesson={justFinishedLesson.nextLesson}
                  isLastLesson={justFinishedLesson.isLastLesson}
                  onNextLesson={() => {
                    const next = justFinishedLesson.nextLesson;
                    setJustFinishedLesson(null);
                    if (next) handleLessonSwitch(next);
                  }}
                  onOpenCertificate={() => {
                    setJustFinishedLesson(null);
                    loadEarnedCertificate();
                    setShowCompletionCelebration(true);
                  }}
                  onDismiss={() => setJustFinishedLesson(null)}
                />
              ) : activeLesson && completedLessonIds.has(activeLesson.id) && !hasRatedActiveLesson ? (
                <LessonRatingWidget
                  lesson={activeLesson}
                  liveRating={activeLessonLiveRating}
                  isCompleted={true}
                  variant="card"
                  sseStatus={ratingSseStatus}
                />
              ) : null}

              {/* Course-wide Word & Moment Search Bar (Hidden during Exam Focus Mode) */}
              {!isExamFocusActive && (
                <CourseSearchBar
                  courseContent={courseContent}
                  activeCourse={activeCourse}
                  activeLesson={activeLesson}
                  allLessons={allLessons}
                  courseSearchQuery={courseSearchQuery}
                  setCourseSearchQuery={setCourseSearchQuery}
                  courseSearchResults={courseSearchResults}
                  setCourseSearchResults={setCourseSearchResults}
                  isSearchingCourse={isSearchingCourse}
                  setIsSearchingCourse={setIsSearchingCourse}
                  hasSearchedCourse={hasSearchedCourse}
                  setHasSearchedCourse={setHasSearchedCourse}
                  handleLessonSwitch={handleLessonSwitch}
                  handleSeekToTime={handleSeekToTime}
                />
              )}

              {/* Module Unlocked Banner */}
              {moduleUnlockNotice && (
                <div className="p-5 bg-gradient-to-r from-emerald-950/60 via-teal-950/40 to-slate-900 border border-emerald-500/50 rounded-2xl shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-in zoom-in-95">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0 shadow">
                      <Award className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-white flex items-center gap-2">
                        <span>🎉 გილოცავთ! თქვენ წარმატებით ჩააბარეთ მოდულის ფინალური გამოცდა ({moduleUnlockNotice.score}%)</span>
                      </h4>
                      <p className="text-xs text-emerald-300/90 mt-0.5">
                        {moduleUnlockNotice.currentModuleTitle} დასრულებულია. შემდეგი მოდული (<strong>{moduleUnlockNotice.nextModuleTitle}</strong>) განბლოკილია!
                      </p>
                    </div>
                  </div>
                  {moduleUnlockNotice.nextLesson && (
                    <button
                      onClick={() => {
                        handleLessonSwitch(moduleUnlockNotice.nextLesson);
                        setModuleUnlockNotice(null);
                      }}
                      className="px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md transition-all shrink-0 flex items-center gap-2"
                    >
                      <span>გადადით შემდეგ მოდულზე</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {successNotice && (
                <div className="p-3.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold rounded-xl flex items-center gap-2 animate-in fade-in">
                  <Sparkles className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>{successNotice}</span>
                </div>
              )}

              {/* Interactive Learning Studio & AI Workspace Tabs */}
              <div className="rounded-2xl p-3 sm:p-6 bg-white border border-[#E2E8F0] shadow-totc-card transition-all duration-300 space-y-5 sm:space-y-6">
                <div className="flex flex-wrap items-center border-b border-[#E2E8F0] gap-1.5 sm:gap-2 pb-3.5 text-[11px] sm:text-[13px] font-semibold">
                  {isExamFocusActive ? (
                    <div className="w-full flex items-center justify-between gap-2">
                      <span className="px-3 py-1.5 rounded-xl bg-[#7C3AED] text-white font-bold inline-flex items-center gap-2 shadow-sm">
                        <HelpCircle className="w-4 h-4 text-white" />
                        <span>გამოცდა / ქვიზი — მიმდინარე სესია</span>
                      </span>
                      <span className="text-[11px] text-[#464555] font-medium">
                        სხვა ჩანართები დროებით დაბლოკილია
                      </span>
                    </div>
                  ) : (hasAiAccess
                    ? [
                        { id: 'ai', label: 'სასწავლო სტუდია', icon: Bot, badge: null, isAiTab: true },
                        { id: 'overview', label: 'მიმოხილვა', icon: BookOpen, badge: null },
                        { 
                          id: 'quiz', 
                          label: 'გამოცდა / ქვიზი', 
                          icon: HelpCircle, 
                          badge: (quizData?.questions?.length || activeLesson?.quiz?.questions?.length || (activeLesson?.hasQuiz ? 1 : 0)) || null 
                        },
                        { 
                          id: 'resources', 
                          label: 'რესურსები', 
                          icon: Download, 
                          badge: activeLesson?.resources?.length > 0 
                            ? `${activeLesson.resources.length} ფაილი` 
                            : (activeLesson?.id === 'les-1' ? '2 ფაილი' : null) 
                        },
                        { id: 'qa', label: 'კითხვა-პასუხი', icon: MessageSquare, badge: questionsList.length },
                        { id: 'notes', label: 'ჩანაწერები', icon: FileText, badge: notesList.length },
                      ]
                    : [
                        { id: 'overview', label: 'მიმოხილვა', icon: BookOpen, badge: null },
                        { 
                          id: 'quiz', 
                          label: 'გამოცდა / ქვიზი', 
                          icon: HelpCircle, 
                          badge: (quizData?.questions?.length || activeLesson?.quiz?.questions?.length || (activeLesson?.hasQuiz ? 1 : 0)) || null 
                        },
                        { 
                          id: 'resources', 
                          label: 'რესურსები', 
                          icon: Download, 
                          badge: activeLesson?.resources?.length > 0 
                            ? `${activeLesson.resources.length} ფაილი` 
                            : (activeLesson?.id === 'les-1' ? '2 ფაილი' : null) 
                        },
                        { id: 'qa', label: 'კითხვა-პასუხი', icon: MessageSquare, badge: questionsList.length },
                        { id: 'notes', label: 'ჩანაწერები', icon: FileText, badge: notesList.length },
                        { id: 'ai', label: 'სასწავლო სტუდია', icon: Bot, badge: null, isAiTab: true },
                      ]
                  ).map(tab => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    if (tab.isAiTab) {
                      return (
                        <button
                          key={tab.id}
                          onClick={() => setActiveTab(tab.id)}
                          className={`${hasAiAccess ? '' : 'xl:ml-auto '}px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer border ${
                            isActive
                              ? 'bg-[#7C3AED] text-white font-bold border-[#6D28D9] shadow-totc-float'
                              : 'bg-[#F4F4F6] hover:bg-[#E0E7FF] text-[#7C3AED] border-[#C7C4D8]/60'
                          }`}
                        >
                          {hasAiAccess ? (
                            <Sparkles className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-[#7C3AED]'}`} />
                          ) : (
                            <Lock className={`w-3.5 h-3.5 ${isActive ? 'text-amber-300' : 'text-[#7C3AED]'}`} />
                          )}
                          <span>{tab.label}</span>
                          {!hasAiAccess && (
                            <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold uppercase tracking-wider leading-none ${
                              isActive ? 'bg-white/20 text-white' : 'bg-[#7C3AED] text-white'
                            }`}>
                              PRO
                            </span>
                          )}
                        </button>
                      );
                    }

                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#7C3AED] text-white font-bold shadow-sm'
                            : 'text-[#464555] hover:text-[#0B0719] hover:bg-[#F4F4F6] border border-transparent'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#464555]'}`} />
                        <span>{tab.label}</span>
                        {tab.badge !== null && (
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                            isActive ? 'bg-white/20 text-white font-bold' : 'bg-[#EEEEF2] text-[#6D28D9] font-semibold'
                          }`}>
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* If current lesson is locked */}
                {isCurrentLessonLocked ? (
                  <div className="p-10 text-center bg-slate-800/60 rounded-2xl border border-slate-700/60 space-y-3 animate-in fade-in">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
                      <Lock className="w-6 h-6" />
                    </div>
                    <h4 className="font-bold text-base text-white">მასალები და ქვიზი დაბლოკილია</h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                      ამ ლექციის ქვიზზე, გადმოსაწერ რესურსებსა და მასალებზე წვდომა შეზღუდულია, სანამ წინა ლექციას არ გაივლით და არ მონიშნავთ დასრულებულად.
                    </p>
                  </div>
                ) : (
                  <>
                    {activeTab === 'overview' && (
                      <LessonOverviewTab
                        activeLesson={activeLesson}
                        liveRating={activeLessonLiveRating}
                        showAiPromo={!hasAiAccess && aiStatus?.isEnabled !== false && aiStatus?.requiresAiSubscription !== false}
                        setActivePage={setActivePage}
                      />
                    )}

                    {activeTab === 'quiz' && (
                      <ExamEnvironmentView
                        quizData={quizData}
                        cooldownRemainingSeconds={cooldownRemainingSeconds}
                        formatCooldownTime={formatCooldownTime}
                        quizResult={quizResult}
                        activeLesson={activeLesson}
                        allLessons={allLessons}
                        handleLessonSwitch={handleLessonSwitch}
                        setActiveTab={setActiveTab}
                        isExamStarted={isExamStarted}
                        handleStartExam={handleStartExam}
                        examStrikes={examStrikes}
                        examTimerSeconds={examTimerSeconds}
                        formatExamTime={formatExamTime}
                        isFullscreenExam={isFullscreenExam}
                        toggleFullscreenExam={toggleFullscreenExam}
                        proctorToast={proctorToast}
                        triggerProctorToast={triggerProctorToast}
                        selectedAnswers={selectedAnswers}
                        handleSelectOption={handleSelectOption}
                        examTerminated={examTerminated}
                        handleSubmitQuiz={handleSubmitQuiz}
                        isSubmittingQuiz={isSubmittingQuiz}
                        handleRetakeQuiz={handleRetakeQuiz}
                        courseContent={courseContent}
                        controlledQuestionIdx={examQuestionIdx}
                        setControlledQuestionIdx={handleExamQuestionIdxChange}
                        loadEarnedCertificate={loadEarnedCertificate}
                        setShowCompletionCelebration={setShowCompletionCelebration}
                      />
                    )}

                    {activeTab === 'resources' && (
                      <LessonResourcesTab activeLesson={activeLesson} resolveVideoUrl={resolveVideoUrl} />
                    )}

                    {activeTab === 'qa' && (
                      <LessonQaTab
                        questionsList={questionsList}
                        newQuestionText={newQuestionText}
                        setNewQuestionText={setNewQuestionText}
                        includeTimestampInQuestion={includeTimestampInQuestion}
                        setIncludeTimestampInQuestion={setIncludeTimestampInQuestion}
                        currentVideoTime={currentVideoTime}
                        handleAddQuestion={handleAddQuestion}
                        handleSeekToTime={handleSeekToTime}
                        formatSeconds={formatSeconds}
                      />
                    )}

                    {activeTab === 'notes' && (
                      <LessonNotesTab
                        notesList={notesList}
                        newNoteText={newNoteText}
                        setNewNoteText={setNewNoteText}
                        currentVideoTime={currentVideoTime}
                        handleAddNote={handleAddNote}
                        handleDeleteNote={handleDeleteNote}
                        isSavingNote={isSavingNote}
                        noteError={noteError}
                        handleSeekToTime={handleSeekToTime}
                        formatSeconds={formatSeconds}
                      />
                    )}

                    {activeTab === 'ai' && (
                      <Suspense
                        fallback={
                          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 flex items-center justify-center gap-2.5 text-xs font-bold text-[#464555]">
                            <Loader2 className="w-4 h-4 animate-spin text-[#6D28D9]" />
                            <span>AI სტუდია იტვირთება...</span>
                          </div>
                        }
                      >
                      <LessonAiMentorTab
                        courseId={activeCourse?.id}
                        lessonId={activeLesson?.id}
                        lessonTitle={activeLesson?.title}
                        hasVideo={Boolean(activeLesson?.videoUrl)}
                        canRefreshMaterials={currentUser?.role === 'Admin' || currentUser?.role === 'Instructor'}
                        currentVideoTime={currentVideoTime}
                        handleSeekToTime={handleSeekToTime}
                        formatSeconds={formatSeconds}
                        setActivePage={setActivePage}
                        onSaveSummaryToNotes={async (summaryContent, targetSeconds = null) => {
                          if (!activeLesson?.id) return false;
                          const secs = Math.max(0, Math.floor(targetSeconds !== null ? targetSeconds : (currentVideoTime || 0)));
                          try {
                            if (isGuid(activeLesson.id) && api.auth.getToken()) {
                              const saved = await api.learning.addLessonNote(activeLesson.id, secs, summaryContent);
                              setNotesList(prev => [mapNoteDto(saved), ...prev]);
                            } else {
                              const localNote = {
                                id: Date.now(),
                                timestamp: formatSeconds(secs),
                                seconds: secs,
                                text: summaryContent,
                              };
                              setNotesList(prev => {
                                const next = [localNote, ...prev];
                                try { localStorage.setItem(`totc_lesson_notes_${activeLesson.id}`, JSON.stringify(next)); } catch {}
                                return next;
                              });
                            }
                            return true;
                          } catch {
                            return false;
                          }
                        }}
                      />
                      </Suspense>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Column: Player Curriculum Sidebar (4 Cols) */}
        <PlayerCurriculumSidebar
          courseContent={courseContent}
          allLessons={allLessons}
          isOpenAccessCourse={isOpenAccessCourse}
          isCourseFullyCompleted={isCourseFullyCompleted}
          loadEarnedCertificate={loadEarnedCertificate}
          setShowCompletionCelebration={setShowCompletionCelebration}
          isSectionUnlocked={isSectionUnlocked}
          isLessonUnlocked={isLessonUnlocked}
          activeLesson={activeLesson}
          completedLessonIds={completedLessonIds}
          liveRatingsByLesson={liveRatingsByLesson}
          handleLessonSwitch={handleLessonSwitch}
          isExamFocusActive={isExamFocusActive}
          currentVideoTime={currentVideoTime}
          onQuickBookmark={handleQuickBookmark}
        />

      </div>
          </div>
        </main>
      </div>

      {/* Completion & Certificate Celebration Modal + Proctor Strike Modal */}
      <CourseCompletionModal
        strikeModal={strikeModal}
        setStrikeModal={setStrikeModal}
        handleRetakeQuiz={handleRetakeQuiz}
        showCompletionCelebration={showCompletionCelebration}
        setShowCompletionCelebration={setShowCompletionCelebration}
        earnedCertificate={earnedCertificate}
        resolvedUser={resolvedUser}
        courseContent={courseContent}
        activeCourse={activeCourse}
        copiedCertLink={copiedCertLink}
        handleCopyCertLink={handleCopyCertLink}
        handleDownloadPdf={handleDownloadPdf}
        setActivePage={setActivePage}
      />

    </div>
  );
}
