import { ApurationEngine, makeSeed, phaseAt, runoffRaces, validateRaces, validateSchedule } from '../lib/engine/ApurationEngine';
import { sum } from '../lib/engine/math';
import { generateRaces } from '../lib/generate';
import { UFS } from '../lib/states';
import type { ElectionConfig, ElectionPlan, Races } from '../lib/types';

const T0 = 1_800_000_000_000, MIN = 60_000;
const schedule = { voteStart: T0, voteEnd: T0 + 60 * MIN, countStart: T0 + 60 * MIN, countEnd: T0 + (60 + Number(process.env.DUR ?? 120)) * MIN };
const presidente = [
  { id: 'a', name: 'A', number: '11', party: 'FPS', color: '#e5484d', ideology: -0.6 },
  { id: 'b', name: 'B', number: '22', party: 'FRP', color: '#4b7bec', ideology: 0.7 },
  { id: 'c', name: 'C', number: '33', party: 'PDM', color: '#f5c542', ideology: 0 },
];
const races = (seats: 1 | 2): Races => ({ presidente, ...generateRaces({ seed: 7, govPerState: 4, senPerState: seats === 2 ? 5 : 4 }), senSeats: seats });
const cfg = (r: Races, round: 1 | 2 = 1): ElectionConfig => ({ round, races: r, weights: { players: 0.2, fakes: 0.2 }, electorate: 156_000_000, turnout: 0.79, totalSections: 499_258, batchMs: 4000, schedule });
const mk = (salt: number, real: Record<string, number> = { a: 6, b: 3, c: 1, 'g-SP-0': 3, 'g-SP-1': 1, 's-SP-0': 4, 's-SP-1': 2 }, r = races(2)): ElectionPlan => ({ config: cfg(r), realVotes: real, seed: makeSeed('t', real, salt) });
let ok = true; const check = (n: string, c: boolean, d = '') => { console.log(c ? 'OK  ' : 'FAIL', n, d); ok &&= c; };

check('fases e agenda', phaseAt(schedule, T0 + 61 * MIN) === 'counting' && validateSchedule({ ...schedule, countStart: T0 }) !== null && validateSchedule(schedule) === null);
check('listas válidas', validateRaces(races(2)) === null && validateRaces({ ...races(2), presidente: [] }) === null);
check('lista inválida é recusada', validateRaces({ presidente: [], governador: { SP: [{ id: 'x', name: '', number: '1', party: 'X', color: '#fff' }] }, senador: {}, senSeats: 2 }) !== null);

const e = ApurationEngine.create(mk(1)), fin = e.at(schedule.countEnd + 1);
check('presidente: votos válidos somam o total do país', sum(fin.ranking.map((r) => r.votes)) === fin.totalVotes && fin.totalVotes > 100_000_000 && fin.totalVotes < 130_000_000, fin.totalVotes.toLocaleString('pt-BR'));
check('estados: governador e senado em todos', UFS.every((u) => fin.states[u].races.governador && fin.states[u].races.senador));
check('governador: válidos + brancos + nulos = comparecimento do estado', UFS.every((u) => { const g = fin.states[u].races.governador!; return sum(g.ranking.map((r) => r.votes)) + g.blank + g.nul === fin.states[u].turnout.turnout; }));
check('senado (2 vagas): ninguém passa de 1 voto por eleitor', UFS.every((u) => { const r = fin.states[u].races.senador!, voters = fin.states[u].turnout.turnout; return r.ranking.every((x) => x.votes <= voters); }));
check('senado: 54 cadeiras, todas decididas no fim', fin.senate!.seatsTotal === 54 && fin.senate!.decidedSeats === 54 && fin.senate!.slots.every((s) => s.candidateId));
check('senado: exatamente 2 eleitos por estado', UFS.every((u) => fin.states[u].races.senador!.ranking.filter((r) => r.tag === 'elected').length === 2));
check('governadores: eleitos + 2º turno = 27 no fim', fin.governors!.elected + fin.governors!.runoff === 27, `${fin.governors!.elected} eleitos, ${fin.governors!.runoff} em 2º turno`);
const blocs = fin.senate!.blocs; console.log('   senado por bloco:', JSON.stringify(blocs), ' governadores por bloco:', JSON.stringify(fin.governors!.blocs));
check('determinístico', JSON.stringify(e.at(T0 + 100 * MIN)) === JSON.stringify(ApurationEngine.create(mk(1)).at(T0 + 100 * MIN)));

let mono = true, earlyGov = 0, earlySen = 0, prevG: Record<string, number> = {};
for (let t = schedule.countStart; t <= schedule.countEnd; t += 4000) {
  const s = e.at(t);
  for (const uf of UFS) for (const o of ['governador', 'senador'] as const) for (const r of s.states[uf].races[o]!.ranking) { const k = r.id; if ((prevG[k] ?? 0) > r.votes) mono = false; prevG[k] = r.votes; }
  earlyGov = Math.max(earlyGov, UFS.filter((u) => s.states[u].races.governador!.early).length); earlySen = Math.max(earlySen, UFS.filter((u) => s.states[u].races.senador!.early).length);
}
check('votos de governador/senador nunca diminuem', mono);
check('decisão matemática antecipada acontece', earlyGov + earlySen > 0, `até ${earlyGov} governos e ${earlySen} senados decididos antes dos 100% do estado`);

