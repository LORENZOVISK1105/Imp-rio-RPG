import { ApurationEngine, makeSeed, runoffRaces, validateRaces } from '../lib/engine/ApurationEngine';
import { sum } from '../lib/engine/math';
import { generatePresidents, generateRaces } from '../lib/generate';
import { UFS } from '../lib/states';
import type { ElectionConfig, Races, Snapshot } from '../lib/types';

const T0 = 1_800_000_000_000, MIN = 60_000;
let ok = true; const check = (n: string, c: boolean, d = '') => { console.log(c ? 'OK  ' : 'FAIL', n, d); ok &&= c; };
const sch = (d: number) => ({ voteStart: T0, voteEnd: T0 + 60 * MIN, countStart: T0 + 60 * MIN, countEnd: T0 + (60 + d) * MIN });
const cfg = (races: Races, d = 30, round: 1 | 2 = 1): ElectionConfig => ({ round, races, weights: { players: 0.2, fakes: 0.2 }, electorate: 156_000_000, turnout: 0.79, totalSections: 499_258, batchMs: 4000, schedule: sch(d) });
const bad = (v: unknown, path = ''): string | null => { // procura NaN/Infinity em qualquer lugar do snapshot
  if (typeof v === 'number') return Number.isFinite(v) ? null : path;
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { const r = bad(x, `${path}.${k}`); if (r) return r; }
  return null;
};
const mk = (races: Races, d = 30, round: 1 | 2 = 1, real: Record<string, number> = {}, salt = 1) => ApurationEngine.create({ config: cfg(races, d, round), realVotes: real, seed: makeSeed('e', real, salt) });
const gs = (seed: number, seats: 1 | 2 = 2) => ({ ...generateRaces({ seed, govPerState: 4, senPerState: seats === 2 ? 5 : 4 }), senSeats: seats });

// 1) só governadores (sem presidente), só senado (1 vaga), só presidente, parcial (só alguns estados)
const onlyGov: Races = { presidente: [], governador: gs(1).governador, senador: {}, senSeats: 2 };
const onlySen: Races = { presidente: [], governador: {}, senador: gs(2, 1).senador, senSeats: 1 };
const onlyPres: Races = { presidente: generatePresidents(3, 3), governador: {}, senador: {}, senSeats: 2 };
const partial: Races = { presidente: generatePresidents(4, 2), governador: { SP: gs(4).governador.SP, RJ: gs(4).governador.RJ }, senador: { MG: gs(4).senador.MG }, senSeats: 2 };
for (const [name, r] of [['só governadores', onlyGov], ['só senado (1 vaga)', onlySen], ['só presidente', onlyPres], ['disputas parciais', partial]] as const) {
  const e = mk(r), snaps: Snapshot[] = [0, 0.01, 0.3, 0.6, 0.97, 0.9999, 1.01].map((x) => e.at(T0 + 60 * MIN + x * 30 * MIN));
  const fin = snaps[snaps.length - 1];
  check(`${name}: sem NaN/Infinity em nenhum instante`, snaps.every((s) => !bad(s)), snaps.map((s) => bad(s)).find(Boolean) ?? '');
  check(`${name}: 100% só no fim`, snaps.slice(0, -1).every((s) => s.apuradoPct <= 99.9) && fin.apuradoPct === 100);
  check(`${name}: lista válida`, validateRaces(r) === null);
}
check('só governadores: sem ranking de presidente e sem desfecho', mk(onlyGov).at(T0 + 200 * MIN).ranking.length === 0 && mk(onlyGov).at(T0 + 200 * MIN).outcome === null);

// 2) fluxo completo 1º → 2º turno com várias sementes
let withRunoff = 0, noRunoffPres = 0;
for (let s = 1; s <= 25; s++) {
  const r1 = mk({ presidente: generatePresidents(s, 3), ...gs(s) }, 30, 1, {}, s), f1 = r1.at(T0 + 200 * MIN), rr = runoffRaces(f1, r1.config);
  const n = (rr.presidente.length ? 1 : 0) + Object.keys(rr.governador).length;
  if (n) withRunoff++; if (!rr.presidente.length) noRunoffPres++;
  if (n === 0) continue;
  const e2 = mk(rr, 30, 2, {}, s + 100), f2 = e2.at(T0 + 200 * MIN);
  const govOk = !f2.governors || (f2.governors.elected === f2.governors.total && f2.governors.runoff === 0), presOk = !rr.presidente.length || (f2.outcome?.kind === 'elected' && f2.outcome.ids.length === 1);
  if (!govOk || !presOk || bad(f2) || validateRaces(rr)) { check(`2º turno (semente ${s}) consistente`, false, `gov ${govOk} pres ${presOk} ${bad(f2) ?? ''} ${validateRaces(rr) ?? ''}`); }
}
check('2º turno: todas as 25 simulações consistentes', ok, `${withRunoff}/25 com 2º turno; presidente decidido já no 1º turno em ${noRunoffPres}/25`);

// 3) fumaça: várias durações, sementes e horários — sem exceção e com somas exatas no fim
let smoke = true;
for (const d of [2, 10, 120, 600]) for (let s = 1; s <= 4; s++) {
  const real = { 'p-0': s, 'p-1': 2, [`g-SP-0`]: 3, '~b:presidente': 1, '~n:presidente': 2, [`~n:governador-SP`]: 1 };
  const e = mk({ presidente: generatePresidents(s, 3), ...gs(s) }, d, 1, real, s);
  for (let k = 0; k <= 40; k++) { const sn = e.at(T0 + 60 * MIN + (k / 40) * d * MIN); if (bad(sn) || sn.apuradoPct > 100 || sn.apuradoPct < 0) smoke = false; }
  const fin = e.at(T0 + (61 + d) * MIN);
  if (sum(fin.ranking.map((r) => r.votes)) !== fin.totalVotes || !UFS.every((u) => { const g = fin.states[u].races.governador!; return sum(g.ranking.map((r) => r.votes)) + g.blank + g.nul === fin.states[u].turnout.turnout; })) smoke = false;
}
check('fumaça: 4 durações (2 min a 10 h) × 4 sementes, sem NaN e com somas exatas', smoke);

// 4) votos reais em branco/nulo entram (20%) e não quebram nada
const e = mk({ presidente: generatePresidents(9, 3), ...gs(9) }, 30, 1, { '~b:presidente': 50, '~n:presidente': 50, 'p-0': 10 });
const t = e.at(T0 + 200 * MIN).totals.presidente!;
check('brancos/nulos reais influenciam, mas com limite (≤ 12% do peso)', t.blankPct < 0.06 && t.nulPct < 0.08, `branco ${(t.blankPct * 100).toFixed(2)}% nulo ${(t.nulPct * 100).toFixed(2)}%`);
process.exit(ok ? 0 : 1);
