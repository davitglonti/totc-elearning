import { useState, useEffect, useCallback, useRef } from 'react';
import { API_BASE } from '../services/api/httpClient';

export const LESSON_RATING_UPDATED_EVENT = 'totc-lesson-rating-updated';

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGuidValue(value) {
  return typeof value === 'string' && GUID_REGEX.test(value.trim());
}

/**
 * Normalizes a lesson rating payload from API response, SSE event, or custom window event.
 */
export function normalizeLessonRatingPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lessonId = raw.lessonId ?? raw.LessonId;
  if (!lessonId) return null;

  const averageRaw = raw.averageRating ?? raw.AverageRating;
  const countRaw = raw.ratingsCount ?? raw.RatingsCount;
  const myRatingRaw = raw.myRating ?? raw.MyRating;
  const myCommentRaw = raw.myComment ?? raw.MyComment;

  return {
    lessonId: String(lessonId),
    courseId: raw.courseId ?? raw.CourseId ?? null,
    averageRating: typeof averageRaw === 'number' && Number.isFinite(averageRaw) ? averageRaw : 0,
    ratingsCount: typeof countRaw === 'number' && Number.isFinite(countRaw) ? countRaw : 0,
    myRating: myRatingRaw !== undefined ? myRatingRaw : undefined,
    myComment: myCommentRaw !== undefined ? myCommentRaw : undefined,
    distribution: raw.distribution ?? raw.Distribution ?? undefined,
    updatedAt: raw.updatedAt ?? raw.UpdatedAt ?? new Date().toISOString(),
  };
}

/**
 * Dispatches a browser-wide custom event so all mounted components reflect a rating update immediately.
 */
export function dispatchLessonRatingUpdated(payload) {
  const normalized = normalizeLessonRatingPayload(payload);
  if (!normalized || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LESSON_RATING_UPDATED_EVENT, { detail: normalized }));
}

/**
 * Merges static lesson DTO rating fields with any newer live updates.
 */
export function getLiveLessonRating(lesson, ratingsByLesson = {}) {
  if (!lesson) {
    return { averageRating: 0, ratingsCount: 0, myRating: null, myComment: '', updatedAt: null };
  }
  const live = ratingsByLesson?.[lesson.id];
  const averageRating = live?.averageRating ?? lesson.averageRating ?? 0;
  const ratingsCount = live?.ratingsCount ?? lesson.ratingsCount ?? 0;
  const myRating = live && live.myRating !== undefined ? live.myRating : (lesson.myRating ?? null);
  const myComment = live && live.myComment !== undefined ? live.myComment : (lesson.myComment ?? '');
  return {
    averageRating: Number(averageRating) || 0,
    ratingsCount: Number(ratingsCount) || 0,
    myRating: myRating != null ? Number(myRating) : null,
    myComment: myComment || '',
    updatedAt: live?.updatedAt ?? lesson.updatedAt ?? null,
  };
}

/**
 * Subscribes to live per-lesson rating updates via SSE (/api/ratings/stream) and local window events.
 */
export function useLessonRatingsLive({ courseId = null, enabled = true, onRatingUpdate } = {}) {
  const [ratingsByLesson, setRatingsByLesson] = useState({});
  const [sseStatus, setSseStatus] = useState('idle');
  const onUpdateRef = useRef(onRatingUpdate);

  useEffect(() => {
    onUpdateRef.current = onRatingUpdate;
  }, [onRatingUpdate]);

  const applyRatingUpdate = useCallback((rawPayload) => {
    const normalized = normalizeLessonRatingPayload(rawPayload);
    if (!normalized) return;

    if (courseId && normalized.courseId && String(normalized.courseId).toLowerCase() !== String(courseId).toLowerCase()) {
      return;
    }

    setRatingsByLesson((prev) => {
      const existing = prev[normalized.lessonId];
      return {
        ...prev,
        [normalized.lessonId]: {
          ...existing,
          ...normalized,
          myRating: normalized.myRating !== undefined ? normalized.myRating : existing?.myRating,
          myComment: normalized.myComment !== undefined ? normalized.myComment : existing?.myComment,
          distribution: normalized.distribution !== undefined ? normalized.distribution : existing?.distribution,
        },
      };
    });

    if (typeof onUpdateRef.current === 'function') {
      onUpdateRef.current(normalized);
    }
  }, [courseId]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setSseStatus('idle');
      return undefined;
    }

    const handleLocalUpdate = (event) => {
      applyRatingUpdate(event?.detail);
    };
    window.addEventListener(LESSON_RATING_UPDATED_EVENT, handleLocalUpdate);

    // Skip SSE if a specific non-GUID demo courseId was passed
    const shouldConnectSse =
      typeof EventSource !== 'undefined' &&
      (!courseId || isGuidValue(String(courseId)));

    if (!shouldConnectSse) {
      setSseStatus('idle');
      return () => {
        window.removeEventListener(LESSON_RATING_UPDATED_EVENT, handleLocalUpdate);
      };
    }

    let isDisposed = false;
    let eventSource = null;
    let reconnectTimer = null;
    let retryAttempt = 0;

    const streamUrl = `${API_BASE}/ratings/stream${
      courseId ? `?courseId=${encodeURIComponent(String(courseId))}` : ''
    }`;

    const handleSsePayload = (rawData) => {
      if (!rawData) return;
      try {
        const parsed = JSON.parse(rawData);
        applyRatingUpdate(parsed);
      } catch {
        // Ignore malformed or keepalive payloads
      }
    };

    const connect = () => {
      if (isDisposed) return;
      setSseStatus(retryAttempt > 0 ? 'reconnecting' : 'connecting');

      try {
        eventSource = new EventSource(streamUrl);
      } catch {
        scheduleReconnect();
        return;
      }

      eventSource.onopen = () => {
        if (isDisposed) return;
        retryAttempt = 0;
        setSseStatus('live');
      };

      eventSource.addEventListener('lesson-rating', (event) => {
        if (!isDisposed) {
          handleSsePayload(event?.data);
        }
      });

      eventSource.onmessage = (event) => {
        if (!isDisposed) {
          handleSsePayload(event?.data);
        }
      };

      eventSource.onerror = () => {
        if (isDisposed) return;
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        scheduleReconnect();
      };
    };

    const scheduleReconnect = () => {
      if (isDisposed) return;
      setSseStatus('reconnecting');
      const delayMs = Math.min(30000, 2000 * Math.pow(2, retryAttempt));
      retryAttempt += 1;
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        if (!isDisposed) connect();
      }, delayMs);
    };

    connect();

    return () => {
      isDisposed = true;
      clearTimeout(reconnectTimer);
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      window.removeEventListener(LESSON_RATING_UPDATED_EVENT, handleLocalUpdate);
    };
  }, [courseId, enabled, applyRatingUpdate]);

  return {
    ratingsByLesson,
    sseStatus,
    applyRatingUpdate,
  };
}

export default useLessonRatingsLive;
