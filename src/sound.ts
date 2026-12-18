/**
 * Every sound in the game is made here from tones and noise, so there are no sound files and no licences.
 * Effects: sound('build'). Music: music('village', { season }). Volumes are kept in this browser.
 */
import type { SeasonId } from './rules/basics';

export type Cue =
  | 'tap' | 'open' | 'build' | 'level' | 'done' | 'collect' | 'call' | 'villager' | 'gear' | 'nope' | 'home'
  | 'step' | 'slide' | 'glide' | 'chest' | 'spikes' | 'bell' | 'pit' | 'seal' | 'wake' | 'stairs' | 'season'
  | 'hit' | 'block' | 'shot' | 'heal' | 'skill' | 'down' | 'rise' | 'horn' | 'win' | 'lose';
export type Track = 'none' | 'village' | 'maze' | 'chase' | 'fight';
export interface Mix { music: number; sounds: number; muted: boolean }

const KEY = 'seasons-sound';
let mix: Mix = { music: 0.55, sounds: 0.8, muted: false };
try { mix = { ...mix, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Mix>) }; } catch { /* defaults */ }

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, verb: ConvolverNode, echo: DelayNode;
let hissBuf: AudioBuffer;
const recent = new Map<Cue, number>();

export const mixOf = (): Mix => ({ ...mix });
export function setMix(m: Partial<Mix>): void {
  mix = { ...mix, ...m };
  try { localStorage.setItem(KEY, JSON.stringify(mix)); } catch { /* not kept */ }
  apply();
}
function apply(): void {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(mix.muted ? 0 : 1, t, 0.03);
  musicBus.gain.setTargetAtTime(mix.music * mix.music * 0.9, t, 0.05);
  sfxBus.gain.setTargetAtTime(mix.sounds * mix.sounds, t, 0.03);
}

/** Browsers only allow sound after a tap or a key, so the sound system starts on the first one. */
export function listen(): void {
  const start = (): void => {
    if (!ctx) build();
    if (ctx?.state === 'suspended') void ctx.resume();
  };
  for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, start, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) void ctx.suspend(); else void ctx.resume(); });
}

function build(): void {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  ctx = new Ctx({ latencyHint: 'interactive' });
  const c = ctx;
  master = c.createGain();
  const squash = c.createDynamicsCompressor();
  squash.threshold.value = -14; squash.ratio.value = 4; squash.attack.value = 0.004; squash.release.value = 0.2;
  master.connect(squash).connect(c.destination);
  musicBus = c.createGain(); sfxBus = c.createGain();
  musicBus.connect(master); sfxBus.connect(master);
  // A small room, made of decaying noise.
  verb = c.createConvolver();
  const len = Math.round(c.sampleRate * 2.2), room = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = room.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
  verb.buffer = room;
  const wet = c.createGain(); wet.gain.value = 0.32;
  verb.connect(wet).connect(master);
  echo = c.createDelay(1); echo.delayTime.value = 0.39;
  const back = c.createGain(), dull = c.createBiquadFilter();
  back.gain.value = 0.38; dull.type = 'lowpass'; dull.frequency.value = 2200;
  echo.connect(dull).connect(back).connect(echo);
  dull.connect(verb);
  hissBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const n = hissBuf.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  apply();
  window.setInterval(schedule, 80);
}

/* ---------- instruments ---------- */

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
interface Voice { wave?: OscillatorType; f: number; to?: number; at: number; len: number; vol: number; attack?: number; hold?: number; bus?: AudioNode; cut?: number; cutTo?: number; q?: number; detune?: number; send?: number; delay?: number }

