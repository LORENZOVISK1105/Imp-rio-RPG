/** Duração manual × motor decide, realismo do placar final (nada de 44% × 20%) e comportamento ao longo da contagem. */
import { ApurationEngine, COUNT_HOURS } from '../lib/engine/ApurationEngine';
import { planDoc } from '../lib/freeze';
import { planFrom, type Meta } from '../lib/store';
import { manualCountMs, clampCountMinutes, COUNT_MANUAL } from '../lib/apuracaoConfig';
import type { Candidate, Metrica, Opinion, Races } from '../lib/types';
import { mulberry32 } from '../lib/engine/prng';
// campanhas realistas e variadas: conhecimento 20–80, aprovação 45–75, rejeição 15–40 (sorteadas só para montar o CENÁRIO do teste; o eleitor não sorteia nada)
const campanhas = (races: Races, seed: number): Opinion => { const r = mulberry32(seed), metrics: Record<string, Metrica> = {}; races.presidente.forEach((c) => (metrics[c.id] = { know: 20 + r() * 60, approval: 45 + r() * 30, rejection: 15 + r() * 25 })); return { momentum: {}, metrics }; };
let fails = 0; const ok = (c: boolean, m: string, d = '') => { console.log(`${c ? '✔' : '✘'} ${m} ${d}`); if (!c) fails++; };
const T0 = Date.UTC(2026, 10, 5, 12), H = 3_600_000, MIN = 60_000;
const ag = { campStart: T0, campEnd: T0 + 24 * H, voteStart: T0 + 30 * H, voteEnd: T0 + 38 * H, countStart: T0 + 38.5 * H };
const cands = (n: number, seed: number): Candidate[] => Array.from({ length: n }, (_, i) => ({ id: `p${seed}-${i}`, name: `Candidato ${i}`, number: String(10 + i), party: ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'][i % 6], color: '#123456', ideology: (((seed * 31 + i * 17) % 21) - 10) / 10 }));
const mkRaces = (n: number, seed: number): Races => ({ presidente: cands(n, seed), governador: {}, senador: {}, senSeats: 2 });
const mkMeta = (races: Races, o: Partial<Meta> = {}): Meta => ({ round: 1, ...ag, racesJson: JSON.stringify(races), ...o });
const engineFor = (races: Races, meta: Meta, salt: number, opinion?: Opinion) => { const plan = planDoc({ races, ballots: [], opinion, playersTotal: 10, salt, countMs: manualCountMs(meta) }); const ep = planFrom('apur', meta, races, plan as never); return { eng: ApurationEngine.create(ep), ep, plan }; };

// 1) duração: modo manual × motor decide
const R = mkRaces(4, 1);
ok(manualCountMs({ countMode: 'auto', countMinutes: 90 }) === undefined && manualCountMs(undefined) === undefined, 'modo “motor decide” não impõe duração');
ok(manualCountMs({ countMode: 'manual', countMinutes: 90 }) === 90 * MIN, 'modo manual: 90 min = 5.400.000 ms');
ok(clampCountMinutes(1) === COUNT_MANUAL.minMin && clampCountMinutes(99999) === COUNT_MANUAL.maxMin && clampCountMinutes(NaN) === undefined && clampCountMinutes(Infinity) === undefined, 'duração manual limitada (10 min a 72 h); NaN/∞ recusados');
for (const mins of [10, 45, 120, 360, 1440]) { const { ep } = engineFor(R, mkMeta(R, { countMode: 'manual', countMinutes: mins }), 5); ok(ep.config.schedule.countEnd - ep.config.schedule.countStart === mins * MIN, `manual ${mins} min: a apuração termina exatamente em ${mins} min`); }
const auto = engineFor(R, mkMeta(R, { countMode: 'auto' }), 5).ep, d = auto.config.schedule.countEnd - auto.config.schedule.countStart;
ok(d >= COUNT_HOURS.min * H && d <= COUNT_HOURS.max * H, `modo auto: o motor sorteia entre ${COUNT_HOURS.min} e ${COUNT_HOURS.max} h`, `(${(d / H).toFixed(1)} h)`);
ok(engineFor(R, mkMeta(R, { countMode: 'auto' }), 5).ep.config.schedule.countEnd === auto.config.schedule.countEnd, 'auto é determinístico para a mesma semente');
// o valor fica TRAVADO no plano: mudar o meta depois não mexe numa contagem em andamento
const fr = engineFor(R, mkMeta(R, { countMode: 'manual', countMinutes: 60 }), 9);
const depois = planFrom('apur', mkMeta(R, { countMode: 'manual', countMinutes: 600 }), R, fr.plan as never);
ok(depois.config.schedule.countEnd - depois.config.schedule.countStart === 60 * MIN, 'com o plano gravado, mudar a configuração não altera a contagem em andamento (duração travada no plano)');

// 2) contagem curta (30 min) se comporta: sobe sempre, não passa de 99,9% antes do fim, termina em 100%
const { eng } = engineFor(R, mkMeta(R, { countMode: 'manual', countMinutes: 30 }), 3), s0 = ag.countStart, e0 = s0 + 30 * MIN;
let prev = -1, mono = true, early100 = false; for (let t = s0; t <= e0 + MIN; t += 15_000) { const sn = eng.at(t); if (sn.sectionsCounted < prev) mono = false; prev = sn.sectionsCounted; if (t < e0 - 60_000 && sn.apuradoPct >= 100) early100 = true; }
ok(mono && !early100 && eng.at(e0 + MIN).apuradoPct === 100 && eng.at(e0 + MIN).finished, 'contagem de 30 min: nunca regride, não mostra 100% cedo e fecha em 100%');
ok(eng.at(s0 + 2 * MIN).apuradoPct < 25 && eng.at(s0 + 15 * MIN).apuradoPct > 35, 'começa devagar e acelera no meio, mesmo comprimida em 30 min');

// 3) REALISMO DO PLACAR FINAL: 1º e 2º parelhos ou com folga moderada
const top2: number[] = [], gaps: number[] = [], firsts: number[] = [], seconds: number[] = [], thirds: number[] = []; let extremes = 0, total = 0;
for (const n of [3, 4, 5, 6]) for (let seed = 1; seed <= 25; seed++) {
  const Rn = mkRaces(n, seed * 7 + n), meta = mkMeta(Rn, { countMode: 'manual', countMinutes: 60 }), { eng: e } = engineFor(Rn, meta, seed * 1000 + n, campanhas(Rn, seed * 31 + n)), fin = e.at(e.config.schedule.countEnd + MIN), r = fin.ranking.map((x) => x.share * 100);
  total++; gaps.push(r[0] - r[1]); firsts.push(r[0]); seconds.push(r[1]); thirds.push(r[2] ?? 0); top2.push(r[0] + r[1]); if (r[0] - r[1] > 22 || (r[0] > 40 && r[1] < 22 && n <= 5)) extremes++;
}
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))];
ok(q(gaps, 0.5) <= 11 && q(gaps, 0.5) >= 2, `diferença mediana entre 1º e 2º: ${q(gaps, 0.5).toFixed(1)} pontos (parelha ou folga moderada)`);
ok(q(gaps, 0.9) <= 24, `no pior 10% dos casos a diferença é de até ${q(gaps, 0.9).toFixed(1)} pontos`);
ok(extremes / total <= 0.12, `casos tipo “44% × 20%” são raros: ${extremes}/${total}`);
ok(q(firsts, 0.5) > 30 && q(firsts, 0.5) < 52 && q(seconds, 0.5) > 22 && q(top2, 0.5) > 52, `(dois primeiros somam ${q(top2, 0.5).toFixed(0)}%; em 2002–2022 o 1º turno teve 1º+2º entre 75% e 92%) 1º ≈ ${q(firsts, 0.5).toFixed(1)}% · 2º ≈ ${q(seconds, 0.5).toFixed(1)}% · 3º ≈ ${q(thirds, 0.5).toFixed(1)}%`);
// 4) durante a contagem a liderança pode mudar (miragem), sem inventar votos
const Rm = mkRaces(3, 11), { eng: em } = engineFor(Rm, mkMeta(Rm, { countMode: 'manual', countMinutes: 180 }), 77); let leads = new Set<string>(), mon = true, last = 0;
for (let t = ag.countStart; t <= ag.countStart + 181 * MIN; t += 60_000) { const sn = em.at(t); if (sn.countedVotes) leads.add(sn.ranking[0].id); if (sn.countedVotes < last) mon = false; last = sn.countedVotes; }
ok(mon, 'o total de votos apurados nunca diminui');
// 5) TUDO CONTA: a opinião gerada pelo jogo (campanha, governo, economia, pesquisas) muda o resultado da apuração
let melhor = 0, piorou = 0, n = 0;
for (let seed = 1; seed <= 20; seed++) {
  const Rm2 = mkRaces(4, seed * 13), meta = mkMeta(Rm2, { countMode: 'manual', countMinutes: 60 }), alvo = Rm2.presidente[0].id;
  const run = (op?: object) => { const plan = planDoc({ races: Rm2, ballots: [], opinion: op as never, playersTotal: 10, salt: seed * 77, countMs: 3_600_000 }); const e = ApurationEngine.create(planFrom('apur', meta, Rm2, plan as never)); return e.at(e.config.schedule.countEnd + MIN).ranking.find((x) => x.id === alvo)!.share * 100; };
  const base = run(campanhas(Rm2, seed)), up = run({ ...campanhas(Rm2, seed), momentum: { [alvo]: 0.4 } }), down = run({ ...campanhas(Rm2, seed), momentum: { [alvo]: -0.4 } }); n++; if (up > base + 1.5) melhor++; if (down < base - 1.5) piorou++;
}
ok(melhor >= n * 0.85 && piorou >= n * 0.85, `opinião favorável sobe e desfavorável derruba o candidato na apuração (${melhor}/${n} e ${piorou}/${n} disputas)`);
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
