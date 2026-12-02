import React, { useState } from 'react';
import { Film, FolderPlus, Music, Trash2, Volume2, X } from 'lucide-react';
import { MediaTrack, MediaType } from '../types/playerSettings';

interface PlaylistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  playlist: MediaTrack[];
  currentIndex: number;
  onSelectTrack: (index: number) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveTrack: (id: string) => void;
}

type FilterMode = 'all' | MediaType;

export const PlaylistDrawer: React.FC<PlaylistDrawerProps> = ({
  isOpen,
  onClose,
  playlist,
  currentIndex,
  onSelectTrack,
  onAddFiles,
  onRemoveTrack,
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

      <aside className="relative z-10 w-full sm:max-w-[400px] max-h-[82vh] sm:max-h-none bg-[#0d121d]/95 backdrop-blur-xl border-t sm:border-t-0 sm:border-l border-slate-800/90 rounded-t-2xl sm:rounded-none flex flex-col shadow-2xl">
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100 tracking-tight">
              Playlist
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
              {filteredTracks.length} {filteredTracks.length === 1 ? 'item' : 'items'}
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

        {/* Drag & Drop / File Upload Zone */}
        <div className="px-5 pt-4 pb-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
              isDragging
                ? 'border-sky-400 bg-sky-500/10'
                : 'border-slate-700/80 bg-slate-900/50 hover:border-slate-600'
            }`}
          >
            <label className="cursor-pointer flex flex-col items-center gap-1.5">
              <FolderPlus className="w-5 h-5 text-sky-400" />
              <span className="text-xs font-medium text-slate-200">
                Add or drop video &amp; audio files
              </span>
              <span className="text-[11px] text-slate-400">
                MP4 · MKV · WebM · MOV · MP3 · FLAC · WAV
              </span>
              <input
                type="file"
                multiple
                accept="video/*,audio/*,.mkv,.avi,.flv,.mov,.wmv,.flac,.aac,.ogg,.m4a"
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

        {/* Track List */}
        <div className="flex-1 overflow-y-auto px-3 pb-5">
          {filteredTracks.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <p className="text-sm text-slate-400">No media in this filter.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/60">
              {filteredTracks.map(({ track, index }) => {
                const isActive = index === currentIndex;
                return (
                  <li key={track.id} className="flex items-center gap-1 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTrack(index);
                        onClose();
                      }}
                      className={`flex-1 min-w-0 min-h-[56px] px-3 py-2.5 rounded-lg flex items-center gap-3 text-left transition-colors ${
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
                        <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono-num">{track.format}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{track.type}</span>
                          {isActive && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-400 font-medium">Playing</span>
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
