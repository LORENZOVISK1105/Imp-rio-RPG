import type { Block, Poll } from './polls';

/** Leituras de uma pesquisa para as telas (resumo, lista e dashboard). Tudo derivado do que já está salvo na pesquisa. */
export const estimulada = (p: Poll): Block | undefined => p.blocks.find((b) => b.key === 'estimulada');
export const pollDepth = (p: Poll): 'PROFUNDA' | 'RASA' => (p.n >= 1500 && p.blocks.length > 3 ? 'PROFUNDA' : 'RASA');
export const bnPct = (p: Poll) => { const b = estimulada(p); return b ? b.extras.filter((e) => /branco|nulo|nenhum/i.test(e.label)).reduce((a, e) => a + e.pct, 0) : 0; };
/** Empate técnico: quem está a até uma margem de erro do líder. */
export function techTie(p: Poll): string[] {
  const it = estimulada(p)?.items ?? []; if (it.length < 2) return [];
  const lead = it[0].pct, within = it.filter((i) => lead - i.pct <= p.margin);
  return within.length >= 2 ? within.map((i) => i.label) : [];
}
export const joinNames = (a: string[]) => (a.length <= 1 ? a.join('') : a.length === 2 ? `${a[0]} e ${a[1]}` : `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}`);
export const fmtMargin = (m: number) => `±${m.toFixed(1).replace('.', ',')}`;
export const nationalPresidentPolls = (polls: Poll[]) => polls.filter((p) => p.office === 'presidente' && !p.uf).sort((a, b) => b.createdAt - a.createdAt);
