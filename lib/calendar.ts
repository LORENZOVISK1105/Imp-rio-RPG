import type { Meta } from './store';
const DAY = 86_400_000;
export const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const fmtDM = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
/** Resumo do calendário para as telas herdadas do V18 (pesquisas): o "dia 1" é o primeiro dia da temporada. */
export interface Calendar { title: string; anchor: number; today: number }
export const buildCalendar = (m: Meta | null, now: number): Calendar | null => { if (!m) return null; const anchor = startOfDay(m.regStart ?? m.campStart ?? m.voteStart); return { title: m.title?.trim() || `Eleição ${new Date(m.voteStart).getFullYear()}`, anchor, today: 1 + Math.floor((startOfDay(now) - anchor) / DAY) }; };
export const dayNumber = (anchor: number, t: number) => 1 + Math.floor((startOfDay(t) - anchor) / DAY);
