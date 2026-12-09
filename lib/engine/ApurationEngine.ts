import { STATES, UFS, type UF } from '../states';
import { REGION, REGIONS, type Region } from '../regions';
import { fromPrior, momentumOf, stateLean, transferPrior } from '../opinion';
import { voterShares } from './eleitor';
import { blocOf, partyColor } from '../parties';
import type { Bloc, Candidate, Turnout, ElectionConfig, ElectionPlan, GovSummary, Office, Outcome, PartyCount, Phase, RaceState, RankRow, Races, Schedule, SeatSlot, SenSummary, Snapshot, StateSnap, Tag } from '../types';
import { clamp, largestRemainder, norm, rec, sum } from './math';
import { capShares, leadCap, mix3 } from './shares';
import { gaussian, hashSeed, mulberry32, seedTag } from './prng';

/* ════════════════════════════ 1. TEMPO ════════════════════════════
 * Nada aqui usa botão: o relógio decide a fase. `now` já deve vir corrigido pelo relógio do SERVIDOR (ver store.ts). */
export function phaseAt(s: Schedule, now: number): Phase {
  if (now < s.voteStart) return 'scheduled';
  if (now < s.voteEnd) return 'voting';
  if (now < s.countStart) return 'between';
  if (now < s.countEnd) return 'counting';
  return 'finished';
}
export function validateSchedule(s: Schedule): string | null {
  if (![s.voteStart, s.voteEnd, s.countStart, s.countEnd].every(Number.isFinite)) return 'Preencha as quatro datas.';
  if (s.voteEnd <= s.voteStart) return 'O fim da votação precisa ser depois do início.';
  if (s.countStart < s.voteEnd) return 'A apuração só pode começar depois do fim da votação.';
  if (s.countEnd <= s.countStart) return 'O fim da apuração precisa ser depois do início.';
  return null;
}

export const allCandidates = (r: Races): Candidate[] => [...r.presidente, ...Object.values(r.governador).flat(), ...Object.values(r.senador).flat()].filter(Boolean) as Candidate[];

/** Confere as listas antes de salvar: nomes, números únicos por disputa e candidatos suficientes. */
export function validateRaces(r: Races): string | null {
  const check = (label: string, cs: Candidate[], min: number) => {
    if (cs.length < min) return `${label}: precisa de pelo menos ${min} candidatos.`;
    if (cs.some((c) => !c.name.trim() || !c.number.trim())) return `${label}: todo candidato precisa de nome e número.`;
    if (new Set(cs.map((c) => c.number)).size !== cs.length) return `${label}: há números repetidos.`;
    return null;
  };
  const any = r.presidente.length || UFS.some((u) => r.governador[u]?.length || r.senador[u]?.length);
  if (!any) return 'Cadastre candidatos para pelo menos um cargo.';
  if (r.presidente.length) { const e = check('Presidente', r.presidente, 2); if (e) return e; }
  for (const uf of UFS) {
    if (r.governador[uf]?.length) { const e = check(`Governador ${uf}`, r.governador[uf]!, 2); if (e) return e; }
    if (r.senador[uf]?.length) { const e = check(`Senador ${uf}`, r.senador[uf]!, r.senSeats + 1); if (e) return e; }
  }
  return null;
}

/* ═══════════════ 2. COMO A APURAÇÃO NOS EUA ANDA ═══════════════
 * Voto IMPRESSO: cada cédula de papel passa por um scanner óptico (ou é conferida à mão) e cada precinct (seção) fecha a sua ata antes de reportar.
 * Por isso a contagem é bem mais lenta que a de uma urna eletrônica:
 *  • os primeiros boletins demoram (cédulas antecipadas e por correio entram primeiro, depois o voto do dia);
 *  • ~30% dos precincts na primeira terça parte do tempo, ~70% na metade, ~98% perto do fim — e a cauda é LONGA: recontagens, cédulas provisórias,
 *    scanner travado, cédula ilegível conferida à mão. 100% só quando o ÚLTIMO precinct entrega a ata.
 * A curva está em tempo NORMALIZADO (x = 0 abre a contagem, x = 1 é o último precinct), então vale para qualquer duração. A DURAÇÃO não é digitada
 * por ninguém: sai da própria apuração (ver countDurationMs). KNOTS = fração de precincts que ainda FALTAM; entre os pontos a queda é exponencial. */
