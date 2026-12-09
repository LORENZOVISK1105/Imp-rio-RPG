/**
 * CALIBRAÇÃO DO ELEITOR SIMULADO contra eleições reais (TSE).
 * Dados de referência (2º turno presidencial, % dos votos válidos do vencedor): 2002 61,27 · 2006 60,83 · 2010 56,05 · 2014 51,64 · 2018 55,13 · 2022 50,90 (margens: 22,5 · 21,7 · 12,1 · 3,3 · 10,3 · 1,8).
 * 1º turno: líder entre 41,6% (2014) e 48,4% (2022); 2º colocado entre 29% e 43%. O líder do 1º turno sempre venceu o 2º turno.
 * Regra do teste: campanhas PAREDES ⇒ eleição parelha; campanha melhor ⇒ vence, porém dentro da faixa real (≤ ~66%); ideologia sozinha NUNCA dá 70 × 30.
 */
import { ApurationEngine, makeSeed } from '../lib/engine/ApurationEngine';
import { UFS } from '../lib/states';
import type { Candidate, Metrica, Opinion, Races } from '../lib/types';
const T0 = 1_800_000_000_000, M = 60000, schedule = { voteStart: T0, voteEnd: T0 + 60 * M, countStart: T0 + 60 * M, countEnd: T0 + 180 * M };
const cand = (id: string, ideology: number, party = id.toUpperCase()): Candidate => ({ id, name: id, number: '10', party, color: '#888', ideology });
const mt = (know: number, approval: number, rejection: number): Metrica => ({ know, approval, rejection });
function run(cs: Candidate[], metrics: Record<string, Metrica>, seeds = 30, round: 1 | 2 = cs.length === 2 ? 2 : 1) {
  const share: number[] = [], states: number[] = [], stMax: number[] = [], stMin: number[] = []; const op: Opinion = { momentum: {}, metrics };
  for (let s = 1; s <= seeds; s++) {
    const races: Races = { presidente: cs, governador: {}, senador: {}, senSeats: 2 };
    const e = ApurationEngine.create({ config: { round, races, weights: { players: 0.2, fakes: 0 }, electorate: 156e6, turnout: 0.79, totalSections: 499258, batchMs: 4000, schedule }, realVotes: {}, opinion: op, seed: makeSeed('x', {}, s) });
    const f = e.at(schedule.countEnd + 1); share.push(f.ranking.find((r) => r.id === cs[0].id)!.share);
    let won = 0; for (const uf of UFS) { const r = f.states[uf].races.presidente!.ranking; const mine = r.find((x) => x.id === cs[0].id)!.share; if (r[0].id === cs[0].id) won++; stMax.push(mine); stMin.push(mine); }
    states.push(won);
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
  return { mean: avg(share), p10: q(share, 0.1), p90: q(share, 0.9), won: avg(states), wonMin: Math.min(...states), wonMax: Math.max(...states), stateLo: Math.min(...stMin), stateHi: Math.max(...stMax) };
}
let ok = true; const t = (m: string, v: boolean, extra = '') => { console.log(v ? 'OK  ' : 'FALHA', m, extra); if (!v) ok = false; };
const pc = (x: number) => (x * 100).toFixed(1) + '%';
const L = cand('esq', -0.8), R = cand('dir', 0.3), X = cand('dir_extremo', 0.8), C = cand('centro', 0.0);

// 1) sem campanha nenhuma: o placar vem só da posição — dois extremos opostos ⇒ parelho
let r = run([L, X], {}); t('sem campanha, extremos opostos: ~50 × 50', Math.abs(r.mean - 0.5) < 0.04, `esq ${pc(r.mean)} · estados ${r.won.toFixed(1)}`);
// 2) esquerda forte × direita MODERADA, sem campanha: a posição pesa pouco (nada de 70 × 30)
r = run([L, R], {}); t('sem campanha, esquerda × centro-direita: posição vale poucos pontos (≤ 8)', Math.abs(r.mean - 0.5) < 0.08 && r.p10 > 0.38, `esq ${pc(r.mean)} (p10 ${pc(r.p10)} · p90 ${pc(r.p90)}) · estados ${r.won.toFixed(1)}`);
// 3) campanhas parelhas e decentes
const dec = mt(60, 68, 20); r = run([L, R], { esq: dec, dir: dec }); t('campanhas decentes e iguais: disputa parelha (40–56%)', r.mean > 0.40 && r.mean < 0.56, `esq ${pc(r.mean)} · estados ${r.won.toFixed(1)} [${r.wonMin}–${r.wonMax}]`);
// 4) o caso do print: campanha decente de um lado, campanha fraca do outro ⇒ o de campanha melhor VENCE
r = run([L, R], { esq: mt(55, 68, 22), dir: mt(30, 52, 30) }); t('campanha decente × campanha fraca: quem fez campanha vence', r.mean > 0.5 && r.mean < 0.68, `esq ${pc(r.mean)} · estados ${r.won.toFixed(1)}`);
// 5) campanha pior perde, mas NUNCA 70 × 30 só por isso
r = run([L, R], { esq: mt(35, 55, 28), dir: mt(60, 70, 20) }); t('campanha pior perde, porém dentro da faixa real (35–50%)', r.mean < 0.5 && r.mean > 0.34, `esq ${pc(r.mean)} · estados ${r.won.toFixed(1)}`);
// 6) campanha excelente × ausente: vitória larga, mas ≤ recorde real (~66%)
r = run([L, R], { esq: mt(85, 85, 14), dir: mt(5, 45, 35) }); t('campanha excelente × zero: vitória larga porém ≤ 72%', r.mean > 0.6 && r.mean < 0.72, `esq ${pc(r.mean)} · estados ${r.won.toFixed(1)}`);
// 7) quem perde por uns 6 pontos ainda leva vários estados (nada de 2 estados)
r = run([L, R], { esq: mt(50, 62, 24), dir: mt(55, 66, 22) }); t('perdendo por poucos pontos (≈45%): ganha vários estados (≥ 6), como Haddad em 2018 (≈45% e ~8 estados)', r.mean > 0.4 && r.won >= 6, `esq ${pc(r.mean)} · estados ${r.won.toFixed(1)} [${r.wonMin}–${r.wonMax}]`);
// 8) estados: nenhum acima do teto real
t('nenhum estado passa de ~76% para um presidenciável', r.stateHi <= 0.78 && r.stateLo >= 0.18, `faixa dos estados ${pc(r.stateLo)}–${pc(r.stateHi)}`);
// 9) 3 candidatos: voto útil
r = run([L, R, C], { esq: dec, dir: dec, centro: mt(40, 60, 22) }, 30, 1); t('3 candidatos: líder entre 30 e 52% no 1º turno', r.mean > 0.28 && r.mean < 0.52, `esq ${pc(r.mean)}`);
console.log(ok ? '\nOK' : '\nFALHOU'); process.exit(ok ? 0 : 1);
