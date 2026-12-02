import { useCallback, useEffect, useRef } from 'react';
import { AudioSettings, EQ_FREQUENCIES } from '../types/playerSettings';

interface AudioEngineGraph {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  bassFilter: BiquadFilterNode;
  eqFilters: BiquadFilterNode[];
  analyser: AnalyserNode;
}

export function useAudioEngine(
  mediaRef: React.RefObject<HTMLVideoElement | null>,
  audioSettings: AudioSettings
) {
  const graphRef = useRef<AudioEngineGraph | null>(null);
  const failedRef = useRef(false);

  const ensureAudioEngine = useCallback(() => {
    const media = mediaRef.current;
    if (!media || failedRef.current) return null;

    if (graphRef.current) {
      if (graphRef.current.ctx.state === 'suspended') {
        graphRef.current.ctx.resume().catch(() => {});
      }
      return graphRef.current;
    }

    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return null;

      const ctx = new AudioContextCtor();
      const source = ctx.createMediaElementSource(media);

      const gain = ctx.createGain();
      gain.gain.value = audioSettings.volumeBoost / 100;

      const bassFilter = ctx.createBiquadFilter();
      bassFilter.type = 'lowshelf';
      bassFilter.frequency.value = 100;
      bassFilter.gain.value = audioSettings.subBass;

      const eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.2;
        filter.gain.value = audioSettings.eqBands[idx] ?? 0;
        return filter;
      });

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;

      let prev: AudioNode = source;
      prev.connect(bassFilter);
      prev = bassFilter;
      eqFilters.forEach((f) => {
        prev.connect(f);
        prev = f;
      });
      prev.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      graphRef.current = { ctx, source, gain, bassFilter, eqFilters, analyser };
      return graphRef.current;
    } catch {
      failedRef.current = true;
      return null;
    }
  }, [mediaRef, audioSettings.volumeBoost, audioSettings.subBass, audioSettings.eqBands]);

  // Apply live audio settings whenever sliders change
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.gain.gain.setTargetAtTime(audioSettings.volumeBoost / 100, graph.ctx.currentTime, 0.02);
    graph.bassFilter.gain.setTargetAtTime(audioSettings.subBass, graph.ctx.currentTime, 0.02);
    audioSettings.eqBands.forEach((val, idx) => {
      if (graph.eqFilters[idx]) {
        graph.eqFilters[idx].gain.setTargetAtTime(val, graph.ctx.currentTime, 0.02);
      }
    });
  }, [audioSettings]);

  const getAnalyser = useCallback(() => {
    return graphRef.current?.analyser ?? null;
  }, []);

  return { ensureAudioEngine, getAnalyser };
}