function shape(g: GainNode, at: number, len: number, vol: number, attack: number, hold?: number): void {
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + attack);
  if (hold !== undefined) g.gain.setValueAtTime(Math.max(0.0002, vol), at + Math.max(attack, hold));
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
}
function sends(g: GainNode, send = 0, delay = 0): void {
  const c = ctx!;
  if (send) { const s = c.createGain(); s.gain.value = send; g.connect(s).connect(verb); }
  if (delay) { const s = c.createGain(); s.gain.value = delay; g.connect(s).connect(echo); }
}
function voice(o: Voice): void {
  const c = ctx!, osc = c.createOscillator(), g = c.createGain();
  osc.type = o.wave ?? 'sine';
  osc.frequency.setValueAtTime(o.f, o.at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.at + o.len * 0.9);
  if (o.detune) osc.detune.value = o.detune;
  shape(g, o.at, o.len, o.vol, o.attack ?? 0.004, o.hold);
  let tail: AudioNode = osc;
  if (o.cut) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = o.q ?? 0.8;
    f.frequency.setValueAtTime(o.cut, o.at);
    if (o.cutTo) f.frequency.exponentialRampToValueAtTime(o.cutTo, o.at + o.len);
    tail = tail.connect(f);
  }
  tail.connect(g).connect(o.bus ?? sfxBus);
  sends(g, o.send, o.delay);
  osc.start(o.at);
  osc.stop(o.at + o.len + 0.05);
}
interface Hiss { at: number; len: number; vol: number; kind?: BiquadFilterType; f: number; to?: number; q?: number; bus?: AudioNode; attack?: number; send?: number }
function hiss(o: Hiss): void {
  const c = ctx!, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = hissBuf;
  f.type = o.kind ?? 'bandpass'; f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f, o.at);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, o.at + o.len);
  shape(g, o.at, o.len, o.vol, o.attack ?? 0.002);
  src.connect(f).connect(g).connect(o.bus ?? sfxBus);
  sends(g, o.send);
  src.start(o.at, Math.random() * 1.6, o.len + 0.05);
}
/** Struck metal: partials that do not line up, each dying at its own pace. */
function bell(f: number, at: number, len: number, vol: number, bus?: AudioNode, send = 0.35, delay = 0): void {
  for (const [k, v, l] of [[1, 1, 1], [2.01, 0.55, 0.72], [2.76, 0.34, 0.5], [5.4, 0.18, 0.3], [8.93, 0.08, 0.18]] as const) voice({ f: f * k, at, len: len * l, vol: vol * v, attack: 0.002, bus, send, delay });
}
function pluck(midi: number, at: number, vol: number, bus: AudioNode, o: { len?: number; send?: number; delay?: number; bright?: number } = {}): void {
  const f = hz(midi), len = o.len ?? 0.9;
  voice({ wave: 'triangle', f, at, len, vol, attack: 0.003, cut: f * (o.bright ?? 6), cutTo: f * 1.5, bus, send: o.send ?? 0.25, delay: o.delay });
  voice({ f: f * 2, at, len: len * 0.4, vol: vol * 0.3, attack: 0.002, bus });
}
function pad(midis: number[], at: number, len: number, vol: number, bus: AudioNode, cut = 1400): void {
  for (const m of midis) for (const d of [-7, 7]) voice({ wave: 'sawtooth', f: hz(m), at, len, vol: vol / midis.length, attack: Math.min(0.9, len * 0.35), hold: len * 0.6, cut, q: 0.4, detune: d, bus, send: 0.5 });
}
function kick(at: number, vol: number, bus: AudioNode): void { voice({ f: 150, to: 42, at, len: 0.32, vol, attack: 0.002, bus }); }
function snare(at: number, vol: number, bus: AudioNode): void { hiss({ at, len: 0.16, vol, f: 2000, q: 0.6, bus, send: 0.2 }); voice({ wave: 'triangle', f: 190, to: 120, at, len: 0.1, vol: vol * 0.6, bus }); }
function hat(at: number, vol: number, bus: AudioNode): void { hiss({ at, len: 0.045, vol, kind: 'highpass', f: 7500, bus }); }

/* ---------- effects ---------- */

