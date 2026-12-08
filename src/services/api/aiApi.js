import { request } from './httpClient';
import { withAchievementCheck } from '../../utils/achievementEvents';

export const aiApi = {
  async getStatus() {
    return request('/ai/status');
  },

  async chat(courseId, lessonId, message, history = []) {
    return withAchievementCheck(
      request('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          courseId: courseId || null,
          lessonId: lessonId || null,
          message,
          history,
        }),
      })
    );
  },

  async summarizeLesson(courseId, lessonId) {
    return withAchievementCheck(
      request('/ai/summarize', {
        method: 'POST',
        body: JSON.stringify({
          courseId: courseId || null,
          lessonId,
        }),
      })
    );
  },

  async explainQuiz(courseId, lessonId, mistakes) {
    return withAchievementCheck(
      request('/ai/explain-quiz', {
        method: 'POST',
        body: JSON.stringify({
          courseId: courseId || null,
          lessonId: lessonId || null,
          mistakes,
        }),
      })
    );
  },

  async getLessonAnalysis(lessonId) {
    return request(`/ai/lessons/${lessonId}/analysis`);
  },

  async analyzeLessonVideo(lessonId, forceRefresh = false, manualTranscript = null, overrides = null) {
    return withAchievementCheck(
      request(`/ai/lessons/${lessonId}/analyze`, {
        method: 'POST',
        body: JSON.stringify({
          forceRefresh,
          manualTranscript: manualTranscript || null,
          videoUrl: overrides?.videoUrl || null,
          lessonTitle: overrides?.lessonTitle || null,
          durationMinutes: overrides?.durationMinutes || null,
        }),
      })
    );
  },

  async analyzeVideoUrl(videoUrl, lessonTitle = '', durationMinutes = 10) {
    return request('/ai/video/analyze-url', {
      method: 'POST',
      body: JSON.stringify({
        videoUrl,
        lessonTitle,
        durationMinutes,
      }),
    });
  },

  async generateTimestampNote(lessonId, seconds) {
    return withAchievementCheck(
      request(`/ai/lessons/${lessonId}/timestamp-note`, {
        method: 'POST',
        body: JSON.stringify({
          seconds: Math.max(0, Math.floor(seconds || 0)),
        }),
      })
    );
  },

  async getLessonCheatSheet(lessonId) {
    return request(`/ai/lessons/${lessonId}/cheat-sheet`);
  },

  async getLessonStudyMaterials(lessonId, forceRefresh = false) {
    const qs = forceRefresh ? '?forceRefresh=true' : '';
    return request(`/ai/lessons/${lessonId}/study-materials${qs}`);
  },

  async getCourseProject(courseId) {
    return request(`/ai/courses/${courseId}/project`);
  },

  async searchCourse(courseId, query) {
    return request(`/ai/courses/${courseId}/search?q=${encodeURIComponent(query || '')}`);
  },

  async suggestCourseProjects(courseId) {
    return request(`/ai/courses/${courseId}/project/suggest`, {
      method: 'POST',
    });
  },

  async saveCourseProject(courseId, projectTitle, projectDescription = '') {
    return request(`/ai/courses/${courseId}/project`, {
      method: 'PUT',
      body: JSON.stringify({
        projectTitle,
        projectDescription,
      }),
    });
  },

  async getLessonTask(lessonId) {
    return request(`/ai/lessons/${lessonId}/task`);
  },

  async generateLessonTask(lessonId) {
    return withAchievementCheck(
      request(`/ai/lessons/${lessonId}/task/generate`, {
        method: 'POST',
      })
    );
  },

  async submitLessonTask(lessonId, submission) {
    return withAchievementCheck(
      request(`/ai/lessons/${lessonId}/task/submit`, {
        method: 'POST',
        body: JSON.stringify({ submission }),
      })
    );
  },

  async generateLessonQuiz(lessonId, questionCount = 4, overrides = null) {
    return withAchievementCheck(
      request(`/ai/lessons/${lessonId}/quiz/generate`, {
        method: 'POST',
        body: JSON.stringify({
          questionCount,
          fallbackTitle: overrides?.fallbackTitle || null,
          fallbackVideoUrl: overrides?.fallbackVideoUrl || null,
          fallbackContentText: overrides?.fallbackContentText || null,
        }),
      })
    );
  },

  async generateDraftQuiz({ questionCount = 4, fallbackTitle = '', fallbackVideoUrl = '', fallbackContentText = '' }) {
    return request('/ai/quiz/generate', {
      method: 'POST',
      body: JSON.stringify({
        questionCount,
        fallbackTitle,
        fallbackVideoUrl,
        fallbackContentText,
      }),
    });
  },

  async getDueFlashcards(limit = 5) {
    return request(`/ai/flashcards/due?limit=${encodeURIComponent(limit)}`);
  },

  async reviewFlashcard(flashcardId, quality) {
    return withAchievementCheck(
      request(`/ai/flashcards/${flashcardId}/review`, {
        method: 'POST',
        body: JSON.stringify({ quality }),
      })
    );
  },

  async getLessonFlashcards(lessonId) {
    return request(`/ai/lessons/${lessonId}/flashcards`);
  },

  async generateLessonFlashcards(lessonId) {
    return withAchievementCheck(
      request(`/ai/lessons/${lessonId}/flashcards/generate`, {
        method: 'POST',
      })
    );
  },

  async getSkillGapRadar(courseId = null, forceRefresh = false) {
    const params = new URLSearchParams();
    if (courseId) params.set('courseId', courseId);
    if (forceRefresh) params.set('forceRefresh', 'true');
    const qs = params.toString();
    return request(`/ai/skill-gap${qs ? `?${qs}` : ''}`);
  },

  async getAdminSettings() {
    return request('/ai/admin/settings');
  },

  async updateAdminSettings(payload) {
    return request('/ai/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