const KNOTS: [number, number][] = [[0, 1], [0.02, 0.999], [0.05, 0.985], [0.1, 0.93], [0.15, 0.85], [0.2, 0.76], [0.3, 0.58], [0.4, 0.42], [0.5, 0.29], [0.6, 0.19], [0.7, 0.115], [0.8, 0.06], [0.9, 0.022], [0.95, 0.008]];
/** Duração da contagem (horas): mínimo e máximo. O valor exato é sorteado pela semente da apuração (ninguém — nem o admin — escolhe a hora do fim). */
export const COUNT_HOURS = { min: 8, max: 18 };
/** Quanto tempo a contagem dura, em ms, a partir da semente pública da apuração. Determinístico: todo navegador chega ao mesmo valor. */
export function countDurationMs(seed: string): number {
  const r = mulberry32(hashSeed(`${seed}|duracao`))();
  return Math.round((COUNT_HOURS.min + r * (COUNT_HOURS.max - COUNT_HOURS.min)) * 3_600_000);
}
function remaining(x: number): number {
  if (x <= 0) return 1;
  if (x >= 1) return 0;
  const [xl, rl] = KNOTS[KNOTS.length - 1];
  if (x >= xl) return rl * Math.pow((1 - x) / (1 - xl), 1.6); // últimas urnas: cada vez mais devagar, mas SEMPRE andando até a final
  for (let i = 1; i < KNOTS.length; i++) if (x <= KNOTS[i][0]) { const [x0, r0] = KNOTS[i - 1], [x1, r1] = KNOTS[i]; return r0 * Math.pow(r1 / r0, (x - x0) / (x1 - x0)); }
  return 0;
}
/** fração de urnas apuradas dado o tempo normalizado (estritamente crescente: nunca estaciona, só nas pausas do relógio). */
export const shape = (x: number) => 1 - remaining(x);

/** "Relógio com pausas": converte o tempo da janela em "tempo ativo". Durante uma pausa o tempo ativo não anda
 *  (TRE demorando para transmitir os boletins); fora delas ele sempre anda, então números nunca travam sozinhos. */
interface Clock { u(x: number): number; stalls: [number, number][] }
function makeClock(rng: () => number, o: { stalls: number; min: number; max: number; cap: number }): Clock {
  const stalls: [number, number][] = []; let total = 0;
  for (let i = 0; i < o.stalls; i++) {
    const d = o.min + rng() * (o.max - o.min), a = 0.04 + rng() * (0.92 - d);
    if (total + d <= o.cap && stalls.every(([s, e]) => a + d < s - 0.01 || a > e + 0.01)) { stalls.push([a, a + d]); total += d; }
  }
  stalls.sort((p, q) => p[0] - q[0]);
  const active = 1 - total, knots: [number, number][] = [[0, 0]];
  let u = 0, cur = 0;
  for (const [a, b] of stalls) { u += (a - cur) / active; knots.push([a, u], [b, u]); cur = b; }
  knots.push([1, 1]);
  return { stalls, u: (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    for (let i = 1; i < knots.length; i++) if (x <= knots[i][0]) { const [x0, u0] = knots[i - 1], [x1, u1] = knots[i]; return x1 === x0 ? u1 : u0 + ((u1 - u0) * (x - x0)) / (x1 - x0); }
    return 1;
  } };
}
/** Sul e Sudeste começam primeiro; Nordeste e Norte por último (como nas apurações reais). Faixas em "tempo ativo". */
const REGION_START: Record<Region, [number, number]> = { S: [0, 0.02], SE: [0, 0.03], CO: [0.02, 0.06], NE: [0.04, 0.11], N: [0.06, 0.16] };
/** estados com urnas de acesso difícil: terminam por último e têm cauda mais longa */
const REMOTE = new Set<UF>(['AM', 'AC', 'RR', 'AP', 'PA', 'RO']);
const mkTurnout = (electorate: number, turnout: number): Turnout => ({ electorate, turnout, abstention: Math.max(0, electorate - turnout), turnoutPct: electorate ? turnout / electorate : 0, abstentionPct: electorate ? Math.max(0, electorate - turnout) / electorate : 0 });
const pctOf = (counted: number, total: number, all: boolean) => (all ? 100 : Math.min(99.9, Math.floor((counted / total) * 1000) / 10)); // só 100% com TODAS as urnas

