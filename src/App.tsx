import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, ListMusic, RefreshCw, Settings } from 'lucide-react';
import { PlayerDisplay } from './components/PlayerDisplay';
import { SettingsPanel, SettingsTab } from './components/SettingsPanel';
import { PlaylistDrawer } from './components/PlaylistDrawer';
import { StoragePermissionModal } from './components/StoragePermissionModal';
import {
  ALL_MEDIA_ACCEPT,
  APP_LOGO_URL,
  APP_NAME,
  COLOR_PRESETS,
  ColorPresetKey,
  DEFAULT_DEMO_AUDIO_TRACK,
  DEFAULT_PLAYER_SETTINGS,
  DEFAULT_VIDEO_PLAYLIST,
  EQ_PRESETS,
  EqPresetKey,
  MediaTrack,
  PlayerSettings,
  VIDEO_ONLY_ACCEPT,
  hasModifiedSettings,
  loadSavedSettings,
  saveSettings,
} from './types/playerSettings';
import {
  scanFileList,
  scanWithDirectoryPicker,
  supportsNativeDirectoryPicker,
} from './lib/fileManagerScanner';
import {
  checkNativeMediaPermission,
  isNativeAndroidApp,
  requestAndSyncNativeMedia,
  syncNativeMediaSilent,
} from './lib/nativeMediaLibrary';