const r1 = ApurationEngine.create(mk(3)), f1 = r1.at(schedule.countEnd + 1), rr = runoffRaces(f1, r1.config);
check('2º turno gerado só com quem está em runoff', Object.values(rr.governador).every((l) => l!.length === 2) && Object.keys(rr.governador).length === f1.governors!.runoff && Object.keys(rr.senador).length === 0, `${Object.keys(rr.governador).length} governos, presidente ${rr.presidente.length}`);
const e2 = ApurationEngine.create({ config: cfg(rr, 2), realVotes: {}, seed: 'X-1' }), f2 = e2.at(schedule.countEnd + 1);
check('2º turno resolve tudo (eleitos)', f2.governors!.elected === f2.governors!.total && f2.governors!.runoff === 0 && (!rr.presidente.length || f2.outcome?.kind === 'elected'));

const one = ApurationEngine.create(mk(2, {}, races(1))).at(schedule.countEnd + 1);
check('senado com 1 vaga: 27 cadeiras', one.senate!.seatsTotal === 27);
console.log('mesmo voto real, 4 sementes → governadores por bloco:', [1, 2, 3, 4].map((s) => JSON.stringify(ApurationEngine.create(mk(s)).at(schedule.countEnd + 1).governors!.blocs)).join(' | '));

// ───── realismo da apuração (urnas, cauda longa, pausas, brancos e nulos) ─────
const D = schedule.countEnd - schedule.countStart, at = (x: number) => e.at(schedule.countStart + x * D - 1);
check('499.258 urnas no país', fin.sections === 499_258 && fin.sectionsCounted === 499_258);
console.log('   % de urnas por ponto da janela:', [0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 0.9, 0.97, 0.999].map((x) => `${(x * 100).toFixed(1)}%→${at(x).apuradoPct}`).join('  '));
check('começa devagar (<3% nos primeiros 3% da janela)', at(0.03).apurado < 0.03);
check('não passa de 78% antes de 25% do tempo e de 97% antes de 55%', at(0.25).apurado < 0.78 && at(0.55).apurado < 0.97);
let hit100 = false, maxLate = 0, lastTick = 0;
for (let t = schedule.countStart; t < schedule.countEnd; t += 4000) { const sn = e.at(t); if (sn.apuradoPct >= 100) hit100 = true; if (sn.apuradoPct > maxLate) maxLate = sn.apuradoPct; lastTick = sn.sectionsCounted; }
check('nunca mostra 100% antes da última urna', !hit100 && maxLate <= 99.9, `máx ${maxLate}% com ${(499_258 - lastTick).toLocaleString('pt-BR')} urnas faltando no último lote`);
check('100% só quando todas chegaram', fin.apuradoPct === 100 && Object.values(fin.states).every((x) => x.apuradoPct === 100));
check('estados também respeitam o 99,9', UFS.every((u) => { for (const f of [0.5, 0.9, 0.99, 0.999]) { const st = at(f).states[u]; if (!st.done && st.apuradoPct > 99.9) return false; } return true; }));
// fluidez: fora das pausas, os votos SEMPRE sobem a cada lote (inclusive na reta final)
let flowOk = true, minInc = Infinity, flowBad = '';
let prevV = 0;
for (let t = schedule.countStart; t <= schedule.countEnd; t += 4000) {
  const sn = e.at(t), v = sum(sn.ranking.map((r) => r.votes)), x = (t - schedule.countStart) / D;
  if (x > 0.12 && !sn.stalled && sn.tick > 1) { const inc = v - prevV; if (inc <= 0 && sn.apuradoPct < 100) { flowOk = false; flowBad = `x=${x.toFixed(4)} inc=${inc}`; } if (x > 0.9) minInc = Math.min(minInc, inc); }
  prevV = v;
}
check('votos sobem a cada lote fora das pausas (sem travar na reta final)', flowOk, flowBad || `menor incremento na reta final: ${minInc.toLocaleString('pt-BR')} votos/lote`);
const mins = e.stalls.map(([a, b]) => ((b - a) * D) / 60000);
check('pausas longas (≥1 min) e proporcionais', mins.length >= 3 && mins.every((m) => m >= Math.min(0.9, (D / 60000) * 0.04)), `${mins.length} pausas: ${mins.map((m) => m.toFixed(1)).join(', ')} min`);
const bn = fin.totals.presidente!;
check('brancos e nulos nacionais perto de 1,8% e 2,9%', Math.abs(bn.blankPct - 0.0184) < 0.006 && Math.abs(bn.nulPct - 0.0293) < 0.009, `branco ${(bn.blankPct * 100).toFixed(2)}% (${bn.blank.toLocaleString('pt-BR')}), nulo ${(bn.nulPct * 100).toFixed(2)}% (${bn.nul.toLocaleString('pt-BR')})`);
check('brancos e nulos nunca diminuem', (() => { let pb = 0, pn = 0; for (let t = schedule.countStart; t <= schedule.countEnd; t += 60000) { const x = e.at(t).totals.presidente!; if (x.blank < pb || x.nul < pn) return false; pb = x.blank; pn = x.nul; } return true; })());

process.exit(ok ? 0 : 1);