/* ═══════════════ 3. OS 80% AUTOMÁTICOS ═══════════════
 * A máquina decide. Candidato perde pontos quanto mais longe sua ideologia estiver da tendência do estado; ganha com a "onda"
 * do seu partido (compartilhada por TODOS os estados e cargos → blocos sobem e descem juntos, como numa eleição de verdade)
 * e com a popularidade local (sorteada). softmax → fatia de cada candidato. */
/* ═══════════════ 4. QUEM JÁ GANHOU? ═══════════════ */
/** Presidente e governador: >50% do total elege; senão 2º turno quando o 3º não alcança mais o 2º. */
function decideSingle(v: number[], total: number, counted: number, done: boolean, allowRunoff: boolean): 'elected' | 'runoff' | null {
  const rem = total - counted;
  if (v[0] > total / 2) return 'elected';
  if (allowRunoff && (done || v[1] > v[2] + rem)) return 'runoff';
  return done ? 'elected' : null;
}
/** Senado (k vagas): os k primeiros estão eleitos quando o (k+1)º não os alcança nem recebendo todos os votos que faltam. */
function decideSeats(v: number[], k: number, voters: number, counted: number, seats: number, done: boolean): boolean {
  if (done || v.length <= k) return done || v.length <= k;
  return v[k - 1] > v[k] + Math.max(0, voters - counted / seats);
}
const toRanking = (rows: { id: string; votes: number; share: number }[], tags: (Tag | undefined)[]): RankRow[] =>
  rows.map((r, i) => ({ ...r, gap: (rows[0].share - r.share) * 100, tag: tags[i] }));

export const makeSeed = (eid: string, realVotes: Record<string, number>, salt: number, fakeVotes: Record<string, number> = {}) => {
  const flat = (m: Record<string, number>) => Object.keys(m).sort().map((k) => `${k}:${m[k]}`).join(',');
  return seedTag(`${eid}|${flat(realVotes)}|${flat(fakeVotes)}|${salt}`);
};

interface RaceCfg {
  office: Office; /** chave dos votos reais em branco/nulo desta disputa */ key: string; ids: string[]; votes: number[]; pace: number[]; seats: number;
  /** votos válidos da disputa */ total: number; /** eleitores do estado */ voters: number; /** brancos e nulos FINAIS */ blank: number; nul: number;
}
interface StatePlan { uf: UF; voters: number; electorate: number; start: number; end: number; gamma: number; clock: Clock; sections: number; pres: RaceCfg | null; gov: RaceCfg | null; sen: RaceCfg | null }

