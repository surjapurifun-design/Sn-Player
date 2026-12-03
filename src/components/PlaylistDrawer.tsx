import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  List,
  Music,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  ALL_MEDIA_ACCEPT,
  MediaTrack,
  MediaType,
  VIDEO_ONLY_ACCEPT,
  formatBytes,
  formatDurationMs,
} from '../types/playerSettings';

interface PlaylistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  playlist: MediaTrack[];
  currentIndex: number;
  scannedFolderName: string | null;
  isNativeAndroid: boolean;
  hasAllFilesAccess: boolean;
  canUseAllFilesAccess: boolean;
  partialVideoAccess: boolean;
  isSyncing: boolean;
  includeAudioFromFileManager: boolean;
  hiddenAudioCount: number;
  onSelectTrack: (index: number) => void;
  onRequestStorageScan: () => void;
  onOpenAllFilesAccess: () => void;
  onOpenAndroidSettings: () => void;
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveTrack: (id: string) => void;
  onOpenAudioSettings: () => void;
}

type FilterMode = 'all' | MediaType;
type BrowseMode = 'folders' | 'files';

interface FolderBucket {
  key: string;
  name: string;
  fullPath: string;
  videoCount: number;
  audioCount: number;
  totalBytes: number;
  hasActiveTrack: boolean;
  items: { track: MediaTrack; index: number }[];
}

function getTrackFolderInfo(track: MediaTrack): { key: string; name: string; fullPath: string } {
  const rawName = track.folderPath?.trim();
  const rawFull = track.folderFullPath?.trim();
  const name = rawName || (track.source === 'demo' ? 'Demo Samples' : 'Internal Storage');
  const fullPath = rawFull || name;
  // Group cleanly by normalized full path when available so separate folders don't collide,
  // while Download videos + Download audios share the exact same Download folder!
  const key = fullPath.toLowerCase();
  return { key, name, fullPath };
}

