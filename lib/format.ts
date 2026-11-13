export const fmtInt = (n: number) => Math.round(n).toLocaleString('pt-BR');
export const fmtPct = (x: number, d = 1) => (x * 100).toFixed(d).replace('.', ',') + '%';
/** 3725000 ms → "01:02:05" */
export const fmtDur = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':'); };
export const fmtClock = (ms: number) => (ms ? new Date(ms).toLocaleTimeString('pt-BR') : '--:--:--');
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "10 a 12 de outubro de 2026" (ou "30 de setembro a 2 de outubro de 2026") — como as fichas técnicas escrevem o período de campo. */
export function fmtPeriod(a: number, b: number) {
  const x = new Date(a), y = new Date(b);
  return x.getMonth() === y.getMonth() ? `${x.getDate()} a ${y.getDate()} de ${MES[y.getMonth()]} de ${y.getFullYear()}` : `${x.getDate()} de ${MES[x.getMonth()]} a ${y.getDate()} de ${MES[y.getMonth()]} de ${y.getFullYear()}`;
}
export const fmtDay = (t: number) => new Date(t).toLocaleDateString('pt-BR');
export const fmtPctNum = (v: number, dec = 0) => v.toFixed(dec).replace('.', ',');
/** "agora", "há 5 min", "há 3 h", "há 2 d" */
export const fmtAgo = (t: number, now = Date.now()) => { const s = Math.max(0, Math.round((now - t) / 1000)); return s < 45 ? 'agora' : s < 3600 ? `há ${Math.round(s / 60)} min` : s < 86400 ? `há ${Math.round(s / 3600)} h` : `há ${Math.round(s / 86400)} d`; };
