'use client';
/** Sons do Gabinete sintetizados na hora (WebAudio): nada para baixar. Respeita o botão de mudo e o “reduzir movimento” do sistema. */
export type Som = 'caneta' | 'carimbo' | 'papel' | 'sino' | 'martelo' | 'fanfarra' | 'clique' | 'erro';
const KEY = 'rpg:mudo';
let ctx: AudioContext | null = null;
export const mudo = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const setMudo = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* sem storage */ } };
const ac = () => { if (typeof window === 'undefined') return null; try { const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!A) return null; ctx ??= new A(); if (ctx.state === 'suspended') void ctx.resume(); return ctx; } catch { return null; } };
const noise = (c: AudioContext, dur: number) => { const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; };
const tone = (c: AudioContext, f: number, t0: number, dur: number, type: OscillatorType, vol: number, f2?: number) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05); };
const filt = (c: AudioContext, n: AudioNode, type: BiquadFilterType, f: number, q: number, vol: number, t0: number, dur: number) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); n.connect(b).connect(g).connect(c.destination); };
export function tocar(som: Som) {
  if (mudo()) return; const c = ac(); if (!c) return; const t = c.currentTime;
  try {
    if (som === 'caneta') { const n = noise(c, 1.1); filt(c, n, 'bandpass', 3200, 1.4, 0.07, t, 1.1); n.start(t); }
    else if (som === 'carimbo') { tone(c, 150, t, 0.22, 'sine', 0.5, 45); const n = noise(c, 0.12); filt(c, n, 'lowpass', 900, 0.7, 0.35, t, 0.12); n.start(t); }
    else if (som === 'papel') { const n = noise(c, 0.35); filt(c, n, 'highpass', 1800, 0.5, 0.09, t, 0.35); n.start(t); }
    else if (som === 'sino') { [880, 1320, 1760].forEach((f, i) => tone(c, f, t + i * 0.01, 1.1, 'sine', 0.13 / (i + 1))); }
    else if (som === 'martelo') { for (let i = 0; i < 3; i++) { tone(c, 220, t + i * 0.24, 0.12, 'triangle', 0.5, 70); const n = noise(c, 0.06); filt(c, n, 'lowpass', 1400, 0.7, 0.3, t + i * 0.24, 0.06); n.start(t + i * 0.24); } }
    else if (som === 'fanfarra') { [523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.14, 0.5, 'square', 0.07)); tone(c, 1047, t + 0.6, 0.9, 'square', 0.08); tone(c, 784, t + 0.6, 0.9, 'square', 0.05); }
    else if (som === 'erro') { tone(c, 200, t, 0.3, 'sawtooth', 0.09, 110); }
    else tone(c, 640, t, 0.07, 'triangle', 0.08);
  } catch { /* sem áudio */ }
}
export const reduzMovimento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