export default function App() {
  const nativeAndroid = useMemo(() => isNativeAndroidApp(), []);

  const [fileManagerVideos, setFileManagerVideos] = useState<MediaTrack[]>([]);
  const [fileManagerAudios, setFileManagerAudios] = useState<MediaTrack[]>([]);
  const [scannedFolderName, setScannedFolderName] = useState<string | null>(null);

  const [currentTrackId, setCurrentTrackId] = useState<string>(DEFAULT_VIDEO_PLAYLIST[0].id);
  const [autoPlayTrigger, setAutoPlayTrigger] = useState(0);
  const [settings, setSettings] = useState<PlayerSettings>(() => loadSavedSettings());

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('display');
  const [isPlaylistOpen, setIsPlaylistOpen] = useState(false);
  const [isPermissionModalOpen, setIsPermissionModalOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedCount, setScannedCount] = useState(0);
  const [hudMessage, setHudMessage] = useState<string | null>(null);

  const hudTimerRef = useRef<number | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const hasAutoSyncedOnceRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Visible playlist enforces the strict Audio File Manager rule:
  // Audio files only appear when settings.library.includeAudioFromFileManager is ON.
  const playlist = useMemo<MediaTrack[]>(() => {
    const videos =
      fileManagerVideos.length > 0 ? fileManagerVideos : DEFAULT_VIDEO_PLAYLIST;

    if (!settings.library.includeAudioFromFileManager) {
      return videos;
    }

    const audios =
      fileManagerAudios.length > 0 ? fileManagerAudios : [DEFAULT_DEMO_AUDIO_TRACK];
    return [...videos, ...audios];
  }, [fileManagerVideos, fileManagerAudios, settings.library.includeAudioFromFileManager]);

  const currentIndex = useMemo(() => {
    const idx = playlist.findIndex((t) => t.id === currentTrackId);
    return idx >= 0 ? idx : 0;
  }, [playlist, currentTrackId]);

  const currentTrack = playlist[currentIndex] ?? playlist[0];

  useEffect(() => {
    if (playlist.length > 0 && !playlist.some((t) => t.id === currentTrackId)) {
      setCurrentTrackId(playlist[0].id);
    }
  }, [playlist, currentTrackId]);

  const showHud = useCallback((message: string) => {
    setHudMessage(message);
    if (hudTimerRef.current) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setHudMessage(null);
    }, 2200);
  }, []);

  // Apply Native Android MediaStore Auto-Sync Result
  const applyNativeSyncResult = useCallback(
    (
      videos: MediaTrack[],
      audios: MediaTrack[],
      options: { openPlaylist?: boolean; silent?: boolean; autoSelectFirst?: boolean } = {}
    ) => {
      setFileManagerVideos(videos);
      if (settingsRef.current.library.includeAudioFromFileManager) {
        setFileManagerAudios(audios);
      } else {
        setFileManagerAudios([]);
      }
      setScannedFolderName('Phone Gallery & Storage');

      if (options.autoSelectFirst && videos.length > 0) {
        setCurrentTrackId((prev) => {
          const stillExists =
            videos.some((v) => v.id === prev) || audios.some((a) => a.id === prev);
          return stillExists ? prev : videos[0].id;
        });
      }

      if (!options.silent) {
        if (videos.length === 0 && audios.length === 0) {
          showHud('No videos found in phone gallery yet');
        } else if (
          settingsRef.current.library.includeAudioFromFileManager &&
          audios.length > 0
        ) {
          showHud(`Synced ${videos.length} videos & ${audios.length} audio files`);
        } else {
          showHud(`Auto-synced ${videos.length} gallery videos`);
        }
      }

      if (options.openPlaylist) {
        setIsPlaylistOpen(true);
      }
    },
    [showHud]
  );

  // Automatic Gallery Sync on Launch + App Resume (inside Native Android APK)
  useEffect(() => {
    if (!nativeAndroid) return;
    let cancelled = false;

    const runInitialAutoSync = async () => {
      const perm = await checkNativeMediaPermission();
      if (cancelled || !perm) return;

      if (perm.videoGranted) {
        setIsScanning(true);
        const res = await syncNativeMediaSilent(
          settingsRef.current.library.includeAudioFromFileManager
        );
        if (cancelled) return;
        setIsScanning(false);
        if (res && res.granted) {
          hasAutoSyncedOnceRef.current = true;
          applyNativeSyncResult(res.videos, res.audios, {
            silent: false,
            autoSelectFirst: true,
          });
        }
      } else if (!hasAutoSyncedOnceRef.current) {
        // First time on Android APK without storage permission: prompt clearly to auto-sync all gallery videos
        hasAutoSyncedOnceRef.current = true;
        setIsPermissionModalOpen(true);
      }
    };

    runInitialAutoSync();

    // Auto-refresh gallery videos whenever user returns to Sn Player from Camera / Downloads / File Manager
    const onVisibilityChange = async () => {
      if (document.visibilityState !== 'visible') return;
      const perm = await checkNativeMediaPermission();
      if (!perm?.videoGranted) return;
      const res = await syncNativeMediaSilent(
        settingsRef.current.library.includeAudioFromFileManager
      );
      if (res && res.granted) {
        applyNativeSyncResult(res.videos, res.audios, {
          silent: true,
          autoSelectFirst: false,
        });
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [nativeAndroid, applyNativeSyncResult]);

  const handleSelectTrack = useCallback(
    (index: number) => {
      const target = playlist[index];
      if (!target) return;
      setCurrentTrackId(target.id);
      setAutoPlayTrigger((n) => n + 1);
    },
    [playlist]
  );

  const handlePrevTrack = useCallback(() => {
    if (!playlist.length) return;
    const prevIdx = (currentIndex - 1 + playlist.length) % playlist.length;
    setCurrentTrackId(playlist[prevIdx].id);
    setAutoPlayTrigger((n) => n + 1);
  }, [playlist, currentIndex]);

  const handleNextTrack = useCallback(() => {
    if (!playlist.length) return;
    const nextIdx = (currentIndex + 1) % playlist.length;
    setCurrentTrackId(playlist[nextIdx].id);
    setAutoPlayTrigger((n) => n + 1);
  }, [playlist, currentIndex]);

  const handleTrackEnded = useCallback(() => {
    if (settings.playback.autoPlayNext && !settings.playback.loopTrack) {
      handleNextTrack();
    }
  }, [settings.playback.autoPlayNext, settings.playback.loopTrack, handleNextTrack]);

  // Apply web folder scan result (Browser fallback)
  const applyFolderScanResult = useCallback(
    (videos: MediaTrack[], audios: MediaTrack[], rootName: string) => {
      setFileManagerVideos((prev) => {
        prev.forEach((t) => {
          if (t.isLocal && t.source === 'file-manager') URL.revokeObjectURL(t.url);
        });
        return videos;
      });
      setFileManagerAudios((prev) => {
        prev.forEach((t) => {
          if (t.isLocal && t.source === 'file-manager') URL.revokeObjectURL(t.url);
        });
        return audios;
      });
      setScannedFolderName(rootName);

      if (videos.length > 0) {
        setCurrentTrackId(videos[0].id);
        setAutoPlayTrigger((n) => n + 1);
      } else if (settings.library.includeAudioFromFileManager && audios.length > 0) {
        setCurrentTrackId(audios[0].id);
        setAutoPlayTrigger((n) => n + 1);
      }

      if (videos.length === 0 && audios.length === 0) {
        showHud('No video or audio files found in that folder');
      } else if (!settings.library.includeAudioFromFileManager && audios.length > 0) {
        showHud(
          `${videos.length} video(s) loaded · ${audios.length} audio hidden (Settings)`
        );
      } else {
        const total =
          videos.length +
          (settings.library.includeAudioFromFileManager ? audios.length : 0);
        showHud(`${total} media file(s) loaded from ${rootName}`);
      }
      setIsPlaylistOpen(true);
    },
    [settings.library.includeAudioFromFileManager, showHud]
  );

  // Add manually picked or dropped files (respects the Audio File Manager condition!)
  const handleAddFiles = useCallback(
    (files: FileList | File[]) => {
      const { videos, audios } = scanFileList(files, 'manual');
      if (videos.length === 0 && audios.length === 0) {
        showHud('No supported video or audio files selected');
        return;
      }

      if (videos.length > 0) {
        setFileManagerVideos((prev) => [...videos, ...prev]);
        setCurrentTrackId(videos[0].id);
        setAutoPlayTrigger((n) => n + 1);
      }

      if (audios.length > 0) {
        setFileManagerAudios((prev) => [...audios, ...prev]);
        if (settings.library.includeAudioFromFileManager && videos.length === 0) {
          setCurrentTrackId(audios[0].id);
          setAutoPlayTrigger((n) => n + 1);
        }
      }

      if (!settings.library.includeAudioFromFileManager && audios.length > 0) {
        if (videos.length > 0) {
          showHud(
            `${videos.length} video(s) added · Audio hidden until enabled in Settings`
          );
        } else {
          showHud('Audio hidden — Turn ON "Import Audio" in Settings');
        }
      } else {
        const addedCount =
          videos.length +
          (settings.library.includeAudioFromFileManager ? audios.length : 0);
        showHud(`Added ${addedCount} media ${addedCount === 1 ? 'file' : 'files'}`);
      }
    },
    [settings.library.includeAudioFromFileManager, showHud]
  );

  // Permission-gated scan trigger (Native Android MediaStore Auto-Sync OR Browser Folder Scan)
  const handleGrantFolderScan = useCallback(async () => {
    if (nativeAndroid) {
      setIsScanning(true);
      const res = await requestAndSyncNativeMedia(
        settingsRef.current.library.includeAudioFromFileManager
      );
      setIsScanning(false);
      setIsPermissionModalOpen(false);

      if (res && res.granted) {
        applyNativeSyncResult(res.videos, res.audios, {
          openPlaylist: true,
          silent: false,
          autoSelectFirst: true,
        });
      } else {
        showHud('Permission denied — allow Media access in Android Settings');
      }
      return;
    }

    if (supportsNativeDirectoryPicker()) {
      setIsScanning(true);
      setScannedCount(0);
      try {
        const result = await scanWithDirectoryPicker((count) =>
          setScannedCount(count)
        );
        setIsScanning(false);
        setIsPermissionModalOpen(false);
        applyFolderScanResult(result.videos, result.audios, result.rootName);
        return;
      } catch (err) {
        setIsScanning(false);
        if (err instanceof Error && err.message === 'ABORTED') {
          return;
        }
      }
    }

    setIsPermissionModalOpen(false);
    folderInputRef.current?.click();
  }, [nativeAndroid, applyNativeSyncResult, applyFolderScanResult, showHud]);

  // Direct button click for "Sync Storage" / "Auto-Sync All Gallery Videos"
  const handleTriggerStorageSync = useCallback(async () => {
    if (nativeAndroid) {
      const perm = await checkNativeMediaPermission();
      if (perm?.videoGranted) {
        setIsScanning(true);
        const res = await syncNativeMediaSilent(
          settingsRef.current.library.includeAudioFromFileManager
        );
        setIsScanning(false);
        if (res && res.granted) {
          applyNativeSyncResult(res.videos, res.audios, {
            openPlaylist: true,
            silent: false,
            autoSelectFirst: true,
          });
          return;
        }
      }
    }
    setIsPermissionModalOpen(true);
  }, [nativeAndroid, applyNativeSyncResult]);

  const handlePickFilesFallback = useCallback(() => {
    setIsPermissionModalOpen(false);
    filesInputRef.current?.click();
  }, []);

  const handleRemoveTrack = useCallback((id: string) => {
    setFileManagerVideos((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.isLocal) URL.revokeObjectURL(target.url);
      return prev.filter((t) => t.id !== id);
    });
    setFileManagerAudios((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.isLocal) URL.revokeObjectURL(target.url);
      return prev.filter((t) => t.id !== id);
    });
  }, []);

  // Settings Handlers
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

  const handleToggleFileManagerAudio = useCallback(
    async (enabled: boolean) => {
      setSettings((prev) => ({
        ...prev,
        library: { ...prev.library, includeAudioFromFileManager: enabled },
      }));

      if (nativeAndroid) {
        if (enabled) {
          setIsScanning(true);
          const res = await requestAndSyncNativeMedia(true);
          setIsScanning(false);
          if (res && res.audioGranted) {
            setFileManagerVideos(res.videos);
            setFileManagerAudios(res.audios);
            showHud(`Audio ON — Synced ${res.audios.length} phone audio files`);
          } else {
            showHud('Audio permission needed to sync phone audio');
          }
        } else {
          setFileManagerAudios([]);
          showHud('Audio Import OFF — Videos Only');
        }
        return;
      }

      if (enabled) {
        showHud(
          fileManagerAudios.length > 0
            ? `Audio ON — ${fileManagerAudios.length} audio file(s) added to list`
            : 'Audio File Manager Import ON'
        );
      } else {
        showHud('Audio Import OFF — Videos Only');
      }
    },
    [nativeAndroid, fileManagerAudios.length, showHud]
  );

  const handleResetAll = useCallback(() => {
    setSettings(DEFAULT_PLAYER_SETTINGS);
    showHud('All Settings Reset');
  }, [showHud]);

  const openSettingsAt = useCallback((tab: SettingsTab = 'display') => {
    setIsPlaylistOpen(false);
    setSettingsInitialTab(tab);
    setIsSettingsOpen(true);
  }, []);

  const customSettingsActive = hasModifiedSettings(settings);

  return (
    <div className="min-h-screen flex flex-col bg-[#080b12] text-slate-100">
      {/* Hidden Folder Scanner Input (web fallback) */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => {
          if (e.target.files?.length) {
            const result = scanFileList(e.target.files, 'file-manager');
            applyFolderScanResult(result.videos, result.audios, result.rootName);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Hidden Direct Multi-File Input */}
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept={
          settings.library.includeAudioFromFileManager
            ? ALL_MEDIA_ACCEPT
            : VIDEO_ONLY_ACCEPT
        }
        onChange={(e) => {
          if (e.target.files?.length) {
            handleAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Minimal 3-Zone Top Bar with Uploaded Sn Player Logo */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 bg-[#080b12]/90 backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Uploaded Brand Logo + Sn Player Wordmark */}
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <img
            src={APP_LOGO_URL}
            alt={`${APP_NAME} logo`}
            className="w-8 h-8 rounded-lg object-cover border border-slate-700/80"
          />
          <span className="text-base font-bold tracking-tight text-white">
            {APP_NAME}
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
            onClick={() => openSettingsAt('display')}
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

        {/* Zone 3: Single Primary Action (Auto-Sync Gallery / Scan Storage) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={isScanning}
            onClick={handleTriggerStorageSync}
            className="min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-65 text-slate-950 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            {isScanning ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FolderOpen className="w-3.5 h-3.5" />
            )}
            <span>{isScanning ? 'Syncing…' : nativeAndroid ? 'Sync Videos' : 'Scan Storage'}</span>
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
          onOpenSettings={() => openSettingsAt('display')}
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

          {/* Mobile Quick Triggers for Separate Playlist & Settings Drawers */}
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
              <span>Playlist ({playlist.length})</span>
            </button>
            <button
              type="button"
              onClick={() => openSettingsAt('display')}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 text-sky-400" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </main>

      {/* File Manager / Gallery Permission Dialog */}
      <StoragePermissionModal
        isOpen={isPermissionModalOpen}
        onClose={() => setIsPermissionModalOpen(false)}
        isNativeAndroid={nativeAndroid}
        includeAudioEnabled={settings.library.includeAudioFromFileManager}
        isScanning={isScanning}
        scannedCount={scannedCount}
        onGrantFolderScan={handleGrantFolderScan}
        onPickFilesFallback={handlePickFilesFallback}
        onOpenSettings={() => openSettingsAt('audio')}
      />

      {/* Separate Settings Module */}
      <SettingsPanel
        isOpen={isSettingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        hiddenFileManagerAudioCount={
          settings.library.includeAudioFromFileManager ? 0 : fileManagerAudios.length
        }
        onUpdateVideo={handleUpdateVideo}
        onApplyColorPreset={handleApplyColorPreset}
        onUpdateAudio={handleUpdateAudio}
        onUpdateEqBand={handleUpdateEqBand}
        onApplyEqPreset={handleApplyEqPreset}
        onUpdatePlayback={handleUpdatePlayback}
        onToggleFileManagerAudio={handleToggleFileManagerAudio}
        onOpenStorageScan={handleTriggerStorageSync}
        onResetAll={handleResetAll}
      />

      {/* Separate Media Library / Playlist Drawer */}
      <PlaylistDrawer
        isOpen={isPlaylistOpen}
        onClose={() => setIsPlaylistOpen(false)}
        playlist={playlist}
        currentIndex={currentIndex}
        scannedFolderName={scannedFolderName}
        isNativeAndroid={nativeAndroid}
        isSyncing={isScanning}
        includeAudioFromFileManager={settings.library.includeAudioFromFileManager}
        hiddenAudioCount={
          settings.library.includeAudioFromFileManager ? 0 : fileManagerAudios.length
        }
        onSelectTrack={handleSelectTrack}
        onRequestStorageScan={handleTriggerStorageSync}
        onAddFiles={handleAddFiles}
        onRemoveTrack={handleRemoveTrack}
        onOpenAudioSettings={() => openSettingsAt('audio')}
      />
    </div>
  );
}
