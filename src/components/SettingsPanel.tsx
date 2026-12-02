import React, { useMemo, useState } from 'react';
import {
  Check,
  FolderSync,
  Gauge,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import {
  ASPECT_OPTIONS,
  AspectMode,
  COLOR_PRESETS,
  ColorPresetKey,
  EQ_BAND_LABELS,
  EQ_PRESETS,
  EqPresetKey,
  PLAYBACK_SPEEDS,
  PlayerSettings,
  probeBrowserFormatSupport,
} from '../types/playerSettings';

interface SettingsPanelProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  settings: PlayerSettings;
  hiddenFileManagerAudioCount: number;
  onUpdateVideo: (patch: Partial<PlayerSettings['video']>, hudLabel?: string) => void;
  onApplyColorPreset: (preset: Exclude<ColorPresetKey, 'custom'>) => void;
  onUpdateAudio: (patch: Partial<PlayerSettings['audio']>, hudLabel?: string) => void;
  onUpdateEqBand: (bandIndex: number, gain: number) => void;
  onApplyEqPreset: (preset: Exclude<EqPresetKey, 'custom'>) => void;
  onUpdatePlayback: (patch: Partial<PlayerSettings['playback']>, hudLabel?: string) => void;
  onToggleFileManagerAudio: (enabled: boolean) => void;
  onOpenStorageScan: () => void;
  onResetAll: () => void;
}

