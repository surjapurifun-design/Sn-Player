import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Camera,
  ListMusic,
  Lock,
  LockOpen,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  APP_LOGO_URL,
  APP_NAME,
  MediaTrack,
  PlayerSettings,
  buildVideoCssFilter,
  computeGammaExponent,
  computeSharpenKernel,
} from '../types/playerSettings';
import { useAudioEngine } from '../hooks/useAudioEngine';

interface PlayerDisplayProps {
  track: MediaTrack;
  settings: PlayerSettings;
  hudMessage: string | null;
  onShowHud: (message: string) => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onTrackEnded: () => void;
  onExitBackgroundMode: () => void;
  onOpenSettings: () => void;
  onOpenPlaylist: () => void;
  onDropFiles: (files: FileList) => void;
  autoPlayTrigger: number;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PlayerDisplay: React.FC<PlayerDisplayProps> = ({
  track,
  settings,
  hudMessage,
  onShowHud,
  onPrevTrack,
  onNextTrack,
  onTrackEnded,
  onExitBackgroundMode,
  onOpenSettings,
  onOpenPlaylist,
  onDropFiles,
  autoPlayTrigger,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const controlsTimerRef = useRef<number | null>(null);
  const retriedWithoutCorsRef = useRef(false);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'center' | 'right' }>({
    time: 0,
    side: 'center',
  });
  const seekFeedbackTimerRef = useRef<number | null>(null);
  const swipeStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    width: number;
    active: boolean;
    cancelled: boolean;
    lastTargetTime: number;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isMiniPopup, setIsMiniPopup] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [seekRipple, setSeekRipple] = useState<{
    side: 'left' | 'right';
    seconds: number;
    pulseKey: number;
  } | null>(null);
  const [slideSeekPreview, setSlideSeekPreview] = useState<{
    targetTime: number;
    deltaSeconds: number;
    duration: number;
  } | null>(null);

  const { ensureAudioEngine, getAnalyser } = useAudioEngine(videoRef, settings.audio);

  const showVisualizer =
    track.type === 'audio' || settings.playback.backgroundAudioMode;

