import { ACTIONS, campaignOpinion, metricsOf, resolve, resourcesOf, canDo, type LogEntry } from '../lib/campaign';
import type { Races, Candidate } from '../lib/types';
const c = (id: string): Candidate => ({ id, name: id.toUpperCase(), number: '10', party: 'X', color: '#123456', ideology: 0 });
const races: Races = { presidente: [c('a'), c('b'), c('c')], governador: {}, senador: {}, senSeats: 2 };
const T = Date.UTC(2026, 10, 5), log: LogEntry[] = [];
let ok = true; const t = (m: string, v: boolean) => { console.log(v ? '✔' : '✘', m); if (!v) ok = false; };
// determinismo
const a1 = resolve({ uid: 'u1', actor: 'a', kind: 'comicio', uf: 'SP', nth: 0, nameOf: (x) => x }), a2 = resolve({ uid: 'u1', actor: 'a', kind: 'comicio', uf: 'SP', nth: 0, nameOf: (x) => x });
t('resultado determinístico (não dá para re-rolar)', JSON.stringify(a1) === JSON.stringify(a2));
t('n-ésima vez muda o resultado', JSON.stringify(resolve({ uid: 'u1', actor: 'a', kind: 'comicio', uf: 'SP', nth: 1, nameOf: (x) => x })) !== JSON.stringify(a1));
// A faz campanha pesada, B nada, C ataca A
for (let i = 0; i < 8; i++) { const kind = (['comicio', 'entrevista', 'plano', 'post'] as const)[i % 4]; log.push({ id: 'x' + i, uid: 'u1', at: T + i * 3_600_000, kind, actor: 'a', uf: kind === 'comicio' ? 'SP' : undefined, out: resolve({ uid: 'u1', actor: 'a', kind, uf: kind === 'comicio' ? 'SP' : undefined, nth: Math.floor(i / 4), nameOf: (x) => x }) }); }
for (let i = 0; i < 3; i++) log.push({ id: 'y' + i, uid: 'u3', at: T + i * 3_600_000, kind: 'ataque', actor: 'c', alvo: 'a', out: resolve({ uid: 'u3', actor: 'c', kind: 'ataque', alvo: 'a', tema: 'Corrupção', nth: i, nameOf: (x) => x }) });
const now = T + 10 * 3_600_000, ma = metricsOf(log, 'a', now), mb = metricsOf(log, 'b', now);
t(`quem faz campanha é mais conhecido (A ${ma.know} > B ${mb.know})`, ma.know > mb.know + 10);
t('rejeição fica entre 0 e 100', ma.rejection >= 0 && ma.rejection <= 100);
const op = campaignOpinion(log, races, now);
t(`o motor dá momento maior a quem fez campanha (A ${op.momentum.a} > B ${op.momentum.b})`, (op.momentum.a ?? 0) > (op.momentum.b ?? 0));
t('momento dentro do limite ±0,5', Object.values(op.momentum).every((v) => Math.abs(v) <= 0.5));
t('soma dos momentos ≈ 0 (só a diferença conta)', Math.abs(Object.values(op.momentum).reduce((a, b) => a + b, 0)) < 0.2);
const r = resourcesOf(log, 'u1', now, T); t(`energia gasta (${r.energia}) e verba (${r.verba}) coerentes`, r.energia < 100 && r.verba <= 100 && r.verba >= 0);
t('sem energia não faz', canDo(ACTIONS[0], Array.from({ length: 10 }, (_, i) => ({ id: 'z' + i, uid: 'u9', at: T + i, kind: 'comicio' as const, out: { effects: [], verba: -10, title: '', text: '', flags: [] } })), 'u9', T + 100, T) !== null);
console.log(ok ? 'OK' : 'FALHOU'); process.exit(ok ? 0 : 1);
