/** Teste de ponta a ponta do que é NOVO: cronograma, motor de candidaturas, cédula → contagem → plano → apuração no ritmo dos EUA, Gabinete. */
import { ApurationEngine, COUNT_HOURS } from '../lib/engine/ApurationEngine';
import { judgeCandidacies, normalize, validateInput, type Candidacy } from '../lib/candidacy';
import { blocksOf, daysOf, stageAt, validateAgenda } from '../lib/cronograma';
import { discordPayload, validateAto, whatsappText, canalProblem, KIND, type Ato } from '../lib/gabinete';
import { finalOpinion, planDoc, tallyBallots } from '../lib/freeze';
import { tabelaMono } from '../lib/gabinete';
import { approvalFrom, pollsOpinion, realFrom, type Answer, type Survey } from '../lib/survey';
import { anuncioPayload, anuncioProblem, newAnuncio } from '../lib/anuncio';
import { planFrom, DEFAULT_WEIGHTS, type Meta } from '../lib/store';

let fails = 0; const ok = (c: boolean, m: string) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fails++; };
const T0 = Date.UTC(2026, 10, 5, 12), H = 3_600_000;

// 1) cronograma
const ag = { regStart: T0, regEnd: T0 + 24 * H, campStart: T0 + 24 * H, campEnd: T0 + 72 * H, voteStart: T0 + 82 * H, voteEnd: T0 + 90 * H, countStart: T0 + 90.5 * H };
ok(validateAgenda(ag) === null, 'agenda válida');
ok(validateAgenda({ ...ag, countStart: ag.voteEnd - 1 }) !== null, 'apuração não pode começar antes de a urna fechar');
ok(validateAgenda({ ...ag, campStart: ag.regEnd - 1 }) !== null, 'campanha só depois do registro');
const stages = [[T0 - 1, 'antes'], [T0 + H, 'registro'], [T0 + 30 * H, 'campanha'], [T0 + 75 * H, 'pos_campanha'], [T0 + 85 * H, 'votacao'], [T0 + 90.2 * H, 'entre'], [T0 + 91 * H, 'apuracao']] as const;
ok(stages.every(([t, s]) => stageAt(ag, t) === s), 'fases mudam pelo relógio');
ok(stageAt(ag, T0 + 200 * H, T0 + 100 * H) === 'encerrada', 'encerrada só depois do fim da contagem');
ok(daysOf(blocksOf(ag), T0).length >= 7, 'calendário monta os dias');

// 2) motor de candidaturas
const prof = { name: 'Fulano de Tal', thumb: 'data:image/jpeg;base64,AAAA', photo: 'data:image/jpeg;base64,AAAA', uf: 'SP' };
const mk = (i: number, o: Partial<Candidacy> = {}): Candidacy => ({ ...normalize(`uid${i}xxxxxxxx`, { office: 'presidente', number: String(10 + i), party: 'PDM', partyName: '', color: '#123456', ideology: 0, slogan: '' }, { ...prof, name: `Candidato ${i}` }, T0 + i), ...o });
ok(validateInput({ office: 'presidente', number: '1', party: 'PDM', partyName: '', color: '#123456', ideology: 0, slogan: '' }, prof) !== null, 'número com dígitos errados é recusado');
ok(validateInput({ office: 'presidente', number: '13', party: 'PDM', partyName: '', color: '#123456', ideology: 0, slogan: '' }, { name: 'Ana', uf: 'SP' }) !== null, 'sem foto não se candidata');
const list = [mk(1), mk(2), mk(3, { number: '11' }), { ...mk(4), thumb: undefined }, mk(5, { office: 'governador', uf: 'SP', number: '20' })];
const J = judgeCandidacies(list);
ok(J.verdicts.uid1xxxxxxxx.status === 'deferida' && J.verdicts.uid2xxxxxxxx.status === 'deferida', 'deferidas');
ok(J.verdicts.uid3xxxxxxxx.status === 'indeferida' && /11/.test(J.verdicts.uid3xxxxxxxx.reason ?? ''), 'número repetido: quem registrou depois é indeferido');
ok(J.verdicts.uid4xxxxxxxx.status === 'indeferida', 'sem foto: indeferida');
ok(J.races.presidente.length === 2 && J.warnings.some((w) => /Governador/.test(w)), 'presidente monta; governador com 1 candidato fica de fora com aviso');
ok(J.races.presidente.every((c) => c.uid && c.photo), 'candidato liga ao dono e à foto');

