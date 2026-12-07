import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  Play, Pause, RotateCcw, RotateCw, Volume2, Volume1, VolumeX, 
  Maximize, Minimize, Settings, Check, Loader2, Hand,
  Tv, Film, SlidersHorizontal, Sparkles, Shield, ShieldAlert, Lock,
  ChevronRight, ChevronLeft, ListVideo
} from 'lucide-react';
import { api, resolveAuthorizedMediaUrl } from '../services/api';
import { PlayerAiHandRaiseChat } from './player/PlayerAiHandRaiseChat';

/**
 * Bunny Stream Video Player Component
 * A high-end, responsive video player matching Bunny Stream's exact aesthetic
 * with Enterprise DRM Content Protection (anti-download, context menu blocker,
 * anti-screen-recording dynamic forensic watermark, tab-blur guard).
 */
export default function BunnyPlayer({
  src,
  poster,
  title,
  moduleTitle,
  onTimeUpdate,
  onEnded,
  initialTime = 0,
  autoPlay = false,
  currentUser = null,
  seekTo = null,
  courseId = null,
  lessonId = null,
  hasAiAccess = false,
  onRequireAiPro = null,
  forcePause = false,
  chapters = [],
  onGenerateChapters = null,
  generatingChapters = false,
}) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const activeUser = currentUser || api.auth.getCurrentUser();

  // Watch Time Heartbeat Tracking Refs (TSK-WatchTime)
  const courseIdRef = useRef(courseId);
  const lessonIdRef = useRef(lessonId);
  const accumulatedSecondsRef = useRef(0);
  const currentPositionRef = useRef(initialTime > 0 ? Math.floor(initialTime) : 0);
  const lastSavedPositionRef = useRef(initialTime > 0 ? Math.floor(initialTime) : 0);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedTime, setBufferedTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const defaultSpeed = (() => {
    const s = Number(activeUser?.defaultPlaybackSpeed);
    return Number.isFinite(s) && s >= 0.5 && s <= 2 ? s : 1;
  })();
  const [playbackSpeed, setPlaybackSpeed] = useState(defaultSpeed);
  const [selectedQuality, setSelectedQuality] = useState('1080p');
  const [isBuffering, setIsBuffering] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiP, setIsPiP] = useState(false);
  const [hasMediaError, setHasMediaError] = useState(false);

  // UI & DRM Security state
  const [showControls, setShowControls] = useState(true);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [settingsPanel, setSettingsPanel] = useState('main'); // 'main' | 'quality' | 'speed'
  const [showChaptersMenu, setShowChaptersMenu] = useState(false);
  const [showChapterSegments, setShowChapterSegments] = useState(() => {
    try {
      return window.localStorage.getItem('totc_player_chapter_segments') !== 'false';
    } catch {
      return true;
    }
  });
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPosition, setHoverPosition] = useState(0);
  const [pulsePlayIcon, setPulsePlayIcon] = useState(false);
  const [qualityNotice, setQualityNotice] = useState('');
  const [drmNotice, setDrmNotice] = useState('');
  const drmNoticeTimeoutRef = useRef(null);
  const [showAiChat, setShowAiChat] = useState(false);
  const [aiChatTimestamp, setAiChatTimestamp] = useState(0);
  const [wmIndex, setWmIndex] = useState(() => Math.floor(Math.random() * 8));

  // Single-device concurrent playback lock state
  const playbackTabSessionIdRef = useRef(null);
  if (!playbackTabSessionIdRef.current) {
    try {
      const storageKey = 'totc_playback_session_id';
      let existing = window.sessionStorage.getItem(storageKey);
      if (!existing) {
        existing = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        window.sessionStorage.setItem(storageKey, existing);
      }
      playbackTabSessionIdRef.current = existing;
    } catch {
      playbackTabSessionIdRef.current = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
  }
  const playbackMountIdRef = useRef(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `mnt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const hasAuthToken = Boolean(
    typeof window !== 'undefined' && window.localStorage.getItem('totc_token')
  );
  const [playbackLockStatus, setPlaybackLockStatus] = useState(() =>
    src && hasAuthToken ? 'checking' : 'allowed'
  );
  const [playbackBlockMessage, setPlaybackBlockMessage] = useState(
    'ერთდროულად ვიდეოს ყურება დაშვებულია მხოლოდ 1 მოწყობილობიდან.'
  );
  const [isRetryingLock, setIsRetryingLock] = useState(false);

  const sendPlaybackHeartbeat = useCallback(async (forceTakeover = false) => {
    if (!src || !window.localStorage.getItem('totc_token')) {
      setPlaybackLockStatus('allowed');
      return { allowed: true };
    }
    try {
      const res = await api.learning.heartbeatPlaybackSession({
        sessionId: playbackTabSessionIdRef.current,
        mountId: playbackMountIdRef.current,
        courseId: courseIdRef.current || null,
        lessonId: lessonIdRef.current || null,
        forceTakeover,
      });
      if (res && res.allowed === false) {
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
        setIsPlaying(false);
        setPlaybackBlockMessage(
          res.message || 'ერთდროულად ვიდეოს ყურება დაშვებულია მხოლოდ 1 მოწყობილობიდან.'
        );
        setPlaybackLockStatus('blocked');
        return res;
      }
      setPlaybackLockStatus('allowed');
      return res || { allowed: true };
    } catch {
      // Fail-open on transient network errors so legitimate playback is not broken
      setPlaybackLockStatus((prev) => (prev === 'checking' ? 'allowed' : prev));
      return { allowed: true };
    }
  }, [src]);

  useEffect(() => {
    if (!src || !window.localStorage.getItem('totc_token')) {
      setPlaybackLockStatus('allowed');
      return undefined;
    }

    let cancelled = false;

    (async () => {
      setPlaybackLockStatus('checking');
      await sendPlaybackHeartbeat(false);
    })();

    const releaseLease = () => {
      if (!window.localStorage.getItem('totc_token')) return;
      api.learning.releasePlaybackSession(
        {
          sessionId: playbackTabSessionIdRef.current,
          mountId: playbackMountIdRef.current,
        },
        { keepalive: true }
      ).catch(() => {});
    };

    window.addEventListener('pagehide', releaseLease);
    window.addEventListener('beforeunload', releaseLease);

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', releaseLease);
      window.removeEventListener('beforeunload', releaseLease);
      releaseLease();
    };
  }, [src, sendPlaybackHeartbeat]);

  useEffect(() => {
    if (playbackLockStatus !== 'allowed' || !src || !window.localStorage.getItem('totc_token')) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      sendPlaybackHeartbeat(false);
    }, 8000);

    return () => window.clearInterval(intervalId);
  }, [playbackLockStatus, src, sendPlaybackHeartbeat]);

  const handleRetryPlaybackLock = useCallback(async (forceTakeover = false) => {
    setIsRetryingLock(true);
    try {
      await sendPlaybackHeartbeat(forceTakeover);
    } finally {
      setIsRetryingLock(false);
    }
  }, [sendPlaybackHeartbeat]);

  const watermarkPositions = [
    { top: '12%', left: '5%' },
    { top: '12%', right: '5%' },
    { bottom: '18%', left: '5%' },
    { bottom: '18%', right: '5%' },
    { top: '10%', left: '40%' },
    { bottom: '16%', left: '38%' },
    { top: '44%', left: '4%' },
    { top: '44%', right: '4%' },
  ];

  useEffect(() => {
    const id = window.setInterval(() => {
      setWmIndex((prev) => (prev + 1 + Math.floor(Math.random() * 3)) % 8);
    }, 18000);
    return () => window.clearInterval(id);
  }, []);

  const triggerDrmNotice = useCallback((msg) => {
    setDrmNotice(msg);
    if (drmNoticeTimeoutRef.current) clearTimeout(drmNoticeTimeoutRef.current);
    drmNoticeTimeoutRef.current = setTimeout(() => {
      setDrmNotice('');
    }, 3200);
  }, []);

  const handleContextMenu = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    triggerDrmNotice('🔒 კონტენტი დაცულია საავტორო უფლებებით — ვიდეოს ჩამოტვირთვა ან კოპირება შეზღუდულია');
    return false;
  }, [triggerDrmNotice]);

  const controlsTimeoutRef = useRef(null);

  // Quality resolution options
  const qualityOptions = [
    { id: '1080p', label: '1080p Full HD', badge: 'HD', desc: 'Crisp 60fps' },
    { id: '720p', label: '720p HD', badge: 'HD', desc: 'High Quality' },
    { id: '480p', label: '480p SD', badge: 'SD', desc: 'Standard' },
    { id: '360p', label: '360p Data Saver', badge: 'SD', desc: 'Data Saver' },
    { id: 'Auto', label: 'Auto (Adaptive)', badge: 'Auto', desc: 'Automatic' },
  ];

  // Detect whether this is an official Bunny Stream iframe embed
  const isBunnyIframe = src && (
    src.includes('iframe.mediadelivery.net') || 
    src.includes('video.bunnycdn.com') ||
    src.includes('/embed/')
  );

  const resolveSrc = (url) => resolveAuthorizedMediaUrl(url);

  const finalSrc = resolveSrc(src);

  // Synchronize courseId / lessonId refs and flush on switch
  useEffect(() => {
    if (courseIdRef.current !== courseId || lessonIdRef.current !== lessonId) {
      const prevPos = Math.floor(currentPositionRef.current || 0);
      if (accumulatedSecondsRef.current >= 5 && courseIdRef.current && lessonIdRef.current) {
        const prevCId = courseIdRef.current;
        const prevLId = lessonIdRef.current;
        const pending = accumulatedSecondsRef.current;
        accumulatedSecondsRef.current = 0;
        lastSavedPositionRef.current = prevPos;
        api.learning.recordWatchTime(prevCId, prevLId, pending, { keepalive: true }, prevPos).catch((err) => {
          console.warn('Watch time flush error on lesson switch:', err?.message || err);
        });
      } else {
        if (lessonIdRef.current && prevPos > 0 && prevPos !== lastSavedPositionRef.current) {
          lastSavedPositionRef.current = prevPos;
          api.learning.completeLesson(lessonIdRef.current, prevPos, false).catch(() => {});
        }
        accumulatedSecondsRef.current = 0;
      }
      courseIdRef.current = courseId;
      lessonIdRef.current = lessonId;
      const nextInitial = initialTime > 0 ? Math.floor(initialTime) : 0;
      currentPositionRef.current = nextInitial;
      lastSavedPositionRef.current = nextInitial;
    }
  }, [courseId, lessonId, initialTime]);

  const flushPendingWatchTime = useCallback(() => {
    const pending = accumulatedSecondsRef.current;
    const cId = courseIdRef.current;
    const lId = lessonIdRef.current;
    const pos = Math.floor(videoRef.current?.currentTime ?? currentPositionRef.current ?? 0);
    accumulatedSecondsRef.current = 0;
    if (pending >= 5 && cId && lId) {
      lastSavedPositionRef.current = pos;
      api.learning.recordWatchTime(cId, lId, pending, { keepalive: true }, pos).catch((err) => {
        console.warn('Watch time pending flush error:', err?.message || err);
      });
    } else if (lId && pos > 0 && pos !== lastSavedPositionRef.current) {
      lastSavedPositionRef.current = pos;
      api.learning.completeLesson(lId, pos, false).catch(() => {});
    }
  }, []);

  // Watch Time Heartbeat Interval Timer (TSK-WatchTime)
  useEffect(() => {
    if (forcePause && videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setIsPlaying(false);
      flushPendingWatchTime();
    }
  }, [forcePause, flushPendingWatchTime]);

  useEffect(() => {
    if (!isPlaying || !courseId || !lessonId) {
      return;
    }

    const interval = setInterval(() => {
      // Pause accumulator if tab is hidden
      if (document.hidden) {
        return;
      }

      accumulatedSecondsRef.current += 1;

      if (accumulatedSecondsRef.current >= 15) {
        accumulatedSecondsRef.current = 0;
        const pos = Math.floor(videoRef.current?.currentTime ?? currentPositionRef.current ?? 0);
        lastSavedPositionRef.current = pos;
        api.learning.recordWatchTime(courseId, lessonId, 15, {}, pos).catch((err) => {
          console.warn('Watch time heartbeat error:', err?.message || err);
        });
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      // Flush pending watch time on pause or unmount
      flushPendingWatchTime();
    };
  }, [isPlaying, courseId, lessonId, flushPendingWatchTime]);

  // Unmount and page unload listener
  useEffect(() => {
    const handlePageHide = () => {
      flushPendingWatchTime();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      flushPendingWatchTime();
    };
  }, [flushPendingWatchTime]);

  useEffect(() => {
    setHasMediaError(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [finalSrc]);

  useEffect(() => {
    if (seekTo && typeof seekTo.seconds === 'number' && videoRef.current && finalSrc) {
      flushPendingWatchTime();
      const target = Math.max(0, seekTo.seconds);
      videoRef.current.currentTime = target;
      setCurrentTime(target);
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, [seekTo, finalSrc, flushPendingWatchTime]);

  // Auto-hide controls timer
  const resetControlsTimeout = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    if (isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
        setShowSettingsMenu(false);
        setSettingsPanel('main');
        setShowChaptersMenu(false);
      }, 2500);
    }
  }, [isPlaying]);

  const handleMouseMove = () => {
    resetControlsTimeout();
  };

  // Toggle Play / Pause
  const togglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(e => console.warn('Play error:', e));
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
      flushPendingWatchTime();
    }
    setPulsePlayIcon(true);
    setTimeout(() => setPulsePlayIcon(false), 450);
    resetControlsTimeout();
  }, [resetControlsTimeout, flushPendingWatchTime]);

  // Seek video by delta seconds (-10s / +10s)
  const seekRelative = useCallback((seconds) => {
    flushPendingWatchTime();
    if (!videoRef.current) return;
    const newTime = Math.max(0, Math.min(videoRef.current.duration || 0, videoRef.current.currentTime + seconds));
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
    resetControlsTimeout();
  }, [resetControlsTimeout, flushPendingWatchTime]);

  // Scrub bar interaction
  const handleScrubberChange = (e) => {
    flushPendingWatchTime();
    if (!videoRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = pos * duration;
    videoRef.current.currentTime = targetTime;
    setCurrentTime(targetTime);
    resetControlsTimeout();
  };

  const handleScrubberMouseMove = (e) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPosition(pos * 100);
    setHoverTime(pos * duration);
  };

  const handleScrubberMouseLeave = () => {
    setHoverTime(null);
  };

  // Volume & Mute
  const handleVolumeChange = (newVol) => {
    if (!videoRef.current) return;
    const v = Math.max(0, Math.min(1, parseFloat(newVol)));
    videoRef.current.volume = v;
    videoRef.current.muted = v === 0;
    setVolume(v);
    setIsMuted(v === 0);
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    if (isMuted) {
      videoRef.current.muted = false;
      videoRef.current.volume = volume > 0 ? volume : 0.8;
      setIsMuted(false);
    } else {
      videoRef.current.muted = true;
      setIsMuted(true);
    }
  };

  // Speed change
  const handleSpeedSelect = (speed) => {
    if (!videoRef.current) return;
    videoRef.current.playbackRate = speed;
    setPlaybackSpeed(speed);
    setShowSettingsMenu(false);
    setSettingsPanel('main');
    resetControlsTimeout();
  };

  // Quality resolution change
  const handleQualitySelect = (qualityId) => {
    setSelectedQuality(qualityId);
    setShowSettingsMenu(false);
    setSettingsPanel('main');

    const savedTime = videoRef.current ? videoRef.current.currentTime : 0;
    const wasPlaying = videoRef.current ? !videoRef.current.paused : false;

    // Show temporary notice badge
    setQualityNotice(`Resolution: ${qualityId}`);
    setTimeout(() => setQualityNotice(''), 2500);

    // If stream URL contains resolution templates (like Bunny play_720p.mp4), adapt smoothly
    if (videoRef.current && finalSrc.includes('_') && finalSrc.includes('.mp4')) {
      const updatedSrc = finalSrc.replace(/play_\d+p\.mp4/, `play_${qualityId}.mp4`);
      if (updatedSrc !== finalSrc) {
        videoRef.current.src = updatedSrc;
        videoRef.current.currentTime = savedTime;
        if (wasPlaying) {
          videoRef.current.play().catch(() => {});
        }
      }
    }

    resetControlsTimeout();
  };

  // Fullscreen
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(err => {
        console.warn('Fullscreen error:', err);
      });
    } else {
      document.exitFullscreen().catch(err => {
        console.warn('Exit fullscreen error:', err);
      });
    }
  };

  // Picture in Picture
  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (e) {
      console.warn('PiP error:', e);
    }
  };

  // Video event handlers
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const t = videoRef.current.currentTime;
    currentPositionRef.current = t;
    setCurrentTime(t);
    if (onTimeUpdate) {
      onTimeUpdate(Math.floor(t));
    }

    // Update buffer progress
    if (videoRef.current.buffered.length > 0) {
      const end = videoRef.current.buffered.end(videoRef.current.buffered.length - 1);
      setBufferedTime(end);
    }
  };

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    videoRef.current.playbackRate = playbackSpeed;
    const videoDuration = videoRef.current.duration || 0;
    setDuration(videoDuration);
    if (initialTime > 0) {
      const resumeAt = videoDuration > 3 && initialTime >= videoDuration - 2
        ? 0
        : Math.max(0, initialTime);
      videoRef.current.currentTime = resumeAt;
      currentPositionRef.current = resumeAt;
      setCurrentTime(resumeAt);
    }
  };

  // Keyboard controls & Anti-Piracy Shortcut Guard
  useEffect(() => {
    const handleKeyDown = (e) => {
      // 1. DRM Protected shortcuts: Save (Ctrl+S), View Source (Ctrl+U), Inspect (F12, Ctrl+Shift+I/J/C)
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        e.stopPropagation();
        triggerDrmNotice('🛡️ გვერდის და ვიდეოს შენახვა შეზღუდულია TOTC DRM უსაფრთხოებით');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'u' || e.key === 'U')) {
        e.preventDefault();
        e.stopPropagation();
        triggerDrmNotice('🛡️ კოდის წყაროს ნახვა შეზღუდულია');
        return;
      }

      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'i', 'J', 'j', 'C', 'c'].includes(e.key))
      ) {
        e.preventDefault();
        e.stopPropagation();
        triggerDrmNotice('🛡️ დეველოპერის ხელსაწყოებით ჩამოტვირთვა დაბლოკილია');
        return;
      }

      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
        case 'j':
          e.preventDefault();
          seekRelative(-10);
          break;
        case 'ArrowRight':
        case 'l':
          e.preventDefault();
          seekRelative(10);
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          toggleFullscreen();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, seekRelative, triggerDrmNotice]);

  // Tab switch / Screen Recording App Background Detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        flushPendingWatchTime();
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
          setIsPlaying(false);
          triggerDrmNotice('⏸️ ვიდეო შეჩერებულია ფანჯრის გადართვის გამო (უსაფრთხოების რეჟიმი)');
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [triggerDrmNotice, flushPendingWatchTime]);

  // Fullscreen change listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Bunny Stream Iframe postMessage Event Bridge (TSK-019)
  useEffect(() => {
    const handleBunnyMessage = (event) => {
      // Security check: strictly verify allowed origins
      const allowedOrigins = [
        'https://iframe.mediadelivery.net',
        'https://video.bunnycdn.com',
        window.location.origin
      ];
      const isAllowedOrigin = allowedOrigins.includes(event.origin) || (event.origin && event.origin.endsWith('.b-cdn.net'));
      if (!isAllowedOrigin) return;

      let payload = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }

      if (!payload || typeof payload !== 'object') return;

      const eventType = payload.event || payload.type || payload.name;
      const eventTime = payload.currentTime ?? payload.time ?? payload.seconds;

      if (eventType === 'bunny:play' || eventType === 'play') {
        setIsPlaying(true);
      } else if (eventType === 'bunny:pause' || eventType === 'pause') {
        setIsPlaying(false);
        flushPendingWatchTime();
      } else if (eventType === 'bunny:seeking' || eventType === 'seeking' || eventType === 'bunny:seeked' || eventType === 'seeked') {
        flushPendingWatchTime();
      } else if (eventType === 'bunny:timeupdate' || eventType === 'timeupdate') {
        if (typeof eventTime === 'number' && onTimeUpdate) {
          onTimeUpdate(Math.floor(eventTime));
        }
      } else if (eventType === 'bunny:ended' || eventType === 'ended') {
        setIsPlaying(false);
        flushPendingWatchTime();
        if (onEnded) {
          onEnded();
        }
      }
    };

    window.addEventListener('message', handleBunnyMessage);
    return () => window.removeEventListener('message', handleBunnyMessage);
  }, [onTimeUpdate, onEnded, flushPendingWatchTime]);

  const formatTime = (seconds) => {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  useEffect(() => {
    setShowAiChat(false);
    setAiChatTimestamp(0);
    setShowChaptersMenu(false);
    setShowSettingsMenu(false);
    setSettingsPanel('main');
  }, [lessonId]);

  const handleToggleChapterSegments = useCallback(() => {
    if (!hasAiAccess) return;
    setShowChapterSegments((prev) => {
      const next = !prev;
      if (!next) setShowChaptersMenu(false);
      try {
        window.localStorage.setItem('totc_player_chapter_segments', String(next));
      } catch {}
      return next;
    });
    resetControlsTimeout();
  }, [hasAiAccess, resetControlsTimeout]);

  const effectiveShowChapterSegments = Boolean(hasAiAccess && showChapterSegments);

  const captureCurrentVideoSecond = useCallback(() => {
    const sec = Math.max(0, Math.floor(videoRef.current?.currentTime ?? currentTime ?? 0));
    setAiChatTimestamp(sec);
    return sec;
  }, [currentTime]);

  const handleToggleAiHandRaise = useCallback(() => {
    setShowSettingsMenu(false);
    setSettingsPanel('main');
    setShowChaptersMenu(false);
    setShowAiChat((prev) => {
      if (prev) return false;
      captureCurrentVideoSecond();
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        setIsPlaying(false);
        flushPendingWatchTime();
      }
      return true;
    });
  }, [captureCurrentVideoSecond, flushPendingWatchTime]);

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration > 0 ? (bufferedTime / duration) * 100 : 0;

  // Normalize & segment YouTube-style chapters along the scrub timeline
  const normalizedChapters = useMemo(() => {
    if (!Array.isArray(chapters) || chapters.length === 0) return [];
    const seen = new Set();
    return chapters
      .map((ch, idx) => {
        const sec = Math.max(0, Math.floor(Number(ch?.seconds ?? 0)));
        return {
          id: `${sec}-${idx}`,
          seconds: sec,
          timestamp: ch?.timestamp || formatTime(sec),
          title: (ch?.title || ch?.note || `თავი ${idx + 1}`).trim(),
        };
      })
      .filter((ch) => Number.isFinite(ch.seconds) && (duration <= 0 || ch.seconds < duration))
      .sort((a, b) => a.seconds - b.seconds)
      .filter((ch) => {
        if (seen.has(ch.seconds)) return false;
        seen.add(ch.seconds);
        return true;
      });
  }, [chapters, duration]);

  const chapterSegments = useMemo(() => {
    if (!duration || duration <= 0 || normalizedChapters.length === 0) return [];
    const segments = [];
    if (normalizedChapters[0].seconds > 2) {
      segments.push({
        id: 'intro-0',
        start: 0,
        end: normalizedChapters[0].seconds,
        title: title ? `შესავალი — ${title}` : 'შესავალი',
        shortTitle: 'შესავალი',
        isIntro: true,
      });
    }
    normalizedChapters.forEach((ch, idx) => {
      const next = normalizedChapters[idx + 1];
      const start = idx === 0 && ch.seconds <= 2 ? 0 : ch.seconds;
      const end = next ? Math.min(duration, next.seconds) : duration;
      if (end > start) {
        segments.push({
          id: ch.id,
          start,
          end,
          title: ch.title,
          shortTitle: ch.title,
          timestamp: ch.timestamp,
          seconds: ch.seconds,
          isIntro: false,
        });
      }
    });
    return segments;
  }, [duration, normalizedChapters, title]);

  const activeChapter = useMemo(() => {
    if (normalizedChapters.length === 0) return null;
    for (let i = normalizedChapters.length - 1; i >= 0; i--) {
      if (currentTime >= normalizedChapters[i].seconds) {
        return normalizedChapters[i];
      }
    }
    return null;
  }, [normalizedChapters, currentTime]);

  const hoveredSegment = useMemo(() => {
    if (hoverTime === null || chapterSegments.length === 0) return null;
    return (
      chapterSegments.find((seg) => hoverTime >= seg.start && hoverTime < seg.end) ||
      chapterSegments[chapterSegments.length - 1]
    );
  }, [hoverTime, chapterSegments]);

  const handleSeekToChapterSeconds = useCallback((targetSeconds) => {
    flushPendingWatchTime();
    if (!videoRef.current) return;
    const maxDur = duration || videoRef.current.duration || targetSeconds;
    const bounded = Math.max(0, Math.min(maxDur, targetSeconds));
    videoRef.current.currentTime = bounded;
    setCurrentTime(bounded);
    setShowChaptersMenu(false);
    resetControlsTimeout();
  }, [duration, flushPendingWatchTime, resetControlsTimeout]);

  // Concurrent playback guard: checking or blocked by another active device/tab
  if (playbackLockStatus === 'checking') {
    return (
      <div className="relative w-full h-full bg-slate-950 rounded-2xl sm:rounded-[24px] overflow-hidden shadow-2xl border border-slate-800 flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-8 h-8 text-[#00CBB8] animate-spin mb-3" />
        <p className="text-xs sm:text-sm text-slate-300 font-medium">მოწმდება აქტიური სესია...</p>
      </div>
    );
  }

  if (playbackLockStatus === 'blocked') {
    return (
      <div className="relative w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 rounded-2xl sm:rounded-[24px] overflow-y-auto shadow-2xl border border-rose-500/30 flex flex-col items-center justify-center px-3 py-3 sm:p-8 text-center">
        <div className="hidden sm:flex w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-400/30 items-center justify-center mb-4 shadow-lg shrink-0">
          <ShieldAlert className="w-7 h-7 text-rose-400" />
        </div>
        <div className="flex items-center justify-center gap-1.5 sm:block mb-1 sm:mb-2 max-w-md">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 sm:hidden" />
          <h3 className="text-[13px] sm:text-lg font-extrabold text-white leading-tight">
            ერთი მოწყობილობით უკვე ხდება ყურება
          </h3>
        </div>
        <p className="text-[11px] sm:text-sm text-slate-300 max-w-md leading-snug sm:leading-relaxed mb-2.5 sm:mb-5">
          {playbackBlockMessage}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 w-full">
          <button
            type="button"
            disabled={isRetryingLock}
            onClick={() => handleRetryPlaybackLock(false)}
            className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[11px] sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
          >
            {isRetryingLock ? 'მოწმდება...' : 'ხელახლა ცდა'}
          </button>
          <button
            type="button"
            disabled={isRetryingLock}
            onClick={() => handleRetryPlaybackLock(true)}
            className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-[11px] sm:text-sm font-semibold shadow-lg transition-all cursor-pointer disabled:opacity-50"
          >
            ამ მოწყობილობაზე გადმორთვა
          </button>
        </div>
      </div>
    );
  }

  // Case 1: Official Bunny Stream Embed Iframe
  if (isBunnyIframe) {
    let iframeUrl = src;
    if (!iframeUrl.includes('autoplay=')) {
      const sep = iframeUrl.includes('?') ? '&' : '?';
      iframeUrl = `${iframeUrl}${sep}autoplay=false&loop=false&muted=false&preload=true&responsive=true`;
    }

    return (
      <div className="relative w-full h-full bg-black rounded-2xl sm:rounded-[24px] overflow-hidden shadow-2xl border border-slate-800 group">
        {/* Compact Quality Badge (Desktop Hover Only) */}
        <div className="hidden sm:flex absolute top-3.5 right-3.5 z-20 items-center gap-2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className="px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/15 text-[10px] font-bold text-[#00CBB8] shrink-0">
            HD 1080p
          </span>
        </div>

        <iframe
          src={iframeUrl}
          loading="lazy"
          className="w-full h-full border-0 absolute inset-0"
          allow="accelerometer; gyroscope; autoplay; encrypted-media;"
          allowFullScreen={true}
          title={title || 'Lecture Video Stream'}
        />

        {/* Anti-Screen Recording Subtle Moving Watermark */}
        {activeUser && (
          <div
            style={watermarkPositions[wmIndex]}
            className="absolute z-20 pointer-events-none select-none opacity-25 text-[10px] sm:text-[11px] font-mono text-white/90 tracking-wider bg-black/25 px-2.5 py-0.5 rounded-md backdrop-blur-[1px] border border-white/5 transition-all duration-1000 ease-in-out"
          >
            {activeUser.email || activeUser.fullName}
          </div>
        )}

        {/* Hand-Raise AI Button & Overlay Chat for Bunny Iframe */}
        <button
          type="button"
          onClick={handleToggleAiHandRaise}
          className={`absolute bottom-12 sm:bottom-14 right-3 sm:right-4 z-30 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1.5 border shadow-lg cursor-pointer ${
            showAiChat
              ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
              : 'bg-slate-900/85 hover:bg-[#4F46E5] text-white border-white/20 backdrop-blur-md'
          }`}
          title={hasAiAccess ? 'ხელის აწევა — ამ მონაკვეთის AI ახსნა' : 'AI ახსნა — ხელმისაწვდომია AI Pro პაკეტით'}
        >
          {hasAiAccess ? (
            <Hand className="w-3.5 h-3.5 text-[#00CBB8]" />
          ) : (
            <Lock className="w-3 h-3 text-amber-300" />
          )}
          <span>AI ახსნა</span>
          {!hasAiAccess && (
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30 leading-none">
              PRO
            </span>
          )}
        </button>

        {!hasAiAccess && showAiChat ? (
          <div className="absolute bottom-24 right-3 sm:right-4 z-30 w-[calc(100%-1.5rem)] sm:w-80 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-indigo-400/35 p-4 text-white shadow-2xl space-y-3 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#00CBB8]" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">AI ხელის აწევა • PRO</p>
                  <p className="text-[11px] text-slate-300">მყისიერი AI ახსნა ვიდეოს ნებისმიერ წამზე</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAiChat(false)}
                className="text-slate-400 hover:text-white text-xs px-1.5 py-0.5 cursor-pointer"
              >
                ✕
              </button>
            </div>
            {onRequireAiPro && (
              <button
                type="button"
                onClick={() => {
                  setShowAiChat(false);
                  onRequireAiPro();
                }}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#00CBB8] to-cyan-400 hover:brightness-110 text-slate-950 font-extrabold text-xs cursor-pointer transition-all"
              >
                AI პაკეტის გააქტიურება →
              </button>
            )}
          </div>
        ) : (
          <PlayerAiHandRaiseChat
            isOpen={showAiChat}
            onClose={() => setShowAiChat(false)}
            courseId={courseId}
            lessonId={lessonId}
            lessonTitle={title}
            timestampSeconds={aiChatTimestamp}
            onRefreshTimestamp={captureCurrentVideoSecond}
            formatTime={formatTime}
          />
        )}
      </div>
    );
  }

  // Case 2: Empty / unuploaded lecture video placeholder (prevents <video src=""> media errors)
  if (!finalSrc) {
    return (
      <div className="relative w-full h-full bg-slate-950 rounded-[24px] overflow-hidden shadow-2xl border border-slate-800 flex flex-col items-center justify-center p-6 text-center space-y-3 font-poppins">
        <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-700/80 flex items-center justify-center text-[#00CBB8]">
          <Film className="w-8 h-8" />
        </div>
        <div className="space-y-1 max-w-md">
          <p className="text-sm font-bold text-white">{title || 'ვიდეო ლექცია'}</p>
          <p className="text-xs text-slate-400">
            ამ ლექციისთვის ვიდეო ფაილი ჯერ არ არის ატვირთული ან მითითებული.
          </p>
        </div>
      </div>
    );
  }

  // Case 3: Bunny-styled Modern Streaming Player
  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      onContextMenu={handleContextMenu}
      onDragStart={(e) => { e.preventDefault(); return false; }}
      className="relative w-full h-full bg-black rounded-[24px] overflow-hidden shadow-2xl border border-slate-800 select-none group font-poppins"
      style={{
        WebkitTouchCallout: 'none',
        WebkitUserSelect: 'none',
        userSelect: 'none'
      }}
    >
      {/* Native Video Element with DRM Protections */}
      <video
        ref={videoRef}
        src={finalSrc}
        poster={poster}
        playsInline
        disablePictureInPicture
        preload="auto"
        controlsList="nodownload nofullscreen noplaybackrate"
        onContextMenu={handleContextMenu}
        onDragStart={(e) => { e.preventDefault(); return false; }}
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onPlay={() => setIsPlaying(true)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => { setIsBuffering(false); setHasMediaError(false); setIsPlaying(true); }}
        onPause={() => {
          setIsPlaying(false);
          flushPendingWatchTime();
        }}
        onSeeking={() => {
          flushPendingWatchTime();
        }}
        onError={() => {
          setIsBuffering(false);
          setIsPlaying(false);
          setHasMediaError(true);
          flushPendingWatchTime();
        }}
        onEnded={() => {
          setIsPlaying(false);
          flushPendingWatchTime();
          if (onEnded) onEnded();
        }}
        className="w-full h-full object-contain cursor-pointer pointer-events-auto"
        style={{
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none'
        }}
      />

      {/* Playback Error Overlay (leaves bottom control bar clickable) */}
      {hasMediaError && (
        <div className="absolute inset-0 bottom-14 sm:bottom-16 z-10 bg-slate-950/90 flex flex-col items-center justify-center p-4 sm:p-6 text-center space-y-3 sm:space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-md">
            <h4 className="text-sm font-bold text-white">ვიდეოს ჩატვირთვა ვერ მოხერხდა</h4>
            <p className="text-xs text-slate-400">
              შეამოწმეთ ინტერნეტ კავშირი ან ვიდეო წყაროს ხელმისაწვდომობა (CORS/CDN).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setHasMediaError(false);
              if (videoRef.current) {
                videoRef.current.load();
              }
            }}
            className="px-4 py-2 rounded-full bg-[#00CBB8] hover:bg-[#00b5a3] text-white text-xs font-bold transition-colors"
          >
            ხელახლა ცდა
          </button>
        </div>
      )}

      {/* DRM Transparent Protection Shield Overlay & Subtle Moving Watermark */}
      <div 
        onContextMenu={handleContextMenu}
        onDragStart={(e) => { e.preventDefault(); return false; }}
        className="absolute inset-0 z-5 pointer-events-none"
      >
        {activeUser && (
          <div
            style={watermarkPositions[wmIndex]}
            className="absolute select-none opacity-25 text-[10px] sm:text-[11px] font-mono text-white/90 tracking-wider bg-black/25 px-2.5 py-0.5 rounded-md backdrop-blur-[1px] border border-white/5 pointer-events-none transition-all duration-1000 ease-in-out"
          >
            {activeUser.email || activeUser.fullName}
          </div>
        )}
      </div>

      {/* DRM Security Toast Notification */}
      {drmNotice && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-amber-500/50 text-amber-300 text-xs font-semibold shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-top-3 pointer-events-none">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{drmNotice}</span>
        </div>
      )}

      {/* Top Header Banner: Specific Lesson Name & Quality Indicator */}
      <div className={`hidden sm:flex absolute top-3.5 left-4 right-4 z-20 items-center justify-between pointer-events-none transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
        {/* Left: Module / Section name */}
        <div className="flex items-center gap-2 min-w-0">
          {moduleTitle && (
            <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white/90 drop-shadow truncate max-w-xs flex items-center gap-1.5">
              <Film className="w-3 h-3 text-[#00CBB8] shrink-0" />
              <span className="truncate">{moduleTitle}</span>
            </span>
          )}
        </div>

        {/* Right: DRM & Quality Badges (Hover-only so paused IDE/code videos remain clear) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-emerald-500/30 text-[10px] font-bold text-emerald-400 flex items-center gap-1.5 shrink-0" title="DRM Content Protection Active: Anti-Download & Screen Recording Guard">
            <Shield className="w-3 h-3 text-emerald-400" />
            <span className="tracking-wider">DRM SECURE</span>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[10px] font-bold text-[#00CBB8] shrink-0 uppercase tracking-wide">
            {selectedQuality}
          </span>
        </div>
      </div>

      {/* Quality Switch Toast Notification */}
      {qualityNotice && (
        <div className="absolute top-16 right-4 z-20 px-3.5 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-[#00CBB8]/50 text-xs font-semibold text-[#00CBB8] shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <Sparkles className="w-3.5 h-3.5 text-[#00CBB8]" />
          <span>{qualityNotice}</span>
        </div>
      )}

      {/* Buffering Spinner */}
      {isBuffering && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="p-4 rounded-full bg-black/60 backdrop-blur-md">
            <Loader2 className="w-10 h-10 text-[#00CBB8] animate-spin" />
          </div>
        </div>
      )}

      {/* Large Centered Glowing Play Button (Shows when paused without error) */}
      {!isPlaying && !hasMediaError && (
        <div 
          onClick={togglePlay}
          className="absolute inset-0 z-10 flex items-center justify-center cursor-pointer bg-black/25 group-hover:bg-black/35 transition-colors"
        >
          <div className="relative group/play">
            {/* Outer Glow Ring */}
            <div className="absolute -inset-4 rounded-full bg-[#00CBB8]/30 blur-xl group-hover/play:bg-[#00CBB8]/50 transition-all duration-500 animate-pulse" />
            
            <button
              aria-label="Play Video"
              className="relative w-16 h-16 sm:w-24 sm:h-24 rounded-full bg-[#00CBB8] hover:bg-[#00b5a3] text-white flex items-center justify-center shadow-[0_0_40px_rgba(0,203,184,0.7)] group-hover/play:scale-110 active:scale-95 transition-all duration-300 border-2 border-white/40"
            >
              <Play className="w-7 h-7 sm:w-11 sm:h-11 fill-white ml-1" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Click Pulse Animation */}
      {pulsePlayIcon && isPlaying && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white scale-125 animate-out fade-out zoom-out duration-300">
            <Play className="w-8 h-8 fill-white ml-1" />
          </div>
        </div>
      )}

      {/* Floating Hand-Raise AI Mini Chat Overlay or Pro Prompt */}
      {!hasAiAccess && showAiChat ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-16 sm:bottom-20 right-3 sm:right-6 z-30 w-[calc(100%-1.5rem)] sm:w-80 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-indigo-400/35 p-4 text-white shadow-2xl space-y-3 animate-in fade-in zoom-in-95"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#00CBB8]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">AI ხელის აწევა • PRO</p>
                <p className="text-[11px] text-slate-300 leading-snug">
                  მყისიერი AI ახსნა ვიდეოს ნებისმიერ წამზე ხელმისაწვდომია AI Pro პაკეტით
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAiChat(false)}
              className="text-slate-400 hover:text-white text-xs px-1.5 py-0.5 cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>
          {onRequireAiPro && (
            <button
              type="button"
              onClick={() => {
                setShowAiChat(false);
                onRequireAiPro();
              }}
              className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#00CBB8] to-cyan-400 hover:brightness-110 text-slate-950 font-extrabold text-xs cursor-pointer transition-all"
            >
              AI პაკეტის გააქტიურება →
            </button>
          )}
        </div>
      ) : (
        <PlayerAiHandRaiseChat
          isOpen={showAiChat}
          onClose={() => setShowAiChat(false)}
          courseId={courseId}
          lessonId={lessonId}
          lessonTitle={title}
          timestampSeconds={aiChatTimestamp}
          onRefreshTimestamp={captureCurrentVideoSecond}
          formatTime={formatTime}
        />
      )}

      {/* =========================================================================
          Bottom Controls Overlay Bar (Bunny Stream Theme)
          ========================================================================= */}
      <div 
        className={`absolute bottom-0 inset-x-0 z-20 px-2.5 sm:px-6 pb-2.5 sm:pb-4 pt-10 sm:pt-16 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-all duration-300 ${showControls || !isPlaying || showAiChat || showChaptersMenu || showSettingsMenu || hasMediaError ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}`}
      >
        {/* Scrubber Progress Bar (always visible; YouTube-style chapter segments toggleable from Settings) */}
        <div 
          onClick={handleScrubberChange}
          onMouseMove={handleScrubberMouseMove}
          onMouseLeave={handleScrubberMouseLeave}
          className="relative h-4 cursor-pointer mb-1.5 sm:mb-2.5 group/bar flex items-center"
        >
          {effectiveShowChapterSegments && chapterSegments.length > 0 ? (
            <>
              {chapterSegments.map((seg, idx) => {
                const isLast = idx === chapterSegments.length - 1;
                const segSpan = Math.max(0.01, seg.end - seg.start);
                const leftPct = (seg.start / duration) * 100;
                const widthPct = (segSpan / duration) * 100;
                const segBuffered = Math.max(0, Math.min(100, ((bufferedTime - seg.start) / segSpan) * 100));
                const segPlayed = Math.max(0, Math.min(100, ((currentTime - seg.start) / segSpan) * 100));
                const isHoveredSeg = hoveredSegment?.id === seg.id;

                return (
                  <div
                    key={seg.id}
                    className="absolute inset-y-0 flex items-center"
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      paddingRight: isLast ? 0 : '3px',
                    }}
                  >
                    <div
                      className={`relative w-full rounded-full overflow-hidden bg-white/25 transition-all duration-150 ${
                        isHoveredSeg ? 'h-3' : 'h-1.5 group-hover/bar:h-2'
                      }`}
                    >
                      <div
                        className="absolute inset-y-0 left-0 bg-white/35 transition-all duration-300"
                        style={{ width: `${segBuffered}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 bg-[#00CBB8]"
                        style={{ width: `${segPlayed}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {/* Smooth Scrubber Thumb */}
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white shadow-[0_0_12px_rgba(0,203,184,0.9)] border-2 border-[#00CBB8] scale-0 group-hover/bar:scale-100 transition-transform duration-150 pointer-events-none z-10"
                style={{ left: `${progressPercent}%` }}
              />
            </>
          ) : (
            <div className="relative w-full h-1.5 group-hover/bar:h-2.5 bg-white/20 rounded-full transition-all duration-200 flex items-center">
              {/* Buffered Progress */}
              <div 
                className="absolute left-0 top-0 bottom-0 bg-white/35 rounded-full transition-all duration-300"
                style={{ width: `${bufferedPercent}%` }}
              />

              {/* Played Progress (Bunny Teal) */}
              <div 
                className="relative h-full bg-[#00CBB8] rounded-full"
                style={{ width: `${progressPercent}%` }}
              >
                {/* Scrubber Thumb */}
                <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-4 h-4 rounded-full bg-white shadow-[0_0_12px_rgba(0,203,184,0.9)] border-2 border-[#00CBB8] scale-0 group-hover/bar:scale-100 transition-transform duration-150" />
              </div>
            </div>
          )}

          {/* Hover Time + Chapter Title Tooltip */}
          {hoverTime !== null && (
            <div 
              className="absolute bottom-full mb-2 -translate-x-1/2 px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-white/15 shadow-2xl pointer-events-none flex flex-col items-center gap-0.5 max-w-[230px] z-30"
              style={{
                left: `${effectiveShowChapterSegments && hoveredSegment ? Math.min(88, Math.max(12, hoverPosition)) : Math.min(94, Math.max(6, hoverPosition))}%`,
              }}
            >
              {effectiveShowChapterSegments && hoveredSegment && (
                <span className="text-[11px] font-bold text-white truncate max-w-[205px]">
                  {hoveredSegment.shortTitle || hoveredSegment.title}
                </span>
              )}
              <span className="text-[10px] font-mono font-bold text-[#00CBB8]">
                {formatTime(hoverTime)}
              </span>
            </div>
          )}
        </div>

        {/* Control Buttons Row */}
        <div className="flex items-center justify-between gap-2 text-white text-sm">
          {/* Left Controls: Play/Pause, Rewind, Forward, Volume, Time, Active Chapter */}
          <div className="flex-1 min-w-0 flex items-center gap-0.5 sm:gap-1.5 md:gap-2">
            {/* Play / Pause Toggle */}
            <button
              onClick={togglePlay}
              className="p-1 sm:p-2 rounded-xl text-white/90 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            >
              {isPlaying ? <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" /> : <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />}
            </button>

            {/* Rewind 10s */}
            <button
              onClick={() => seekRelative(-10)}
              className="p-1 sm:p-2 rounded-xl text-white/80 hover:text-[#00CBB8] hover:bg-white/10 transition-colors relative group/btn shrink-0"
              title="Rewind 10s (←)"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="absolute text-[8px] font-bold top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none font-mono">10</span>
            </button>

            {/* Fast-Forward 10s */}
            <button
              onClick={() => seekRelative(10)}
              className="p-1 sm:p-2 rounded-xl text-white/80 hover:text-[#00CBB8] hover:bg-white/10 transition-colors relative group/btn shrink-0"
              title="Forward 10s (→)"
            >
              <RotateCw className="w-4 h-4" />
              <span className="absolute text-[8px] font-bold top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none font-mono">10</span>
            </button>

            {/* Volume Control + Slider */}
            <div className="flex items-center gap-1 sm:gap-2 group/vol shrink-0">
              <button
                onClick={toggleMute}
                className="p-1 sm:p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-rose-400" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
              
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(e.target.value)}
                className="hidden md:block w-14 xl:w-16 h-1.5 bg-white/30 rounded-lg appearance-none cursor-pointer accent-[#00CBB8] transition-all"
              />
            </div>

            {/* Time Display */}
            <div className="text-[10px] sm:text-xs text-slate-300 font-mono font-medium tracking-tight pl-0.5 sm:pl-2 whitespace-nowrap shrink-0">
              <span className="text-white font-semibold">{formatTime(currentTime)}</span>
              <span className="hidden sm:inline text-slate-500 mx-1 sm:mx-1.5">/</span>
              <span className="hidden sm:inline">{formatTime(duration)}</span>
            </div>

            {/* Active Chapter Pill + Chapters Popover (YouTube-style) */}
            {effectiveShowChapterSegments && normalizedChapters.length > 0 ? (
              <div className="relative min-w-0 flex-initial">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowChaptersMenu((prev) => !prev);
                    setShowSettingsMenu(false);
                    setSettingsPanel('main');
                    resetControlsTimeout();
                  }}
                  className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-lg text-[11px] sm:text-xs font-medium transition-all w-full max-w-[160px] lg:max-w-[230px] min-w-0 cursor-pointer ${
                    showChaptersMenu
                      ? 'bg-white/20 text-white'
                      : 'text-slate-200 hover:text-white hover:bg-white/10'
                  }`}
                  title={activeChapter ? activeChapter.title : 'ვიდეოს თავები'}
                >
                  <span className="text-slate-500 hidden sm:inline shrink-0">•</span>
                  <span className="truncate font-semibold min-w-0">
                    {activeChapter ? activeChapter.title : normalizedChapters[0].title}
                  </span>
                  <ChevronRight className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${showChaptersMenu ? '-rotate-90 text-[#00CBB8]' : ''}`} />
                </button>

                {showChaptersMenu && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-12 left-0 bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-xl p-2 shadow-2xl w-[260px] sm:w-[310px] max-h-64 overflow-y-auto z-30 animate-in fade-in zoom-in-95"
                  >
                    <div className="text-[10px] uppercase font-bold text-slate-400 px-2.5 py-1.5 tracking-wider border-b border-white/10 mb-1 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <ListVideo className="w-3.5 h-3.5 text-[#00CBB8]" />
                        ვიდეოს თავები
                      </span>
                      <span className="text-[#00CBB8]">{normalizedChapters.length}</span>
                    </div>
                    <div className="space-y-1">
                      {normalizedChapters.map((ch) => {
                        const isActive = activeChapter?.id === ch.id;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => handleSeekToChapterSeconds(ch.seconds)}
                            className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#00CBB8]/20 text-white border border-[#00CBB8]/40'
                                : 'text-slate-300 hover:bg-white/10 hover:text-white border border-transparent'
                            }`}
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                                isActive ? 'bg-[#00CBB8] text-slate-950' : 'bg-white/10 text-[#00CBB8]'
                              }`}
                            >
                              {ch.timestamp}
                            </span>
                            <span className="truncate font-medium flex-1">{ch.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : effectiveShowChapterSegments && onGenerateChapters ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onGenerateChapters();
                }}
                disabled={generatingChapters}
                className="hidden sm:inline-flex items-center gap-1 p-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-slate-200 hover:text-white transition-all shrink-0 cursor-pointer disabled:opacity-50"
                title="AI თავების შექმნა ვიდეოს პროგრეს-ბარზე"
              >
                {generatingChapters ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00CBB8]" />
                ) : (
                  <ListVideo className="w-3.5 h-3.5 text-[#00CBB8]" />
                )}
              </button>
            ) : null}
          </div>

          {/* Right Controls: Hand-Raise AI, Quality Selector, Speed Selector, PiP, Fullscreen */}
          <div className="flex items-center gap-1 sm:gap-2 relative shrink-0">
            {/* Hand-Raise AI Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleAiHandRaise();
              }}
              className={`px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1 sm:gap-1.5 border cursor-pointer ${
                showAiChat
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5] shadow-[0_0_16px_rgba(79,70,229,0.55)]'
                  : 'bg-white/10 hover:bg-[#4F46E5]/85 text-white border-white/15 hover:border-[#4F46E5]'
              }`}
              title={hasAiAccess ? 'ხელის აწევა — ამ მონაკვეთის AI ახსნა' : 'AI ახსნა — ხელმისაწვდომია AI Pro პაკეტით'}
            >
              {hasAiAccess ? (
                <Hand className={`w-3.5 h-3.5 ${showAiChat ? 'text-white' : 'text-[#00CBB8]'}`} />
              ) : (
                <Lock className={`w-3 h-3 ${showAiChat ? 'text-white' : 'text-amber-300'}`} />
              )}
              <span className="hidden sm:inline">AI ახსნა</span>
              {!hasAiAccess && (
                <span className="text-[9px] px-1 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30 leading-none">
                  PRO
                </span>
              )}
            </button>

            {/* Unified Video Settings (Progress Bar Toggle, Quality, Speed) */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSettingsMenu((prev) => {
                    const next = !prev;
                    if (next) setSettingsPanel('main');
                    return next;
                  });
                  setShowChaptersMenu(false);
                  resetControlsTimeout();
                }}
                className={`p-1.5 sm:p-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center border cursor-pointer ${
                  showSettingsMenu
                    ? 'bg-[#00CBB8] text-slate-950 border-[#00CBB8]'
                    : 'bg-white/10 hover:bg-white/20 text-white/90 hover:text-white border-white/10'
                }`}
                title="ვიდეოს პარამეტრები (ხარისხი, სიჩქარე, პროგრეს-ბარი)"
              >
                <Settings className={`w-4 h-4 transition-transform duration-200 ${showSettingsMenu ? 'rotate-45' : ''}`} />
              </button>

              {showSettingsMenu && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-12 right-0 bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-2xl p-2 shadow-2xl w-[250px] sm:w-[270px] z-30 animate-in fade-in zoom-in-95 font-poppins"
                >
                  {settingsPanel === 'main' && (
                    <div className="space-y-1">
                      <div className="text-[10px] uppercase font-bold text-slate-400 px-2.5 py-1 tracking-wider border-b border-white/10 mb-1 flex items-center justify-between">
                        <span>ვიდეოს პარამეტრები</span>
                        <span className="text-[#00CBB8] text-[9px]">{selectedQuality.toUpperCase()} • {playbackSpeed}x</span>
                      </div>

                      {/* Chapter Segmentation Toggle (Locked with PRO info when !hasAiAccess) */}
                      {hasAiAccess ? (
                        <button
                          type="button"
                          onClick={handleToggleChapterSegments}
                          className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <ListVideo className={`w-3.5 h-3.5 ${showChapterSegments ? 'text-[#00CBB8]' : 'text-slate-400'}`} />
                            <span>თავებად დაყოფა</span>
                          </span>
                          <span
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                              showChapterSegments ? 'bg-[#00CBB8]' : 'bg-white/20'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                showChapterSegments ? 'translate-x-4' : 'translate-x-1'
                              }`}
                            />
                          </span>
                        </button>
                      ) : (
                        <div
                          className="w-full px-2.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/20 space-y-1"
                          title="ხელმისაწვდომია AI Pro გამომწერებისთვის"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-300 opacity-85 cursor-not-allowed">
                            <span className="flex items-center gap-1.5 min-w-0">
                              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              <span className="truncate">თავებად დაყოფა</span>
                              <span className="text-[9px] px-1 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold border border-amber-400/30 leading-none shrink-0">
                                PRO
                              </span>
                            </span>
                            <span className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-white/10 opacity-50">
                              <span className="inline-block h-3.5 w-3.5 transform rounded-full bg-slate-300 translate-x-1" />
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px] text-amber-200/90 leading-snug">
                            <span>მხოლოდ AI Pro გამომწერებისთვის</span>
                            {onRequireAiPro && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowSettingsMenu(false);
                                  onRequireAiPro();
                                }}
                                className="text-[#00CBB8] hover:underline font-bold shrink-0 cursor-pointer"
                              >
                                გააქტიურება →
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Quality Submenu Trigger */}
                      <button
                        type="button"
                        onClick={() => setSettingsPanel('quality')}
                        className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-[#00CBB8]" />
                          <span>ხარისხი</span>
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-slate-300 font-medium">
                          <span className="uppercase">{selectedQuality}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        </span>
                      </button>

                      {/* Speed Submenu Trigger */}
                      <button
                        type="button"
                        onClick={() => setSettingsPanel('speed')}
                        className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Tv className="w-3.5 h-3.5 text-[#00CBB8]" />
                          <span>სიჩქარე</span>
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-slate-300 font-medium">
                          <span>{playbackSpeed === 1 ? '1x (ჩვეულ.)' : `${playbackSpeed}x`}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        </span>
                      </button>
                    </div>
                  )}

                  {settingsPanel === 'quality' && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setSettingsPanel('main')}
                        className="w-full px-2 py-1.5 mb-1 border-b border-white/10 flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#00CBB8] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>ხარისხი</span>
                      </button>
                      <div className="space-y-0.5">
                        {qualityOptions.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleQualitySelect(opt.id)}
                            className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between text-left transition-colors cursor-pointer ${
                              selectedQuality === opt.id
                                ? 'bg-[#00CBB8]/20 text-[#00CBB8]'
                                : 'text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span>{opt.id}</span>
                                <span className={`text-[9px] px-1 py-0.2 rounded font-bold ${opt.badge === 'HD' ? 'bg-[#00CBB8]/30 text-[#00CBB8]' : 'bg-slate-700 text-slate-300'}`}>
                                  {opt.badge}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-normal">{opt.desc}</div>
                            </div>
                            {selectedQuality === opt.id && <Check className="w-4 h-4 text-[#00CBB8] shrink-0" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {settingsPanel === 'speed' && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setSettingsPanel('main')}
                        className="w-full px-2 py-1.5 mb-1 border-b border-white/10 flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#00CBB8] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>დაკვრის სიჩქარე</span>
                      </button>
                      <div className="space-y-0.5">
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => handleSpeedSelect(s)}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-between text-left transition-colors cursor-pointer ${
                              playbackSpeed === s
                                ? 'bg-[#00CBB8]/20 text-[#00CBB8]'
                                : 'text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <span>{s === 1 ? '1x (ჩვეულებრივი)' : `${s}x`}</span>
                            {playbackSpeed === s && <Check className="w-3.5 h-3.5 text-[#00CBB8]" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Fullscreen */}
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              title="Fullscreen (F)"
            >
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
