import { MediaTrack } from '../types/playerSettings';

interface CapacitorPluginBridge {
  getMediaStatus?: (opts?: Record<string, unknown>) => Promise<NativePermissionStatus>;
  requestAndScan?: (opts: { includeAudio: boolean }) => Promise<NativeScanResponse>;
  scanMedia?: (opts: { includeAudio: boolean }) => Promise<NativeScanResponse>;
  openAllFilesAccessSettings?: (opts?: Record<string, unknown>) => Promise<{ opened: boolean }>;
  openAppSettings?: (opts?: Record<string, unknown>) => Promise<{ opened: boolean }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  convertFileSrc?: (filePath: string) => string;
  nativePromise?: <T = unknown>(
    pluginName: string,
    methodName: string,
    options?: Record<string, unknown>
  ) => Promise<T>;
  Plugins?: {
    MediaLibrary?: CapacitorPluginBridge;
    [key: string]: unknown;
  };
}

export interface NativePermissionStatus {
  granted: boolean;
  videoGranted: boolean;
  audioGranted: boolean;
  allFilesAccess: boolean;
  partialVideoAccess: boolean;
  sdkInt: number;
}

interface NativeMediaItem {
  id: string;
  title: string;
  type: 'video' | 'audio';
  format: string;
  playableUri: string;
  folder: string;
  folderFullPath?: string;
  sizeBytes: number;
  durationMs: number;
  mimeType: string;
}

export interface NativeScanResponse {
  granted: boolean;
  videoGranted: boolean;
  audioGranted: boolean;
  allFilesAccess?: boolean;
  partialVideoAccess?: boolean;
  sdkInt?: number;
  videos: NativeMediaItem[];
  audios: NativeMediaItem[];
  totalAudioOnDevice?: number;
}

export interface NativeSyncResult {
  granted: boolean;
  videoGranted: boolean;
  audioGranted: boolean;
  allFilesAccess: boolean;
  partialVideoAccess: boolean;
  sdkInt: number;
  videos: MediaTrack[];
  audios: MediaTrack[];
  totalAudioOnDevice: number;
}

function getCapacitor(): CapacitorGlobal | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap ?? null;
}

export function isNativeAndroidApp(): boolean {
  const cap = getCapacitor();
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
    return true;
  }
  return cap.getPlatform?.() === 'android';
}

async function invokeNativePlugin<T>(
  method:
    | 'getMediaStatus'
    | 'requestAndScan'
    | 'scanMedia'
    | 'openAllFilesAccessSettings'
    | 'openAppSettings',
  options: Record<string, unknown> = {}
): Promise<T | null> {
  const cap = getCapacitor();
  if (!cap) return null;

  if (typeof cap.nativePromise === 'function') {
    return await cap.nativePromise<T>('MediaLibrary', method, options);
  }

  const plugin = cap.Plugins?.MediaLibrary;
  if (plugin && typeof plugin[method] === 'function') {
    return (await (plugin[method] as (opts: Record<string, unknown>) => Promise<T>)(
      options
    )) as T;
  }

  return null;
}

function convertNativeItems(items: NativeMediaItem[] | undefined): MediaTrack[] {
  const cap = getCapacitor();
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => Boolean(item?.playableUri))
    .map((item) => {
      const url =
        cap && typeof cap.convertFileSrc === 'function'
          ? cap.convertFileSrc(item.playableUri)
          : item.playableUri;
      return {
        id: `native-${item.type}-${item.id}`,
        title: item.title || 'Untitled Media',
        type: item.type,
        format: (item.format || (item.type === 'video' ? 'VIDEO' : 'AUDIO')).toUpperCase(),
        url,
        source: 'file-manager',
        isLocal: false, // Managed by Android MediaStore / filesystem (never revokeObjectURL)
        folderPath: item.folder || 'Internal Storage',
        folderFullPath: item.folderFullPath || item.folder || 'Internal Storage',
        sizeBytes: item.sizeBytes || 0,
        durationMs: item.durationMs || 0,
        mimeType: item.mimeType || undefined,
      };
    });
}

function toSyncResult(res: NativeScanResponse): NativeSyncResult {
  const videoGranted = Boolean(res.videoGranted);
  const audioGranted = Boolean(res.audioGranted);
  const allFilesAccess = Boolean(res.allFilesAccess);
  return {
    granted: Boolean(res.granted) || videoGranted || audioGranted || allFilesAccess,
    videoGranted,
    audioGranted,
    allFilesAccess,
    partialVideoAccess: Boolean(res.partialVideoAccess),
    sdkInt: res.sdkInt ?? 0,
    videos: convertNativeItems(res.videos),
    audios: convertNativeItems(res.audios),
    totalAudioOnDevice: res.totalAudioOnDevice ?? res.audios?.length ?? 0,
  };
}

export async function getNativeMediaStatus(): Promise<NativePermissionStatus | null> {
  if (!isNativeAndroidApp()) return null;
  try {
    const res = await invokeNativePlugin<NativePermissionStatus>('getMediaStatus', {});
    if (!res) return null;
    const videoGranted = Boolean(res.videoGranted);
    const audioGranted = Boolean(res.audioGranted);
    const allFilesAccess = Boolean(res.allFilesAccess);
    return {
      granted: Boolean(res.granted) || videoGranted || audioGranted || allFilesAccess,
      videoGranted,
      audioGranted,
      allFilesAccess,
      partialVideoAccess: Boolean(res.partialVideoAccess),
      sdkInt: res.sdkInt ?? 0,
    };
  } catch {
    return null;
  }
}

export async function requestAndSyncNativeMedia(
  includeAudio: boolean
): Promise<NativeSyncResult | null> {
  if (!isNativeAndroidApp()) return null;
  try {
    const res = await invokeNativePlugin<NativeScanResponse>('requestAndScan', {
      includeAudio,
    });
    if (!res) return null;
    return toSyncResult(res);
  } catch {
    return null;
  }
}

export async function syncNativeMediaSilent(
  includeAudio: boolean
): Promise<NativeSyncResult | null> {
  if (!isNativeAndroidApp()) return null;
  try {
    const res = await invokeNativePlugin<NativeScanResponse>('scanMedia', {
      includeAudio,
    });
    if (!res) return null;
    return toSyncResult(res);
  } catch {
    return null;
  }
}

export async function openNativeAllFilesAccess(): Promise<boolean> {
  if (!isNativeAndroidApp()) return false;
  try {
    const res = await invokeNativePlugin<{ opened: boolean }>('openAllFilesAccessSettings', {});
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openNativeAppSettings(): Promise<boolean> {
  if (!isNativeAndroidApp()) return false;
  try {
    const res = await invokeNativePlugin<{ opened: boolean }>('openAppSettings', {});
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}
