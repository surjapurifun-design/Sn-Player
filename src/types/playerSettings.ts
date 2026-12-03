export const APP_NAME = 'Sn Player';
export const APP_LOGO_URL = '/sn-player-logo.png';

export type MediaType = 'video' | 'audio';

export type AspectMode = 'contain' | 'cover' | 'fill';

export type ColorPresetKey = 'normal' | 'cinema' | 'vivid' | 'night' | 'custom';

export type EqPresetKey = 'flat' | 'bass' | 'vocal' | 'rock' | 'custom';

export type TrackSource = 'demo' | 'file-manager' | 'manual';

export interface MediaTrack {
  id: string;
  title: string;
  type: MediaType;
  format: string;
  url: string;
  source: TrackSource;
  isLocal?: boolean;
  folderPath?: string;
  folderFullPath?: string;
  sizeBytes?: number;
  durationMs?: number;
  mimeType?: string;
}

export interface VideoDisplaySettings {
  brightness: number; // 30 to 200 (%)
  contrast: number; // 40 to 200 (%)
  saturation: number; // 0 to 220 (%)
  highlights: number; // 50 to 170 (% gamma)
  hue: number; // -180 to 180 (deg)
  sharpness: number; // 0 to 100 (%)
  colorPreset: ColorPresetKey;
  aspectMode: AspectMode;
}

export interface AudioSettings {
  volumeBoost: number; // 0 to 200 (%)
  subBass: number; // 0 to 15 (dB)
  eqBands: [number, number, number, number, number]; // -12 to +12 dB
  eqPreset: EqPresetKey;
}

export interface PlaybackSettings {
  playbackRate: number;
  backgroundAudioMode: boolean;
  autoPlayNext: boolean;
  loopTrack: boolean;
}

export interface LibrarySettings {
  /** Only when true will Audio files from File Manager appear in the app playlist */
  includeAudioFromFileManager: boolean;
}

export interface PlayerSettings {
  video: VideoDisplaySettings;
  audio: AudioSettings;
  playback: PlaybackSettings;
  library: LibrarySettings;
}

export const VIDEO_EXTENSIONS = new Set([
  'MP4',
  'M4V',
  'MKV',
  'WEBM',
  'AVI',
  'MOV',
  'FLV',
  'WMV',
  '3GP',
  '3G2',
  'OGV',
  'TS',
  'M2TS',
  'MTS',
  'MPG',
  'MPEG',
  'VOB',
  'M3U8',
]);

export const AUDIO_EXTENSIONS = new Set([
  'MP3',
  'WAV',
  'FLAC',
  'OGG',
  'OGA',
  'OPUS',
  'AAC',
  'M4A',
  'WMA',
  'AMR',
  'AIFF',
  'AIF',
  'CAF',
  'MKA',
  'WEBA',
]);

export const VIDEO_ONLY_ACCEPT =
  'video/*,.mp4,.m4v,.mkv,.webm,.avi,.mov,.flv,.wmv,.3gp,.3g2,.ogv,.ts,.m2ts,.mts,.mpg,.mpeg,.vob,.m3u8';

export const ALL_MEDIA_ACCEPT =
  'video/*,audio/*,.mp4,.m4v,.mkv,.webm,.avi,.mov,.flv,.wmv,.3gp,.3g2,.ogv,.ts,.m2ts,.mts,.mpg,.mpeg,.vob,.m3u8,.mp3,.wav,.flac,.ogg,.oga,.opus,.aac,.m4a,.wma,.amr,.aiff,.aif,.caf,.mka,.weba';

export const EQ_BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;
export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export const PLAYBACK_SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

export const ASPECT_OPTIONS: { value: AspectMode; label: string }[] = [
  { value: 'contain', label: 'Fit' },
  { value: 'cover', label: 'Crop' },
  { value: 'fill', label: 'Stretch' },
];

export const COLOR_PRESETS: Record<
  Exclude<ColorPresetKey, 'custom'>,
  {
    label: string;
    values: Pick<
      VideoDisplaySettings,
      'brightness' | 'contrast' | 'saturation' | 'highlights' | 'hue' | 'sharpness'
    >;
  }
> = {
  normal: {
    label: 'Normal',
    values: { brightness: 100, contrast: 100, saturation: 100, highlights: 100, hue: 0, sharpness: 0 },
  },
  cinema: {
    label: 'Cinema HDR',
    values: { brightness: 95, contrast: 122, saturation: 112, highlights: 115, hue: -5, sharpness: 25 },
  },
  vivid: {
    label: 'Vivid Pop',
    values: { brightness: 108, contrast: 118, saturation: 148, highlights: 112, hue: 0, sharpness: 35 },
  },
  night: {
    label: 'Night Eye-Care',
    values: { brightness: 82, contrast: 92, saturation: 85, highlights: 90, hue: 18, sharpness: 0 },
  },
};

export const EQ_PRESETS: Record<
  Exclude<EqPresetKey, 'custom'>,
  { label: string; bands: [number, number, number, number, number] }
> = {
  flat: { label: 'Flat', bands: [0, 0, 0, 0, 0] },
  bass: { label: 'Mega Bass', bands: [8, 5, 0, 1, 2] },
  vocal: { label: 'Clear Voice', bands: [-2, 1, 5, 4, 1] },
  rock: { label: 'Cinema / Rock', bands: [6, 3, -2, 4, 6] },
};

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  video: {
    brightness: 100,
    contrast: 100,
    saturation: 100,
    highlights: 100,
    hue: 0,
    sharpness: 0,
    colorPreset: 'normal',
    aspectMode: 'contain',
  },
  audio: {
    volumeBoost: 100,
    subBass: 0,
    eqBands: [0, 0, 0, 0, 0],
    eqPreset: 'flat',
  },
  playback: {
    playbackRate: 1.0,
    backgroundAudioMode: false,
    autoPlayNext: true,
    loopTrack: false,
  },
  library: {
    includeAudioFromFileManager: true,
  },
};

