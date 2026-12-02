import { norm, sum } from './math';

export const softmax = (s: number[]) => { const m = Math.max(...s); return norm(s.map((x) => Math.exp(x - m))); };
/**
 * REALISMO DO PLACAR. Nas eleições reais quase sempre há 2 candidatos fortes e os demais ficam bem atrás: do 3º colocado em
 * diante aplicamos uma penalidade crescente ("viabilidade"), o que concentra o voto nos dois primeiros sem zerar ninguém.
 * `sharp` controla o quanto a disputa é polarizada (quanto menor, mais equilibrada).
 */
export function sharesOf(scores: number[], sharp: number, penalty: number): number[] {
  // posição "suave": quantos candidatos estão à frente (continua, sem degrau quando dois trocam de lugar — uma notícia ruim não derruba 15 pontos de uma vez)
  const sig = (x: number) => 1 / (1 + Math.exp(-x / 0.35)), adj = scores.map((s, i) => { let r = 0; scores.forEach((o, j) => { if (j !== i) r += sig(o - s); }); return s - penalty * Math.max(0, r - 1); });
  return softmax(adj.map((x) => x * sharp));
}
/** Teto do líder, sorteado por disputa. Dados reais (TSE): governador eleito no 1º turno quase sempre entre 50% e 70% (recorde histórico ≈ 83%);
 *  presidente nunca passou de 54% no 1º turno nem de 61% no 2º; estado com mais de ~72% para um presidenciável é exceção (PI, SC, RR, AC). */
/** Parâmetros de calibração do placar (ajustados contra resultados reais do TSE; ver scripts/dist.ts). */
export const TUNE = { presBaseSd: 0.3, presId: 0.9, presSharp: 0.8, presSharp2: 0.55, presPen: 0.9, govId: 1.0, govSharp: 0.9, govSharp2: 0.55, govPen: 0.95, senSharp: 0.33, senPen: 0.3 };
/**
 * VOTO ÚTIL + REGRESSÃO À COMPETITIVIDADE. Nas eleições reais, quando um candidato abre vantagem grande, o eleitorado que não o quer se concentra no
 * adversário mais viável (voto útil) e o líder perde parte da vantagem; por isso “44% × 20%” quase nunca acontece: os dois primeiros ficam parelhos
 * ou com folga moderada, e quem vem do 3º em diante fica bem atrás. Só atua quando a distância entre os dois primeiros passa de ~6 pontos e preserva a ordem.
 * `force` 1 = presidente; menor em disputas estaduais, onde há vitórias folgadas reais.
 */
export function votoUtil(sh: number[], force = 1): number[] {
  if (sh.length < 2 || force <= 0) return sh;
  const idx = sh.map((v, i) => i).sort((a, b) => sh[b] - sh[a]), out = [...sh], [a, b] = [idx[0], idx[1]];
  const gap = out[a] - out[b], f = Math.max(0, Math.min(0.66, 0.6 * force * (gap / 0.12)));
  for (const i of idx.slice(2)) { const mv = out[i] * f; out[i] -= mv; out[b] += mv * 0.7; out[a] += mv * 0.3; }
  const gap2 = out[a] - out[b], cede = Math.min(gap2 * 0.5, 0.62 * force * Math.max(0, gap2 - 0.04));
  out[a] -= cede; out[b] += cede;
  return out;
}
export const leadCap = (rng: () => number, base: number, tail = 0.07) => base + (rng() < 0.04 ? tail : 0) + (rng() - 0.5) * 0.08;
/** Com 2 vagas cada eleitor vota em 2 nomes: ninguém pode passar de 50% dos votos totais. */
export function capShares(sh: number[], max: number): number[] {
  let s = sh;
  for (let it = 0; it < 12 && s.some((x) => x > max); it++) {
    const free = sum(s.filter((x) => x <= max)), excess = sum(s.map((x) => Math.max(0, x - max)));
    if (free <= 0) break;
    s = s.map((x) => (x > max ? max : x + (x / free) * excess));
  }
  return s;
}
/**
 * Mistura as TRÊS fontes de opinião de uma disputa:
 *  • jogadores reais (peso wP, padrão 20%) — votos reais dos players do RP;
 *  • contas fictícias (peso wF, padrão 20%) — cidadãos fakes que votaram na urna de verdade;
 *  • população simulada (o resto, padrão 60%) — a máquina.
 * Grupo que não teve nenhum voto nesta disputa não "rouba" peso: o peso dele passa para a simulação (como já era com os jogadores).
 */
export const tallyShares = (ids: string[], tally: Record<string, number> | undefined) => {
  const rc = ids.map((id) => tally?.[id] ?? 0), t = sum(rc);
  return t > 0 ? rc.map((v) => v / t) : null;
};
export const mix3 = (ids: string[], sim: number[], players: Record<string, number> | undefined, fakes: Record<string, number> | undefined, wP: number, wF: number) => {
  const p = tallyShares(ids, players), f = tallyShares(ids, fakes), a = p ? wP : 0, b = f ? wF : 0, rest = Math.max(0, 1 - a - b);
  return norm(sim.map((s, i) => a * (p ? p[i] : 0) + b * (f ? f[i] : 0) + rest * s));
};