export const PlaylistDrawer: React.FC<PlaylistDrawerProps> = ({
  isOpen,
  onClose,
  playlist,
  currentIndex,
  scannedFolderName,
  isNativeAndroid,
  hasAllFilesAccess,
  canUseAllFilesAccess,
  partialVideoAccess,
  isSyncing,
  includeAudioFromFileManager,
  hiddenAudioCount,
  onSelectTrack,
  onRequestStorageScan,
  onOpenAllFilesAccess,
  onOpenAndroidSettings,
  onAddFiles,
  onRemoveTrack,
  onOpenAudioSettings,
}) => {
  // Default MX-Player-style Folder-by-Folder browsing!
  const [browseMode, setBrowseMode] = useState<BrowseMode>('folders');
  const [openedFolderKey, setOpenedFolderKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [query, setQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const counts = useMemo(() => {
    let videos = 0;
    let audios = 0;
    for (const t of playlist) {
      if (t.type === 'video') videos++;
      else audios++;
    }
    return { all: playlist.length, video: videos, audio: audios };
  }, [playlist]);

  // Build real Folder-by-Folder buckets (Download, Camera, WhatsApp Video, Movies, Music, ...)
  const folderBuckets = useMemo<FolderBucket[]>(() => {
    const map = new Map<string, FolderBucket>();

    playlist.forEach((track, index) => {
      if (filter !== 'all' && track.type !== filter) return;
      const { key, name, fullPath } = getTrackFolderInfo(track);
      let bucket = map.get(key);
      if (!bucket) {
        bucket = {
          key,
          name,
          fullPath,
          videoCount: 0,
          audioCount: 0,
          totalBytes: 0,
          hasActiveTrack: false,
          items: [],
        };
        map.set(key, bucket);
      }
      if (track.type === 'video') bucket.videoCount += 1;
      else bucket.audioCount += 1;
      bucket.totalBytes += track.sizeBytes ?? 0;
      if (index === currentIndex) bucket.hasActiveTrack = true;
      bucket.items.push({ track, index });
    });

    // Sort folders: prioritize common folders (Camera, Download, Movies, WhatsApp Video, Music) or by item count desc, then alphabetical
    return Array.from(map.values()).sort((a, b) => {
      if (b.items.length !== a.items.length) return b.items.length - a.items.length;
      return a.name.localeCompare(b.name);
    });
  }, [playlist, filter, currentIndex]);

  const openedFolder = useMemo(
    () => (openedFolderKey ? folderBuckets.find((b) => b.key === openedFolderKey) ?? null : null),
    [folderBuckets, openedFolderKey]
  );

  const trimmedQuery = query.trim().toLowerCase();

  // Folders filtered by search query (when at folder list level)
  const visibleFolders = useMemo(() => {
    if (!trimmedQuery) return folderBuckets;
    return folderBuckets.filter(
      (b) =>
        b.name.toLowerCase().includes(trimmedQuery) ||
        b.fullPath.toLowerCase().includes(trimmedQuery) ||
        b.items.some(({ track }) => track.title.toLowerCase().includes(trimmedQuery))
    );
  }, [folderBuckets, trimmedQuery]);

  // Tracks list (either inside the opened folder, or flat all-files mode, or search results)
  const visibleTracks = useMemo(() => {
    const sourceItems =
      browseMode === 'folders' && openedFolder
        ? openedFolder.items
        : playlist
            .map((track, index) => ({ track, index }))
            .filter(({ track }) => filter === 'all' || track.type === filter);

    if (!trimmedQuery) return sourceItems;
    return sourceItems.filter(
      ({ track }) =>
        track.title.toLowerCase().includes(trimmedQuery) ||
        (track.folderPath?.toLowerCase().includes(trimmedQuery) ?? false) ||
        (track.folderFullPath?.toLowerCase().includes(trimmedQuery) ?? false) ||
        track.format.toLowerCase().includes(trimmedQuery)
    );
  }, [browseMode, openedFolder, playlist, filter, trimmedQuery]);

  if (!isOpen) return null;

  const isInsideFolder = browseMode === 'folders' && Boolean(openedFolder);
  const showFolderList = browseMode === 'folders' && !openedFolder && !trimmedQuery;

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Media Library"
    >
      <button
        type="button"
        aria-label="Close Library"
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
      />

      <aside className="relative z-10 w-full sm:max-w-[440px] max-h-[88vh] sm:max-h-none bg-[#0d121d]/95 backdrop-blur-xl border-t sm:border-t-0 sm:border-l border-slate-800/90 rounded-t-2xl sm:rounded-none flex flex-col shadow-2xl">
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>

        {/* Header: Switches cleanly to Back + Folder Name when inside a folder */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-3">
          {isInsideFolder && openedFolder ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setOpenedFolderKey(null);
                  setQuery('');
                }}
                aria-label="Back to all folders"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-200 hover:text-white hover:border-slate-700 transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white tracking-tight truncate">
                  {openedFolder.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 truncate font-mono-num">
                  {openedFolder.videoCount > 0 && `${openedFolder.videoCount} videos`}
                  {openedFolder.videoCount > 0 && openedFolder.audioCount > 0 && ' · '}
                  {openedFolder.audioCount > 0 && `${openedFolder.audioCount} audio`}
                  {openedFolder.fullPath !== openedFolder.name
                    ? ` · ${openedFolder.fullPath}`
                    : ''}
                </p>
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-100 tracking-tight">
                {browseMode === 'folders' ? 'Folders' : 'All Media'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate font-mono-num">
                {folderBuckets.length} {folderBuckets.length === 1 ? 'folder' : 'folders'} ·{' '}
                {counts.video} videos · {counts.audio} audio
              </p>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Quick Toggle: Folders vs All Files */}
            {!isInsideFolder && (
              <button
                type="button"
                onClick={() => {
                  setBrowseMode((m) => (m === 'folders' ? 'files' : 'folders'));
                  setOpenedFolderKey(null);
                }}
                title={browseMode === 'folders' ? 'Switch to All Files list' : 'Switch to Folder view'}
                className="min-h-[36px] px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-medium text-slate-300 hover:text-white hover:border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {browseMode === 'folders' ? (
                  <>
                    <List className="w-3.5 h-3.5 text-sky-400" />
                    <span>All Files</span>
                  </>
                ) : (
                  <>
                    <Folder className="w-3.5 h-3.5 text-sky-400" />
                    <span>Folders</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close library"
              className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auto-Sync Media CTA + Deep Scan Helper */}
        <div className="px-5 pt-3.5 pb-2.5 space-y-2.5">
          {!isInsideFolder && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={onRequestStorageScan}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-65 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>
                {isSyncing
                  ? 'Syncing All Folders…'
                  : isNativeAndroid
                  ? 'Refresh All Phone Folders'
                  : scannedFolderName
                  ? 'Rescan File Manager Folder'
                  : 'Scan Videos & Audio from File Manager'}
              </span>
            </button>
          )}

          {/* Android 14 Partial Access Notice */}
          {isNativeAndroid && partialVideoAccess && !isInsideFolder && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3">
              <p className="text-[11px] text-amber-200 leading-snug">
                Android limited access to selected videos only.
              </p>
              <button
                type="button"
                onClick={onOpenAndroidSettings}
                className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap underline underline-offset-4 shrink-0"
              >
                Allow All
              </button>
            </div>
          )}

          {/* Android 11+ Optional MX Deep Scan ("All Files Access") */}
          {isNativeAndroid && canUseAllFilesAccess && !hasAllFilesAccess && !isInsideFolder && (
            <div className="px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <p className="text-[11px] text-slate-300 truncate">
                  Missing WhatsApp / MKV / SD folders?
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAllFilesAccess}
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap underline underline-offset-4 shrink-0"
              >
                All Files Access
              </button>
            </div>
          )}

          {!isNativeAndroid && !isInsideFolder && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border border-dashed p-3 text-center transition-colors ${
                isDragging
                  ? 'border-sky-400 bg-sky-500/10'
                  : 'border-slate-700/80 bg-slate-900/50 hover:border-slate-600'
              }`}
            >
              <label className="cursor-pointer flex items-center justify-center gap-2 text-xs text-slate-300">
                <FolderPlus className="w-4 h-4 text-sky-400 shrink-0" />
                <span>
                  {includeAudioFromFileManager
                    ? 'Pick or drop any video / audio file'
                    : 'Pick or drop video files (MP4, MKV, WebM, MOV, M3U8)'}
                </span>
                <input
                  type="file"
                  multiple
                  accept={includeAudioFromFileManager ? ALL_MEDIA_ACCEPT : VIDEO_ONLY_ACCEPT}
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      onAddFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {/* Quick Search */}
          {playlist.length > 3 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isInsideFolder && openedFolder
                    ? `Search inside ${openedFolder.name}…`
                    : 'Search folders, videos, or songs…'
                }
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/70"
              />
            </div>
          )}
        </div>

        {/* Media Type Filter Tabs */}
        <div className="px-5 pb-2.5">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800/80">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'video', label: `Videos (${counts.video})` },
                { id: 'audio', label: `Audio (${counts.audio})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap font-mono-num ${
                  filter === tab.id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Hidden Audio Notice if user manually turned OFF Audio in Settings */}
        {!includeAudioFromFileManager && hiddenAudioCount > 0 && filter !== 'audio' && (
          <div className="mx-5 mb-2.5 px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-400">
              {hiddenAudioCount} audio {hiddenAudioCount === 1 ? 'file' : 'files'} hidden by Settings
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAudioSettings();
              }}
              className="text-[11px] font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap underline underline-offset-4"
            >
              Enable Audio
            </button>
          </div>
        )}

        {/* Scrollable Content: MX-Player-Style Folder List OR Folder Contents */}
        <div className="flex-1 overflow-y-auto px-3 pb-5">
          {filter === 'audio' && !includeAudioFromFileManager ? (
            <div className="py-10 px-5 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto text-slate-400">
                <Music className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">
                  Phone Audio Sync is OFF
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Turn ON &ldquo;Import Audio from File Manager&rdquo; in Settings to show all
                  MP3, M4A, WAV, FLAC, and OGG files from your phone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAudioSettings();
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Open Audio Settings</span>
              </button>
            </div>
          ) : showFolderList ? (
            /* MX-Player-Style Folder-by-Folder View */
            visibleFolders.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <p className="text-sm text-slate-400">No folders found in this filter.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/60">
                {visibleFolders.map((bucket) => {
                  const totalSizeLabel = formatBytes(bucket.totalBytes);
                  const countParts: string[] = [];
                  if (bucket.videoCount > 0) {
                    countParts.push(
                      `${bucket.videoCount} ${bucket.videoCount === 1 ? 'video' : 'videos'}`
                    );
                  }
                  if (bucket.audioCount > 0) {
                    countParts.push(`${bucket.audioCount} audio`);
                  }
                  return (
                    <li key={bucket.key} className="py-1">
                      <button
                        type="button"
                        onClick={() => setOpenedFolderKey(bucket.key)}
                        className={`w-full min-h-[64px] px-3 py-2.5 rounded-xl flex items-center gap-3.5 text-left transition-colors ${
                          bucket.hasActiveTrack
                            ? 'bg-sky-500/12 text-white'
                            : 'hover:bg-slate-800/60 text-slate-200'
                        }`}
                      >
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                            bucket.hasActiveTrack
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-slate-800/90 text-sky-400'
                          }`}
                        >
                          {bucket.hasActiveTrack ? (
                            <FolderOpen className="w-5 h-5" />
                          ) : (
                            <Folder className="w-5 h-5" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold truncate text-slate-100">
                              {bucket.name}
                            </p>
                            {bucket.hasActiveTrack && (
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-sky-400 shrink-0">
                                Playing
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 truncate font-mono-num">
                            <span className="shrink-0">{countParts.join(' · ')}</span>
                            {totalSizeLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="shrink-0">{totalSizeLabel}</span>
                              </>
                            )}
                            {bucket.fullPath !== bucket.name && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate font-sans">{bucket.fullPath}</span>
                              </>
                            )}
                          </p>
                        </div>

                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : visibleTracks.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <p className="text-sm text-slate-400">
                {trimmedQuery ? 'No matching files found.' : 'No media files in this folder.'}
              </p>
            </div>
          ) : (
            /* Track List (Inside an opened Folder, or All Files mode, or Search results) */
            <ul className="divide-y divide-slate-800/60">
              {visibleTracks.map(({ track, index }) => {
                const isActive = index === currentIndex;
                const sizeLabel = formatBytes(track.sizeBytes);
                const durationLabel = formatDurationMs(track.durationMs);
                return (
                  <li key={track.id} className="flex items-center gap-1 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTrack(index);
                        onClose();
                      }}
                      className={`flex-1 min-w-0 min-h-[58px] px-3 py-2.5 rounded-lg flex items-center gap-3 text-left transition-colors ${
                        isActive
                          ? 'bg-sky-500/12 text-white'
                          : 'hover:bg-slate-800/60 text-slate-300'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-800/90 text-slate-400'
                        }`}
                      >
                        {isActive ? (
                          <Volume2 className="w-4 h-4" />
                        ) : track.type === 'video' ? (
                          <Film className="w-4 h-4" />
                        ) : (
                          <Music className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate text-slate-100">
                          {track.title}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 truncate">
                          <span className="font-mono-num shrink-0">{track.format}</span>
                          {durationLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num shrink-0">{durationLabel}</span>
                            </>
                          )}
                          {sizeLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num shrink-0">{sizeLabel}</span>
                            </>
                          )}
                          {!isInsideFolder && track.folderPath && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{track.folderPath}</span>
                            </>
                          )}
                          {isActive && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-400 font-medium shrink-0">
                                Playing
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </button>

                    {track.isLocal && (
                      <button
                        type="button"
                        onClick={() => onRemoveTrack(track.id)}
                        aria-label={`Remove ${track.title}`}
                        className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-slate-800/60 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