/** Avalia uma disputa num estado. `f` = fração contada; `done` = o estado terminou de apurar. */
function evalRace(cfg: RaceCfg, cv: number[], f: number, done: boolean, round: 1 | 2): RaceState {
  const counted = sum(cv), rows = cfg.ids.map((id, i) => ({ id, votes: cv[i], share: counted ? cv[i] / counted : 0 })).sort((a, z) => z.votes - a.votes), v = rows.map((r) => r.votes);
  const blank = done ? cfg.blank : Math.floor(cfg.blank * f), nul = done ? cfg.nul : Math.floor(cfg.nul * f), all = counted + blank + nul;
  const bn = { blank, nul, blankPct: all ? blank / all : 0, nulPct: all ? nul / all : 0 };
  if (cfg.office === 'senador') {
    const k = Math.min(cfg.seats, rows.length), decided = decideSeats(v, k, cfg.voters, counted, cfg.seats, done);
    const tags = rows.map((_, i): Tag | undefined => (decided ? (i < k ? 'elected' : 'defeated') : i < k && counted > 0 ? 'leader' : undefined));
    return { office: 'senador', ranking: toRanking(rows, tags), status: decided ? 'elected' : 'counting', decided, early: decided && !done, winners: counted ? rows.slice(0, k).map((r) => r.id) : [], seats: cfg.seats, ...bn };
  }
  if (cfg.office === 'presidente') { // dentro de um estado o presidente só tem "líder"; o desfecho é nacional
    return { office: 'presidente', ranking: toRanking(rows, rows.map((_, i) => (i === 0 && counted > 0 ? 'leader' : undefined))), status: 'counting', decided: false, early: false, winners: counted ? [rows[0].id] : [], seats: 1, ...bn };
  }
  const kind = decideSingle(v, cfg.total, counted, done, round === 1 && rows.length > 2);
  const tags = rows.map((_, i): Tag | undefined => (kind === 'elected' ? (i === 0 ? 'elected' : 'defeated') : kind === 'runoff' ? (i < 2 ? 'runoff' : 'out') : i === 0 && counted > 0 ? 'leader' : undefined));
  return { office: 'governador', ranking: toRanking(rows, tags), status: kind ?? 'counting', decided: !!kind, early: !!kind && !done, winners: counted ? rows.slice(0, kind === 'runoff' ? 2 : 1).map((r) => r.id) : [], seats: 1, ...bn };
}

/**
 * Motor de apuração: PURO e determinístico. `create(plan)` roda uma vez (sorteia tudo a partir da semente);
 * `at(now)` é barato e roda a cada lote. Todo navegador com o mesmo plano e o mesmo "agora" vê a mesma tela.
 * A semente mistura os votos reais com um `salt` = timestamp do servidor gravado no fim da votação:
 * ninguém (nem o Admin) sabe o resultado antes de o salt existir.
 */
export class ApurationEngine {
  readonly cmap: Record<string, Candidate>;
  private constructor(
    readonly config: ElectionConfig, readonly seed: string, readonly states: StatePlan[], private readonly clock: Clock, readonly simNational: number[],
  ) { this.cmap = Object.fromEntries(allCandidates(config.races).map((c) => [c.id, c])); }
  get stalls() { return this.clock.stalls; }
  get presIds() { return this.config.races.presidente.map((c) => c.id); }

  /** resultado FINAL de uma disputa num estado (usado para espalhar por município sem mexer nos totais do estado) */
  raceFinal(uf: UF, office: Office): { ids: string[]; shares: number[] } | null {
    const st = this.states.find((x) => x.uf === uf), cfg = office === 'presidente' ? st?.pres : office === 'governador' ? st?.gov : st?.sen;
    if (!cfg) return null;
    const t = sum(cfg.votes) || 1;
    return { ids: cfg.ids, shares: cfg.votes.map((v) => v / t) };
  }