const CUES: Record<Cue, (t: number, p: number) => void> = {
  tap: (t, p) => voice({ f: 880 * p, to: 640 * p, at: t, len: 0.05, vol: 0.05 }),
  open: (t) => hiss({ at: t, len: 0.18, vol: 0.06, f: 900, to: 2600, q: 0.8, attack: 0.04 }),
  nope: (t) => { voice({ wave: 'square', f: 140, at: t, len: 0.12, vol: 0.05, cut: 700 }); voice({ wave: 'square', f: 118, at: t + 0.1, len: 0.16, vol: 0.05, cut: 600 }); },
  build: (t) => {
    for (let i = 0; i < 3; i++) { hiss({ at: t + i * 0.13, len: 0.08, vol: 0.22, f: 700 + i * 90, q: 3 }); voice({ f: 180 + i * 20, to: 90, at: t + i * 0.13, len: 0.09, vol: 0.2 }); }
    [72, 76, 79, 84].forEach((m, i) => pluck(m, t + 0.42 + i * 0.07, 0.13, sfxBus, { send: 0.4 }));
  },
  level: (t) => {
    [60, 64, 67].forEach((m, i) => voice({ wave: 'sawtooth', f: hz(m), at: t + i * 0.12, len: 0.3, vol: 0.09, cut: 1800, send: 0.3 }));
    for (const m of [60, 64, 67, 72]) voice({ wave: 'sawtooth', f: hz(m), at: t + 0.38, len: 1.1, vol: 0.06, attack: 0.02, hold: 0.6, cut: 2400, cutTo: 900, send: 0.45 });
    bell(hz(84), t + 0.38, 1.4, 0.06);
  },
  done: (t) => { bell(hz(81), t, 0.8, 0.05); bell(hz(88), t + 0.11, 1, 0.05); },
  collect: (t, p) => { for (let i = 0; i < 3; i++) voice({ wave: 'triangle', f: 1180 * p * (1 + i * 0.26), at: t + i * 0.06, len: 0.16, vol: 0.09, send: 0.2 }); },
  call: (t) => { voice({ f: 300, to: 1400, at: t, len: 1.1, vol: 0.05, attack: 0.5, send: 0.6 }); for (let i = 0; i < 7; i++) bell(hz(84 + [0, 4, 7, 11, 12, 16, 19][i]!), t + 0.12 * i, 0.9, 0.035, sfxBus, 0.5); },
  villager: (t) => { [67, 71, 74, 79].forEach((m, i) => pluck(m, t + i * 0.09, 0.14, sfxBus, { send: 0.4 })); for (const m of [67, 71, 74, 79]) voice({ wave: 'sawtooth', f: hz(m), at: t + 0.4, len: 1.4, vol: 0.045, attack: 0.03, hold: 0.8, cut: 2600, cutTo: 800, send: 0.5 }); bell(hz(91), t + 0.4, 1.6, 0.05); },
  gear: (t) => { pluck(76, t, 0.12, sfxBus); pluck(83, t + 0.1, 0.12, sfxBus); bell(hz(88), t + 0.2, 0.9, 0.04); },
  home: (t) => { [67, 72, 76].forEach((m, i) => pluck(m, t + i * 0.12, 0.12, sfxBus, { send: 0.4, len: 1.2 })); },
  step: (t, p) => hiss({ at: t, len: 0.07, vol: 0.12, kind: 'lowpass', f: 520 * p, q: 1.2 }),
  slide: (t) => hiss({ at: t, len: 0.55, vol: 0.09, f: 3200, to: 900, q: 1.5, attack: 0.05 }),
  glide: (t) => hiss({ at: t, len: 0.7, vol: 0.1, f: 500, to: 1800, q: 0.7, attack: 0.15, send: 0.3 }),
  chest: (t) => { voice({ wave: 'sawtooth', f: 90, to: 140, at: t, len: 0.3, vol: 0.06, cut: 500 }); for (let i = 0; i < 6; i++) voice({ wave: 'triangle', f: hz(84 + [0, 4, 7, 12, 16, 19][i]!), at: t + 0.28 + i * 0.05, len: 0.3, vol: 0.07, send: 0.35 }); },
  spikes: (t) => { hiss({ at: t, len: 0.12, vol: 0.3, f: 3000, q: 2 }); for (const f of [523, 1187, 1902, 2643]) voice({ wave: 'triangle', f, at: t, len: 0.35, vol: 0.05, attack: 0.001 }); voice({ f: 90, to: 50, at: t, len: 0.2, vol: 0.25 }); },
  bell: (t) => { bell(392, t, 3.2, 0.2, sfxBus, 0.5); bell(392, t + 0.9, 2.6, 0.13, sfxBus, 0.5); },
  pit: (t) => { hiss({ at: t, len: 1, vol: 0.14, f: 2400, to: 300, q: 1, attack: 0.05 }); voice({ f: 700, to: 90, at: t, len: 0.9, vol: 0.08, send: 0.4 }); voice({ f: 70, to: 40, at: t + 0.95, len: 0.35, vol: 0.3 }); },
  seal: (t) => { voice({ f: 41, at: t, len: 2.6, vol: 0.32, attack: 0.3 }); hiss({ at: t, len: 2.2, vol: 0.12, kind: 'lowpass', f: 180, attack: 0.4 }); for (const m of [45, 48, 51]) voice({ wave: 'sawtooth', f: hz(m), at: t + 0.5, len: 2.4, vol: 0.04, attack: 0.6, cut: 500, send: 0.6 }); },
  wake: (t) => { voice({ wave: 'sawtooth', f: 85, to: 62, at: t, len: 0.6, vol: 0.12, cut: 420, q: 6 }); voice({ wave: 'sawtooth', f: 88, to: 60, at: t + 0.04, len: 0.6, vol: 0.08, cut: 380 }); },
  stairs: (t) => [72, 74, 76, 79, 84].forEach((m, i) => pluck(m, t + i * 0.06, 0.08, sfxBus, { send: 0.4 })),
  season: (t) => { hiss({ at: t, len: 0.9, vol: 0.08, f: 1200, to: 4000, q: 0.5, attack: 0.3, send: 0.5 }); bell(hz(88), t + 0.2, 1.2, 0.035); bell(hz(95), t + 0.35, 1.2, 0.03); },
  hit: (t, p) => { hiss({ at: t, len: 0.07, vol: 0.1, f: 1300 * p, q: 0.9 }); voice({ f: 170 * p, to: 70, at: t, len: 0.1, vol: 0.13 }); },
  block: (t) => { voice({ wave: 'triangle', f: 1660, at: t, len: 0.18, vol: 0.06 }); voice({ wave: 'triangle', f: 2490, at: t, len: 0.12, vol: 0.04 }); },
  shot: (t, p) => voice({ f: 600 * p, to: 1500 * p, at: t, len: 0.12, vol: 0.05 }),
  heal: (t) => [72, 76, 79, 84].forEach((m, i) => voice({ f: hz(m), at: t + i * 0.07, len: 0.5, vol: 0.06, send: 0.5 })),
  skill: (t) => { hiss({ at: t, len: 0.35, vol: 0.13, f: 600, to: 3500, q: 0.9, attack: 0.03 }); voice({ wave: 'sawtooth', f: 220, to: 440, at: t, len: 0.35, vol: 0.06, cut: 1800, send: 0.3 }); },
  down: (t) => voice({ wave: 'triangle', f: 330, to: 110, at: t, len: 0.45, vol: 0.09 }),
  rise: (t) => voice({ wave: 'triangle', f: 160, to: 520, at: t, len: 0.5, vol: 0.08, send: 0.3 }),
  horn: (t) => { for (const [m, at, len] of [[55, 0, 0.45], [62, 0.5, 1.1]] as const) for (const d of [-6, 6]) voice({ wave: 'sawtooth', f: hz(m), at: t + at, len, vol: 0.07, attack: 0.06, hold: len * 0.7, cut: 900, detune: d, send: 0.5 }); },
  win: (t) => { [67, 72, 76, 79].forEach((m, i) => pluck(m, t + i * 0.1, 0.13, sfxBus, { send: 0.4 })); for (const m of [72, 76, 79, 84]) voice({ wave: 'sawtooth', f: hz(m), at: t + 0.45, len: 1.5, vol: 0.05, attack: 0.04, hold: 0.9, cut: 2600, cutTo: 900, send: 0.5 }); },
  lose: (t) => [64, 63, 62, 57].forEach((m, i) => voice({ wave: 'triangle', f: hz(m), at: t + i * 0.28, len: i === 3 ? 1.2 : 0.3, vol: 0.09, send: 0.4 })),
};