  const scheduleHideControls = useCallback(() => {
    if (controlsTimerRef.current) {
      window.clearTimeout(controlsTimerRef.current);
    }
    setControlsVisible(true);
    controlsTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setControlsVisible(false);
      }
    }, 3200);
  }, []);

  // Load track source (supports MP4, WebM, MKV, MOV, MP3, FLAC, WAV, AAC, OGG, Opus, and HLS .m3u8)
  useEffect(() => {
    const media = videoRef.current;
    if (!media) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    retriedWithoutCorsRef.current = false;
    setMediaError(null);
    setCurrentTime(0);
    setDuration(0);

    const isLocalOrSameOrigin =
      track.url.startsWith('blob:') ||
      track.url.startsWith('/') ||
      track.url.includes('/_capacitor_file_/') ||
      track.url.includes('/_capacitor_content_/') ||
      (typeof window !== 'undefined' && track.url.startsWith(window.location.origin));
    if (isLocalOrSameOrigin) {
      media.removeAttribute('crossorigin');
    } else {
      media.crossOrigin = 'anonymous';
    }

    const isHls =
      track.format === 'M3U8' ||
      track.url.toLowerCase().includes('.m3u8') ||
      track.mimeType === 'application/vnd.apple.mpegurl';

    if (isHls && Hls.isSupported() && !media.canPlayType('application/vnd.apple.mpegurl')) {
      const hls = new Hls({ enableWorker: true });
      hlsRef.current = hls;
      hls.loadSource(track.url);
      hls.attachMedia(media);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setMediaError(`Could not decode HLS stream (${track.format}).`);
          setIsPlaying(false);
        }
      });
    } else {
      media.src = track.url;
      media.load();
    }

    media.playbackRate = settings.playback.playbackRate;
    media.loop = settings.playback.loopTrack;

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: APP_NAME,
          album: track.folderPath || 'Media Library',
          artwork: [
            {
              src: APP_LOGO_URL,
              sizes: '512x512',
              type: 'image/png',
            },
          ],
        });
        navigator.mediaSession.setActionHandler('play', () => {
          ensureAudioEngine();
          media.play().catch(() => {});
        });
        navigator.mediaSession.setActionHandler('pause', () => media.pause());
        navigator.mediaSession.setActionHandler('previoustrack', onPrevTrack);
        navigator.mediaSession.setActionHandler('nexttrack', onNextTrack);
      } catch {
        // Ignore MediaSession errors in restricted environments
      }
    }

    if (autoPlayTrigger > 0) {
      ensureAudioEngine();
      media.play().catch(() => {
        setIsPlaying(false);
      });
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, track.url, autoPlayTrigger]);

  // Sync playbackRate & loop
  useEffect(() => {
    const media = videoRef.current;
    if (!media) return;
    media.playbackRate = settings.playback.playbackRate;
    media.loop = settings.playback.loopTrack;
  }, [settings.playback.playbackRate, settings.playback.loopTrack]);

  // Listen to fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Live audio visualizer loop
  useEffect(() => {
    if (!showVisualizer) return;
    let rafId = 0;
    let phase = 0;

    const draw = () => {
      rafId = window.requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const analyser = getAnalyser();
      const barCount = 44;
      const gap = 4;
      const barWidth = Math.max(4, (width - gap * (barCount - 1)) / barCount);

      if (analyser && isPlaying) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);

        for (let i = 0; i < barCount; i++) {
          const dataIdx = Math.min(data.length - 1, Math.floor((i / barCount) * data.length));
          const normalized = data[dataIdx] / 255;
          const barHeight = Math.max(6, normalized * (height - 8));
          const x = i * (barWidth + gap);
          const y = height - barHeight;

          const grad = ctx.createLinearGradient(0, height, 0, y);
          grad.addColorStop(0, '#0284c7');
          grad.addColorStop(1, '#38bdf8');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, 3);
          ctx.fill();
        }
      } else {
        phase += isPlaying ? 0.08 : 0.025;
        for (let i = 0; i < barCount; i++) {
          const wave = Math.sin(phase + i * 0.28) * 0.5 + 0.5;
          const amplitude = isPlaying ? 0.42 : 0.14;
          const barHeight = Math.max(5, wave * amplitude * height + 6);
          const x = i * (barWidth + gap);
          const y = height - barHeight;
          ctx.fillStyle = isPlaying
            ? 'rgba(56, 189, 248, 0.72)'
            : 'rgba(148, 163, 184, 0.28)';
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, 3);
          ctx.fill();
        }
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [showVisualizer, isPlaying, getAnalyser]);

  const togglePlay = useCallback(() => {
    const media = videoRef.current;
    if (!media) return;
    ensureAudioEngine();
    if (media.paused) {
      media.play().catch(() => {});
    } else {
      media.pause();
    }
    scheduleHideControls();
  }, [ensureAudioEngine, scheduleHideControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const media = videoRef.current;
      if (!media) return;
      const maxTime = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : Infinity;
      const target = Math.max(0, Math.min(maxTime, media.currentTime + delta));
      media.currentTime = target;
      setCurrentTime(target);

      const side: 'left' | 'right' = delta < 0 ? 'left' : 'right';
      const step = Math.abs(delta);
      setSeekRipple((prev) => ({
        side,
        seconds: prev && prev.side === side ? prev.seconds + step : step,
        pulseKey: (prev?.pulseKey ?? 0) + 1,
      }));

      if (seekFeedbackTimerRef.current) {
        window.clearTimeout(seekFeedbackTimerRef.current);
      }
      seekFeedbackTimerRef.current = window.setTimeout(() => {
        setSeekRipple(null);
      }, 750);

      scheduleHideControls();
    },
    [scheduleHideControls]
  );

  // Horizontal Slide-to-Seek: Slide Right = Forward, Slide Left = Backward
  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (isLocked || isMiniPopup) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const media = videoRef.current;
      if (!media) return;

      const rect = e.currentTarget.getBoundingClientRect();
      swipeStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: media.currentTime || 0,
        width: Math.max(200, rect.width),
        active: false,
        cancelled: false,
        lastTargetTime: media.currentTime || 0,
      };
    },
    [isLocked, isMiniPopup]
  );

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const state = swipeStateRef.current;
      if (!state || state.cancelled || state.pointerId !== e.pointerId) return;
      const media = videoRef.current;
      if (!media) return;

      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;

      if (!state.active) {
        if (Math.abs(dy) > 22 && Math.abs(dy) > Math.abs(dx)) {
          state.cancelled = true;
          return;
        }
        if (Math.abs(dx) < 16) return;
        state.active = true;
        suppressNextClickRef.current = true;
        if (singleTapTimerRef.current) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors on unsupported targets
        }
      }

      const mediaDuration = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 0;
      // Full-width drag scrubs smoothly (~90s on long videos, or full duration on shorter clips)
      const fullSwipeSeconds = mediaDuration > 0 ? Math.min(120, Math.max(30, mediaDuration * 0.45)) : 90;
      const rawDelta = (dx / state.width) * fullSwipeSeconds;
      const targetTime =
        mediaDuration > 0
          ? Math.max(0, Math.min(mediaDuration, state.startTime + rawDelta))
          : Math.max(0, state.startTime + rawDelta);

      const appliedDelta = Math.round(targetTime - state.startTime);
      state.lastTargetTime = targetTime;

      media.currentTime = targetTime;
      setCurrentTime(targetTime);
      setSlideSeekPreview({
        targetTime,
        deltaSeconds: appliedDelta,
        duration: mediaDuration,
      });
    },
    []
  );

  const handleStagePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const state = swipeStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;

      if (state.active) {
        const media = videoRef.current;
        if (media) {
          media.currentTime = state.lastTargetTime;
          setCurrentTime(state.lastTargetTime);
        }
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release errors
        }
        scheduleHideControls();
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);
      }

      swipeStateRef.current = null;
      setSlideSeekPreview(null);
    },
    [scheduleHideControls]
  );

  // YouTube-style tap handler: double-tap left (-10s), double-tap right (+10s), rapid follow-up taps stack +10s/-10s
  const handleStageTap = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      if (isLocked || isMiniPopup) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      const side: 'left' | 'center' | 'right' =
        relX < 0.35 ? 'left' : relX > 0.65 ? 'right' : 'center';

      const now = Date.now();
      const isDoubleTap =
        side !== 'center' &&
        lastTapRef.current.side === side &&
        now - lastTapRef.current.time < 340;
      const isStackingTap =
        side !== 'center' && seekRipple !== null && seekRipple.side === side;

      lastTapRef.current = { time: now, side };

      if (isDoubleTap || isStackingTap) {
        if (singleTapTimerRef.current) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        seekBy(side === 'left' ? -10 : 10);
        return;
      }

      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }

      if (side === 'center') {
        togglePlay();
      } else {
        singleTapTimerRef.current = window.setTimeout(() => {
          togglePlay();
          singleTapTimerRef.current = null;
        }, 250);
      }
    },
    [isLocked, isMiniPopup, seekRipple, seekBy, togglePlay]
  );

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (seekFeedbackTimerRef.current) window.clearTimeout(seekFeedbackTimerRef.current);
      if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    };
  }, []);

  const toggleMute = useCallback(() => {
    const media = videoRef.current;
    if (!media) return;
    media.muted = !media.muted;
    setIsMuted(media.muted);
    onShowHud(media.muted ? 'Muted' : 'Sound On');
  }, [onShowHud]);

  const toggleFullscreen = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (!document.fullscreenElement) {
      stage.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handlePip = useCallback(async () => {
    const media = videoRef.current;
    if (!media) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      if (
        document.pictureInPictureEnabled &&
        track.type === 'video' &&
        !settings.playback.backgroundAudioMode &&
        typeof media.requestPictureInPicture === 'function'
      ) {
        await media.requestPictureInPicture();
        onShowHud('Pop-up Window Active');
        return;
      }
      setIsMiniPopup((prev) => !prev);
      onShowHud('Floating Mini Player');
    } catch {
      setIsMiniPopup((prev) => !prev);
      onShowHud('Floating Mini Player');
    }
  }, [track.type, settings.playback.backgroundAudioMode, onShowHud]);

  const handleSnapshot = useCallback(() => {
    const media = videoRef.current;
    if (!media || track.type === 'audio') {
      onShowHud('Snapshot available for video only');
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = media.videoWidth || 1280;
      canvas.height = media.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.filter = buildVideoCssFilter(settings.video);
      ctx.drawImage(media, 0, 0, canvas.width, canvas.height);
      const link = document.createElement('a');
      link.download = `Sn_Player_Snapshot_${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      onShowHud('HD Snapshot Saved');
    } catch {
      onShowHud('Snapshot blocked by remote stream');
    }
  }, [settings.video, track.type, onShowHud]);

  // YouTube-style Keyboard shortcuts (Space/K = Play/Pause, J/Left = -10s, L/Right = +10s, M = Mute, F = Fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        isLocked
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight' || key === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if (e.code === 'ArrowLeft' || key === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (key === 'm') {
        toggleMute();
      } else if (key === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, togglePlay, seekBy, toggleMute, toggleFullscreen]);

  const aspectClass =
    settings.video.aspectMode === 'cover'
      ? 'object-cover'
      : settings.video.aspectMode === 'fill'
      ? 'object-fill'
      : 'object-contain';

  const cssFilter = buildVideoCssFilter(settings.video);
  const gammaExp = computeGammaExponent(settings.video.highlights);
  const sharpenKernel = computeSharpenKernel(settings.video.sharpness);
  const seekPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <>
      {/* Hidden SVG Filter Definition for Highlights (Gamma) & Sharpness */}
      <svg className="hidden" aria-hidden="true">
        <defs>
          <filter id="sn-video-fx">
            <feComponentTransfer>
              <feFuncR type="gamma" amplitude={1} exponent={Number(gammaExp)} offset={0} />
              <feFuncG type="gamma" amplitude={1} exponent={Number(gammaExp)} offset={0} />
              <feFuncB type="gamma" amplitude={1} exponent={Number(gammaExp)} offset={0} />
            </feComponentTransfer>
            <feConvolveMatrix
              order={3}
              preserveAlpha="true"
              kernelMatrix={sharpenKernel}
            />
          </filter>
        </defs>
      </svg>

      {/* Main Cinema Display Stage */}
      <div
        ref={stageRef}
        onMouseMove={scheduleHideControls}
        onMouseLeave={() => {
          if (isPlaying) setControlsVisible(false);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFiles(true);
        }}
        onDragLeave={() => setIsDraggingFiles(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFiles(false);
          if (e.dataTransfer.files?.length) {
            onDropFiles(e.dataTransfer.files);
          }
        }}
        className={
          isMiniPopup
            ? 'fixed bottom-4 right-4 z-40 w-[320px] sm:w-[380px] aspect-video bg-black rounded-2xl overflow-hidden border border-sky-500/60 shadow-2xl select-none'
            : 'relative w-full aspect-video max-h-[calc(100vh-148px)] bg-black rounded-2xl overflow-hidden border border-slate-800/80 shadow-2xl select-none'
        }
      >
        {/* Mini Pop-up Header Bar */}
        {isMiniPopup && (
          <div className="absolute top-0 inset-x-0 z-30 px-3 py-1.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-medium text-sky-400 truncate pr-2">
              Pop-up · {track.title}
            </span>
            <button
              type="button"
              onClick={() => setIsMiniPopup(false)}
              aria-label="Restore full display"
              className="w-7 h-7 rounded-md flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Primary HTML5 Multi-Format Media Element */}
        <video
          ref={videoRef}
          className={`w-full h-full ${aspectClass} touch-pan-y transition-[filter] duration-150`}
          style={{ filter: cssFilter }}
          playsInline
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerEnd}
          onPointerCancel={handleStagePointerEnd}
          onClick={handleStageTap}
          onPlay={() => {
            setIsPlaying(true);
            setMediaError(null);
            scheduleHideControls();
          }}
          onPause={() => {
            setIsPlaying(false);
            setControlsVisible(true);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            setCurrentTime(el.currentTime);
            if (Number.isFinite(el.duration)) setDuration(el.duration);
          }}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onEnded={onTrackEnded}
          onError={(e) => {
            const media = e.currentTarget;
            // Retry remote streams without crossOrigin if server rejects CORS headers
            if (
              !track.url.startsWith('blob:') &&
              media.hasAttribute('crossorigin') &&
              !retriedWithoutCorsRef.current
            ) {
              retriedWithoutCorsRef.current = true;
              media.removeAttribute('crossorigin');
              media.src = track.url;
              media.load();
              media.play().catch(() => {});
              return;
            }
            setMediaError(
              `This browser cannot natively decode "${track.format}" codec in this file. Supported formats include MP4, MKV (H.264/VP9), WebM, MOV, HLS (.m3u8), MP3, WAV, FLAC, AAC, M4A, and OGG/Opus.`
            );
            setIsPlaying(false);
          }}
        />

        {/* Audio Visualizer Surface (Audio Files or Background Audio Mode) */}
        {showVisualizer && (
          <div
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerEnd}
            onPointerCancel={handleStagePointerEnd}
            onClick={handleStageTap}
            className="absolute inset-0 touch-pan-y bg-gradient-to-br from-[#080d18] via-[#0b1324] to-[#0a1d32] flex flex-col items-center justify-center p-6 text-center cursor-pointer"
          >
            <img
              src={APP_LOGO_URL}
              alt={`${APP_NAME} artwork`}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border border-sky-400/35 shadow-2xl mb-4"
            />
            <h2 className="text-base sm:text-xl font-semibold text-white max-w-md truncate">
              {track.title}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {settings.playback.backgroundAudioMode && track.type === 'video'
                ? 'Background Audio Mode'
                : `${track.format} · Audio Track`}
            </p>
            <canvas
              ref={canvasRef}
              width={560}
              height={96}
              className="w-full max-w-md h-20 mt-5"
            />
            {settings.playback.backgroundAudioMode && track.type === 'video' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onExitBackgroundMode();
                }}
                className="mt-4 min-h-[38px] px-4 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 hover:border-sky-400/60 text-slate-200 hover:text-white text-xs font-medium flex items-center gap-2 transition-colors"
              >
                <Video className="w-3.5 h-3.5 text-sky-400" />
                <span>Return to Video</span>
              </button>
            )}
          </div>
        )}

        {/* Drag-and-Drop Overlay */}
        {isDraggingFiles && (
          <div className="absolute inset-0 z-30 bg-slate-950/85 border-2 border-dashed border-sky-400 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
            <p className="text-base font-semibold text-white">Drop media files to play</p>
            <p className="text-xs text-slate-400 mt-1">
              Videos play directly · Audio requires Audio Import ON in Settings
            </p>
          </div>
        )}

        {/* Media Error Message */}
        {mediaError && (
          <div className="absolute inset-x-4 top-16 z-20 flex justify-center pointer-events-none">
            <div className="px-4 py-2.5 rounded-xl bg-slate-950/92 border border-rose-500/40 text-xs text-rose-200 max-w-lg text-center leading-relaxed">
              {mediaError}
            </div>
          </div>
        )}

        {/* Horizontal Slide-to-Seek Live Scrub Overlay */}
        {slideSeekPreview && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 min-w-[190px] px-5 py-3.5 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-sky-400/40 text-white shadow-2xl flex flex-col items-center gap-1.5"
          >
            <div className="flex items-center gap-2 text-sm sm:text-base font-semibold font-mono-num">
              <span className="text-sky-400">
                {slideSeekPreview.deltaSeconds >= 0 ? '▶▶' : '◀◀'}
              </span>
              <span>
                {slideSeekPreview.deltaSeconds >= 0
                  ? `+${slideSeekPreview.deltaSeconds}s`
                  : `${slideSeekPreview.deltaSeconds}s`}
              </span>
            </div>
            <div className="text-xs font-mono-num text-slate-300">
              {formatTime(slideSeekPreview.targetTime)}
              {slideSeekPreview.duration > 0
                ? ` / ${formatTime(slideSeekPreview.duration)}`
                : ''}
            </div>
            {slideSeekPreview.duration > 0 && (
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden mt-1">
                <div
                  className="h-full bg-sky-400 rounded-full"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(0, (slideSeekPreview.targetTime / slideSeekPreview.duration) * 100)
                    )}%`,
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* Center HUD Feedback Toast */}
        <div
          aria-live="polite"
          className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-4 py-2.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-700/80 text-white text-xs sm:text-sm font-medium shadow-xl transition-opacity duration-150 ${
            hudMessage && !slideSeekPreview ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {hudMessage ?? ''}
        </div>

        {/* YouTube-Style Double-Tap 10s Backward / Forward Ripple Overlay */}
        {seekRipple && (
          <div
            key={seekRipple.pulseKey}
            aria-live="polite"
            className={`pointer-events-none absolute inset-y-0 z-25 w-[42%] sm:w-[38%] flex flex-col items-center justify-center bg-white/15 backdrop-blur-[1px] text-white transition-opacity duration-150 ${
              seekRipple.side === 'left'
                ? 'left-0 rounded-r-full'
                : 'right-0 rounded-l-full'
            }`}
          >
            <div className="flex items-center gap-0.5 mb-1.5">
              {seekRipple.side === 'left' ? (
                <>
                  <span className="yt-chevron-3 text-lg sm:text-xl leading-none font-bold">◀</span>
                  <span className="yt-chevron-2 text-lg sm:text-xl leading-none font-bold">◀</span>
                  <span className="yt-chevron-1 text-lg sm:text-xl leading-none font-bold">◀</span>
                </>
              ) : (
                <>
                  <span className="yt-chevron-1 text-lg sm:text-xl leading-none font-bold">▶</span>
                  <span className="yt-chevron-2 text-lg sm:text-xl leading-none font-bold">▶</span>
                  <span className="yt-chevron-3 text-lg sm:text-xl leading-none font-bold">▶</span>
                </>
              )}
            </div>
            <span className="text-xs sm:text-sm font-semibold font-mono-num tracking-tight">
              {seekRipple.side === 'left' ? `-${seekRipple.seconds}` : `+${seekRipple.seconds}`} seconds
            </span>
          </div>
        )}

        {/* YouTube-Style Center Controls (-10s · Play/Pause · +10s) */}
        {!isLocked && !isMiniPopup && !showVisualizer && (
          <div
            className={`pointer-events-none absolute inset-0 z-15 flex items-center justify-center gap-7 sm:gap-12 transition-opacity duration-200 ${
              controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                seekBy(-10);
              }}
              aria-label="Backward 10 seconds"
              className="pointer-events-auto w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-white flex flex-col items-center justify-center backdrop-blur-sm transition-transform duration-150 active:scale-90"
            >
              <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-[10px] font-mono-num font-semibold leading-none mt-0.5">
                10
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              aria-label={isPlaying ? 'Pause media' : 'Play media'}
              className="pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-sky-500/95 hover:bg-sky-400 text-slate-950 flex items-center justify-center shadow-2xl transition-transform duration-150 active:scale-95"
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 sm:w-7 sm:h-7 fill-current" />
              ) : (
                <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                seekBy(10);
              }}
              aria-label="Forward 10 seconds"
              className="pointer-events-auto w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-white flex flex-col items-center justify-center backdrop-blur-sm transition-transform duration-150 active:scale-90"
            >
              <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-[10px] font-mono-num font-semibold leading-none mt-0.5">
                10
              </span>
            </button>
          </div>
        )}

        {/* Screen Lock Overlay */}
        {isLocked && (
          <div className="absolute inset-0 z-30 bg-black/15 flex items-start justify-start p-4">
            <button
              type="button"
              onClick={() => {
                setIsLocked(false);
                scheduleHideControls();
                onShowHud('Screen Unlocked');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-950/90 border border-sky-400/60 text-sky-300 text-xs font-semibold flex items-center gap-2 shadow-lg hover:bg-slate-900 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Tap to Unlock</span>
            </button>
          </div>
        )}

        {/* Top Display Overlay */}
        {!isLocked && !isMiniPopup && (
          <div
            className={`absolute top-0 inset-x-0 z-20 px-3 sm:px-5 pt-3 pb-8 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-center justify-between gap-3 transition-opacity duration-200 ${
              controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-medium text-white truncate">
                {track.title}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleSnapshot}
                title="HD Snapshot"
                aria-label="Capture HD Snapshot"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-black/40 hover:bg-white/15 text-slate-100 flex items-center justify-center transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handlePip}
                title="Pop-up Window"
                aria-label="Pop-up Picture in Picture"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-black/40 hover:bg-white/15 text-slate-100 flex items-center justify-center transition-colors"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenPlaylist}
                title="Media Library"
                aria-label="Open Media Library"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-black/40 hover:bg-white/15 text-slate-100 flex items-center justify-center transition-colors"
              >
                <ListMusic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                title="Display & Audio Settings"
                aria-label="Open Display and Audio Settings"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-sky-500/20 border border-sky-400/50 hover:bg-sky-500 hover:text-slate-950 text-sky-300 flex items-center justify-center transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Bottom Display Transport Overlay */}
        {!isLocked && (
          <div
            className={`absolute bottom-0 inset-x-0 z-20 px-3 sm:px-5 pt-8 pb-3 sm:pb-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex flex-col gap-2.5 transition-opacity duration-200 ${
              controlsVisible || isMiniPopup ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {/* Scrubber Bar */}
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono-num text-slate-200 w-11 text-right shrink-0">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                aria-label="Seek timeline"
                min={0}
                max={100}
                step={0.1}
                value={seekPercent}
                onChange={(e) => {
                  const media = videoRef.current;
                  if (!media || !duration) return;
                  const next = (Number(e.target.value) / 100) * duration;
                  media.currentTime = next;
                  setCurrentTime(next);
                }}
                className="sn-range flex-1"
              />
              <span className="text-[11px] font-mono-num text-slate-400 w-11 shrink-0">
                {formatTime(duration)}
              </span>
            </div>

            {/* Transport Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={onPrevTrack}
                  aria-label="Previous track"
                  className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-white/15 text-slate-200 flex items-center justify-center transition-colors"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                {!isMiniPopup && (
                  <button
                    type="button"
                    onClick={() => seekBy(-10)}
                    aria-label="Backward 10 seconds"
                    title="Backward 10s (J / Left Arrow)"
                    className="min-w-[40px] min-h-[38px] px-1.5 rounded-lg hover:bg-white/15 text-slate-200 flex items-center justify-center gap-0.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-mono-num font-semibold">10</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-10 h-10 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center justify-center transition-transform active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                {!isMiniPopup && (
                  <button
                    type="button"
                    onClick={() => seekBy(10)}
                    aria-label="Forward 10 seconds"
                    title="Forward 10s (L / Right Arrow)"
                    className="min-w-[40px] min-h-[38px] px-1.5 rounded-lg hover:bg-white/15 text-slate-200 flex items-center justify-center gap-0.5 transition-colors"
                  >
                    <span className="text-[11px] font-mono-num font-semibold">10</span>
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNextTrack}
                  aria-label="Next track"
                  className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-white/15 text-slate-200 flex items-center justify-center transition-colors"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-white/15 text-slate-200 flex items-center justify-center transition-colors"
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                {!isMiniPopup && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIsLocked(true);
                        onShowHud('Screen Locked');
                      }}
                      aria-label="Lock screen controls"
                      className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-white/15 text-slate-200 flex items-center justify-center transition-colors"
                    >
                      <LockOpen className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-white/15 text-slate-200 flex items-center justify-center transition-colors"
                    >
                      {isFullscreen ? (
                        <Minimize className="w-4 h-4" />
                      ) : (
                        <Maximize className="w-4 h-4" />
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Placeholder Stage when Mini Pop-up is Active */}
      {isMiniPopup && (
        <div className="w-full aspect-video max-h-[calc(100vh-148px)] rounded-2xl border border-slate-800/80 bg-slate-950/60 flex flex-col items-center justify-center gap-3 text-center p-6">
          <PictureInPicture2 className="w-8 h-8 text-sky-400" />
          <p className="text-sm font-medium text-slate-200">
            Playing in Pop-up Window
          </p>
          <button
            type="button"
            onClick={() => setIsMiniPopup(false)}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
          >
            Return to Main Display
          </button>
        </div>
      )}
    </>
  );
};