  static create(plan: ElectionPlan): ApurationEngine {
    const c = plan.config, R = c.races, rng = mulberry32(hashSeed(plan.seed)), real = plan.realVotes, fake = plan.fakeVotes, op = plan.opinion, D = c.schedule.countEnd - c.schedule.countStart;
    const wP = c.weights.players, wF = c.weights.fakes, wsum = sum(UFS.map((u) => STATES[u].electorate)), w = UFS.map((u) => STATES[u].electorate / wsum);
    const sections = largestRemainder(c.totalSections, w).map((n) => Math.max(1, n));
    // eleitorado e comparecimento por estado (a abstenção é o que sobra): o comparecimento varia um pouco de estado para estado
    const electorate = largestRemainder(c.electorate, w), comp = electorate.map((e) => Math.round(e * clamp(c.turnout + gaussian(rng) * 0.02, 0.25, 0.95)));

    // clima da eleição: tendência de cada estado e onda de cada partido — BASE PÚBLICA (a mesma das pesquisas) + um pouco de ruído sorteado só agora
    const shock = Object.fromEntries(REGIONS.map((r) => [r, gaussian(rng) * 0.04])) as Record<string, number>;
    const lean = UFS.map((uf) => clamp(stateLean(uf) + shock[REGION[uf]] + gaussian(rng) * 0.04, -1, 1));
    // ruído de apuração (NÃO é popularidade inventada): erro de amostragem das urnas, de ≈1 ponto no país e ≈3 pontos num estado. Quem decide é a campanha.
    const natNoise = (n: number) => Array.from({ length: n }, () => gaussian(rng) * 0.05), regNoise = Object.fromEntries(REGIONS.map((r) => [r, (n: number) => Array.from({ length: n }, () => gaussian(rng) * 0.04)])) as Record<string, (n: number) => number[]>;
    const withNoise = (sh: number[], ...ns: number[][]) => norm(sh.map((s, i) => s * Math.exp(ns.reduce((a, n) => a + (n[i] ?? 0), 0))));

    // presidente: os 80% (nacional) + os 20% reais (nacionais, iguais em todos os estados)
    const P = R.presidente, pIds = P.map((x) => x.id), pNat = natNoise(P.length), pReg = Object.fromEntries(REGIONS.map((r) => [r, regNoise[r](P.length)])) as Record<string, number[]>;
    const pCap = c.round === 2 || P.length === 2 ? 0.76 : 0.72;
    const tf = c.transfer && c.round === 2 ? c.transfer : undefined; // 2º turno: a base de cada estado vem do 1º turno + apoios
    const pSim = P.length ? UFS.map((_, k) => { const tp = tf && transferPrior(tf, `presidente|${UFS[k]}`, P); const noise = P.map(() => gaussian(rng) * 0.12); return tp && sum(Object.values(tp)) > 0 ? fromPrior(P, tp, { opinion: op, uf: UFS[k], office: 'presidente' }, pCap, (i) => noise[i] + pNat[i] + pReg[REGION[UFS[k]]][i]) : capShares(withNoise(voterShares(P, { office: 'presidente', uf: UFS[k], lean: lean[k], opinion: op }), noise, pNat, pReg[REGION[UFS[k]]]), leadCap(rng, pCap, 0.02)); }) : [];
    const simNational = P.map((_, i) => sum(pSim.map((s, k) => w[k] * s[i])));

    // pausas "aguardando precincts": scanner travado, recontagem, cédula provisória, conferência manual. Longas (de 2 a 30 min numa contagem de horas); no máximo 30% do tempo
    const clock = makeClock(rng, { stalls: clamp(Math.round(D / 360_000), 4, 12), min: clamp(120_000 / D, 0.004, 0.05), max: clamp(1_800_000 / D, 0.03, 0.1), cap: 0.3 });
    // voto antecipado / por correio: é contado primeiro e costuma pender para um lado; o voto do dia chega depois e "vira" a contagem (miragem). O lado é sorteado.
    const mail = (rng() - 0.5) * 0.55, paceOf = (cd?: Candidate) => Math.exp(gaussian(rng) * 0.18 + mail * (cd?.ideology ?? 0));

    // brancos e nulos: os 60% simulados (≈1,8% e ≈2,9% do total, como no TSE) + jogadores e contas fictícias (limitados para poucos votos não distorcerem)
    const groupRate = (m: Record<string, number> | undefined, key: string, ids: string[]) => {
      const rb = m?.[`~b:${key}`] ?? 0, rn = m?.[`~n:${key}`] ?? 0, tot = rb + rn + sum(ids.map((id) => m?.[id] ?? 0));
      return tot ? { b: Math.min(rb / tot, 0.12), n: Math.min(rn / tot, 0.12) } : null;
    };
    const blankNull = (key: string, ids: string[], k: number, mulB: number, mulN: number, votes: number): [number, number] => {
      const north = REGION[UFS[k]] === 'N' || REGION[UFS[k]] === 'NE' ? 0.004 : 0;
      const sb = clamp((0.0184 + gaussian(rng) * 0.004) * mulB, 0.006, 0.12), sn = clamp((0.0293 + north + gaussian(rng) * 0.007) * mulN, 0.01, 0.12);
      const rp = groupRate(real, key, ids), rf = groupRate(fake, key, ids), a = rp ? wP : 0, f = rf ? wF : 0, rest = Math.max(0, 1 - a - f);
      const b = (rp ? a * rp.b : 0) + (rf ? f * rf.b : 0) + rest * sb, n = (rp ? a * rp.n : 0) + (rf ? f * rf.n : 0) + rest * sn;
      return [Math.round(votes * b), Math.round(votes * n)];
    };
    const race = (office: 'governador' | 'senador', cands: Candidate[] | undefined, k: number): RaceCfg | null => {
      if (!cands?.length) return null;
      const ids = cands.map((x) => x.id), seats = office === 'senador' ? Math.min(R.senSeats, cands.length) : 1;
      // governador: 2 fortes + resto pulverizado, líder entre ~45% e ~70%; Senado (2 votos por eleitor): disputa espalhada, 1º colocado raramente passa de ~40% dos votos totais
      const base = seats > 1 ? 0.33 : cands.length === 2 ? 0.76 : 0.72, cap = leadCap(rng, base, seats > 1 ? 0.03 : 0.04);
      const gp = office === 'governador' && tf ? transferPrior(tf, `governador|${UFS[k]}`, cands) : undefined;
      const noise = cands.map(() => gaussian(rng) * 0.16), sim = gp && sum(Object.values(gp)) > 0 ? fromPrior(cands, gp, { opinion: op, uf: UFS[k], office }, cap, (i) => noise[i]) : capShares(withNoise(voterShares(cands, { office, uf: UFS[k], lean: lean[k], opinion: op, seats }), noise), cap);
      const cast = seats * comp[k], key = `${office}-${UFS[k]}`, [blank, nul] = blankNull(key, ids, k, office === 'senador' ? 2.2 : 1.15, office === 'senador' ? 1.6 : 1.1, cast), total = cast - blank - nul;
      return { office, key, ids, seats, total, voters: comp[k], blank, nul, votes: largestRemainder(total, capShares(mix3(ids, sim, real, fake, wP, wF), cap + 0.03)), pace: cands.map((cd) => paceOf(cd)) };
    };

    const states: StatePlan[] = UFS.map((uf, k) => {
      const [r0, r1] = REGION_START[REGION[uf]], start = r0 + rng() * (r1 - r0), remote = REMOTE.has(uf);
      const end = remote ? 1 : 0.86 + rng() * 0.14, gamma = remote ? 1.05 + rng() * 0.25 : 0.85 + rng() * 0.25; // estado remoto: começa tarde, acaba por último, cauda mais lenta
      const stateClock = makeClock(rng, { stalls: rng() < 0.5 ? 1 : 0, min: 0.01, max: 0.04, cap: 0.06 }); // atraso só daquele estado
      const [pb, pn] = pIds.length ? blankNull('presidente', pIds, k, 1, 1, comp[k]) : [0, 0];
      const pres: RaceCfg | null = P.length ? { office: 'presidente', key: 'presidente', ids: pIds, seats: 1, total: comp[k] - pb - pn, voters: comp[k], blank: pb, nul: pn, votes: largestRemainder(comp[k] - pb - pn, capShares(mix3(pIds, pSim[k], real, fake, wP, wF), pCap + 0.05)), pace: P.map((cd) => paceOf(cd)) } : null;
      return { uf, voters: comp[k], electorate: electorate[k], start, end, gamma, clock: stateClock, sections: sections[k], pres, gov: race('governador', R.governador[uf], k), sen: race('senador', R.senador[uf], k) };
    });
    return new ApurationEngine(c, plan.seed, states, clock, simNational);
  }

