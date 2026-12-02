import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FolderPlus, Play, Settings, ListMusic } from 'lucide-react';
import { PlayerDisplay } from './components/PlayerDisplay';
import { SettingsPanel } from './components/SettingsPanel';
import { PlaylistDrawer } from './components/PlaylistDrawer';
import {
  COLOR_PRESETS,
  ColorPresetKey,
  DEFAULT_PLAYER_SETTINGS,
  DEFAULT_PLAYLIST,
  EQ_PRESETS,
  EqPresetKey,
  MediaTrack,
  PlayerSettings,
  hasModifiedSettings,
  loadSavedSettings,
  saveSettings,
} from './types/playerSettings';

export default function App() {
  const [playlist, setPlaylist] = useState<MediaTrack[]>(DEFAULT_PLAYLIST);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [autoPlayTrigger, setAutoPlayTrigger] = useState(0);
  const [settings, setSettings] = useState<PlayerSettings>(() => loadSavedSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPlaylistOpen, setIsPlaylistOpen] = useState(false);
  const [hudMessage, setHudMessage] = useState<string | null>(null);

  const hudTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const showHud = useCallback((message: string) => {
    setHudMessage(message);
    if (hudTimerRef.current) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setHudMessage(null);
    }, 1400);
  }, []);

  const currentTrack = playlist[currentIndex] ?? playlist[0];

  const handleSelectTrack = useCallback((index: number) => {
    setCurrentIndex(index);
    setAutoPlayTrigger((n) => n + 1);
  }, []);

  const handlePrevTrack = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
    setAutoPlayTrigger((n) => n + 1);
  }, [playlist.length]);

  const handleNextTrack = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % playlist.length);
    setAutoPlayTrigger((n) => n + 1);
  }, [playlist.length]);

  const handleTrackEnded = useCallback(() => {
    if (settings.playback.autoPlayNext && !settings.playback.loopTrack) {
      handleNextTrack();
    }
  }, [settings.playback.autoPlayNext, settings.playback.loopTrack, handleNextTrack]);

  const handleAddFiles = useCallback(
    (files: FileList | File[]) => {
      const incoming = Array.from(files);
      if (!incoming.length) return;

      const audioExtensions = new Set(['MP3', 'WAV', 'FLAC', 'OGG', 'AAC', 'M4A']);
      const addedTracks: MediaTrack[] = incoming.map((file) => {
        const ext = file.name.split('.').pop()?.toUpperCase() || 'MEDIA';
        const isAudio = file.type.startsWith('audio/') || audioExtensions.has(ext);
        return {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          title: file.name,
          type: isAudio ? 'audio' : 'video',
          format: ext,
          url: URL.createObjectURL(file),
          isLocal: true,
        };
      });

      setPlaylist((prev) => {
        const nextList = [...prev, ...addedTracks];
        setCurrentIndex(nextList.length - addedTracks.length);
        setAutoPlayTrigger((n) => n + 1);
        return nextList;
      });
      showHud(
        addedTracks.length === 1
          ? `Added ${addedTracks[0].title}`
          : `Added ${addedTracks.length} files`
      );
    },
    [showHud]
  );

  const handleRemoveTrack = useCallback(
    (id: string) => {
      setPlaylist((prev) => {
        const idx = prev.findIndex((item) => item.id === id);
        if (idx === -1 || prev.length <= 1) return prev;
        const target = prev[idx];
        if (target.isLocal) {
          URL.revokeObjectURL(target.url);
        }
        const nextList = prev.filter((item) => item.id !== id);
        setCurrentIndex((cur) => {
          if (idx < cur) return cur - 1;
          if (cur >= nextList.length) return nextList.length - 1;
          return cur;
        });
        return nextList;
      });
    },
    []
  );

  // Settings Handlers (consumed by separate SettingsPanel.tsx)
  const handleUpdateVideo = useCallback(
    (patch: Partial<PlayerSettings['video']>, hudLabel?: string) => {
      setSettings((prev) => ({ ...prev, video: { ...prev.video, ...patch } }));
      if (hudLabel) showHud(hudLabel);
    },
    [showHud]
  );

  const handleApplyColorPreset = useCallback(
    (preset: Exclude<ColorPresetKey, 'custom'>) => {
      const config = COLOR_PRESETS[preset];
      setSettings((prev) => ({
        ...prev,
        video: {
          ...prev.video,
          ...config.values,
          colorPreset: preset,
        },
      }));
      showHud(`Preset: ${config.label}`);
    },
    [showHud]
  );

  const handleUpdateAudio = useCallback(
    (patch: Partial<PlayerSettings['audio']>, hudLabel?: string) => {
      setSettings((prev) => ({ ...prev, audio: { ...prev.audio, ...patch } }));
      if (hudLabel) showHud(hudLabel);
    },
    [showHud]
  );

  const handleUpdateEqBand = useCallback((bandIndex: number, gain: number) => {
    setSettings((prev) => {
      const nextBands = [...prev.audio.eqBands] as [number, number, number, number, number];
      nextBands[bandIndex] = gain;
      return {
        ...prev,
        audio: {
          ...prev.audio,
          eqBands: nextBands,
          eqPreset: 'custom',
        },
      };
    });
  }, []);

  const handleApplyEqPreset = useCallback(
    (preset: Exclude<EqPresetKey, 'custom'>) => {
      const config = EQ_PRESETS[preset];
      setSettings((prev) => ({
        ...prev,
        audio: {
          ...prev.audio,
          eqBands: [...config.bands] as [number, number, number, number, number],
          eqPreset: preset,
        },
      }));
      showHud(`EQ: ${config.label}`);
    },
    [showHud]
  );

  const handleUpdatePlayback = useCallback(
    (patch: Partial<PlayerSettings['playback']>, hudLabel?: string) => {
      setSettings((prev) => ({ ...prev, playback: { ...prev.playback, ...patch } }));
      if (hudLabel) showHud(hudLabel);
    },
    [showHud]
  );

  const handleResetAll = useCallback(() => {
    setSettings(DEFAULT_PLAYER_SETTINGS);
    showHud('All Settings Reset');
  }, [showHud]);

  const customSettingsActive = hasModifiedSettings(settings);

  return (
    <div className="min-h-screen flex flex-col bg-[#080b12] text-slate-100">
      {/* Hidden global media file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,.mkv,.avi,.flv,.mov,.wmv,.flac,.aac,.ogg,.m4a"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Minimal 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 bg-[#080b12]/90 backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <span className="w-7 h-7 rounded-lg bg-sky-500 text-slate-950 flex items-center justify-center">
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </span>
          <span className="text-base font-bold tracking-tight text-white">
            SN Player
          </span>
        </div>

        {/* Zone 2: Clean Single-Line Navigation Triggers */}
        <nav
          aria-label="Player Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
        >
          <button
            type="button"
            onClick={() => {
              setIsPlaylistOpen(false);
              setIsSettingsOpen(false);
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              !isPlaylistOpen && !isSettingsOpen
                ? 'text-white'
                : 'hover:text-slate-100'
            }`}
          >
            Display
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSettingsOpen(false);
              setIsPlaylistOpen(true);
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              isPlaylistOpen ? 'text-sky-400' : 'hover:text-slate-100'
            }`}
          >
            Playlist ({playlist.length})
          </button>
          <button
            type="button"
            onClick={() =>
              handleUpdatePlayback(
                { backgroundAudioMode: !settings.playback.backgroundAudioMode },
                !settings.playback.backgroundAudioMode
                  ? 'Background Audio ON'
                  : 'Video Display Restored'
              )
            }
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              settings.playback.backgroundAudioMode
                ? 'text-sky-400'
                : 'hover:text-slate-100'
            }`}
          >
            Background Audio
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaylistOpen(false);
              setIsSettingsOpen(true);
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
              isSettingsOpen
                ? 'text-sky-400'
                : customSettingsActive
                ? 'text-slate-200 hover:text-white'
                : 'hover:text-slate-100'
            }`}
          >
            Settings
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Add Media</span>
          </button>
        </div>
      </header>

      {/* Home Screen: Strictly Focused on the Display */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col justify-center">
        <PlayerDisplay
          track={currentTrack}
          settings={settings}
          hudMessage={hudMessage}
          onShowHud={showHud}
          onPrevTrack={handlePrevTrack}
          onNextTrack={handleNextTrack}
          onTrackEnded={handleTrackEnded}
          onExitBackgroundMode={() =>
            handleUpdatePlayback(
              { backgroundAudioMode: false },
              'Video Display Restored'
            )
          }
          onOpenSettings={() => {
            setIsPlaylistOpen(false);
            setIsSettingsOpen(true);
          }}
          onOpenPlaylist={() => {
            setIsSettingsOpen(false);
            setIsPlaylistOpen(true);
          }}
          onDropFiles={handleAddFiles}
          autoPlayTrigger={autoPlayTrigger}
        />

        {/* Quiet Single-Line Metadata & Mobile Quick Access */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="min-w-0 flex items-center gap-2 text-xs text-slate-400 truncate">
            <span className="text-slate-200 font-medium truncate">
              {currentTrack.title}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num shrink-0">{currentTrack.format}</span>
            {settings.playback.playbackRate !== 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-sky-400 shrink-0">
                  {settings.playback.playbackRate}x
                </span>
              </>
            )}
            {settings.audio.volumeBoost > 100 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-sky-400 shrink-0">
                  Boost {settings.audio.volumeBoost}%
                </span>
              </>
            )}
          </div>

          {/* Mobile & Quick Triggers for Separate Playlist & Settings Drawers */}
          <div className="flex items-center gap-2 md:hidden shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsSettingsOpen(false);
                setIsPlaylistOpen(true);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <ListMusic className="w-3.5 h-3.5 text-sky-400" />
              <span>Playlist</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaylistOpen(false);
                setIsSettingsOpen(true);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 text-sky-400" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </main>

      {/* Separate Settings Module (Color, Contrast, Brightness, Highlights, Hue, Sharpness, Sound Boost, 5-Band EQ, Speed) */}
      <SettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateVideo={handleUpdateVideo}
        onApplyColorPreset={handleApplyColorPreset}
        onUpdateAudio={handleUpdateAudio}
        onUpdateEqBand={handleUpdateEqBand}
        onApplyEqPreset={handleApplyEqPreset}
        onUpdatePlayback={handleUpdatePlayback}
        onResetAll={handleResetAll}
      />

      {/* Separate Playlist Drawer */}
      <PlaylistDrawer
        isOpen={isPlaylistOpen}
        onClose={() => setIsPlaylistOpen(false)}
        playlist={playlist}
        currentIndex={currentIndex}
        onSelectTrack={handleSelectTrack}
        onAddFiles={handleAddFiles}
        onRemoveTrack={handleRemoveTrack}
      />
    </div>
  );
}
