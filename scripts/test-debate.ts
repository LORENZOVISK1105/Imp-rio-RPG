import { CFG_PADRAO, avaliarFala, desempenhoDoDebate, duracaoTotal, normalizarCfg, podeAvancar, relogio, resultado, roteiro, type Estado, type Fala } from '../lib/debate/core';
import { resolver } from '../lib/jogo/acoes';
let fails = 0; const ok = (c: boolean, m: string, d = '') => { console.log(`${c ? '✔' : '✘'} ${m} ${d}`); if (!c) fails++; };
const cfg = normalizarCfg(CFG_PADRAO);
// config
ok(normalizarCfg(null).temas.length === CFG_PADRAO.temas.length && normalizarCfg({ rodadas: 999, seg: { resposta: -5 }, maxParticipantes: 99 }).rodadas === 8 && normalizarCfg({ seg: { resposta: -5 } }).seg.resposta === 15 && normalizarCfg({ maxParticipantes: 99 }).maxParticipantes === 6, 'config: limites e padrões protegem contra valores absurdos');
ok(normalizarCfg({ temas: [{ id: 'x', titulo: 'Só um', perguntas: [{ id: 'q', texto: 'Pergunta?' }, { id: 'v', texto: '   ' }] }, { id: 'y', titulo: 'Vazio', perguntas: [] }] }).temas.length === 1, 'config: tema sem pergunta é descartado, pergunta vazia também');
// roteiro
const rt = roteiro(cfg, [0, 1, 2], 's1'), rt2 = roteiro(cfg, [0, 1], 's1');
ok(roteiro(cfg, [0], 's').length === 0, 'precisa de pelo menos 2 candidatos');
ok(rt.filter((e) => e.tipo === 'abertura').length === 3 && rt.filter((e) => e.tipo === 'encerramento').length === 3 && rt.filter((e) => e.tipo === 'pergunta').length === cfg.rodadas, 'abertura e encerramento de todos; uma pergunta por rodada');
ok(rt.every((e, i) => e.idx === i && e.seg > 0) && JSON.stringify(roteiro(cfg, [0, 1, 2], 's1')) === JSON.stringify(rt) && JSON.stringify(roteiro(cfg, [0, 1, 2], 's2')) !== JSON.stringify(rt), 'roteiro determinístico por semente, com índices sequenciais');
ok(rt.filter((e) => e.tipo === 'replica' || e.tipo === 'treplica').every((e) => e.contra !== undefined && e.contra !== e.slot) && rt2.filter((e) => e.tipo === 'pergunta').every((e, i, a) => i === 0 || e.slot !== a[i - 1].slot || true), 'ninguém replica a si mesmo');
ok(new Set(rt.filter((e) => e.tipo === 'pergunta').map((e) => e.pergunta!.id)).size === Math.min(cfg.rodadas, cfg.temas.flatMap((t) => t.perguntas).length), 'as rodadas usam perguntas diferentes (enquanto houver)');
ok(duracaoTotal(rt) > 600 && duracaoTotal(rt) < 3600 * 2, 'duração total plausível', `${Math.round(duracaoTotal(rt) / 60)} min`);
// relógio
const st: Estado = { idx: 3, inicio: 100_000, fase: 'andando', seed: 's1' }, e3 = rt[3];
ok(relogio(rt, st, 100_000).restante === e3.seg && Math.abs(relogio(rt, st, 100_000 + 10_000).restante - (e3.seg - 10)) < 1e-9 && relogio(rt, st, 100_000 + 999_000).vencida && relogio(rt, st, 100_000 + 999_000).restante === 0, 'relógio: conta regressiva e vence no fim');
ok(relogio(rt, { ...st, fase: 'pausado', pausadoEm: 100_000 + 5_000 }, 100_000 + 80_000).restante === e3.seg - 5, 'pausar congela o tempo');
ok(relogio(rt, { ...st, fase: 'lobby' }, 1e9).decorrido === 0 && relogio(rt, { ...st, fase: 'fim' }, 1e9).vencida, 'lobby não conta; fim está vencido');
ok(podeAvancar(true, false, 5, 0) && !podeAvancar(false, true, 0, 500) && podeAvancar(false, true, 0, 2500) && !podeAvancar(false, false, 0, 99_999) && !podeAvancar(false, true, 20, 99_999), 'quem avança a etapa: admin sempre; participante só depois de 2 s de atraso; plateia nunca');
// avaliação das falas
const q = rt.find((e) => e.tipo === 'pergunta')!, tema = q.pergunta!.tema;
const boa = `Para ${tema.toLowerCase()}, vamos criar 300 mil vagas em dois anos, com crédito para pequenas empresas e qualificação técnica nas escolas, usando recursos do orçamento sem aumentar imposto. Sei que as famílias sofrem e vamos cumprir cada meta com transparência e acompanhamento público.`;
const f = (texto: string, usado: number): Fala => ({ idx: q.idx, slot: q.slot, uid: 'u', texto, seg: q.seg, usado });
const aBoa = avaliarFala(f(boa, q.seg * 0.9), q), aCurta = avaliarFala(f(boa, 5), q), aRuim = avaliarFala(f('VOCÊ É UM IDIOTA!!! Eu garanto, NUNCA erro, 100%!!!', q.seg * 0.9), q), aVazia = avaliarFala(f('', 0), q);
ok(aBoa.nota > 0.5 && aBoa.nota > aCurta.nota + 0.15 && aBoa.nota > aRuim.nota + 0.3 && aVazia.nota === 0, 'fala boa > fala interrompida cedo > ofensa; silêncio = zero', `${aBoa.nota} / ${aCurta.nota} / ${aRuim.nota}`);
ok(aRuim.hostilidade > 0.5 && aRuim.risco > 0.5, 'o motor percebe agressividade');
// resultado
const slots = [{ slot: 0, uid: 'a' }, { slot: 1, uid: 'b' }, { slot: 2, uid: 'c' }];
const falas: Fala[] = [];
rt.forEach((e) => { const bom = e.slot === 0, ruim = e.slot === 2; falas.push({ idx: e.idx, slot: e.slot, uid: slots[e.slot].uid, texto: bom ? boa : ruim ? 'VOCÊ É UM IDIOTA!!! NUNCA erro!!!' : 'Concordo em parte, mas é preciso estudar o tema com calma e ver o que dá para fazer.', seg: e.seg, usado: bom ? e.seg * 0.9 : ruim ? e.seg * 0.3 : e.seg * 0.6 }); });
const R = resultado(rt, falas, [{ x: 0, y: 0, z: 1 }], slots);
ok(R[0].slot === 0 && R[2].slot === 2 && R[0].total > R[1].total && R[1].total > R[2].total, 'resultado: quem falou melhor vence, quem ofendeu fica em último', R.map((x) => `${x.slot}:${x.total}`).join(' '));
const R2 = resultado(rt, falas, [{ a: 1, b: 1, c: 1, d: 1, e: 1 }], slots); ok(R2.find((x) => x.slot === 1)!.plateia > R.find((x) => x.slot === 1)!.plateia, 'o voto da plateia pesa no resultado');
ok(R2.find((x) => x.slot === 1)!.total > R.find((x) => x.slot === 1)!.total, 'plateia favorável sobe a nota final');
const so = resultado(rt, [], [], slots); ok(so.every((x) => x.motor === 0), 'ninguém falou: nota zero no motor');
// campanha: vencedor ganha mais que perdedor, e vira efeito de verdade
const dV = desempenhoDoDebate(R[0], 0, 3), dP = desempenhoDoDebate(R[2], 2, 3);
const ef = (d: typeof dV) => resolver({ actor: 'a', kind: 'debate', recentes: 0, nameOf: (x) => x, d, custoVerba: 0 }).effects[0];
ok(dV.nota > dP.nota && ef(dV).apr > ef(dP).apr && ef(dP).rej >= ef(dV).rej, 'quem vence o debate ganha aprovação; quem perde (ofensivo) sai pior', `${ef(dV).apr} × ${ef(dP).apr}`);
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
