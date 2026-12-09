import type { Agenda, BlockId, Extra } from './cronograma';

/** Os MARCOS do evento (cada início e fim de fase) em ordem de data — a base das contagens regressivas do Resumo e da Governança. */
export interface Marco { id: string; label: string; at: number; grupo: BlockId; icone: string }
export function marcosDe(a: Partial<Agenda> | null | undefined, extras: Extra[] = [], countEnd?: number): Marco[] {
  if (!a) return [];
  const m: (Marco | null)[] = [
    a.regStart ? { id: 'regStart', label: 'Registro abre', at: a.regStart, grupo: 'registro', icone: '📝' } : null, a.regEnd ? { id: 'regEnd', label: 'Registro fecha', at: a.regEnd, grupo: 'registro', icone: '🔒' } : null,
    a.campStart ? { id: 'campStart', label: 'Campanha começa', at: a.campStart, grupo: 'campanha', icone: '📣' } : null, a.campEnd ? { id: 'campEnd', label: 'Campanha termina', at: a.campEnd, grupo: 'campanha', icone: '🏁' } : null,
    a.voteStart ? { id: 'voteStart', label: 'Urna abre', at: a.voteStart, grupo: 'votacao', icone: '🗳️' } : null, a.voteEnd ? { id: 'voteEnd', label: 'Urna fecha', at: a.voteEnd, grupo: 'votacao', icone: '🔔' } : null,
    a.countStart ? { id: 'countStart', label: 'Apuração começa', at: a.countStart, grupo: 'apuracao', icone: '📊' } : null, countEnd ? { id: 'countEnd', label: 'Apuração termina', at: countEnd, grupo: 'apuracao', icone: '✅' } : null,
    a.posse ? { id: 'posse', label: 'Posse', at: a.posse, grupo: 'posse', icone: '🏛️' } : null, a.govEnd ? { id: 'govEnd', label: 'Fim da governança', at: a.govEnd, grupo: 'governanca', icone: '🔄' } : null,
    ...extras.map((e): Marco => ({ id: `x-${e.id}`, label: e.title, at: e.at, grupo: 'extra', icone: '⭐' })),
  ];
  return m.filter((x): x is Marco => !!x && Number.isFinite(x.at)).sort((x, y) => x.at - y.at);
}
export const partes = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 }; };
export const dois = (n: number) => String(n).padStart(2, '0');
/** onde estamos entre o último marco e o próximo (0–1) */
export function entreMarcos(marcos: Marco[], now: number): { prev?: Marco; next?: Marco; pct: number } {
  const next = marcos.find((m) => m.at > now), prev = [...marcos].reverse().find((m) => m.at <= now);
  return { prev, next, pct: next && prev ? Math.min(1, Math.max(0, (now - prev.at) / (next.at - prev.at))) : next ? 0 : 1 };
}
export const statusMarco = (m: Marco, marcos: Marco[], now: number): 'feito' | 'proximo' | 'depois' => (m.at <= now ? 'feito' : marcos.find((x) => x.at > now) === m ? 'proximo' : 'depois');