  at(now: number): Snapshot {
    const c = this.config, s = c.schedule, D = s.countEnd - s.countStart, phase = phaseAt(s, now), pIds = this.presIds;
    const finished = phase === 'finished';
    // lote: a tela só muda a cada batchMs (boletins), como na TV; o FluidCounter suaviza entre eles
    const tick = finished ? Math.ceil(D / c.batchMs) : Math.floor(clamp(now - s.countStart, 0, D) / c.batchMs);
    const x = finished ? 1 : (tick * c.batchMs) / D, u = this.clock.u(x);
    const stalled = phase === 'counting' && tick > 0 && this.clock.u(Math.max(0, tick - 1) * c.batchMs / D) === u;

    const nat = pIds.map(() => 0), totals: Snapshot['totals'] = {}, sumBN = (o: Office, r: RaceState) => { const t = (totals[o] ??= { blank: 0, nul: 0, blankPct: 0, nulPct: 0 }); t.blank += r.blank; t.nul += r.nul; };
    let counted = 0, all = 0, sections = 0, sectionsCounted = 0, allDone = true, natEl = 0, natCp = 0;
    const states = {} as Record<UF, StateSnap>;
    for (const st of this.states) {
      const xs = clamp((st.clock.u(u) - st.start) / (st.end - st.start), 0, 1), done = xs >= 1, p = done ? 1 : shape(Math.pow(xs, st.gamma)); // curva real, estritamente crescente
      // votos contados = final × p^ritmo: sempre crescem, geram viradas e batem EXATO no resultado quando p = 1
      const run = (cfg: RaceCfg | null) => (cfg ? cfg.votes.map((v, i) => (done ? v : Math.floor(v * Math.pow(p, cfg.pace[i])))) : null);
      const pv = run(st.pres), gv = run(st.gov), sv = run(st.sen), primary = st.pres ?? st.gov ?? st.sen, pc = pv ?? gv ?? sv;
      const ct = pc ? sum(pc) : 0, total = primary ? primary.total : st.voters, sc = done ? st.sections : Math.min(st.sections - 1, Math.floor(st.sections * p)); // 100% só com a última urna
      const frac = sc / st.sections, el = done ? st.electorate : Math.round(st.electorate * frac), cp = done ? st.voters : Math.round(st.voters * frac); // eleitorado e comparecimento do que JÁ foi apurado
      natEl += el; natCp += cp;
      counted += ct; all += total; sections += st.sections; sectionsCounted += sc; allDone &&= done; pv?.forEach((v, i) => (nat[i] += v));
      const races: Partial<Record<Office, RaceState>> = {};
      if (st.pres && pv) { races.presidente = evalRace(st.pres, pv, p, done, c.round); sumBN('presidente', races.presidente); }
      if (st.gov && gv) { races.governador = evalRace(st.gov, gv, p, done, c.round); sumBN('governador', races.governador); }
      if (st.sen && sv) { races.senador = evalRace(st.sen, sv, p, done, c.round); sumBN('senador', races.senador); }
      const main = races.presidente ?? races.governador ?? races.senador, ids = primary?.ids ?? [];
      states[st.uf] = {
        uf: st.uf, apurado: sc / st.sections, apuradoPct: pctOf(sc, st.sections, done), p, done, leader: main?.winners[0] ?? null,
        counted: rec(ids, pc ?? []), shares: rec(ids, (pc ?? []).map((v) => (ct ? v / ct : 0))), ranking: main?.ranking ?? [],
        totalVotes: total, countedVotes: ct, sections: st.sections, sectionsCounted: sc, races, turnout: mkTurnout(el, cp),
      };
    }
    // brancos/nulos nacionais: % sobre o total de votos apurados (válidos + brancos + nulos), como o TSE mostra
    for (const o of ['presidente', 'governador', 'senador'] as const) {
      const t = totals[o]; if (!t) continue;
      const valid = sum(UFS.map((uf) => states[uf].races[o]?.ranking.reduce((a, r) => a + r.votes, 0) ?? 0)), tot = valid + t.blank + t.nul;
      t.blankPct = tot ? t.blank / tot : 0; t.nulPct = tot ? t.nul / tot : 0;
    }

    // desfecho nacional da disputa presidencial
    let ranking: RankRow[] = [], outcome: Outcome | null = null;
    if (pIds.length) {
      const natCounted = sum(nat), rows = pIds.map((id, i) => ({ id, votes: nat[i], share: natCounted ? nat[i] / natCounted : 0 })).sort((a, z) => z.votes - a.votes);
      const kind = decideSingle(rows.map((r) => r.votes), all, natCounted, finished, c.round === 1 && rows.length > 2);
      const tags = rows.map((_, i): Tag | undefined => (kind === 'elected' ? (i === 0 ? 'elected' : 'defeated') : kind === 'runoff' ? (i < 2 ? 'runoff' : 'out') : i === 0 && natCounted > 0 ? 'leader' : undefined));
      ranking = toRanking(rows, tags);
      outcome = kind ? { kind, ids: rows.slice(0, kind === 'elected' ? 1 : 2).map((r) => r.id), early: !finished } : null;
    }
    return {
      tick, phase, finished, stalled, apurado: sectionsCounted / sections, apuradoPct: pctOf(sectionsCounted, sections, allDone), seed: finished ? this.seed : null, ranking, outcome, totals,
      totalVotes: all, countedVotes: counted, sections, sectionsCounted, turnout: mkTurnout(natEl, natCp), states, governors: this.govSummary(states), senate: this.senSummary(states),
    };
  }

