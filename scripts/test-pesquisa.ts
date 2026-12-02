import { runPoll, INSTITUTES, type PollCtx } from '../lib/polls';
import { generateRaces } from '../lib/generate';
import type { Races } from '../lib/types';

let fails = 0; const ok = (c: boolean, m: string, d = '') => { console.log(`${c ? '✔' : '✘'} ${m} ${d}`); if (!c) fails++; };
const presidente = [
  { id: 'a', name: 'Ana Lima', number: '13', party: 'FPS', color: '#e5484d', ideology: -0.6 },
  { id: 'b', name: 'Bruno Reis', number: '22', party: 'FRP', color: '#4b7bec', ideology: 0.7 },
  { id: 'c', name: 'Carla Dias', number: '33', party: 'PDM', color: '#f5c542', ideology: 0 },
];
const races: Races = { presidente, ...generateRaces({ seed: 7, govPerState: 4, senPerState: 4 }), senSeats: 2 };
const inst = INSTITUTES[0].id, spec = { instituteId: inst, office: 'presidente' as const, n: 2500, contractor: 'Teste' };
const base: PollCtx = { races, round: 1, now: 1_800_000_000_000 };

const { poll, interviews } = runPoll(spec, base);
const keys = poll.blocks.map((b) => b.key);
ok(!keys.includes('espontanea') && keys[0] === 'estimulada' && keys.includes('rejeicao') && keys.some((k) => k.startsWith('segundo')), 'pesquisa tem UMA pergunta de voto (sem espontânea), rejeição e 2º turno', keys.join(','));
ok(poll.blocks[0].question.includes('fosse hoje, em quem você votaria'), 'a pergunta é “Se a eleição fosse hoje, em quem você votaria?”');
ok(!keys.includes('governo') && !poll.blocks.some((b) => b.key === 'governo'), 'sem governo ativo não há bloco de governo');
const voteOf = interviews.filter((i) => i.answer !== 'bn' && i.answer !== 'ns');
ok(voteOf.every((i) => !i.rej.includes(i.answer)), 'ninguém rejeita o candidato em quem votou', `${voteOf.length} votantes`);
// 1º turno × 2º turno: o confronto top-2 não pode “perder” eleitores dos dois
const est = poll.blocks[0], s0 = poll.blocks.find((b) => b.key === 'segundo0')!;
const sumEst = (ids: string[]) => ids.reduce((a, id) => a + (est.items.find((i) => i.id === id)?.pct ?? 0), 0), ids0 = s0.items.map((i) => i.id);
ok(s0.items[0].pct + s0.items[1].pct > sumEst(ids0), '2º turno: os dois finalistas somam mais que no 1º turno (votos migram dos eliminados)', `${s0.items.map((i) => i.pct).join('+')} vs ${sumEst(ids0).toFixed(1)}`);
// quem rejeita um finalista vota no outro: rejeição alta ⇒ 2º turno baixo
const rej = poll.blocks.find((b) => b.key === 'rejeicao')!, rejOf = (id: string) => rej.items.find((i) => i.id === id)!.pct, p2 = (id: string) => s0.items.find((i) => i.id === id)!.pct;
const [x, y] = ids0; ok((rejOf(x) - rejOf(y)) * (p2(x) - p2(y)) <= 0 || Math.abs(p2(x) - p2(y)) < 4, 'quem tem mais rejeição não leva vantagem no 2º turno', `rej ${rejOf(x)}/${rejOf(y)} · 2ºT ${p2(x)}/${p2(y)}`);
const sum = (b: typeof est) => b.items.reduce((a, i) => a + i.pct, 0) + b.extras.reduce((a, e) => a + e.pct, 0); ok(Math.abs(sum(est) - 100) < 1.5 && Math.abs(sum(s0) - 100) < 1.5, 'voto e 2º turno somam ~100%', `${sum(est).toFixed(1)} / ${sum(s0).toFixed(1)}`);

// governo ativo: avaliação e rejeição do governo, ligadas ao humor do país
const gov = (mood: number) => runPoll(spec, { ...base, governo: { nome: 'Ana Lima', ideology: -0.6, mood } }).poll;
const g1 = gov(0.8), g2 = gov(-0.8), gb = (p: typeof g1) => p.blocks.find((b) => b.key === 'governo')!, ex = (p: typeof g1, l: RegExp) => gb(p).extras.find((e) => l.test(e.label))!.pct;
ok(!!gb(g1) && gb(g1).items.length === 5 && Math.abs(gb(g1).extras.reduce((a, e) => a + e.pct, 0) - 100) < 1.5, 'com governo ativo a pesquisa avalia o governo (ótimo…péssimo + aprova/desaprova)');
ok(ex(g1, /^Aprova/) - ex(g2, /^Aprova/) > 25, 'humor bom ⇒ muito mais aprovação que humor ruim', `${ex(g1, /^Aprova/)}% × ${ex(g2, /^Aprova/)}%`);
ok(ex(g2, /Desaprova/) > ex(g1, /Desaprova/) + 25, 'a rejeição do governo sobe quando o humor cai');
ok(g1.plus!.govApproval.approve === ex(g1, /^Aprova/) || Math.abs(g1.plus!.govApproval.approve - ex(g1, /^Aprova/)) <= 3, 'a aprovação do painel “por grupo” bate com o bloco do governo', `${g1.plus!.govApproval.approve} ~ ${ex(g1, /^Aprova/)}`);
// determinismo
ok(JSON.stringify(runPoll(spec, base).poll.blocks) === JSON.stringify(poll.blocks), 'mesma semente ⇒ mesma pesquisa');
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