export function sound(cue: Cue, o: { pitch?: number; after?: number } = {}): void {
  if (!ctx || ctx.state !== 'running' || mix.muted || !mix.sounds) return;
  const now = performance.now(), gap = cue === 'hit' || cue === 'shot' ? 45 : cue === 'step' ? 60 : 25;
  if (now - (recent.get(cue) ?? -1e9) < gap && !o.after) return;
  recent.set(cue, now);
  CUES[cue](ctx.currentTime + 0.01 + (o.after ?? 0), o.pitch ?? 1);
}

/* ---------- music ---------- */

interface Song { bpm: number; play: (step: number, at: number, bus: GainNode, len: number) => void }
let playing: { track: Track; bus: GainNode; step: number; next: number; song: Song } | null = null;
let wanted: { track: Track; season: SeasonId; night: boolean } = { track: 'none', season: 'spring', night: false };

/** A tiny seeded dice, so each season's tune comes out the same every time. */
const dice = (seed: number): (() => number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];

function villageSong(season: SeasonId, night: boolean): Song {
  const root = { spring: 60, summer: 62, autumn: 57, winter: 64 }[season], minor = season === 'autumn' || season === 'winter', scale = minor ? MINOR : MAJOR;
  const note = (deg: number, oct = 0): number => root + 12 * (oct + Math.floor(deg / 7)) + scale[((deg % 7) + 7) % 7]!;
  const chords = minor ? [0, 5, 3, 4] : [0, 5, 3, 4];
  const roll = dice({ spring: 11, summer: 23, autumn: 37, winter: 41 }[season]), calm = (night ? 0.45 : 1) * (season === 'winter' ? 0.7 : 1);
  // Phrases A and B, played A A B A, so the tune has a shape you can hum.
  const phrase = (): (number | null)[] => {
    let at = 4;
    return Array.from({ length: 32 }, (_, i) => {
      const keep = (i % 2 ? 0.3 : 0.62) * calm * (i >= 28 ? 0.4 : 1);
      if (roll() > keep) return null;
      at = Math.max(0, Math.min(9, at + [-2, -1, -1, 0, 1, 1, 2][Math.floor(roll() * 7)]!));
      return [0, 1, 2, 4, 5, 7, 8, 9, 11, 12][at]!;
    });
  };
  const a = phrase(), b = phrase();
  return {
    bpm: night ? 72 : 88,
    play(step, at, bus, len) {
      const bar = Math.floor(step / 8) % 4, chord = chords[bar]!, inBar = step % 8, line = Math.floor(step / 32) % 4 === 2 ? b : a;
      if (inBar === 0) { pad([note(chord, 0), note(chord + 2, 0), note(chord + 4, 0)], at, len * 8.2, night ? 0.035 : 0.05, bus); voice({ wave: 'triangle', f: hz(note(chord, -2)), at, len: len * 3.5, vol: 0.13, cut: 500, bus }); }
      if (inBar === 4) voice({ wave: 'triangle', f: hz(note(chord + 4, -2)), at, len: len * 3.5, vol: 0.09, cut: 500, bus });
      const m = line[step % 32];
      if (m !== null && m !== undefined) pluck(note(m, 1) - (minor ? 0 : 0), at, 0.075, bus, { send: 0.35, delay: night ? 0.2 : 0.08 });
      if (season === 'winter' && inBar === 0 && bar % 2 === 0) bell(hz(note(chord + 4, 2)), at, 2.4, 0.018, bus, 0.6);
      if (night && step % 16 === 6) for (let i = 0; i < 3; i++) voice({ f: 4300 + roll() * 300, at: at + i * 0.06, len: 0.04, vol: 0.006, bus });
    },
  };
}
const mazeSong: Song = {
  bpm: 64,
  play(step, at, bus, len) {
    if (step % 16 === 0) pad([45, 52, 57], at, len * 16.5, 0.06, bus, 700);
    if (step % 8 === 4) voice({ f: 55, to: 45, at, len: 0.5, vol: 0.14, bus });
    if (Math.random() < 0.16) bell(1300 + Math.random() * 1500, at + Math.random() * len, 0.5, 0.012, bus, 0.4, 0.5);
    if (step % 32 === 20) pluck([57, 60, 64, 65][Math.floor(Math.random() * 4)]!, at, 0.05, bus, { delay: 0.5, send: 0.5, bright: 3 });
  },
};
const chaseSong: Song = {
  bpm: 132,
  play(step, at, bus, len) {
    const r = [45, 45, 57, 45, 48, 45, 56, 51][step % 8]!;
    voice({ wave: 'sawtooth', f: hz(r - 12), at, len: len * 0.9, vol: 0.09, cut: 520, q: 3, bus });
    if (step % 4 === 0) kick(at, 0.3, bus);
    if (step % 8 === 6) snare(at, 0.12, bus);
    if (step % 2) voice({ wave: 'square', f: hz([69, 72, 75, 78][(step >> 1) % 4]!), at, len: len * 0.6, vol: 0.02, cut: 2000, bus });
  },
};
const fightSong: Song = {
  bpm: 138,
  play(step, at, bus, len) {
    const r = [40, 40, 47, 40, 50, 40, 47, 45][step % 8]! + (Math.floor(step / 16) % 2 ? 3 : 0);
    voice({ wave: 'sawtooth', f: hz(r), at, len: len * 0.8, vol: 0.1, cut: 700, cutTo: 300, q: 2, bus });
    if (step % 4 === 0 || step % 16 === 14) kick(at, 0.34, bus);
    if (step % 4 === 2) snare(at, 0.13, bus);
    hat(at, step % 2 ? 0.035 : 0.06, bus);
    if (step % 16 === 0) for (const m of [64, 67, 71]) voice({ wave: 'sawtooth', f: hz(m + (Math.floor(step / 16) % 2 ? 3 : 0)), at, len: len * 1.6, vol: 0.03, cut: 2200, bus, send: 0.3 });
  },
};