  private tally(rows: { cand: Candidate; decided: boolean }[]): { parties: PartyCount[]; blocs: Record<Bloc, number> } {
    const m = new Map<string, PartyCount>(), blocs: Record<Bloc, number> = { esquerda: 0, centro: 0, direita: 0 };
    for (const { cand, decided } of rows) {
      const bloc = blocOf(cand), pc = m.get(cand.party) ?? { party: cand.party, color: partyColor(cand), bloc, elected: 0, leading: 0 };
      decided ? pc.elected++ : pc.leading++; blocs[bloc]++; m.set(cand.party, pc);
    }
    return { parties: [...m.values()].sort((a, b) => b.elected + b.leading - (a.elected + a.leading)), blocs };
  }
  private govSummary(states: Record<UF, StateSnap>): GovSummary | null {
    const rs = UFS.map((u) => states[u].races.governador).filter(Boolean) as RaceState[];
    if (!rs.length) return null;
    const rows = rs.filter((r) => r.winners.length).map((r) => ({ cand: this.cmap[r.winners[0]], decided: r.status === 'elected' }));
    return { total: rs.length, elected: rs.filter((r) => r.status === 'elected').length, runoff: rs.filter((r) => r.status === 'runoff').length, open: rs.filter((r) => !r.decided).length, ...this.tally(rows) };
  }
  private senSummary(states: Record<UF, StateSnap>): SenSummary | null {
    const slots: SeatSlot[] = [], rows: { cand: Candidate; decided: boolean }[] = [];
    for (const uf of UFS) {
      const r = states[uf].races.senador; if (!r) continue;
      for (let i = 0; i < r.seats; i++) {
        const row = r.ranking[i], cand = row && row.votes > 0 ? this.cmap[row.id] : null;
        slots.push({ uf, candidateId: cand?.id ?? null, decided: r.decided, party: cand?.party ?? '', bloc: cand ? blocOf(cand) : 'centro', color: cand ? partyColor(cand) : '#334155' });
        if (cand) rows.push({ cand, decided: r.decided });
      }
    }
    return slots.length ? { seatsTotal: slots.length, decidedSeats: slots.filter((x) => x.decided).length, slots, ...this.tally(rows) } : null;
  }
}

/** 2º turno: presidente (top 2 se ninguém passou de 50%) e os governadores dos estados em "runoff". Senado não tem 2º turno. */
export function runoffRaces(snap: Snapshot, cfg: ElectionConfig): Races {
  const R = cfg.races, pick = (list: Candidate[] | undefined, id: string) => list?.find((c) => c.id === id);
  const presidente = snap.outcome?.kind === 'runoff' ? (snap.outcome.ids.map((id) => pick(R.presidente, id)).filter(Boolean) as Candidate[]) : [];
  const governador: Races['governador'] = {};
  for (const uf of UFS) { const g = snap.states[uf].races.governador; if (g?.status === 'runoff') governador[uf] = g.winners.map((id) => pick(R.governador[uf], id)).filter(Boolean) as Candidate[]; }
  return { presidente, governador, senador: {}, senSeats: R.senSeats };
}
