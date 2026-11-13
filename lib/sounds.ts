/** Som da urna. Coloque o arquivo em public/fim.mp3; se ele não existir, cai num bipe sintetizado (WebAudio). */
let ctx: AudioContext | null = null;
const audio = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)());

export function tone(freq: number, start: number, dur: number, vol = 0.12) {
  const c = audio(), o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = freq; o.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(vol, c.currentTime + start); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02);
}
export const beep = () => { try { tone(1500, 0, 0.06, 0.05); } catch { /* áudio bloqueado */ } };
export function playFim() {
  new Audio('/fim.mp3').play().catch(() => { try { tone(880, 0, 0.18); tone(880, 0.22, 0.18); tone(660, 0.44, 0.9); } catch { /* sem áudio */ } });
}

/** Sons da cédula de papel (sintetizados, sem arquivo): impressora, caneta, scanner e o baque na urna. */
function noise(start: number, dur: number, vol = 0.05) {
  const c = audio(), n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; g.gain.value = vol; s.connect(g); g.connect(c.destination); s.start(c.currentTime + start);
}
export const printSound = () => { try { for (let i = 0; i < 9; i++) noise(i * 0.12, 0.1, 0.06); } catch { /* sem áudio */ } };
export const penSound = () => { try { noise(0, 0.14, 0.04); tone(300, 0, 0.05, 0.03); } catch { /* sem áudio */ } };
export const scanSound = () => { try { for (let i = 0; i < 6; i++) tone(700 + i * 90, i * 0.09, 0.07, 0.05); noise(0.1, 0.5, 0.03); } catch { /* sem áudio */ } };
export const dropSound = () => { try { tone(120, 0, 0.18, 0.12); noise(0, 0.12, 0.05); } catch { /* sem áudio */ } };
export const errorSound = () => { try { tone(220, 0, 0.18, 0.08); tone(180, 0.2, 0.25, 0.08); } catch { /* sem áudio */ } };

/** vinheta curta (3 notas) para a entrada do banner ao vivo */
export const chime = () => { try { tone(523, 0, 0.18, 0.07); tone(659, 0.16, 0.18, 0.07); tone(784, 0.32, 0.42, 0.08); noise(0.3, 0.3, 0.015); } catch { /* sem áudio */ } };

/** sons da economia: moedas, caixa registradora, sirene */
export const coinSound = () => { try { tone(1319, 0, 0.07, 0.06); tone(1760, 0.07, 0.18, 0.06); } catch { /* sem áudio */ } };
export const cashSound = () => { try { noise(0, 0.08, 0.05); tone(880, 0.05, 0.1, 0.05); tone(1175, 0.15, 0.1, 0.05); tone(1568, 0.25, 0.3, 0.06); } catch { /* sem áudio */ } };
export const sirenSound = () => { try { for (let i = 0; i < 4; i++) tone(i % 2 ? 640 : 880, i * 0.28, 0.26, 0.07); } catch { /* sem áudio */ } };