// 3) cédulas → plano → apuração
const [a, b] = J.races.presidente;
const ballots = [...Array(30)].map((_, i) => `${i % 3 ? a.id : b.id}|||||SP`).concat(['BRANCO|||||SP', 'NULO|||||SP', `${a.id}|||||RJ`, 'lixo|||||SP']);
const t = tallyBallots(J.races, ballots);
ok(t.playersVoted === ballots.length && t.realVotes[a.id] > t.realVotes[b.id] && t.realVotes['~b:presidente'] === 1 && t.realVotes['~n:presidente'] === 1, 'contagem das cédulas (branco e nulo contados; id desconhecido descartado)');
const meta: Meta = { round: 1, ...ag, racesJson: JSON.stringify(J.races) };
const plan = planDoc({ races: J.races, ballots, playersTotal: 12, salt: 777 });
ok(plan.weights.players === 0.2, 'peso dos jogadores = 20% (resto é eleitorado simulado)');
const ep = planFrom('t', meta, J.races, plan as never), eng = ApurationEngine.create(ep), D = ep.config.schedule.countEnd - ag.countStart;
ok(D >= COUNT_HOURS.min * H && D <= COUNT_HOURS.max * H, `duração sorteada pela semente: ${(D / H).toFixed(1)} h (entre ${COUNT_HOURS.min} e ${COUNT_HOURS.max})`);
ok(planFrom('t', meta, J.races, plan as never).config.schedule.countEnd === ep.config.schedule.countEnd, 'duração é determinística (todo navegador chega ao mesmo fim)');
const at = (f: number) => eng.at(ag.countStart + f * D);
const pts = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => at(f).apuradoPct);
console.log('   % apurado em 10/30/50/70/90% do tempo:', pts.join(' / '));
ok(pts[0] < 15 && pts[1] < 60 && pts[2] < 85 && pts[4] < 99.5 && pts.every((v, i) => i === 0 || v >= pts[i - 1]), 'curva lenta, crescente e com cauda longa (nunca 100% antes do fim)');
ok(at(1).apuradoPct <= 100 && eng.at(ep.config.schedule.countEnd + 1).finished && eng.at(ep.config.schedule.countEnd + 1).apuradoPct === 100, '100% só no fim');
const fin = eng.at(ep.config.schedule.countEnd + 1);
ok(fin.outcome?.kind === 'elected' || fin.outcome?.kind === 'runoff', `desfecho: ${fin.outcome?.kind}`);
ok(eng.at(ag.countStart + 1000).totalVotes > 0, 'motor funciona com só 2 candidatos reais');

// 4) gabinete
const ato: Ato = { id: 'x1', kind: 'decreto', at: T0, year: 2026, number: 7, title: 'Institui o Programa X', ementa: 'Cria o programa.', body: 'Texto com **negrito**.', articles: ['Fica instituído.', 'Vigência imediata.'], vigencia: 'Imediata', by: { uid: 'u', name: 'Lorenzo', cargo: 'Presidente' } };
ok(validateAto(ato) === null && validateAto({ ...ato, title: '' }) !== null && validateAto({ ...ato, articles: [''] }) !== null, 'validação do ato');
const dp = discordPayload(ato, { url: 'https://x.app', orgName: 'Gov', brasao: 'https://x.app/logo.png' }), e = dp.embeds[0];
ok(e.color === KIND.decreto.color && e.title!.includes('Decreto nº 007/2026') && e.description.includes('**Art. 1º**') && e.fields!.length >= 3 && e.description.length <= 4000, 'embed do Discord (cor, título, artigos, campos)');
ok(dp.allowed_mentions.parse.length === 0, 'embed sem menção em massa por padrão');
const wa = whatsappText(ato, { url: 'https://x.app', orgName: 'Gov' });
ok(wa.includes('*DECRETO Nº 007/2026*') && wa.includes('Art. 1º') && wa.length < 4000, 'texto do WhatsApp');
ok(canalProblem({ id: '1', kind: 'discord', name: 'x', url: 'https://discord.com/api/webhooks/123456/abc-DEF_1' }) === null && canalProblem({ id: '1', kind: 'discord', name: 'x', url: 'https://evil.com/api/webhooks/1/a' }) !== null, 'só aceita webhook do Discord de verdade');
// 5) cargos da temporada: o motor indefere cargo que não está em disputa
const J2 = judgeCandidacies(list, 2, ['presidente']);
ok(J2.verdicts.uid5xxxxxxxx.status === 'indeferida' && /não está em disputa/.test(J2.verdicts.uid5xxxxxxxx.reason ?? ''), 'candidatura a cargo fora da temporada é indeferida');
ok(Object.keys(J2.races.governador).length === 0, 'só os cargos escolhidos entram nas listas');

