import React, { useState } from 'react';
import {
  Film,
  FolderOpen,
  FolderPlus,
  Music,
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
} from '../types/playerSettings';

interface PlaylistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  playlist: MediaTrack[];
  currentIndex: number;
  scannedFolderName: string | null;
  includeAudioFromFileManager: boolean;
  hiddenAudioCount: number;
  onSelectTrack: (index: number) => void;
  onRequestStorageScan: () => void;
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveTrack: (id: string) => void;
  onOpenAudioSettings: () => void;
}

type FilterMode = 'all' | MediaType;

export const PlaylistDrawer: React.FC<PlaylistDrawerProps> = ({
  isOpen,
  onClose,
  playlist,
  currentIndex,
  scannedFolderName,
  includeAudioFromFileManager,
  hiddenAudioCount,
  onSelectTrack,
  onRequestStorageScan,
  onAddFiles,
  onRemoveTrack,
  onOpenAudioSettings,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [isDragging, setIsDragging] = useState(false);

  if (!isOpen) return null;

  const filteredTracks = playlist
    .map((track, index) => ({ track, index }))
    .filter(({ track }) => filter === 'all' || track.type === filter);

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
      aria-label="Media Playlist"
    >
      <button
        type="button"
        aria-label="Close Playlist"
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
      />

      <aside className="relative z-10 w-full sm:max-w-[420px] max-h-[84vh] sm:max-h-none bg-[#0d121d]/95 backdrop-blur-xl border-t sm:border-t-0 sm:border-l border-slate-800/90 rounded-t-2xl sm:rounded-none flex flex-col shadow-2xl">
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-100 tracking-tight">
              Media Library
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate font-mono-num">
              {filteredTracks.length} {filteredTracks.length === 1 ? 'file' : 'files'}
              {scannedFolderName ? ` · Folder: ${scannedFolderName}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* File Manager Scan CTA & Drop Zone */}
        <div className="px-5 pt-4 pb-3 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestStorageScan();
            }}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            <span>
              {scannedFolderName
                ? 'Rescan File Manager Folder'
                : 'Scan Videos from File Manager'}
            </span>
          </button>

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
        </div>

        {/* Filter Segmented Control */}
        <div className="px-5 pb-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800/80">
            {(['all', 'video', 'audio'] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  filter === mode
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Hidden Audio Notice when Audio File Manager Setting is OFF */}
        {!includeAudioFromFileManager && hiddenAudioCount > 0 && filter !== 'audio' && (
          <div className="mx-5 mb-2.5 px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-400">
              {hiddenAudioCount} audio {hiddenAudioCount === 1 ? 'file' : 'files'} skipped from File Manager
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

        {/* Track List */}
        <div className="flex-1 overflow-y-auto px-3 pb-5">
          {filter === 'audio' && !includeAudioFromFileManager ? (
            <div className="py-10 px-5 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto text-slate-400">
                <Music className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">
                  Audio File Manager Import is OFF
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Audio files from File Manager only appear here when you turn ON
                  &ldquo;Import Audio from File Manager&rdquo; inside Settings.
                  {hiddenAudioCount > 0
                    ? ` (${hiddenAudioCount} audio files ready to load)`
                    : ''}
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
          ) : filteredTracks.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <p className="text-sm text-slate-400">No media files in this filter.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/60">
              {filteredTracks.map(({ track, index }) => {
                const isActive = index === currentIndex;
                const sizeLabel = formatBytes(track.sizeBytes);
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
                          {sizeLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num shrink-0">{sizeLabel}</span>
                            </>
                          )}
                          {track.folderPath && (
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
