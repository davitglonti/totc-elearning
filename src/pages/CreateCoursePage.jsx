import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, ArrowRight, BookOpen, Save, Sparkles, RefreshCw, AlertCircle, CheckCircle, X, FileText, Layers
} from 'lucide-react';
import { api } from '../services/api';
import { CourseMetadataForm, CurriculumBuilder } from '../components/course-builder';
import TotcPortalShell from '../components/common/TotcPortalShell';

export default function CreateCoursePage({ currentUser, courseToEdit, setActivePage, setSelectedCourse, onLogout }) {
  const isEditing = Boolean(courseToEdit);
  const targetCourseId = courseToEdit?.id || courseToEdit?.courseId;

  const [categories, setCategories] = useState([]);
  const [loadingCourse, setLoadingCourse] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [builderStep, setBuilderStep] = useState('details'); // 'details' | 'curriculum'
  const [curriculumSearch, setCurriculumSearch] = useState('');
  const [validationErrors, setValidationErrors] = useState({});
  const [validationFocusTarget, setValidationFocusTarget] = useState(null);

  const clearValidationError = (key) => {
    setValidationErrors((prev) => (prev[key] ? { ...prev, [key]: false } : prev));
  };

  // Course Essentials
  const [title, setTitle] = useState(courseToEdit?.title || '');
  const [description, setDescription] = useState(courseToEdit?.description || '');
  const [categoryId, setCategoryId] = useState(courseToEdit?.categoryId || '');
  const [level, setLevel] = useState(courseToEdit?.level || 'Beginner');
  const [price, setPrice] = useState(courseToEdit?.price ? String(courseToEdit.price).replace('$', '') : '99');
  const [thumbnailUrl, setThumbnailUrl] = useState(courseToEdit?.thumbnailUrl || '/assets/explore_row_1.png');
  const [isPublished, setIsPublished] = useState(courseToEdit?.isPublished ?? true);
  const [approvalStatus, setApprovalStatus] = useState(courseToEdit?.approvalStatus || 'Approved');
  const [rejectionReason, setRejectionReason] = useState(courseToEdit?.rejectionReason || null);
  const [isOpenAccess, setIsOpenAccess] = useState(courseToEdit?.isOpenAccess ?? false);

  // Curriculum Builder (Modules & Lectures)
  const [sections, setSections] = useState([
    {
      id: 'sec-1',
      title: '',
      orderIndex: 1,
      lessons: [
        {
          id: 'les-1',
          title: '',
          videoUrl: '',
          durationMinutes: 0,
          contentText: '',
          isFreePreview: false,
          lessonType: 'Video',
          orderIndex: 1,
          resources: [],
          quiz: null
        }
      ]
    }
  ]);

  // Load real categories from API
  useEffect(() => {
    async function loadCategories() {
      try {
        const cats = await api.courses.getCategories();
        setCategories(cats || []);
        if (cats && cats.length > 0 && !categoryId) {
          setCategoryId(cats[0].id);
        }
      } catch (err) {
        console.warn('Could not load categories:', err);
      }
    }
    loadCategories();
  }, []);

  // If in Edit Mode, fetch the full existing course structure from backend
  useEffect(() => {
    if (!targetCourseId) return;

    let isMounted = true;
    setLoadingCourse(true);

    api.instructor.getCourseForEdit(targetCourseId)
      .then(data => {
        if (!isMounted || !data) return;
        setTitle(data.title || '');
        setDescription(data.description || '');
        if (data.categoryId) setCategoryId(data.categoryId);
        if (data.level) setLevel(data.level);
        if (data.price !== undefined) setPrice(String(data.price));
        if (data.thumbnailUrl) setThumbnailUrl(data.thumbnailUrl);
        setIsPublished(data.isPublished);
        setApprovalStatus(data.approvalStatus || 'Approved');
        setRejectionReason(data.rejectionReason || null);
        setIsOpenAccess(!!data.isOpenAccess);

        if (data.sections && data.sections.length > 0) {
          const mappedSections = data.sections.map(s => ({
            id: s.id,
            title: s.title,
            orderIndex: s.orderIndex,
            lessons: (s.lessons || []).map(l => ({
              id: l.id,
              title: l.title,
              videoUrl: l.videoUrl || '',
              durationMinutes: l.durationMinutes || 15,
              contentText: l.contentText || '',
              isFreePreview: !!l.isFreePreview,
              lessonType: l.lessonType || 'Video',
              orderIndex: l.orderIndex,
              resources: l.resources || [],
              aiTranscript: '',
              aiTranscriptFile: '',
              quiz: l.quiz ? {
                id: l.quiz.id,
                title: l.quiz.title || `ცოდნის შემოწმება: ${l.title}`,
                description: l.quiz.description || 'შეამოწმეთ ამ ლექციის მასალის ათვისების დონე.',
                passingScorePercentage: l.quiz.passingScorePercentage || 70,
                questions: (l.quiz.questions || []).map(q => ({
                  id: q.id || `q-${Math.random()}`,
                  questionText: q.questionText || '',
                  explanation: q.explanation || '',
                  options: (q.options || []).map(opt => ({
                    id: opt.id || `opt-${Math.random()}`,
                    optionText: opt.optionText || '',
                    isCorrect: !!opt.isCorrect
                  }))
                }))
              } : null
            }))
          }));
          setSections(mappedSections);

          // Hydrate cached AI transcripts for already-analyzed lessons (0 tokens)
          const lessonsWithVideos = mappedSections.flatMap((s, sIdx) =>
            (s.lessons || []).map((l, lIdx) => ({ l, sIdx, lIdx }))
          ).filter(({ l }) => l.id && !String(l.id).startsWith('les-') && l.videoUrl);

          if (lessonsWithVideos.length > 0) {
            Promise.allSettled(
              lessonsWithVideos.map(({ l }) => api.ai.getLessonAnalysis(l.id))
            ).then((results) => {
              if (!isMounted) return;
              const hydratedById = {};
              results.forEach((r, idx) => {
                if (r.status === 'fulfilled' && r.value?.transcriptText) {
                  hydratedById[lessonsWithVideos[idx].l.id] = r.value;
                }
              });
              if (Object.keys(hydratedById).length > 0) {
                setSections(prev => prev.map(sec => ({
                  ...sec,
                  lessons: (sec.lessons || []).map(les => {
                    const hit = hydratedById[les.id];
                    return hit ? {
                      ...les,
                      aiTranscript: hit.transcriptText,
                      aiTranscriptFile: hit.transcriptFileName || les.aiTranscriptFile || ''
                    } : les;
                  })
                })));
              }
            });
          }
        }
      })
      .catch(err => {
        console.warn('Could not load full course for editing:', err.message);
        setErrorMessage('კურსის დეტალების ჩატვირთვა ვერ მოხერხდა: ' + err.message);
      })
      .finally(() => {
        if (isMounted) setLoadingCourse(false);
      });

    return () => { isMounted = false; };
  }, [targetCourseId]);

  // Section Management
  const handleAddSection = () => {
    setSections(prev => {
      const newSecNum = prev.length + 1;
      return [
        ...prev,
        {
          id: `sec-${Date.now()}`,
          title: '',
          orderIndex: newSecNum,
          lessons: [
            {
              id: `les-${Date.now()}`,
              title: '',
              videoUrl: '',
              durationMinutes: 0,
              contentText: '',
              isFreePreview: false,
              lessonType: 'Video',
              orderIndex: 1,
              resources: [],
              quiz: null
            }
          ]
        }
      ];
    });
  };

  const handleRemoveSection = (secIndex) => {
    setSections(prev => {
      if (prev.length <= 1) {
        alert('კურსი უნდა შეიცავდეს მინიმუმ ერთ მოდულს.');
        return prev;
      }
      return prev.filter((_, idx) => idx !== secIndex);
    });
  };

  const handleSectionTitleChange = (secIndex, val) => {
    clearValidationError(`section-${secIndex}-title`);
    setSections(prev => prev.map((s, idx) => idx === secIndex ? { ...s, title: val } : s));
  };

  const handleMoveSection = (secIndex, delta) => {
    setSections(prev => {
      const target = secIndex + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(secIndex, 1);
      copy.splice(target, 0, moved);
      return copy.map((s, idx) => ({ ...s, orderIndex: idx + 1 }));
    });
  };

  const handleMoveLesson = (secIndex, lesIndex, delta) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== secIndex) return sec;
      const target = lesIndex + delta;
      if (target < 0 || target >= sec.lessons.length) return sec;
      const copy = [...sec.lessons];
      const [moved] = copy.splice(lesIndex, 1);
      copy.splice(target, 0, moved);
      return {
        ...sec,
        lessons: copy.map((l, idx) => ({ ...l, orderIndex: idx + 1 }))
      };
    }));
  };

  // Lesson Management within Section
  const handleAddLesson = (secIndex) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== secIndex) return sec;
      const newLesNum = (sec.lessons?.length || 0) + 1;
      return {
        ...sec,
        lessons: [
          ...(sec.lessons || []),
          {
            id: `les-${Date.now()}`,
            title: '',
            videoUrl: '',
            durationMinutes: 0,
            contentText: '',
            isFreePreview: false,
            lessonType: 'Video',
            orderIndex: newLesNum,
            resources: [],
            quiz: null
          }
        ]
      };
    }));
  };

  const handleAddFinalExam = (secIndex) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== secIndex) return sec;
      const newLesNum = (sec.lessons?.length || 0) + 1;
      return {
        ...sec,
        lessons: [
          ...(sec.lessons || []),
          {
            id: `les-${Date.now()}`,
            title: '',
            videoUrl: '',
            durationMinutes: 0,
            contentText: '',
            isFreePreview: false,
            lessonType: 'Quiz',
            orderIndex: newLesNum,
            resources: [],
            quiz: {
              title: '',
              description: '',
              passingScorePercentage: 70,
              questions: [
                {
                  id: `q-${Date.now()}-1`,
                  questionText: 'რა არის ამ მოდულის ძირითადი საკვანძო პრინციპი?',
                  explanation: 'სწორი პასუხი წარმოადგენს მოდულის მთავარ არქიტექტურულ პრინციპს.',
                  options: [
                    { id: `opt-${Date.now()}-1`, optionText: 'მთავარი არქიტექტურული პრინციპი და სტანდარტი', isCorrect: true },
                    { id: `opt-${Date.now()}-2`, optionText: 'არასწორი ვარიანტი A', isCorrect: false },
                    { id: `opt-${Date.now()}-3`, optionText: 'არასწორი ვარიანტი B', isCorrect: false },
                    { id: `opt-${Date.now()}-4`, optionText: 'არასწორი ვარიანტი C', isCorrect: false }
                  ]
                }
              ]
            }
          }
        ]
      };
    }));
  };

  const handleRemoveLesson = (secIndex, lesIndex) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== secIndex) return sec;
      if (sec.lessons.length <= 1) {
        alert('მოდული უნდა შეიცავდეს მინიმუმ ერთ ლექციას.');
        return sec;
      }
      return {
        ...sec,
        lessons: sec.lessons.filter((_, lI) => lI !== lesIndex)
      };
    }));
  };

  const handleLessonChange = (secIndex, lesIndex, field, value) => {
    if (field === 'title') clearValidationError(`lesson-${secIndex}-${lesIndex}-title`);
    if (field === 'contentText') clearValidationError(`lesson-${secIndex}-${lesIndex}-content`);
    if (field === 'videoUrl' && value) clearValidationError(`lesson-${secIndex}-${lesIndex}-video`);
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== secIndex) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lesIndex) return les;
          return {
            ...les,
            [field]: value
          };
        })
      };
    }));
  };

  // Custom Course Artwork Upload State & Handler
  const [uploadingArtwork, setUploadingArtwork] = useState(false);
  const handleArtworkUpload = async (file) => {
    if (!file) return;
    setUploadingArtwork(true);
    try {
      const res = await api.instructor.uploadMedia(file, true);
      const savedUrl = res.url?.startsWith('/') ? res.url : `/${res.url}`;
      setThumbnailUrl(res.url ? savedUrl : res.url);
      setSuccessMessage('✓ კურსის გარეკანის სურათი წარმატებით აიტვირთა!');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      console.error('Artwork upload error:', err);
      alert('სურათის ატვირთვა ვერ მოხერხდა: ' + (err.message || 'ქსელის შეცდომა'));
    } finally {
      setUploadingArtwork(false);
    }
  };

  // Downloadable Materials / Lesson Resources Upload State & Handlers
  const [uploadingResourceKey, setUploadingResourceKey] = useState(null);

  const handleResourceUpload = async (sIdx, lIdx, file) => {
    if (!file) return;
    const itemKey = `${sIdx}-${lIdx}`;
    setUploadingResourceKey(itemKey);

    try {
      const res = await api.instructor.uploadMedia(file, false);
      const fullUrl = res.url?.startsWith('/') ? res.url : (res.url || '');

      const sizeStr = file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

      let fType = 'დოკუმენტი';
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'pdf') fType = 'PDF დოკუმენტი';
      else if (['zip', 'rar', 'tar', 'gz', '7z'].includes(ext)) fType = 'არქივი (ZIP)';
      else if (['js', 'jsx', 'ts', 'tsx', 'py', 'cs', 'java', 'html', 'css', 'json'].includes(ext)) fType = 'საწყისი კოდი';
      else if (['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) fType = 'სურათი';

      const newResource = {
        id: `res-${Date.now()}`,
        name: file.name,
        fileUrl: fullUrl,
        size: sizeStr,
        type: fType,
        desc: `ლექციის დანართი (${sizeStr})`
      };

      setSections(prev => prev.map((sec, sI) => {
        if (sI !== sIdx) return sec;
        return {
          ...sec,
          lessons: sec.lessons.map((les, lI) => {
            if (lI !== lIdx) return les;
            return {
              ...les,
              resources: [...(les.resources || []), newResource]
            };
          })
        };
      }));
    } catch (err) {
      console.error('Resource upload failed:', err);
      alert('ფაილის ატვირთვა ვერ მოხერხდა: ' + (err.message || 'ქსელის შეცდომა'));
    } finally {
      setUploadingResourceKey(null);
    }
  };

  const handleRemoveResource = (sIdx, lIdx, rIdx) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx) return les;
          return {
            ...les,
            resources: (les.resources || []).filter((_, idx) => idx !== rIdx)
          };
        })
      };
    }));
  };

  // Knowledge Check Quiz Builder Handlers per Lesson
  const [expandedQuizKey, setExpandedQuizKey] = useState(null);

  const handleToggleQuiz = (sIdx, lIdx) => {
    const itemKey = `${sIdx}-${lIdx}`;
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx) return les;
          if (les.quiz) {
            if (window.confirm('დარწმუნებული ხართ, რომ გსურთ ამ ლექციიდან ტესტის წაშლა?')) {
              if (expandedQuizKey === itemKey) setExpandedQuizKey(null);
              return { ...les, quiz: null };
            }
            return les;
          } else {
            setExpandedQuizKey(itemKey);
            return {
              ...les,
              quiz: {
                title: `ცოდნის შემოწმება: ${les.title || 'ლექციის ტესტი'}`,
                description: 'უპასუხეთ კითხვებს ლექციის მასალის შესამოწმებლად.',
                passingScorePercentage: 70,
                questions: [
                  {
                    id: `q-${Date.now()}`,
                    questionText: 'რა არის ამ ლექციის მთავარი არქიტექტურული დასკვნა?',
                    explanation: 'გადახედეთ ვიდეო ლექციას ძირითადი პრინციპების დასაზუსტებლად.',
                    options: [
                      { id: `opt-${Date.now()}-1`, optionText: 'პირველი ძირითადი პრინციპი', isCorrect: true },
                      { id: `opt-${Date.now()}-2`, optionText: 'ალტერნატიული ვარიანტი', isCorrect: false }
                    ]
                  }
                ]
              }
            };
          }
        })
      };
    }));
  };

  const handleAddQuizQuestion = (sIdx, lIdx) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx || !les.quiz) return les;
          const qNum = (les.quiz.questions?.length || 0) + 1;
          return {
            ...les,
            quiz: {
              ...les.quiz,
              questions: [
                ...(les.quiz.questions || []),
                {
                  id: `q-${Date.now()}`,
                  questionText: `კითხვა ${qNum}`,
                  explanation: '',
                  options: [
                    { id: `opt-${Date.now()}-1`, optionText: 'ვარიანტი A (სწორი)', isCorrect: true },
                    { id: `opt-${Date.now()}-2`, optionText: 'ვარიანტი B', isCorrect: false }
                  ]
                }
              ]
            }
          };
        })
      };
    }));
  };

  const handleRemoveQuizQuestion = (sIdx, lIdx, qIdx) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx || !les.quiz || !les.quiz.questions) return les;
          if (les.quiz.questions.length <= 1) {
            alert('ტესტი უნდა შეიცავდეს მინიმუმ ერთ კითხვას.');
            return les;
          }
          return {
            ...les,
            quiz: {
              ...les.quiz,
              questions: les.quiz.questions.filter((_, idx) => idx !== qIdx)
            }
          };
        })
      };
    }));
  };

  const handleQuizQuestionChange = (sIdx, lIdx, qIdx, field, val) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx || !les.quiz?.questions?.[qIdx]) return les;
          return {
            ...les,
            quiz: {
              ...les.quiz,
              questions: les.quiz.questions.map((q, idx) =>
                idx === qIdx ? { ...q, [field]: val } : q
              )
            }
          };
        })
      };
    }));
  };

  const handleAddQuizOption = (sIdx, lIdx, qIdx) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx || !les.quiz?.questions?.[qIdx]) return les;
          const question = les.quiz.questions[qIdx];
          const newOpt = {
            id: `opt-${Date.now()}-${(question.options?.length || 0) + 1}`,
            optionText: `ვარიანტი ${(question.options?.length || 0) + 1}`,
            isCorrect: false
          };
          return {
            ...les,
            quiz: {
              ...les.quiz,
              questions: les.quiz.questions.map((q, idx) =>
                idx === qIdx ? { ...q, options: [...(q.options || []), newOpt] } : q
              )
            }
          };
        })
      };
    }));
  };

  const handleRemoveQuizOption = (sIdx, lIdx, qIdx, oIdx) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx || !les.quiz?.questions?.[qIdx]?.options) return les;
          const question = les.quiz.questions[qIdx];
          if (question.options.length <= 2) {
            alert('კითხვას უნდა ჰქონდეს მინიმუმ 2 სავარაუდო პასუხი.');
            return les;
          }
          const wasCorrect = question.options[oIdx].isCorrect;
          let newOpts = question.options.filter((_, idx) => idx !== oIdx);
          if (wasCorrect && newOpts.length > 0) {
            newOpts[0] = { ...newOpts[0], isCorrect: true };
          }
          return {
            ...les,
            quiz: {
              ...les.quiz,
              questions: les.quiz.questions.map((q, idx) =>
                idx === qIdx ? { ...q, options: newOpts } : q
              )
            }
          };
        })
      };
    }));
  };

  const handleQuizOptionChange = (sIdx, lIdx, qIdx, oIdx, text) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx || !les.quiz?.questions?.[qIdx]?.options?.[oIdx]) return les;
          return {
            ...les,
            quiz: {
              ...les.quiz,
              questions: les.quiz.questions.map((q, idx) => {
                if (idx !== qIdx) return q;
                return {
                  ...q,
                  options: q.options.map((opt, optI) =>
                    optI === oIdx ? { ...opt, optionText: text } : opt
                  )
                };
              })
            }
          };
        })
      };
    }));
  };

  const handleSetCorrectOption = (sIdx, lIdx, qIdx, oIdx) => {
    setSections(prev => prev.map((sec, sI) => {
      if (sI !== sIdx) return sec;
      return {
        ...sec,
        lessons: sec.lessons.map((les, lI) => {
          if (lI !== lIdx || !les.quiz?.questions?.[qIdx]?.options) return les;
          return {
            ...les,
            quiz: {
              ...les.quiz,
              questions: les.quiz.questions.map((q, idx) => {
                if (idx !== qIdx) return q;
                return {
                  ...q,
                  options: q.options.map((opt, optI) => ({
                    ...opt,
                    isCorrect: optI === oIdx
                  }))
                };
              })
            }
          };
        })
      };
    }));
  };

  // Direct Video Upload to Bunny Stream CDN with Live Progress (multi-item safe)
  const [uploadingProgressMap, setUploadingProgressMap] = useState({});
  const [analyzingAiMap, setAnalyzingAiMap] = useState({});
  const [uploadNotices, setUploadNotices] = useState({});

  // Legacy single key compatibility
  const [uploadingKey, setUploadingKey] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState(null);

  const runLessonAiAnalysis = async (sIdx, lIdx, targetLes, finalUrl, displayFileName = '') => {
    const itemKey = `${sIdx}-${lIdx}`;
    const lessonGuid = targetLes?.id && !String(targetLes.id).startsWith('les-') ? targetLes.id : null;
    const resolvedTitle = (targetLes?.title || '').trim() || `Lecture ${sIdx + 1}.${lIdx + 1}`;
    const durationMins = parseInt(targetLes?.durationMinutes, 10) || 10;

    setAnalyzingAiMap(prev => ({ ...prev, [itemKey]: true }));
    const analyzingNotice = {
      key: itemKey,
      isSuccess: true,
      status: 'analyzing',
      message: displayFileName
        ? `✓ ვიდეო შენახულია (${displayFileName}) — 🤖 მიმდინარეობს ტექსტის ამოღება, კადრების ანალიზი და პრაქტიკული მასალების მომზადება...`
        : `🤖 მიმდინარეობს ვიდეოდან ტექსტის ამოღება და AI ანალიზი (შეიძლება 30-90 წამი დასჭირდეს)...`
    };
    setUploadNotices(prev => ({ ...prev, [itemKey]: analyzingNotice }));
    setUploadNotice(analyzingNotice);

    try {
      const aiRes = lessonGuid
        ? await api.ai.analyzeLessonVideo(lessonGuid, true, null, {
            videoUrl: finalUrl,
            lessonTitle: resolvedTitle,
            durationMinutes: durationMins,
          })
        : await api.ai.analyzeVideoUrl(finalUrl, resolvedTitle, durationMins);

      if (aiRes?.transcriptText) {
        handleLessonChange(sIdx, lIdx, 'aiTranscript', aiRes.transcriptText);
        if (aiRes.transcriptFileName) {
          handleLessonChange(sIdx, lIdx, 'aiTranscriptFile', aiRes.transcriptFileName);
        }
      }

      const doneNotice = {
        key: itemKey,
        isSuccess: true,
        status: 'success',
        message: aiRes?.transcriptFileName
          ? `✓ ვიდეო აიტვირთა, სრული ტექსტი ამოიღო (${aiRes.transcriptFileName}) და AI ანალიზი მზადაა!`
          : `✓ ვიდეო აიტვირთა, სრული ტექსტი ამოიღო და AI ანალიზი მზადაა!`
      };
      setUploadNotices(prev => ({ ...prev, [itemKey]: doneNotice }));
      setUploadNotice(doneNotice);
    } catch (aiErr) {
      console.warn('Auto post-upload AI extraction note:', aiErr?.message || aiErr);
      const warnNotice = {
        key: itemKey,
        isSuccess: true,
        status: 'warning',
        message: `✓ ვიდეო ატვირთულია, მაგრამ AI ანალიზი ვერ დასრულდა (${aiErr?.message || 'დრო ამოიწურა'}) — შეგიძლიათ თავიდან გაუშვათ.`
      };
      setUploadNotices(prev => ({ ...prev, [itemKey]: warnNotice }));
      setUploadNotice(warnNotice);
    } finally {
      setAnalyzingAiMap(prev => {
        const copy = { ...prev };
        delete copy[itemKey];
        return copy;
      });
    }
  };

  const handleRetryAiAnalysis = async (sIdx, lIdx) => {
    const targetLes = sections?.[sIdx]?.lessons?.[lIdx];
    if (!targetLes?.videoUrl) return;
    await runLessonAiAnalysis(sIdx, lIdx, targetLes, targetLes.videoUrl, targetLes.videoUrl.split('/').pop() || '');
  };

  const handleVideoUpload = async (sIdx, lIdx, file, lessonTitle) => {
    if (!file) return;
    const itemKey = `${sIdx}-${lIdx}`;
    setUploadingProgressMap(prev => ({ ...prev, [itemKey]: 0 }));
    setUploadingKey(itemKey);
    setUploadProgress(0);
    setUploadNotices(prev => {
      const copy = { ...prev };
      delete copy[itemKey];
      return copy;
    });
    setUploadNotice(null);

    // Clear previous transcript while replacing video
    handleLessonChange(sIdx, lIdx, 'aiTranscript', '');
    handleLessonChange(sIdx, lIdx, 'aiTranscriptFile', '');

    // Try extracting duration from local file metadata asynchronously
    let detectedMinutes = 0;
    try {
      const tempVideo = document.createElement('video');
      tempVideo.preload = 'metadata';
      tempVideo.onloadedmetadata = () => {
        window.URL.revokeObjectURL(tempVideo.src);
        if (tempVideo.duration && !isNaN(tempVideo.duration)) {
          const mins = Math.max(1, Math.round(tempVideo.duration / 60));
          detectedMinutes = mins;
          handleLessonChange(sIdx, lIdx, 'durationMinutes', mins);
        }
      };
      tempVideo.src = URL.createObjectURL(file);
    } catch (e) {
      console.warn('Could not read video duration metadata:', e);
    }

    try {
      const res = await api.instructor.uploadVideo(
        file,
        lessonTitle || `Lecture ${sIdx + 1}.${lIdx + 1}`,
        (percent) => {
          setUploadingProgressMap(prev => ({ ...prev, [itemKey]: percent }));
          setUploadProgress(percent);
        }
      );

      // Clear HTTP upload spinner immediately once file transfer completes at 100%
      setUploadingProgressMap(prev => {
        const copy = { ...prev };
        delete copy[itemKey];
        return copy;
      });
      setUploadingKey(null);

      const finalUrl = res.embedUrl || res.directPlayUrl || res.hlsUrl;
      if (finalUrl) {
        handleLessonChange(sIdx, lIdx, 'videoUrl', finalUrl);
      }

      if (finalUrl) {
        const currentLes = sections?.[sIdx]?.lessons?.[lIdx] || {};
        const lessonSnapshot = {
          ...currentLes,
          title: lessonTitle || currentLes.title,
          durationMinutes: detectedMinutes || currentLes.durationMinutes || 10,
        };
        await runLessonAiAnalysis(
          sIdx,
          lIdx,
          lessonSnapshot,
          finalUrl,
          res.isBunnyStream ? 'Bunny CDN' : (res.fileName || '')
        );
      } else {
        const uploadedNotice = {
          key: itemKey,
          isSuccess: true,
          status: 'success',
          message: `✓ ვიდეო შენახულია (${res.fileName})`
        };
        setUploadNotices(prev => ({ ...prev, [itemKey]: uploadedNotice }));
        setUploadNotice(uploadedNotice);
      }
    } catch (err) {
      console.error('Video upload error:', err);
      setUploadingProgressMap(prev => {
        const copy = { ...prev };
        delete copy[itemKey];
        return copy;
      });
      setUploadingKey(null);
      const errNotice = {
        key: itemKey,
        isSuccess: false,
        status: 'error',
        message: 'ატვირთვა ვერ მოხერხდა: ' + (err.message || 'ქსელის შეცდომა')
      };
      setUploadNotices(prev => ({ ...prev, [itemKey]: errNotice }));
      setUploadNotice(errNotice);
    }
  };

  const validateDetailsStep = () => {
    const errors = {};
    let firstMessage = '';

    if (!title.trim()) {
      errors.title = true;
      if (!firstMessage) firstMessage = 'გთხოვთ შეიყვანოთ კურსის სათაური.';
    }
    if (!description.trim()) {
      errors.description = true;
      if (!firstMessage) firstMessage = 'გთხოვთ შეიყვანოთ კურსის მიმოხილვა / აღწერა.';
    }
    if (categories.length > 0 && !categoryId) {
      errors.categoryId = true;
      if (!firstMessage) firstMessage = 'გთხოვთ აირჩიოთ კურსის კატეგორია.';
    }
    if (!level) {
      errors.level = true;
      if (!firstMessage) firstMessage = 'გთხოვთ აირჩიოთ სირთულის დონე.';
    }
    const trimmedPrice = String(price ?? '').trim();
    if (trimmedPrice === '' || Number.isNaN(Number(trimmedPrice)) || Number(trimmedPrice) < 0) {
      errors.price = true;
      if (!firstMessage) firstMessage = 'გთხოვთ შეიყვანოთ კურსის სწორი ფასი (0 ან მეტი).';
    }
    if (!thumbnailUrl.trim()) {
      errors.thumbnailUrl = true;
      if (!firstMessage) firstMessage = 'გთხოვთ აირჩიოთ ან ატვირთოთ კურსის გარეკანი.';
    }

    return { errors, firstMessage };
  };

  const validateCurriculumStep = (requireVideos) => {
    const errors = {};
    let firstMessage = '';
    let focusTarget = null;

    if (!sections || sections.length === 0) {
      return {
        errors,
        firstMessage: 'კურსი უნდა შეიცავდეს მინიმუმ ერთ მოდულს.',
        focusTarget: null
      };
    }

    sections.forEach((sec, sIdx) => {
      if (!sec.title?.trim()) {
        errors[`section-${sIdx}-title`] = true;
        if (!firstMessage) {
          firstMessage = `გთხოვთ შეიყვანოთ მოდული ${sIdx + 1}-ის სათაური.`;
          focusTarget = { sIdx, lIdx: 0, ts: Date.now() };
        }
      }

      if (!sec.lessons || sec.lessons.length === 0) {
        if (!firstMessage) {
          firstMessage = `მოდული ${sIdx + 1} უნდა შეიცავდეს მინიმუმ ერთ ლექციას.`;
          focusTarget = { sIdx, lIdx: 0, ts: Date.now() };
        }
        return;
      }

      sec.lessons.forEach((les, lIdx) => {
        const label = `${sIdx + 1}.${lIdx + 1}`;
        const isQuizOnly = les.lessonType === 'Quiz';

        if (!les.title?.trim()) {
          errors[`lesson-${sIdx}-${lIdx}-title`] = true;
          if (!firstMessage) {
            firstMessage = `გთხოვთ შეიყვანოთ ${isQuizOnly ? 'გამოცდის' : 'ლექციის'} (${label}) სათაური.`;
            focusTarget = { sIdx, lIdx, ts: Date.now() };
          }
        }
        if (!les.contentText?.trim()) {
          errors[`lesson-${sIdx}-${lIdx}-content`] = true;
          if (!firstMessage) {
            firstMessage = `გთხოვთ შეიყვანოთ ${isQuizOnly ? 'გამოცდის' : 'ლექციის'} (${label}) აღწერა.`;
            focusTarget = { sIdx, lIdx, ts: Date.now() };
          }
        }
        if (requireVideos && !isQuizOnly && !les.videoUrl?.trim()) {
          errors[`lesson-${sIdx}-${lIdx}-video`] = true;
          if (!firstMessage) {
            firstMessage = `გამოსაქვეყნებლად ატვირთეთ ვიდეო ლექციაში ${label}.`;
            focusTarget = { sIdx, lIdx, ts: Date.now() };
          }
        }
      });
    });

    return { errors, firstMessage, focusTarget };
  };

  // Submit Course to Backend (Create or Update)
  const handleSubmitCourse = async (publishImmediately) => {
    const detailsCheck = validateDetailsStep();
    const curriculumCheck = validateCurriculumStep(Boolean(publishImmediately));
    const mergedErrors = { ...detailsCheck.errors, ...curriculumCheck.errors };

    if (detailsCheck.firstMessage) {
      setValidationErrors(mergedErrors);
      setBuilderStep('details');
      setErrorMessage(detailsCheck.firstMessage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (curriculumCheck.firstMessage) {
      setValidationErrors(mergedErrors);
      setBuilderStep('curriculum');
      if (curriculumCheck.focusTarget) {
        setValidationFocusTarget(curriculumCheck.focusTarget);
      }
      setErrorMessage(curriculumCheck.firstMessage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setValidationErrors({});
    setSubmitting(true);
    setErrorMessage('');

    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        price: parseFloat(price) || 0,
        level: level,
        categoryId: categoryId || (categories[0]?.id) || '10000000-0000-0000-0000-000000000001',
        thumbnailUrl: thumbnailUrl.trim(),
        isPublished: publishImmediately,
        isOpenAccess: Boolean(isOpenAccess),
        resubmitForReview: true,
        sections: sections.map((s, sIdx) => ({
          id: s.id && !String(s.id).startsWith('sec-') ? s.id : null,
          title: s.title.trim(),
          orderIndex: sIdx + 1,
          lessons: s.lessons.map((l, lIdx) => ({
            id: l.id && !String(l.id).startsWith('les-') ? l.id : null,
            title: l.title.trim(),
            videoUrl: l.videoUrl ? l.videoUrl.trim() : '',
            durationMinutes: parseInt(l.durationMinutes, 10) || 15,
            contentText: l.contentText?.trim() || '',
            isFreePreview: !!l.isFreePreview,
            lessonType: l.lessonType || 'Video',
            orderIndex: lIdx + 1,
            resources: (l.resources || []).map(r => ({
              name: r.name?.trim() || 'Lecture Resource',
              fileUrl: r.fileUrl,
              size: r.size || r.fileSize || '1 MB',
              type: r.type || r.fileType || 'File',
              desc: r.desc || r.description || ''
            })),
            quiz: l.quiz && l.quiz.questions?.length > 0 ? {
              id: l.quiz.id && !String(l.quiz.id).startsWith('quiz-') ? l.quiz.id : null,
              title: l.quiz.title?.trim() || `Knowledge Check: ${l.title}`,
              description: l.quiz.description?.trim() || 'Test your knowledge of this lecture.',
              passingScorePercentage: parseInt(l.quiz.passingScorePercentage, 10) || 70,
              questions: l.quiz.questions.map((q, qIdx) => ({
                id: q.id && !String(q.id).startsWith('q-') ? q.id : null,
                questionText: q.questionText?.trim() || `Question ${qIdx + 1}`,
                explanation: q.explanation?.trim() || '',
                orderIndex: qIdx + 1,
                options: (q.options || []).map((o, oIdx) => ({
                  id: o.id && !String(o.id).startsWith('opt-') ? o.id : null,
                  optionText: o.optionText?.trim() || `Option ${oIdx + 1}`,
                  isCorrect: Boolean(o.isCorrect),
                  orderIndex: oIdx + 1
                }))
              }))
            } : null
          }))
        }))
      };

      if (isEditing && targetCourseId) {
        // UPDATE EXISTING COURSE
        await api.instructor.updateFullCourse(targetCourseId, payload);
        if (currentUser?.role === 'Admin') {
          setSuccessMessage('🎉 კურსის პროგრამა და ლექციები წარმატებით განახლდა!');
        } else {
          setSuccessMessage('🎉 კურსის პროგრამა განახლდა და ხელახლა გაიგზავნა ადმინისტრატორის განხილვაზე!');
        }
      } else {
        // CREATE BRAND NEW COURSE
        await api.instructor.createFullCourse(payload);
        if (currentUser?.role === 'Admin') {
          setSuccessMessage('🎉 კურსი წარმატებით გამოქვეყნდა Unario LMS კატალოგში!');
        } else {
          setSuccessMessage('🎉 კურსი გაიგზავნა განხილვაზე! ადმინისტრატორი შეამოწმებს პროგრამას და დამტკიცების შემდეგ გამოაქვეყნებს.');
        }
      }

      // Redirect back to Instructor Studio after 1.5 seconds
      setTimeout(() => {
        setActivePage('instructor-dashboard');
      }, 1500);

    } catch (err) {
      console.error('Failed to save course:', err);
      setErrorMessage(err.message || 'კურსის შენახვა ვერ მოხერხდა. გთხოვთ შეამოწმოთ ველები.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  // Calculations
  const totalLecturesCount = sections.reduce((acc, s) => acc + s.lessons.length, 0);
  const totalDurationMinutes = sections.reduce(
    (acc, s) => acc + s.lessons.reduce((lAcc, l) => lAcc + (parseInt(l.durationMinutes, 10) || 0), 0), 
    0
  );

  return (
    <TotcPortalShell
      variant="instructor"
      activeNavId="builder"
      onSelectNav={(id) => {
        if (id !== 'builder') setActivePage('instructor-dashboard');
      }}
      currentUser={currentUser}
      setActivePage={setActivePage}
      onLogout={onLogout}
      searchPlaceholder="ძებნა კურსის სილაბუსში..."
      searchValue={curriculumSearch}
      onSearchChange={(val) => {
        setCurriculumSearch(val);
        if (val.trim() && builderStep !== 'curriculum') {
          setBuilderStep('curriculum');
        }
      }}
    >
      <div className="max-w-[1400px] mx-auto space-y-6">
        
        {/* Sticky Studio Action Header & Step Switcher */}
        <div className="sticky top-16 z-20 -mx-4 sm:-mx-8 px-4 sm:px-8 py-3.5 bg-[#FAFAFB]/95 backdrop-blur-md border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActivePage('instructor-dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-totc-gray hover:text-totc-navy transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>სტუდია</span>
            </button>

            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setBuilderStep('details')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  builderStep === 'details'
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-[#464555] hover:bg-[#F4F4F6]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>1. ძირითადი &amp; გარეკანი</span>
              </button>
              <button
                type="button"
                onClick={() => setBuilderStep('curriculum')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  builderStep === 'curriculum'
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-[#464555] hover:bg-[#F4F4F6]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>2. სასწავლო გეგმა ({sections.length} • {totalLecturesCount})</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSubmitCourse(false)}
              disabled={submitting || loadingCourse}
              className="px-4 py-2 rounded-full font-bold text-xs bg-white border border-[#E2E8F0] text-totc-navy hover:bg-gray-100 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>მონახაზად შენახვა</span>
            </button>

            <button
              type="button"
              onClick={() => handleSubmitCourse(true)}
              disabled={submitting || loadingCourse}
              className="px-5 py-2 rounded-full font-bold text-xs bg-[#7C3AED] text-white hover:bg-[#6D28D9] transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {submitting 
                  ? 'ინახება...' 
                  : isEditing 
                    ? (currentUser?.role === 'Admin' ? 'შენახვა და განახლება' : 'განხილვაზე გაგზავნა') 
                    : (currentUser?.role === 'Admin' ? 'გამოქვეყნება' : 'განხილვაზე გაგზავნა')}
              </span>
            </button>
          </div>
        </div>

        {/* Loading Spinner in Edit Mode */}
        {loadingCourse && (
          <div className="p-6 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs flex items-center justify-center gap-3 text-[#7C3AED] font-bold text-sm">
            <RefreshCw className="w-5 h-5 animate-spin" />
            <span>იტვირთება კურსის სრული პროგრამა და ვიდეო ლექციები...</span>
          </div>
        )}

        {/* Admin Feedback Rejection Banner (If Changes Requested) */}
        {isEditing && approvalStatus === 'Rejected' && rejectionReason && (
          <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-red-900 space-y-3 shadow-xs">
            <div className="flex items-center gap-2.5 font-bold text-sm text-red-800">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <span className="uppercase tracking-wider">ადმინისტრატორის კომენტარი — საჭიროა ცვლილებები</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-red-100 text-sm font-semibold text-red-900 leading-relaxed">
              "{rejectionReason}"
            </div>
            <p className="text-xs text-red-700 font-medium">
              გთხოვთ გაითვალისწინოთ შენიშვნა და შემდეგ დააჭირეთ ღილაკს <strong>„განხილვაზე გაგზავნა“</strong>.
            </p>
          </div>
        )}

        {/* Compact Page Header */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E2E8F0] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 text-[11px] font-bold uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{isEditing ? 'კურსის რედაქტორი' : 'კურსის კონსტრუქტორი'}</span>
            </div>
            <h1 className="font-poppins font-bold text-2xl sm:text-3xl text-totc-navy truncate">
              {isEditing ? (title || 'კურსის რედაქტირება') : 'ახალი კურსის შექმნა'}
            </h1>
          </div>

          <div className="flex items-center gap-4 bg-[#F4F4F6] px-4 py-3 rounded-xl border border-[#E2E8F0] text-xs shrink-0">
            <div>
              <p className="text-totc-gray font-semibold">მოდული</p>
              <p className="font-black text-base text-totc-navy">{sections.length}</p>
            </div>
            <div className="h-7 w-px bg-gray-200" />
            <div>
              <p className="text-totc-gray font-semibold">ლექცია</p>
              <p className="font-black text-base text-[#7C3AED]">{totalLecturesCount}</p>
            </div>
            <div className="h-7 w-px bg-gray-200" />
            <div>
              <p className="text-totc-gray font-semibold">ხანგრძლივობა</p>
              <p className="font-black text-base text-[#006C49]">{Math.round(totalDurationMinutes / 60 * 10) / 10} სთ</p>
            </div>
          </div>
        </div>

        {/* Step Content: Step 1 (Details & Artwork) vs Step 2 (Curriculum & Videos) */}
        {builderStep === 'details' ? (
          <div className="space-y-5">
            <CourseMetadataForm
              title={title}
              setTitle={(val) => { clearValidationError('title'); setTitle(val); }}
              description={description}
              setDescription={(val) => { clearValidationError('description'); setDescription(val); }}
              categoryId={categoryId}
              setCategoryId={(val) => { clearValidationError('categoryId'); setCategoryId(val); }}
              categories={categories}
              level={level}
              setLevel={(val) => { clearValidationError('level'); setLevel(val); }}
              price={price}
              setPrice={(val) => { clearValidationError('price'); setPrice(val); }}
              isOpenAccess={isOpenAccess}
              setIsOpenAccess={setIsOpenAccess}
              thumbnailUrl={thumbnailUrl}
              setThumbnailUrl={(val) => { clearValidationError('thumbnailUrl'); setThumbnailUrl(val); }}
              uploadingArtwork={uploadingArtwork}
              handleArtworkUpload={(file) => {
                clearValidationError('thumbnailUrl');
                handleArtworkUpload(file);
              }}
              validationErrors={validationErrors}
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const { errors, firstMessage } = validateDetailsStep();
                  if (firstMessage) {
                    setValidationErrors((prev) => ({ ...prev, ...errors }));
                    setErrorMessage(firstMessage);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                  setErrorMessage('');
                  setBuilderStep('curriculum');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-6 py-3 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-bold shadow-md flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>შემდეგი: სასწავლო გეგმა და ვიდეოები</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <CurriculumBuilder
            sections={sections}
            setSections={setSections}
            handleAddSection={handleAddSection}
            handleRemoveSection={handleRemoveSection}
            handleMoveSection={handleMoveSection}
            handleSectionTitleChange={handleSectionTitleChange}
            handleAddLesson={handleAddLesson}
            handleAddFinalExam={handleAddFinalExam}
            handleRemoveLesson={handleRemoveLesson}
            handleMoveLesson={handleMoveLesson}
            handleLessonChange={handleLessonChange}
            handleBackToDetails={() => {
              setBuilderStep('details');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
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
            handleSubmitCourse={handleSubmitCourse}
            submitting={submitting}
            loadingCourse={loadingCourse}
            isEditing={isEditing}
            currentUser={currentUser}
            searchQuery={curriculumSearch}
            validationErrors={validationErrors}
            validationFocusTarget={validationFocusTarget}
          />
        )}

      </div>

      {/* Bottom-Right Floating Toast */}
      {(errorMessage || successMessage) && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)] p-4 rounded-2xl border shadow-2xl flex items-start gap-3 text-xs sm:text-sm font-semibold bg-white animate-in fade-in slide-in-from-bottom-4 duration-200 ${
            errorMessage ? 'border-rose-200 text-rose-900' : 'border-emerald-200 text-emerald-900'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              errorMessage ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'
            }`}
          >
            {errorMessage ? <AlertCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
          </div>
          <span className="flex-1 leading-snug pt-0.5">{errorMessage || successMessage}</span>
          <button
            type="button"
            onClick={() => {
              setErrorMessage('');
              setSuccessMessage('');
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="დახურვა"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </TotcPortalShell>
  );
}