export type SettingsTab = 'display' | 'audio' | 'playback';

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  initialTab,
  onClose,
  settings,
  hiddenFileManagerAudioCount,
  onUpdateVideo,
  onApplyColorPreset,
  onUpdateAudio,
  onUpdateEqBand,
  onApplyEqPreset,
  onUpdatePlayback,
  onToggleFileManagerAudio,
  onOpenStorageScan,
  onResetAll,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab ?? 'display');

  React.useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const formatSupport = useMemo(() => {
    if (!isOpen || typeof document === 'undefined') return [];
    return probeBrowserFormatSupport();
  }, [isOpen]);

  if (!isOpen) return null;

  const { video, audio, playback, library } = settings;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Sn Player Settings"
    >
      {/* Subtle scrim so live video preview remains visible while adjusting color/brightness */}
      <button
        type="button"
        aria-label="Close Settings"
        onClick={onClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 w-full sm:max-w-[430px] max-h-[84vh] sm:max-h-none bg-[#0d121d]/95 backdrop-blur-xl border-t sm:border-t-0 sm:border-l border-slate-800/90 rounded-t-2xl sm:rounded-none flex flex-col shadow-2xl">
        {/* Mobile grab affordance */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100 tracking-tight">
              Settings
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Color, brightness, equalizer, and file manager rules
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings panel"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="px-5 pt-4 pb-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800/80">
            <button
              type="button"
              onClick={() => setActiveTab('display')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'display'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Color &amp; Display</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audio')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'audio'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>Audio &amp; EQ</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('playback')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'playback'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5 shrink-0" />
              <span>Playback</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-6">
          {activeTab === 'display' && (
            <>
              {/* Color Presets */}
              <section>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Picture Preset
                  </h3>
                  <span className="text-xs text-slate-400">
                    {video.colorPreset === 'custom'
                      ? 'Custom'
                      : COLOR_PRESETS[video.colorPreset].label}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(COLOR_PRESETS) as Exclude<ColorPresetKey, 'custom'>[]).map(
                    (key) => {
                      const active = video.colorPreset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => onApplyColorPreset(key)}
                          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium text-left border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-sky-500/15 border-sky-400/70 text-sky-300'
                              : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                          }`}
                        >
                          {COLOR_PRESETS[key].label}
                        </button>
                      );
                    }
                  )}
                </div>
              </section>

              <hr className="border-slate-800/80" />

              {/* Core Video Sliders: Brightness, Contrast, Saturation, Highlights, Hue, Sharpness */}
              <section className="space-y-5">
                <h3 className="text-xs font-semibold text-slate-300">
                  Color &amp; Tone Controls
                </h3>

                <SliderRow
                  id="ctrl-brightness"
                  label="Brightness"
                  value={video.brightness}
                  displayValue={`${video.brightness}%`}
                  min={30}
                  max={200}
                  onChange={(v) =>
                    onUpdateVideo({ brightness: v, colorPreset: 'custom' }, `Brightness: ${v}%`)
                  }
                />

                <SliderRow
                  id="ctrl-contrast"
                  label="Contrast"
                  value={video.contrast}
                  displayValue={`${video.contrast}%`}
                  min={40}
                  max={200}
                  onChange={(v) =>
                    onUpdateVideo({ contrast: v, colorPreset: 'custom' }, `Contrast: ${v}%`)
                  }
                />

                <SliderRow
                  id="ctrl-saturation"
                  label="Color (Saturation)"
                  value={video.saturation}
                  displayValue={`${video.saturation}%`}
                  min={0}
                  max={220}
                  onChange={(v) =>
                    onUpdateVideo({ saturation: v, colorPreset: 'custom' }, `Color: ${v}%`)
                  }
                />

                <SliderRow
                  id="ctrl-highlights"
                  label="Highlights / Gamma"
                  value={video.highlights}
                  displayValue={`${video.highlights}%`}
                  min={50}
                  max={170}
                  onChange={(v) =>
                    onUpdateVideo({ highlights: v, colorPreset: 'custom' }, `Highlights: ${v}%`)
                  }
                />

                <SliderRow
                  id="ctrl-hue"
                  label="Hue / Color Tone"
                  value={video.hue}
                  displayValue={`${video.hue}°`}
                  min={-180}
                  max={180}
                  onChange={(v) =>
                    onUpdateVideo({ hue: v, colorPreset: 'custom' }, `Hue: ${v}°`)
                  }
                />

                <SliderRow
                  id="ctrl-sharpness"
                  label="Sharpness"
                  value={video.sharpness}
                  displayValue={`${video.sharpness}%`}
                  min={0}
                  max={100}
                  onChange={(v) =>
                    onUpdateVideo({ sharpness: v, colorPreset: 'custom' }, `Sharpness: ${v}%`)
                  }
                />
              </section>

              <hr className="border-slate-800/80" />

              {/* Aspect Ratio */}
              <section>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Screen Aspect Ratio
                  </h3>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {ASPECT_OPTIONS.map((opt) => {
                    const active = video.aspectMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdateVideo(
                            { aspectMode: opt.value as AspectMode },
                            `Aspect: ${opt.label}`
                          )
                        }
                        className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-sky-500/15 border-sky-400/70 text-sky-300'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'audio' && (
            <>
              {/* File Manager Audio Condition Toggle */}
              <section className="rounded-xl bg-slate-900/80 border border-slate-800/90 p-4 space-y-3">
                <ToggleRow
                  label="Import Audio from File Manager"
                  description={
                    library.includeAudioFromFileManager
                      ? 'ON — Audio files from your File Manager are included in the app list.'
                      : hiddenFileManagerAudioCount > 0
                      ? `OFF — ${hiddenFileManagerAudioCount} audio file(s) found in File Manager are hidden until you turn this ON.`
                      : 'OFF — Only Video files load from File Manager. Turn ON to include MP3, FLAC, WAV, AAC, and OGG audio files.'
                  }
                  checked={library.includeAudioFromFileManager}
                  onToggle={() =>
                    onToggleFileManagerAudio(!library.includeAudioFromFileManager)
                  }
                />

                <div className="pt-1 border-t border-slate-800/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    Status: {library.includeAudioFromFileManager ? 'Videos + Audio' : 'Videos Only'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStorageScan();
                    }}
                    className="text-xs font-medium text-sky-400 hover:text-sky-300 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FolderSync className="w-3.5 h-3.5" />
                    <span>Scan File Manager</span>
                  </button>
                </div>
              </section>

              <hr className="border-slate-800/80" />

              {/* 200% Volume Boost & Sub-Bass */}
              <section className="space-y-5">
                <h3 className="text-xs font-semibold text-slate-300">
                  Amplifier &amp; Bass
                </h3>

                <SliderRow
                  id="ctrl-volume-boost"
                  label="SW Audio Boost"
                  value={audio.volumeBoost}
                  displayValue={`${audio.volumeBoost}%`}
                  min={0}
                  max={200}
                  onChange={(v) =>
                    onUpdateAudio({ volumeBoost: v }, `Volume Boost: ${v}%`)
                  }
                />

                <SliderRow
                  id="ctrl-sub-bass"
                  label="Sub-Bass Boost"
                  value={audio.subBass}
                  displayValue={`${audio.subBass} dB`}
                  min={0}
                  max={15}
                  onChange={(v) => onUpdateAudio({ subBass: v }, `Sub-Bass: +${v} dB`)}
                />
              </section>

              <hr className="border-slate-800/80" />

              {/* 5-Band Graphic Equalizer */}
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-slate-300">
                    5-Band Equalizer
                  </h3>
                  <span className="text-xs text-slate-400">
                    {audio.eqPreset === 'custom'
                      ? 'Custom'
                      : EQ_PRESETS[audio.eqPreset].label}
                  </span>
                </div>

                {/* EQ Presets */}
                <div className="grid grid-cols-2 gap-2 mb-5">
                  {(Object.keys(EQ_PRESETS) as Exclude<EqPresetKey, 'custom'>[]).map((key) => {
                    const active = audio.eqPreset === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onApplyEqPreset(key)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-left border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-sky-500/15 border-sky-400/70 text-sky-300'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {EQ_PRESETS[key].label}
                      </button>
                    );
                  })}
                </div>

                {/* Vertical Band Sliders */}
                <div className="grid grid-cols-5 gap-2 pt-2 pb-1">
                  {EQ_BAND_LABELS.map((freqLabel, idx) => {
                    const gain = audio.eqBands[idx] ?? 0;
                    return (
                      <div key={freqLabel} className="flex flex-col items-center gap-2.5">
                        <span className="text-[11px] font-mono-num text-sky-400">
                          {gain > 0 ? `+${gain}` : gain}dB
                        </span>
                        <input
                          type="range"
                          aria-label={`Equalizer ${freqLabel}`}
                          min={-12}
                          max={12}
                          step={1}
                          value={gain}
                          onChange={(e) => onUpdateEqBand(idx, Number(e.target.value))}
                          className="sn-eq-vertical"
                        />
                        <span className="text-[11px] text-slate-400 font-medium">
                          {freqLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'playback' && (
            <>
              {/* Playback Speed */}
              <section>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Playback Speed
                  </h3>
                  <span className="text-xs font-mono-num text-sky-400">
                    {playback.playbackRate.toFixed(2).replace(/\.00$/, '.0')}x
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {PLAYBACK_SPEEDS.map((spd) => {
                    const active = playback.playbackRate === spd;
                    return (
                      <button
                        key={spd}
                        type="button"
                        onClick={() =>
                          onUpdatePlayback({ playbackRate: spd }, `Speed: ${spd}x`)
                        }
                        className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-mono-num font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-sky-500/15 border-sky-400/70 text-sky-300'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {spd}x
                      </button>
                    );
                  })}
                </div>
              </section>

              <hr className="border-slate-800/80" />

              {/* Playback Toggles */}
              <section className="space-y-4">
                <h3 className="text-xs font-semibold text-slate-300">
                  Playback &amp; Library
                </h3>

                <ToggleRow
                  label="Background Audio Mode"
                  description="Switch display to live audio spectrum visualizer while playing"
                  checked={playback.backgroundAudioMode}
                  onToggle={() =>
                    onUpdatePlayback(
                      { backgroundAudioMode: !playback.backgroundAudioMode },
                      !playback.backgroundAudioMode
                        ? 'Background Audio ON'
                        : 'Video Display Restored'
                    )
                  }
                />

                <ToggleRow
                  label="Auto-play Next Track"
                  description="Automatically advance through your playlist when a track ends"
                  checked={playback.autoPlayNext}
                  onToggle={() =>
                    onUpdatePlayback({ autoPlayNext: !playback.autoPlayNext })
                  }
                />

                <ToggleRow
                  label="Loop Current Media"
                  description="Repeat the current video or audio continuously"
                  checked={playback.loopTrack}
                  onToggle={() =>
                    onUpdatePlayback(
                      { loopTrack: !playback.loopTrack },
                      !playback.loopTrack ? 'Loop Enabled' : 'Loop Disabled'
                    )
                  }
                />
              </section>

              <hr className="border-slate-800/80" />

              {/* Real Device Format Compatibility Check */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Decoder &amp; Format Check
                  </h3>
                  <span className="text-[11px] text-slate-400">This device</span>
                </div>
                <div className="divide-y divide-slate-800/60 border border-slate-800/80 rounded-xl overflow-hidden bg-slate-900/40">
                  {formatSupport.map((item) => (
                    <div
                      key={item.format}
                      className="px-3.5 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-200 font-medium">
                        {item.format}{' '}
                        <span className="text-slate-500 font-normal">
                          · {item.category}
                        </span>
                      </span>
                      <span
                        className={`flex items-center gap-1 font-medium ${
                          item.supported ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {item.supported && <Check className="w-3.5 h-3.5" />}
                        <span>{item.supported ? 'Ready' : 'Browser Limited'}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800/80 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetAll}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/80 border border-slate-800 flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
};

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  id,
  label,
  value,
  displayValue,
  min,
  max,
  onChange,
}) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-xs font-medium text-slate-200">
        {label}
      </label>
      <span className="text-xs font-mono-num text-sky-400">{displayValue}</span>
    </div>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="sn-range w-full"
    />
  </div>
);

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  onToggle,
}) => (
  <div className="flex items-start justify-between gap-4 py-0.5">
    <div>
      <p className="text-xs font-medium text-slate-200">{label}</p>
      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`relative shrink-0 w-11 h-6 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
        checked ? 'bg-sky-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full bg-white shadow transition-transform duration-150 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);
