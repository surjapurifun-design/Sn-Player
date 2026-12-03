import {
  AUDIO_EXTENSIONS,
  MediaTrack,
  MediaType,
  TrackSource,
  VIDEO_EXTENSIONS,
} from '../types/playerSettings';

export interface ScannedLibraryResult {
  videos: MediaTrack[];
  audios: MediaTrack[];
  rootName: string;
}

interface DirectoryHandleLike {
  name: string;
  values: () => AsyncIterable<FileSystemHandleLike>;
}

type FileSystemHandleLike =
  | { kind: 'file'; name: string; getFile: () => Promise<File> }
  | ({ kind: 'directory' } & DirectoryHandleLike);

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: 'read' | 'readwrite';
      startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
    }) => Promise<DirectoryHandleLike>;
  }
}

export function classifyFile(file: File): { type: MediaType; format: string } | null {
  const parts = file.name.split('.');
  const ext = parts.length > 1 ? parts.pop()!.toUpperCase() : '';

  if (VIDEO_EXTENSIONS.has(ext)) {
    return { type: 'video', format: ext };
  }
  if (AUDIO_EXTENSIONS.has(ext)) {
    return { type: 'audio', format: ext };
  }
  if (file.type.startsWith('video/')) {
    return { type: 'video', format: ext || 'VIDEO' };
  }
  if (file.type.startsWith('audio/')) {
    return { type: 'audio', format: ext || 'AUDIO' };
  }
  return null;
}

function fileToTrack(
  file: File,
  classified: { type: MediaType; format: string },
  source: TrackSource,
  fullRelativePath?: string
): MediaTrack {
  const cleanFull = fullRelativePath?.replace(/^\/+|\/+$/g, '') || '';
  const leafFolder = cleanFull ? cleanFull.split('/').pop() || cleanFull : undefined;
  return {
    id: `${source}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    title: file.name,
    type: classified.type,
    format: classified.format,
    url: URL.createObjectURL(file),
    source,
    isLocal: true,
    folderPath: leafFolder,
    folderFullPath: cleanFull || undefined,
    sizeBytes: file.size,
    mimeType: file.type || undefined,
  };
}

export function supportsNativeDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

/**
 * Recursively scans a user-permitted folder using the File System Access API.
 * Throws 'ABORTED' if user cancels, or 'UNSUPPORTED' if blocked (e.g. inside iframe).
 */
export async function scanWithDirectoryPicker(
  onProgress?: (scannedCount: number) => void
): Promise<ScannedLibraryResult> {
  if (!supportsNativeDirectoryPicker() || !window.showDirectoryPicker) {
    throw new Error('UNSUPPORTED');
  }

  let rootHandle: DirectoryHandleLike;
  try {
    rootHandle = await window.showDirectoryPicker({
      id: 'sn-player-media',
      mode: 'read',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('ABORTED');
    }
    // Cross-origin iframe SecurityError or unsupported browser
    throw new Error('UNSUPPORTED');
  }

  const videos: MediaTrack[] = [];
  const audios: MediaTrack[] = [];
  let scanned = 0;

  async function walk(dir: DirectoryHandleLike, pathPrefix: string, depth: number) {
    if (depth > 8) return; // Safe recursion guard
    for await (const entry of dir.values()) {
      if (entry.kind === 'file') {
        try {
          const file = await entry.getFile();
          const classified = classifyFile(file);
          if (classified) {
            const track = fileToTrack(file, classified, 'file-manager', pathPrefix);
            if (classified.type === 'video') videos.push(track);
            else audios.push(track);
            scanned += 1;
            if (onProgress && scanned % 5 === 0) {
              onProgress(scanned);
            }
          }
        } catch {
          // Skip unreadable files
        }
      } else if (entry.kind === 'directory') {
        if (entry.name.startsWith('.') || entry.name === 'Android') continue;
        const nextPath = pathPrefix ? `${pathPrefix}/${entry.name}` : entry.name;
        await walk(entry, nextPath, depth + 1);
      }
    }
  }

  await walk(rootHandle, rootHandle.name, 0);
  if (onProgress) onProgress(scanned);

  videos.sort((a, b) => a.title.localeCompare(b.title));
  audios.sort((a, b) => a.title.localeCompare(b.title));

  return { videos, audios, rootName: rootHandle.name };
}

/**
 * Classifies files from standard <input type="file" webkitdirectory> or multi-file picker.
 */
export function scanFileList(
  files: FileList | File[],
  source: TrackSource
): ScannedLibraryResult {
  const arr = Array.from(files);
  const videos: MediaTrack[] = [];
  const audios: MediaTrack[] = [];
  let rootName = 'Device Storage';

  for (const file of arr) {
    const classified = classifyFile(file);
    if (!classified) continue;

    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    let folderPath = '';
    if (relPath) {
      const segments = relPath.split('/');
      if (segments.length > 1) {
        rootName = segments[0];
        folderPath = segments.slice(0, -1).join('/');
      }
    }

    const track = fileToTrack(file, classified, source, folderPath);
    if (classified.type === 'video') videos.push(track);
    else audios.push(track);
  }

  videos.sort((a, b) => a.title.localeCompare(b.title));
  audios.sort((a, b) => a.title.localeCompare(b.title));

  return { videos, audios, rootName };
}
