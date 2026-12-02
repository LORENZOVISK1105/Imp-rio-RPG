import { capShares, sharesOf, softmax, TUNE, votoUtil } from './engine/shares';
import { clamp, norm, sum } from './engine/math';
import { gaussian, hashSeed, mulberry32 } from './engine/prng';
import { REGION, REGION_LEAN } from './regions';
import { STATES, UFS, type UF } from './states';
import type { Candidate, Office, Opinion, Races, Transfer } from './types';

export const EMPTY_OPINION: Opinion = { momentum: {} };
const gauss = (key: string) => gaussian(mulberry32(hashSeed(key)));

/**
 * O MODELO DE OPINIÃO COMPARTILHADO. Pesquisas, contas fictícias e o resultado final partem DA MESMA base pública — por isso as
 * pesquisas "acertam" o resultado com erro realista (a apuração só soma um pouco de ruído sorteado depois do fim da votação):
 *  • popularidade-base de cada candidato: determinística (mesmo candidato → mesmo valor);
 *  • onda de cada partido e tendência de cada estado: também determinísticas;
 *  • momento (momentum): vem do registro de fatos (escândalos, apoios, propostas…), por candidato e, se o fato for local, por estado.
 */
export const publicBase = (id: string, sd: number) => gauss(`base|${id}`) * sd;
export const publicWave = (party: string) => gauss(`wave|${party}`) * 0.25;
export const stateLean = (uf: UF) => clamp(REGION_LEAN[REGION[uf]] + gauss(`lean|${uf}`) * 0.15, -1, 1);
export const momentumOf = (op: Opinion | undefined, id: string, uf?: UF) => (op?.momentum[id] ?? 0) + (uf ? op?.byState?.[uf]?.[id] ?? 0 : 0);

/**
 * 2º TURNO — para onde vão os votos de quem ficou para trás. Cada eliminado distribui a sua % do 1º turno entre os finalistas:
 * pesa a proximidade ideológica (quem pensa parecido ganha mais), o apoio declarado (a quem ele pediu voto) e uma parcela que se
 * abstém/anula (maior se ele ficou neutro). O resultado é a "base" de cada finalista, sem normalizar.
 */
export function transferPrior(t: Transfer, key: string, finalists: Candidate[]): Record<string, number> | undefined {
  const r1 = t.r1[key]; if (!r1) return undefined;
  const prior: Record<string, number> = Object.fromEntries(finalists.map((f) => [f.id, r1[f.id] ?? 0]));
  for (const e of t.elim) {
    const se = r1[e.id] ?? 0; if (se <= 0) continue;
    const en = t.endorsements[e.id], w = finalists.map((f) => Math.exp(-1.6 * Math.abs((e.ideology ?? 0) - (f.ideology ?? 0))) * (en?.to === f.id ? 1 + 3 * en.strength : en?.to && en.to !== f.id ? 1 - 0.5 * en.strength : 1)), sw = sum(w) || 1;
    const keep = 1 - 0.12 - (en && en.to === null ? 0.08 : 0);
    finalists.forEach((f, i) => (prior[f.id] += (se * keep * w[i]) / sw));
  }
  return prior;
}
const fromPrior = (cands: Candidate[], pr: Record<string, number>, o: { opinion?: Opinion; uf?: UF }, cap: number, noise?: (i: number) => number) =>
  capShares(softmax(cands.map((c, i) => 0.85 * Math.log(Math.max(pr[c.id] ?? 0, 1e-3)) + momentumOf(o.opinion, c.id, o.uf) + (noise?.(i) ?? 0))), cap);
export { fromPrior };

/** Fatias esperadas (sem ruído) de uma disputa num estado — a "verdade" por trás das pesquisas e do voto das contas fictícias. */
export function expectedShares(cands: Candidate[], o: { office: Office; uf: UF; opinion?: Opinion; round: 1 | 2; seats?: number; lean?: number; transfer?: Transfer }): number[] {
  if (!cands.length) return [];
  if (o.transfer && o.round === 2 && o.office !== 'senador') { const pr = transferPrior(o.transfer, `${o.office}|${o.uf}`, cands); if (pr && sum(Object.values(pr)) > 0) return fromPrior(cands, pr, o, o.office === 'presidente' ? 0.74 : 0.76); }
  const lean = o.lean ?? stateLean(o.uf), seats = o.seats ?? 1, two = cands.length === 2 || o.round === 2;
  if (o.office === 'presidente') {
    const cap = two ? 0.74 : 0.69;
    return capShares(votoUtil(sharesOf(cands.map((c) => publicBase(c.id, TUNE.presBaseSd) + momentumOf(o.opinion, c.id, o.uf) - TUNE.presId * Math.abs((c.ideology ?? 0) - lean)), two ? TUNE.presSharp2 : TUNE.presSharp, TUNE.presPen), 1), cap);
  }
  const gov = o.office === 'governador', sharp = gov ? (cands.length === 2 ? TUNE.govSharp2 : TUNE.govSharp) : TUNE.senSharp, cap = seats > 1 ? 0.33 : cands.length === 2 ? 0.74 : 0.7;
  return capShares(votoUtil(sharesOf(cands.map((c) => publicWave(c.party) + publicBase(c.id, 0.5) + momentumOf(o.opinion, c.id, o.uf) - TUNE.govId * Math.abs((c.ideology ?? 0) - lean)), sharp, gov ? TUNE.govPen : TUNE.senPen), seats > 1 ? 0 : gov ? 0.55 : 0.5), cap);
}

/** Presidente no Brasil inteiro: média das fatias de cada estado ponderada pelo eleitorado. */
export function nationalExpected(cands: Candidate[], opinion: Opinion | undefined, round: 1 | 2, transfer?: Transfer): number[] {
  const wsum = sum(UFS.map((u) => STATES[u].electorate)), acc = cands.map(() => 0);
  UFS.forEach((uf) => expectedShares(cands, { office: 'presidente', uf, opinion, round, transfer }).forEach((s, i) => (acc[i] += (s * STATES[uf].electorate) / wsum)));
  return norm(acc);
}
export const racesFor = (r: Races, office: Office, uf?: UF): Candidate[] => (office === 'presidente' ? r.presidente : uf ? r[office][uf] ?? [] : []);