// 6) WhatsApp / Discord estruturados (formato dos prints)
const est: Ato = { ...ato, secoes: [{ titulo: 'Primeira sondagem - Hoje 15h', grupos: [{ subtitulo: 'Instabilidade muito alta:', itens: [{ rotulo: 'CAPE SFC: 2565 J/kg', texto: 'energia de sobra' }] }], notas: ['*Tradução:* tem energia pra fazer pancada forte.'] }], tabela: { titulo: 'Resumo pra você', colunas: ['', '15h', '21h'], linhas: [['CAPE', '2565', '2398'], ['Principal risco', 'Granizo / Vento', 'Tornado fraco']] }, conclusao: 'A noite é mais favorável.', fecho: 'Você tá pensando em caçar hoje?' };
const w2 = whatsappText(est, { url: '', orgName: 'Gov' }), d2 = discordPayload(est, { url: '', orgName: 'Gov' }).embeds[0].description;
ok(w2.includes('*1. Primeira sondagem - Hoje 15h*') && w2.includes('• *CAPE SFC: 2565 J/kg* - energia de sobra') && w2.includes('*Resumo pra você*') && w2.includes('*Conclusão:*') && /```\n[^`]*│[^`]*\n```/.test(w2), 'WhatsApp: seções numeradas, tópicos em negrito, tabela monoespaçada e conclusão');
ok(d2.includes('### 1. Primeira sondagem') && d2.includes('• **CAPE SFC: 2565 J/kg** — energia de sobra') && d2.includes('```'), 'Discord: mesma estrutura');
ok(tabelaMono(est.tabela!).split('\n').every((l) => l.length <= 36), 'a tabela cabe na tela do celular');

// 7) anúncio geral (print de referência)
const an = newAnuncio(); an.botoes = an.botoes.map((b) => ({ ...b, url: 'https://x.app/urna' }));
const ap = anuncioPayload(an, { url: 'https://x.app', orgName: 'Gov' });
ok(anuncioProblem(an) === null && ap.content === '@everyone' && ap.embeds[0].color === 0xdc2626 && ap.embeds[0].image!.url.startsWith('https://x.app/api/anuncio-banner?') && ap.embeds[0].description.includes('[🗳️ Votar agora ↗](https://x.app/urna)'), 'anúncio: menção, barra vermelha, banner gerado e botões como links');
ok(anuncioPayload({ ...an, botoesModo: 'reais' }, { url: 'https://x.app', orgName: 'Gov' }, { reais: true }).components!.length === 1, 'anúncio: botões reais do Discord');
ok(anuncioProblem({ ...an, botoes: [{ emoji: '', rotulo: 'x', url: 'http://inseguro' }] }) !== null, 'botão sem https é recusado');

// 8) pesquisas → motor
const sv: Survey = { id: 's1', kind: 'intencao', title: 't', instituteId: 'datafolha', contractor: '', office: 'presidente', round: 1, opens: T0, closes: T0 + H, target: 10, createdAt: T0, cands: [a.id, b.id] };
const mkA = (est: string, rej: string[], certeza: Answer['certeza']): Answer => ({ spont: '', est, rej, certeza, motivos: [], demo: {} });
const ans: Answer[] = [...[...Array(7)].map(() => mkA(a.id, [b.id], 'decidido')), ...[...Array(3)].map(() => mkA(b.id, [], 'pode_mudar')), mkA('BRANCO', [], 'decidido')];
const rv = realFrom(ans); ok(rv.counts[a.id] === 7 && rv.counts[b.id] === 3 && rv.bn === 1, 'respostas viram votos reais para a pesquisa');
const apv = approvalFrom({ ...sv, kind: 'aprovacao' }, [{ ...ans[0], aprova: 'aprova', aval: 'bom' }, { ...ans[0], aprova: 'aprova', aval: 'otimo' }, { ...ans[0], aprova: 'desaprova', aval: 'ruim' }], T0);
ok(Math.abs(apv.aprova - 66.7) < 0.1 && apv.desaprova === 33.3, 'aprovação do governo calculada');
const op = pollsOpinion([], [apv], J.races, T0); ok(!!op && (op.national ?? 0) > 0, 'aprovação alta do governo melhora o humor nacional');
const fo = finalOpinion({ campanha: { x: { json: JSON.stringify({ id: 'x', uid: 'u', at: T0, kind: 'comicio', actor: a.id, uf: 'SP', out: { effects: [{ id: a.id, exp: 20, apr: 10, rej: 0, uf: 'SP' }], verba: -10, title: '', text: '', flags: [] } }) } }, polls: null, approvals: null, races: J.races, at: T0 + H });
ok((fo?.metrics?.[a.id]?.know ?? 0) > (fo?.metrics?.[b.id]?.know ?? 0) && (fo?.metrics?.[a.id]?.approval ?? 0) > (fo?.metrics?.[b.id]?.approval ?? 0), 'a campanha entra na opinião final do motor (como métricas)');
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
