import React, { useEffect, useRef, useState } from 'react';
import { Activity, BarChart3, Play, Square, Volume2, VolumeX } from 'lucide-react';

interface Bus {
  id: 'master' | 'ambience' | 'sfx' | 'music';
  label: string;
  gain: number;
  muted: boolean;
}

interface AudioScenario {
  id: string;
  name: string;
  desc: string;
  reverb: number;
  gains: Record<Bus['id'], number>;
  events: string[];
}

const AUDIO_SCENARIOS: AudioScenario[] = [
  {
    id: 'reactor_meltdown',
    name: 'Reactor Meltdown',
    desc: 'Low containment drone, klaxon warning & plasma burst',
    reverb: 0.56,
    gains: { master: 0.82, ambience: 0.72, sfx: 0.9, music: 0.42 },
    events: ['reactor_hum', 'klaxon_warn', 'plasma_pulse'],
  },
  {
    id: 'alpine_storm',
    name: 'Alpine Storm',
    desc: 'Sweeping mountain gusts, harmonic pad & mech steps',
    reverb: 0.68,
    gains: { master: 0.78, ambience: 0.86, sfx: 0.64, music: 0.62 },
    events: ['alpine_wind', 'ambient_chord', 'mech_step'],
  },
  {
    id: 'stealth_infil',
    name: 'Stealth Infiltration',
    desc: 'Subtle radar pings, sub-bass tension & soft UI cues',
    reverb: 0.44,
    gains: { master: 0.74, ambience: 0.52, sfx: 0.78, music: 0.48 },
    events: ['sonar_ping', 'ui_confirm'],
  },
  {
    id: 'cinematic_reveal',
    name: 'Cinematic Reveal',
    desc: 'Detuned fifth synth swell with energy discharge hit',
    reverb: 0.75,
    gains: { master: 0.84, ambience: 0.48, sfx: 0.72, music: 0.86 },
    events: ['ambient_chord', 'plasma_pulse'],
  },
];

const SOUND_EVENTS = [
  { id: 'reactor_hum', label: 'Reactor Hum', bus: 'ambience' as const, desc: 'Resonant containment drone (2.0s)' },
  { id: 'alpine_wind', label: 'Alpine Wind', bus: 'ambience' as const, desc: 'Bandpass mountain gust (2.2s)' },
  { id: 'mech_step', label: 'Mech Footstep', bus: 'sfx' as const, desc: 'Hydraulic thud & servo sweep' },
  { id: 'plasma_pulse', label: 'Plasma Pulse', bus: 'sfx' as const, desc: 'High-energy descending discharge' },
  { id: 'klaxon_warn', label: 'Klaxon Warning', bus: 'sfx' as const, desc: 'Dual-cycle reactor alert horn' },
  { id: 'sonar_ping', label: 'Sonar Ping', bus: 'sfx' as const, desc: 'Crisp tactical radar reflection' },
  { id: 'ui_confirm', label: 'UI Confirm', bus: 'sfx' as const, desc: 'Harmonic dual-tone chime' },
  { id: 'ambient_chord', label: 'Ambient Pad', bus: 'music' as const, desc: 'Warm detuned fifth synth (2.6s)' },
];

