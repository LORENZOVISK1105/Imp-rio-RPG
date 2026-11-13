import type { Candidate, Office } from '@/lib/types';

export interface Race { key: string; office: Office | 'deputado'; title: string; seats: number; cands: Candidate[] }
export interface Stroke { id: number; pts: [number, number][]; cand: string | null; len: number }
export type Strokes = Record<string, Stroke[]>;
/** quanto de tinta (px de traço) um candidato precisa ter para a marca valer — um X de caneta tem ~60 px */
export const INK_MIN = 40;
export const inkOf = (strokes: Stroke[] | undefined): Record<string, number> => { const m: Record<string, number> = {}; (strokes ?? []).forEach((s) => { if (s.cand) m[s.cand] = (m[s.cand] ?? 0) + s.len; }); return m; };
/** candidatos marcados, na ordem em que o eleitor os marcou */
export const markedOf = (r: Race, strokes: Stroke[] | undefined): string[] => {
  const ink = inkOf(strokes), order: string[] = []; (strokes ?? []).forEach((s) => { if (s.cand && ink[s.cand] >= INK_MIN && !order.includes(s.cand)) order.push(s.cand); });
  return order.filter((id) => r.cands.some((c) => c.id === id));
};
export const pathOf = (pts: [number, number][]) => { if (pts.length < 2) return ''; let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`; for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += ` Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`; } const l = pts[pts.length - 1]; return d + ` L${l[0].toFixed(1)} ${l[1].toFixed(1)}`; };
export const lenOf = (pts: [number, number][]) => pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
