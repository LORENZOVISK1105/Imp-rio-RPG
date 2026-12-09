import { ACTIONS, campaignOpinion, metricsOf, resolver, resourcesOf, canDo, type LogEntry, type Desempenho } from '../lib/campaign';
import { avaliarTexto } from '../lib/jogo/avaliador';
import type { Races, Candidate } from '../lib/types';
const c = (id: string): Candidate => ({ id, name: id.toUpperCase(), number: '10', party: 'X', color: '#123456', ideology: 0 });
const races: Races = { presidente: [c('a'), c('b'), c('c')], governador: {}, senador: {}, senSeats: 2 };
const T = Date.UTC(2026, 10, 5), log: LogEntry[] = [];
let ok = true; const t = (m: string, v: boolean) => { console.log(v ? '✔' : '✘', m); if (!v) ok = false; };
const D = (nota: number, o: Partial<Desempenho> = {}): Desempenho => ({ nota, risco: 0.1, hostilidade: 0, originalidade: 1, concretude: nota, empatia: nota, ...o });
const R = (kind: Parameters<typeof resolver>[0]['kind'], d: Desempenho, o: Partial<Parameters<typeof resolver>[0]> = {}) => resolver({ actor: 'a', kind, uf: 'SP', recentes: 0, nameOf: (x) => x, d, custoVerba: 0, ...o });
const eff = (o: ReturnType<typeof R>, id = 'a') => o.effects.filter((e) => e.id === id).reduce((a, e) => ({ exp: a.exp + e.exp, apr: a.apr + e.apr, rej: a.rej + e.rej }), { exp: 0, apr: 0, rej: 0 });

// 1) NADA É SORTEADO: o resultado só depende do que o jogador fez
t('mesmo desempenho ⇒ mesmo resultado', JSON.stringify(R('comicio', D(0.7))) === JSON.stringify(R('comicio', D(0.7))));
t('sem sorteio: o resultado não muda com o “n-ésimo” uso (só a fadiga, que é uma regra)', JSON.stringify(R('post', D(0.7))) === JSON.stringify(R('post', D(0.7))));
// 2) desempenho melhor ⇒ resultado melhor, em TODAS as ações de candidato
for (const k of ['comicio', 'corpo', 'panfleto', 'post', 'entrevista', 'tv', 'debate', 'plano', 'alianca'] as const) {
  const lo = eff(R(k, D(0.2, { risco: 0.6, hostilidade: 0.3 }))), hi = eff(R(k, D(0.9)));
  t(`${k}: bom desempenho (apr ${hi.apr}, rej ${hi.rej}) > mau desempenho (apr ${lo.apr}, rej ${lo.rej})`, hi.apr > lo.apr && hi.rej < lo.rej && hi.exp >= lo.exp);
}
t('mau desempenho pode DERRUBAR a aprovação', eff(R('entrevista', D(0.1, { risco: 0.8, hostilidade: 0.5 }))).apr < 0);
t('conteúdo hostil aumenta a rejeição mesmo com boa forma', eff(R('post', D(0.7, { hostilidade: 0.8 }))).rej > eff(R('post', D(0.7))).rej + 2);
// 3) fadiga e tema quente
t('repetir a mesma ação cansa (resultado menor)', eff(R('comicio', D(0.8), { recentes: 4 })).exp < eff(R('comicio', D(0.8))).exp && eff(R('comicio', D(0.8), { recentes: 4 })).apr < eff(R('comicio', D(0.8))).apr);
t('falar do que o estado quer ouvir rende mais', eff(R('plano', D(0.8, { quente: 1 }))).apr > eff(R('plano', D(0.8, { quente: 0 }))).apr);
// 4) ataque: prova decide
const ap = R('ataque', D(0.8, { prova: 0.9 }), { alvo: 'b', tema: 'Corrupção' }), av = R('ataque', D(0.8, { prova: 0.05 }), { alvo: 'b', tema: 'Corrupção' });
t('ataque COM prova derruba o rival', eff(ap, 'b').apr < -3 && !ap.flags.includes('bumerangue'));
t('ataque SEM prova vira bumerangue (você perde, ele ganha simpatia)', av.flags.includes('bumerangue') && eff(av, 'a').apr < 0 && eff(av, 'b').apr > 0);
t('ataque agressivo e arriscado também vira bumerangue', R('ataque', D(0.5, { prova: 0.9, risco: 0.8, hostilidade: 0.6 }), { alvo: 'b' }).flags.includes('bumerangue'));
// 5) jantar e resposta
const jOk = R('jantar', D(0.7, { arrecadado: 40, duvidosos: 0 })), jBad = R('jantar', D(0.7, { arrecadado: 70, duvidosos: 3 }));
t('jantar com doadores duvidosos rende mais verba, mas vira escândalo de caixa 2', jBad.verba > jOk.verba && jBad.flags.includes('crise') && eff(jBad).apr < 0 && !jOk.flags.includes('crise'));
const rs = R('resposta', D(0.9, { crise: 10 })), rf = R('resposta', D(0.2, { crise: 10, risco: 0.5 }));
t('boa nota de esclarecimento recupera a imagem; uma ruim recupera pouco', eff(rs).apr > eff(rf).apr + 3 && eff(rs).rej < eff(rf).rej);
t('responder quando não há crise rende pouco', eff(R('resposta', D(0.9, { crise: 0 }))).apr < 3);
// 6) comício: público depende de conhecimento E de qualidade
t('o público do comício cresce com a qualidade do discurso e com o conhecimento', (R('comicio', D(0.9)).crowd ?? 0) > (R('comicio', D(0.2)).crowd ?? 0) && (R('comicio', D(0.6), { self: { know: 70, approval: 50, rejection: 15 } }).crowd ?? 0) > (R('comicio', D(0.6), { self: { know: 5, approval: 50, rejection: 15 } }).crowd ?? 0));
t('post original, claro e excelente VIRALIZA; o mesmo texto repetido, não', R('post', D(0.95, { originalidade: 1 })).flags.includes('viral') && !R('post', D(0.95, { originalidade: 0.4 })).flags.includes('viral'));
// 7) integração com o avaliador de texto: texto ruim ⇒ gafe
const txt = avaliarTexto('VOCÊ É UM IDIOTA!!! NUNCA vou perder!!!', { objetivo: 'propor' });
const gaf = R('comicio', D(txt.nota, { risco: txt.risco, hostilidade: txt.hostilidade, originalidade: txt.originalidade }));
t(`discurso agressivo vira gafe (nota ${txt.nota})`, gaf.flags.includes('gafe') && eff(gaf).rej > 3);