export const DEFAULT_VIDEO_PLAYLIST: MediaTrack[] = [
  {
    id: 'demo-bbb',
    title: 'Big Buck Bunny (1080p HD)',
    type: 'video',
    format: 'MP4',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    source: 'demo',
    mimeType: 'video/mp4',
  },
  {
    id: 'demo-sintel',
    title: 'Sintel Open Movie Trailer (HD)',
    type: 'video',
    format: 'MP4',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
    source: 'demo',
    mimeType: 'video/mp4',
  },
];

export const DEFAULT_DEMO_AUDIO_TRACK: MediaTrack = {
  id: 'demo-audio',
  title: 'SoundHelix Ambient Synth',
  type: 'audio',
  format: 'MP3',
  url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
  source: 'demo',
  mimeType: 'audio/mpeg',
};

const SETTINGS_STORAGE_KEY = 'sn_player_settings_v3';

export function loadSavedSettings(): PlayerSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_PLAYER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
    return {
      video: { ...DEFAULT_PLAYER_SETTINGS.video, ...(parsed.video ?? {}) },
      audio: {
        ...DEFAULT_PLAYER_SETTINGS.audio,
        ...(parsed.audio ?? {}),
        eqBands:
          Array.isArray(parsed.audio?.eqBands) && parsed.audio.eqBands.length === 5
            ? (parsed.audio.eqBands as [number, number, number, number, number])
            : DEFAULT_PLAYER_SETTINGS.audio.eqBands,
      },
      playback: { ...DEFAULT_PLAYER_SETTINGS.playback, ...(parsed.playback ?? {}) },
      library: { ...DEFAULT_PLAYER_SETTINGS.library, ...(parsed.library ?? {}) },
    };
  } catch {
    return DEFAULT_PLAYER_SETTINGS;
  }
}

export function saveSettings(settings: PlayerSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildVideoCssFilter(video: VideoDisplaySettings): string {
  const usesSvgFilter = video.highlights !== 100 || video.sharpness > 0;
  const base = `brightness(${video.brightness}%) contrast(${video.contrast}%) saturate(${video.saturation}%) hue-rotate(${video.hue}deg)`;
  return usesSvgFilter ? `${base} url(#sn-video-fx)` : base;
}

export function computeSharpenKernel(sharpness: number): string {
  const amount = (sharpness / 100) * 1.5;
  const center = +(1 + 4 * amount).toFixed(3);
  const edge = +(-amount).toFixed(3);
  return `0 ${edge} 0 ${edge} ${center} ${edge} 0 ${edge} 0`;
}

export function computeGammaExponent(highlights: number): string {
  return (100 / Math.max(20, highlights)).toFixed(2);
}

export function hasModifiedSettings(settings: PlayerSettings): boolean {
  const v = settings.video;
  const a = settings.audio;
  const p = settings.playback;
  return (
    v.brightness !== 100 ||
    v.contrast !== 100 ||
    v.saturation !== 100 ||
    v.highlights !== 100 ||
    v.hue !== 0 ||
    v.sharpness !== 0 ||
    v.aspectMode !== 'contain' ||
    a.volumeBoost !== 100 ||
    a.subBass !== 0 ||
    a.eqBands.some((b) => b !== 0) ||
    p.playbackRate !== 1.0
  );
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDurationMs(durationMs?: number): string {
  if (!durationMs || durationMs <= 0) return '';
  const totalSec = Math.floor(durationMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface FormatSupportEntry {
  format: string;
  category: MediaType;
  supported: boolean;
}

export function probeBrowserFormatSupport(): FormatSupportEntry[] {
  const video = document.createElement('video');
  const audio = document.createElement('audio');

  const checkVideo = (mimes: string[]) =>
    mimes.some((m) => video.canPlayType(m) !== '');
  const checkAudio = (mimes: string[]) =>
    mimes.some((m) => audio.canPlayType(m) !== '' || video.canPlayType(m) !== '');

  return [
    { format: 'MP4 / M4V', category: 'video', supported: checkVideo(['video/mp4', 'video/mp4; codecs="avc1.42E01E"']) },
    { format: 'WebM', category: 'video', supported: checkVideo(['video/webm', 'video/webm; codecs="vp9"']) },
    { format: 'MKV', category: 'video', supported: checkVideo(['video/x-matroska', 'video/webm']) },
    { format: 'MOV', category: 'video', supported: checkVideo(['video/quicktime', 'video/mp4']) },
    { format: 'HLS (.m3u8)', category: 'video', supported: true },
    { format: 'OGV / 3GP', category: 'video', supported: checkVideo(['video/ogg', 'video/3gpp']) },
    { format: 'MP3', category: 'audio', supported: checkAudio(['audio/mpeg']) },
    { format: 'AAC / M4A', category: 'audio', supported: checkAudio(['audio/mp4', 'audio/aac']) },
    { format: 'WAV', category: 'audio', supported: checkAudio(['audio/wav']) },
    { format: 'FLAC', category: 'audio', supported: checkAudio(['audio/flac', 'audio/x-flac']) },
    { format: 'OGG / Opus', category: 'audio', supported: checkAudio(['audio/ogg', 'audio/ogg; codecs="opus"']) },
  ];
}