/** Change the music. The old tune fades out as the new one fades in. */
export function music(track: Track, o: { season?: SeasonId; night?: boolean } = {}): void {
  const next = { track, season: o.season ?? wanted.season, night: o.night ?? false };
  if (next.track === wanted.track && next.season === wanted.season && next.night === wanted.night) return;
  wanted = next;
  swap();
}
function swap(): void {
  if (!ctx) return;
  const t = ctx.currentTime, old = playing;
  if (old) { old.bus.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => old.bus.disconnect(), 3000); }
  playing = null;
  if (wanted.track === 'none') return;
  const song = { village: villageSong(wanted.season, wanted.night), maze: mazeSong, chase: chaseSong, fight: fightSong }[wanted.track], bus = ctx.createGain();
  bus.gain.setValueAtTime(0.0001, t);
  bus.gain.setTargetAtTime(1, t + 0.2, 0.5);
  bus.connect(musicBus);
  playing = { track: wanted.track, bus, step: 0, next: t + 0.25, song };
}
function schedule(): void {
  if (!ctx || ctx.state !== 'running') return;
  if (!playing && wanted.track !== 'none') swap();
  const p = playing;
  if (!p || !mix.music || mix.muted) { if (p) p.next = Math.max(p.next, ctx.currentTime + 0.1); return; }
  const len = 60 / p.song.bpm / 2;
  if (p.next < ctx.currentTime) p.next = ctx.currentTime + 0.05;
  while (p.next < ctx.currentTime + 0.3) { p.song.play(p.step, p.next, p.bus, len); p.next += len; p.step++; }
}

/* ---------- rain ---------- */

let shower: GainNode | null = null;
/** Soft rain on the roofs, 0 for none and 1 for a downpour. */
export function rain(amount: number): void {
  if (!ctx || ctx.state !== 'running') return;
  if (!shower) {
    if (amount < 0.02) return;
    const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
    src.buffer = hissBuf; src.loop = true;
    low.type = 'lowpass'; low.frequency.value = 2400; high.type = 'highpass'; high.frequency.value = 500;
    shower = ctx.createGain(); shower.gain.value = 0;
    src.connect(high).connect(low).connect(shower).connect(sfxBus);
    src.start();
  }
  shower.gain.setTargetAtTime(amount * 0.11, ctx.currentTime, 0.6);
}