export const AudioStudioWorkspace: React.FC = () => {
  const [buses, setBuses] = useState<Bus[]>([
    { id: 'master', label: 'Master', gain: 0.78, muted: false },
    { id: 'ambience', label: 'Ambience', gain: 0.65, muted: false },
    { id: 'sfx', label: 'SFX', gain: 0.85, muted: false },
    { id: 'music', label: 'Music', gain: 0.55, muted: false },
  ]);
  const [reverbWet, setReverbWet] = useState(0.38);
  const [mode, setMode] = useState<'spectrum' | 'waveform'>('spectrum');
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [lastPlayed, setLastPlayed] = useState<string | null>(null);
  const [peakDb, setPeakDb] = useState<number>(-48.0);
  const [busLevels, setBusLevels] = useState<Record<Bus['id'], number>>({
    master: 0.14,
    ambience: 0.1,
    sfx: 0.08,
    music: 0.12,
  });

  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeGainsRef = useRef<Set<GainNode>>(new Set());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number>(0);
  const peaksRef = useRef<Float32Array>(new Float32Array(64));
  const modeRef = useRef<'spectrum' | 'waveform'>('spectrum');
  const phaseRef = useRef(0);
  const busesRef = useRef(buses);
  const lastActivityRef = useRef(0);

  modeRef.current = mode;
  busesRef.current = buses;

  const ensureAudio = () => {
    if (!ctxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      analyser.connect(ctx.destination);
      ctxRef.current = ctx;
      analyserRef.current = analyser;
    }
    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return { ctx: ctxRef.current, analyser: analyserRef.current! };
  };

  useEffect(() => {
    const syncSize = () => {
      const canvas = canvasRef.current;
      const host = containerRef.current;
      if (!canvas || !host) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = host.getBoundingClientRect();
      canvas.width = Math.max(320, Math.round(rect.width * dpr));
      canvas.height = Math.round(168 * dpr);
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    if (containerRef.current) ro.observe(containerRef.current);

    let uiTick = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const analyser = analyserRef.current;
      phaseRef.current += 0.04;
      uiTick += 1;

      if (canvas) {
        const g = canvas.getContext('2d');
        if (g) {
          const w = canvas.width;
          const h = canvas.height;
          const padB = 22 * (w / Math.max(320, canvas.clientWidth || 960));
          const padL = 36;
          const plotW = w - padL - 10;
          const plotH = h - padB - 10;

          // Deep studio background
          g.fillStyle = '#070a10';
          g.fillRect(0, 0, w, h);

          // Horizontal dB gridlines
          g.strokeStyle = '#182235';
          g.lineWidth = 1;
          g.fillStyle = '#52627a';
          g.font = '10px monospace';
          const dbMarks = ['0 dB', '-12', '-24', '-36'];
          dbMarks.forEach((lbl, idx) => {
            const y = 10 + (plotH * idx) / (dbMarks.length - 1);
            g.beginPath();
            g.moveTo(padL, y);
            g.lineTo(w - 10, y);
            g.stroke();
            g.fillText(lbl, 4, y + 3);
          });

          const nowMs = performance.now();
          const hasSignal = Boolean(analyser && nowMs - lastActivityRef.current < 3200);

          if (modeRef.current === 'spectrum') {
            const count = 48;
            const step = plotW / count;
            let frameMax = 0;

            const freqBins = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
            if (analyser && freqBins) analyser.getByteFrequencyData(freqBins);

            for (let i = 0; i < count; i++) {
              let v = 0;
              if (hasSignal && freqBins) {
                const binIdx = Math.min(freqBins.length - 1, Math.floor((i / count) * (freqBins.length * 0.72)));
                v = freqBins[binIdx] / 255;
              }
              // Calibrated idle reference floor so canvas is never dead black
              const idle =
                0.08 +
                0.06 * Math.sin(phaseRef.current + i * 0.24) +
                0.04 * Math.cos(phaseRef.current * 0.7 - i * 0.17);
              const val = Math.max(v, idle);
              frameMax = Math.max(frameMax, v > 0.02 ? v : idle * 0.4);

              const peaks = peaksRef.current;
              peaks[i] = Math.max(val, peaks[i] - 0.008);

              const bh = Math.max(2, val * plotH);
              const x = padL + i * step + 1;
              const bw = Math.max(2, step - 3);
              const y = 10 + plotH - bh;

              const grad = g.createLinearGradient(0, 10 + plotH, 0, 10);
              grad.addColorStop(0, '#0ea5e9');
              grad.addColorStop(0.55, '#22d3ee');
              grad.addColorStop(0.88, '#a78bfa');
              grad.addColorStop(1, '#f59e0b');
              g.fillStyle = hasSignal && v > 0.03 ? grad : '#1f364d';
              g.fillRect(x, y, bw, bh);

              // Peak-hold cap
              const py = 10 + plotH - peaks[i] * plotH;
              g.fillStyle = peaks[i] > 0.72 ? '#f59e0b' : '#67e8f9';
              g.fillRect(x, Math.max(10, py - 2), bw, 2);
            }

            // Frequency axis labels
            const freqs = ['60Hz', '250Hz', '1kHz', '4kHz', '16kHz'];
            g.fillStyle = '#5c6e89';
            freqs.forEach((f, idx) => {
              const fx = padL + (plotW * idx) / (freqs.length - 1);
              g.fillText(f, Math.min(w - 42, Math.max(padL, fx - 12)), h - 6);
            });

            if (uiTick % 8 === 0) {
              const db = frameMax <= 0.01 ? -60 : Math.max(-60, 20 * Math.log10(frameMax));
              setPeakDb(Number(db.toFixed(1)));
              const bState = busesRef.current;
              const masterActive = bState.find((b) => b.id === 'master')?.muted ? 0 : 1;
              setBusLevels({
                master: masterActive * Math.min(1, frameMax * 1.1),
                ambience: masterActive * (bState.find((b) => b.id === 'ambience')?.muted ? 0 : Math.min(1, frameMax * 0.8 + 0.06)),
                sfx: masterActive * (bState.find((b) => b.id === 'sfx')?.muted ? 0 : Math.min(1, frameMax * 1.15)),
                music: masterActive * (bState.find((b) => b.id === 'music')?.muted ? 0 : Math.min(1, frameMax * 0.72 + 0.08)),
              });
            }
          } else {
            // Oscilloscope Waveform Mode
            const midY = 10 + plotH / 2;
            g.strokeStyle = '#24324a';
            g.beginPath();
            g.moveTo(padL, midY);
            g.lineTo(w - 10, midY);
            g.stroke();

            const samples = analyser ? new Uint8Array(analyser.fftSize) : null;
            if (analyser && samples) analyser.getByteTimeDomainData(samples);

            g.strokeStyle = '#22d3ee';
            g.lineWidth = 2;
            g.beginPath();
            const len = samples ? samples.length : 128;
            for (let i = 0; i < len; i++) {
              const px = padL + (i / (len - 1)) * plotW;
              let amp = 0;
              if (hasSignal && samples) {
                amp = (samples[i] - 128) / 128;
              } else {
                amp =
                  Math.sin(phaseRef.current * 1.6 + i * 0.14) * 0.09 +
                  Math.sin(phaseRef.current * 0.9 - i * 0.08) * 0.05;
              }
              const py = midY + amp * (plotH * 0.48);
              if (i === 0) g.moveTo(px, py);
              else g.lineTo(px, py);
            }
            g.stroke();
            g.fillStyle = '#5c6e89';
            g.fillText('TIME DOMAIN · STEREO BUS MIX', padL, h - 6);
          }
        }
      }
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(rafRef.current);
      activeGainsRef.current.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // ignore already disconnected nodes
        }
      });
      activeGainsRef.current.clear();
      ctxRef.current?.close().catch(() => {});
    };
  }, []);

  const stopAll = () => {
    activeGainsRef.current.forEach((node) => {
      try {
        node.gain.cancelScheduledValues(0);
        node.gain.value = 0;
        node.disconnect();
      } catch {
        // ignore
      }
    });
    activeGainsRef.current.clear();
    lastActivityRef.current = 0;
    setLastPlayed(null);
    setActiveScenarioId(null);
  };

  const busGainValue = (busId: Bus['id'], overrideBuses?: Bus[]) => {
    const list = overrideBuses ?? buses;
    const master = list.find((b) => b.id === 'master')!;
    const bus = list.find((b) => b.id === busId)!;
    if (master.muted || bus.muted) return 0;
    return master.gain * bus.gain;
  };

  const playEvent = (eventId: string, busId: Bus['id'], overrideBuses?: Bus[], overrideReverb?: number) => {
    const gainAmount = busGainValue(busId, overrideBuses);
    const wet = overrideReverb ?? reverbWet;
    const { ctx, analyser } = ensureAudio();
    const out = ctx.createGain();
    out.gain.value = Math.max(0.0001, gainAmount * 0.42);
    out.connect(analyser);
    activeGainsRef.current.add(out);
    lastActivityRef.current = performance.now();

    const cleanupAfter = (ms: number) => {
      window.setTimeout(() => {
        activeGainsRef.current.delete(out);
        try {
          out.disconnect();
        } catch {
          // ignore
        }
      }, ms);
    };

    const now = ctx.currentTime;
    setLastPlayed(eventId);

    if (eventId === 'reactor_hum') {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(56, now);
      osc2.frequency.setValueAtTime(112.5, now);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 175 + wet * 240;
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(out);
      out.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 2.05);
      osc2.stop(now + 2.05);
      cleanupAfter(2150);
    } else if (eventId === 'alpine_wind') {
      const len = Math.floor(ctx.sampleRate * 2.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.55;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.linearRampToValueAtTime(920, now + 1.1);
      filter.frequency.linearRampToValueAtTime(260, now + 2.2);
      filter.Q.value = 2.6 + wet * 1.4;
      src.connect(filter);
      filter.connect(out);
      out.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      src.start(now);
      cleanupAfter(2300);
    } else if (eventId === 'mech_step') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);
      osc.connect(out);
      out.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.start(now);
      osc.stop(now + 0.4);
      cleanupAfter(480);
    } else if (eventId === 'plasma_pulse') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(82, now + 0.45);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.45);
      osc.connect(filter);
      filter.connect(out);
      out.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.start(now);
      osc.stop(now + 0.5);
      cleanupAfter(560);
    } else if (eventId === 'klaxon_warn') {
      [0, 0.52].forEach((offset) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(420, now + offset);
        osc.frequency.linearRampToValueAtTime(640, now + offset + 0.34);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 580;
        filter.Q.value = 1.8;
        osc.connect(filter);
        filter.connect(out);
        osc.start(now + offset);
        osc.stop(now + offset + 0.42);
      });
      out.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      cleanupAfter(1100);
    } else if (eventId === 'sonar_ping') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.connect(out);
      out.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      osc.start(now);
      osc.stop(now + 1.2);
      cleanupAfter(1280);
    } else if (eventId === 'ui_confirm') {
      [523.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        osc.connect(out);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.22);
      });
      out.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      cleanupAfter(460);
    } else {
      [196, 293.66, 392, 493.88].forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.connect(out);
        osc.start(now);
        osc.stop(now + 2.6);
      });
      out.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
      cleanupAfter(2700);
    }
  };

  const launchScenario = (scenario: AudioScenario) => {
    stopAll();
    const nextBuses: Bus[] = buses.map((b) => ({
      ...b,
      gain: scenario.gains[b.id],
      muted: false,
    }));
    setBuses(nextBuses);
    setReverbWet(scenario.reverb);
    setActiveScenarioId(scenario.id);
    scenario.events.forEach((evId, idx) => {
      const def = SOUND_EVENTS.find((s) => s.id === evId);
      if (!def) return;
      window.setTimeout(() => {
        playEvent(def.id, def.bus, nextBuses, scenario.reverb);
      }, idx * 260);
    });
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#070a10] p-5">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1c2638] pb-3.5">
          <div>
            <h1 className="text-[19px] font-semibold text-[#eef2f8]">Audio Production Studio</h1>
            <p className="text-[12.5px] text-[#8b98b2]">
              Real Web Audio API mixer, dual-mode spectrum & oscilloscope analyzer, and spatial sound scenarios.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#94a3b8]">
            <label className="flex items-center gap-2">
              <span className="whitespace-nowrap">Reverb</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={reverbWet}
                onChange={(e) => setReverbWet(Number(e.target.value))}
                className="w-24 accent-cyan-400"
              />
              <span className="font-mono tabular-nums text-[#eef2f8] w-8">{reverbWet.toFixed(2)}</span>
            </label>
            <button
              onClick={stopAll}
              className="flex items-center gap-1.5 px-2.5 h-7 text-[11px] bg-[#141c2c] hover:bg-rose-500/20 text-[#cbd5e1] hover:text-rose-200 border border-[#24324a] hover:border-rose-500/40 rounded whitespace-nowrap cursor-pointer"
            >
              <Square className="w-3 h-3" />
              Stop All
            </button>
          </div>
        </div>

        {/* Dual-Mode Live Visualizer */}
        <div className="rounded-lg border border-[#1c2638] bg-[#070a10] overflow-hidden">
          <div className="flex items-center justify-between px-3 h-9 border-b border-[#1c2638] bg-[#0d111a]">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setMode('spectrum')}
                className={`flex items-center gap-1 px-2.5 h-6 text-[11px] rounded whitespace-nowrap cursor-pointer ${
                  mode === 'spectrum'
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                    : 'text-[#8b98b2] hover:text-[#eef2f8]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Spectrum
              </button>
              <button
                onClick={() => setMode('waveform')}
                className={`flex items-center gap-1 px-2.5 h-6 text-[11px] rounded whitespace-nowrap cursor-pointer ${
                  mode === 'waveform'
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                    : 'text-[#8b98b2] hover:text-[#eef2f8]'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                Waveform
              </button>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[#8b98b2]">
              <span>Peak {peakDb.toFixed(1)} dBFS</span>
              <span className="text-cyan-300">FFT 256</span>
            </div>
          </div>
          <div ref={containerRef} className="w-full p-2">
            <canvas ref={canvasRef} className="w-full h-[168px] block rounded" />
          </div>
        </div>

        {/* Ready-Made Spatial Audio Scenarios */}
        <div className="space-y-2">
          <h2 className="text-[12.5px] font-semibold text-[#d6deea]">Spatial Audio Scenarios</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {AUDIO_SCENARIOS.map((sc) => {
              const active = activeScenarioId === sc.id;
              return (
                <button
                  key={sc.id}
                  onClick={() => launchScenario(sc)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-500/10 border-cyan-500/50'
                      : 'bg-[#0d111a] border-[#1c2638] hover:border-[#2a3954]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-[#eef2f8] truncate">{sc.name}</span>
                    <Play className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-cyan-300' : 'text-[#64748b]'}`} />
                  </div>
                  <p className="text-[11px] text-[#7c8aa0] mt-1 leading-snug line-clamp-2">{sc.desc}</p>
                  <div className="text-[10px] font-mono text-[#64748b] mt-2 tabular-nums">
                    {sc.events.length} layers · Reverb {Math.round(sc.reverb * 100)}%
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mixer Buses + Sound Event Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="text-[12.5px] font-semibold text-[#d6deea]">Mixer Buses</h2>
            <div className="grid grid-cols-2 gap-2">
              {buses.map((bus) => {
                const vu = bus.muted ? 0 : Math.min(100, Math.round(busLevels[bus.id] * bus.gain * 100));
                return (
                  <div key={bus.id} className="p-2.5 rounded-lg bg-[#0d111a] border border-[#1c2638] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-[#e2e8f0]">{bus.label}</span>
                      <button
                        onClick={() =>
                          setBuses((prev) => prev.map((b) => (b.id === bus.id ? { ...b, muted: !b.muted } : b)))
                        }
                        className={`p-1 rounded cursor-pointer ${
                          bus.muted ? 'text-rose-400 bg-rose-500/15' : 'text-cyan-400 hover:bg-[#1a2438]'
                        }`}
                        title={bus.muted ? 'Unmute' : 'Mute'}
                      >
                        {bus.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={bus.gain}
                      onChange={(e) =>
                        setBuses((prev) =>
                          prev.map((b) => (b.id === bus.id ? { ...b, gain: Number(e.target.value) } : b))
                        )
                      }
                      className="w-full accent-cyan-400"
                    />
                    <div className="h-1.5 rounded-full bg-[#161e2e] overflow-hidden">
                      <div
                        className="h-full transition-all duration-150"
                        style={{
                          width: `${vu}%`,
                          background: vu > 78 ? '#f59e0b' : 'linear-gradient(90deg, #0ea5e9, #22d3ee)',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[#8b98b2]">
                      <span>{bus.muted ? 'MUTED' : `${Math.round(bus.gain * 100)}%`}</span>
                      <span className="text-[#5c6e89]">VU {vu}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-2.5">
            <h2 className="text-[12.5px] font-semibold text-[#d6deea]">Procedural Sound Events</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SOUND_EVENTS.map((ev) => {
                const isLast = lastPlayed === ev.id;
                return (
                  <div
                    key={ev.id}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg border transition-colors ${
                      isLast
                        ? 'bg-[#101e2b] border-cyan-500/45'
                        : 'bg-[#0d111a] border-[#1c2638]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[12.5px] font-medium text-[#eef2f8] truncate">{ev.label}</span>
                        <span className="text-[10px] font-mono text-[#64748b] uppercase">{ev.bus}</span>
                      </div>
                      <div className="text-[11px] text-[#7c8aa0] mt-0.5 truncate">{ev.desc}</div>
                    </div>
                    <button
                      onClick={() => playEvent(ev.id, ev.bus)}
                      className="flex items-center gap-1 px-2.5 h-7 text-[11px] font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/40 rounded shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      Play
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