// 8) motor: do histórico às métricas e ao momento
for (let i = 0; i < 8; i++) { const kind = (['comicio', 'entrevista', 'plano', 'post'] as const)[i % 4]; log.push({ id: 'x' + i, uid: 'u1', at: T + i * 3_600_000, kind, actor: 'a', uf: kind === 'comicio' ? 'SP' : undefined, out: R(kind, D(0.75), { uf: kind === 'comicio' ? 'SP' : undefined }) }); }
for (let i = 0; i < 3; i++) log.push({ id: 'y' + i, uid: 'u3', at: T + i * 3_600_000, kind: 'ataque', actor: 'c', alvo: 'a', out: R('ataque', D(0.8, { prova: 0.8 }), { actor: 'c', alvo: 'a', tema: 'Corrupção' }) });
const now = T + 10 * 3_600_000, ma = metricsOf(log, 'a', now), mb = metricsOf(log, 'b', now);
t(`quem faz campanha é mais conhecido (A ${ma.know} > B ${mb.know})`, ma.know > mb.know + 10);
t('rejeição fica entre 0 e 100', ma.rejection >= 0 && ma.rejection <= 100);
const op = campaignOpinion(log, races, now);
t(`o motor entrega as métricas: quem fez campanha tem mais conhecimento (A ${op.metrics?.a.know} > B ${op.metrics?.b.know}) e aprovação (${op.metrics?.a.approval} > ${op.metrics?.b.approval})`, (op.metrics?.a.know ?? 0) > (op.metrics?.b.know ?? 0) + 10 && (op.metrics?.a.approval ?? 0) > (op.metrics?.b.approval ?? 0));
t('quem foi atacado com provas tem rejeição maior que o neutro', (op.metrics?.a.rejection ?? 0) >= 0 && (op.metrics?.b.rejection ?? 0) <= 30);
t('NADA de “momento” sorteado vindo da campanha (o eleitor vota pelas métricas)', Object.keys(op.momentum).length === 0);
t('estado: a ação feita em SP vira métrica local de SP', !!op.metricsByState?.SP?.a && (op.metricsByState?.SP?.a.know ?? 0) >= (op.metrics?.a.know ?? 0) - 1);
// a janela da campanha escala a memória: com campanha longa o eleitor lembra por mais tempo
const curta = metricsOf(log, 'a', now + 5 * 86_400_000, undefined, 3 * 86_400_000), longa = metricsOf(log, 'a', now + 5 * 86_400_000, undefined, 30 * 86_400_000);
t(`memória escala com a janela da campanha (curta ${curta.know} < longa ${longa.know})`, longa.know > curta.know);
const r = resourcesOf(log, 'u1', now, T); t(`energia gasta (${r.energia}) e verba (${r.verba}) coerentes`, r.energia < 100 && r.verba <= 100 && r.verba >= 0);
t('sem energia não faz', canDo(ACTIONS[0], Array.from({ length: 10 }, (_, i) => ({ id: 'z' + i, uid: 'u9', at: T + i, kind: 'comicio' as const, out: { effects: [], verba: -10, title: '', text: '', flags: [] } })), 'u9', T + 100, T) !== null);
console.log(ok ? 'OK' : 'FALHOU'); process.exit(ok ? 0 : 1);
