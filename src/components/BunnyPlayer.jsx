import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  Play, Pause, RotateCcw, RotateCw, Volume2, Volume1, VolumeX, 
  Maximize, Minimize, Settings, Check, Loader2, Hand,
  Tv, Film, SlidersHorizontal, Sparkles, Shield, ShieldAlert, Lock,
  ChevronRight, ChevronLeft, ListVideo
} from 'lucide-react';
import { api, resolveAuthorizedMediaUrl } from '../services/api';
import { PlayerAiHandRaiseChat } from './player/PlayerAiHandRaiseChat';
import BunnyPlayerControlsBar from './player/BunnyPlayerControlsBar';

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
        triggerDrmNotice('🛡️ გვერდის და ვიდეოს შენახვა შეზღუდულია UnarAi DRM უსაფრთხოებით');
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
        <Loader2 className="w-8 h-8 text-[#8B5CF6] animate-spin mb-3" />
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
            className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl bg-[#7C3AED] hover:bg-[#4338CA] text-white text-[11px] sm:text-sm font-semibold shadow-lg transition-all cursor-pointer disabled:opacity-50"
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
        {/* Persistent Top-Right UnarAi Broadcast Watermark (Netflix / HBO style) */}
        <img
          src="/assets/unarai-video-bug.png"
          alt="UnarAi"
          draggable={false}
          className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 w-7 h-7 sm:w-8 sm:h-8 object-contain pointer-events-none select-none opacity-85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]"
        />

        {/* Compact Quality Badge (Desktop Hover Only) */}
        <div className="hidden sm:flex absolute top-4 right-14 z-20 items-center gap-2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className="px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/15 text-[10px] font-bold text-[#8B5CF6] shrink-0">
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
              ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
              : 'bg-slate-900/85 hover:bg-[#7C3AED] text-white border-white/20 backdrop-blur-md'
          }`}
          title={hasAiAccess ? 'ხელის აწევა — ამ მონაკვეთის AI ახსნა' : 'AI ახსნა — ხელმისაწვდომია AI Pro პაკეტით'}
        >
          {hasAiAccess ? (
            <Hand className="w-3.5 h-3.5 text-[#8B5CF6]" />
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
                  <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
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
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-cyan-400 hover:brightness-110 text-slate-950 font-extrabold text-xs cursor-pointer transition-all"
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
        <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-700/80 flex items-center justify-center text-[#8B5CF6]">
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
            className="px-4 py-2 rounded-full bg-[#8B5CF6] hover:bg-[#00b5a3] text-white text-xs font-bold transition-colors"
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

      {/* Persistent Top-Right UnarAi Broadcast Watermark (Netflix / HBO style) */}
      <img
        src="/assets/unarai-video-bug.png"
        alt="UnarAi"
        draggable={false}
        className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 w-7 h-7 sm:w-9 sm:h-9 object-contain pointer-events-none select-none opacity-85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]"
      />

      {/* Top Header Banner: Specific Lesson Name & Quality Indicator */}
      <div className={`hidden sm:flex absolute top-4 left-4 right-16 z-20 items-center justify-between pointer-events-none transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
        {/* Left: Module / Section name */}
        <div className="flex items-center gap-2 min-w-0">
          {moduleTitle && (
            <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white/90 drop-shadow truncate max-w-xs flex items-center gap-1.5">
              <Film className="w-3 h-3 text-[#8B5CF6] shrink-0" />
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

          <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[10px] font-bold text-[#8B5CF6] shrink-0 uppercase tracking-wide">
            {selectedQuality}
          </span>
        </div>
      </div>

      {/* Quality Switch Toast Notification */}
      {qualityNotice && (
        <div className="absolute top-16 right-4 z-20 px-3.5 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-[#8B5CF6]/50 text-xs font-semibold text-[#8B5CF6] shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <Sparkles className="w-3.5 h-3.5 text-[#8B5CF6]" />
          <span>{qualityNotice}</span>
        </div>
      )}

      {/* Buffering Spinner */}
      {isBuffering && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="p-4 rounded-full bg-black/60 backdrop-blur-md">
            <Loader2 className="w-10 h-10 text-[#8B5CF6] animate-spin" />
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
            <div className="absolute -inset-4 rounded-full bg-[#8B5CF6]/30 blur-xl group-hover/play:bg-[#8B5CF6]/50 transition-all duration-500 animate-pulse" />
            
            <button
              aria-label="Play Video"
              className="relative w-16 h-16 sm:w-24 sm:h-24 rounded-full bg-[#8B5CF6] hover:bg-[#00b5a3] text-white flex items-center justify-center shadow-[0_0_40px_rgba(0,203,184,0.7)] group-hover/play:scale-110 active:scale-95 transition-all duration-300 border-2 border-white/40"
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
                <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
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
              className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-cyan-400 hover:brightness-110 text-slate-950 font-extrabold text-xs cursor-pointer transition-all"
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

      {/* Bottom Controls Overlay Bar (Bunny Stream Theme) */}
      <BunnyPlayerControlsBar
        showControls={showControls}
        isPlaying={isPlaying}
        showAiChat={showAiChat}
        showChaptersMenu={showChaptersMenu}
        setShowChaptersMenu={setShowChaptersMenu}
        showSettingsMenu={showSettingsMenu}
        setShowSettingsMenu={setShowSettingsMenu}
        settingsPanel={settingsPanel}
        setSettingsPanel={setSettingsPanel}
        hasMediaError={hasMediaError}
        handleScrubberChange={handleScrubberChange}
        handleScrubberMouseMove={handleScrubberMouseMove}
        handleScrubberMouseLeave={handleScrubberMouseLeave}
        effectiveShowChapterSegments={effectiveShowChapterSegments}
        chapterSegments={chapterSegments}
        duration={duration}
        bufferedTime={bufferedTime}
        currentTime={currentTime}
        hoveredSegment={hoveredSegment}
        progressPercent={progressPercent}
        bufferedPercent={bufferedPercent}
        hoverTime={hoverTime}
        hoverPosition={hoverPosition}
        formatTime={formatTime}
        togglePlay={togglePlay}
        seekRelative={seekRelative}
        toggleMute={toggleMute}
        isMuted={isMuted}
        volume={volume}
        handleVolumeChange={handleVolumeChange}
        normalizedChapters={normalizedChapters}
        activeChapter={activeChapter}
        resetControlsTimeout={resetControlsTimeout}
        handleSeekToChapterSeconds={handleSeekToChapterSeconds}
        onGenerateChapters={onGenerateChapters}
        generatingChapters={generatingChapters}
        handleToggleAiHandRaise={handleToggleAiHandRaise}
        hasAiAccess={hasAiAccess}
        selectedQuality={selectedQuality}
        playbackSpeed={playbackSpeed}
        showChapterSegments={showChapterSegments}
        handleToggleChapterSegments={handleToggleChapterSegments}
        onRequireAiPro={onRequireAiPro}
        qualityOptions={qualityOptions}
        handleQualitySelect={handleQualitySelect}
        handleSpeedSelect={handleSpeedSelect}
        toggleFullscreen={toggleFullscreen}
        isFullscreen={isFullscreen}
      />
    </div>
  );
}
