import { drawProfile, personalLean, SEGMENTS, SEG_LABEL, type Profile, type SegKey } from './demog';
import { gaussian, hashSeed, mulberry32 } from './engine/prng';
import { norm } from './engine/math';
import { expectedShares, nationalExpected, racesFor, stateLean } from './opinion';
import type { UF } from './states';
import type { Candidate, Office, Opinion, Races, Transfer } from './types';
import { buildPlus, type PollPlus } from './pollPlus';
import type { PollBasis } from './pollBasis';

/**
 * PESQUISAS ELEITORAIS — modeladas nas fichas técnicas públicas dos institutos brasileiros (parâmetros abaixo vêm de pesquisas
 * registradas no TSE em 2022–2026): tamanho da amostra, método de coleta, número de municípios, margem de erro (95% de confiança,
 * erro = 1,96·√(0,25/n)), registro "BR-00000/2026" (nacional) ou "UF-00000/2026" (estadual), contratante, período de campo e
 * as perguntas de sempre: espontânea, estimulada, rejeição, 2º turno, certeza do voto e cruzamentos por segmento.
 * A pesquisa gerada é FICTÍCIA (RP): ela parte da mesma opinião esperada que alimenta o resultado, então "acerta" com erro realista.
 */
export type Method = 'fluxo' | 'domiciliar' | 'telefone' | 'online';
export interface Institute {
  id: string; name: string; method: Method; methodText: string; unit: string; stages: string[]; nationalN: number; stateN: number; nationalMuni: number; stateMuni: number;
  /** % de "não sabe" na estimulada; viés de casa (desvio) e casas decimais que o instituto publica */ undecided: number; houseSd: number; decimals: 0 | 1; weighting: string; audit?: string; minutes: number;
}
export const INSTITUTES: Institute[] = [
  { id: 'datafolha', name: 'Datafolha', method: 'fluxo', methodText: 'Entrevistas presenciais, em pontos de fluxo populacional, com questionário estruturado aplicado em tablet.', unit: 'pontos de fluxo', stages: ['Abordagem em ponto de fluxo', 'Cotas de sexo e idade', 'Questionário no tablet', 'Conferência da supervisão'], nationalN: 2002, stateN: 1204, nationalMuni: 113, stateMuni: 36, undecided: 0.04, houseSd: 0.008, decimals: 0, weighting: 'Amostra estratificada por porte de município e sexo/idade, ponderada por escolaridade e região segundo IBGE/TSE.', minutes: 25 },
  { id: 'quaest', name: 'Quaest', method: 'domiciliar', methodText: 'Entrevistas presenciais domiciliares, com amostra probabilística de domicílios.', unit: 'domicílios', stages: ['Sorteio do domicílio', 'Visita do entrevistador', 'Questionário domiciliar', 'Checagem de campo'], nationalN: 2004, stateN: 1002, nationalMuni: 120, stateMuni: 28, undecided: 0.045, houseSd: 0.01, decimals: 0, weighting: 'Ponderação por sexo, idade, escolaridade, renda e região, com base no IBGE e no TSE.', minutes: 22 },
  { id: 'ipec', name: 'Ipec', method: 'domiciliar', methodText: 'Entrevistas presenciais domiciliares, com cotas de sexo, idade, ocupação e escolaridade.', unit: 'domicílios', stages: ['Seleção do setor censitário', 'Visita ao domicílio', 'Aplicação das cotas', 'Revisão do questionário'], nationalN: 2000, stateN: 1200, nationalMuni: 130, stateMuni: 32, undecided: 0.045, houseSd: 0.01, decimals: 0, weighting: 'Cotas por sexo, idade, ocupação e escolaridade, calibradas pelo IBGE.', minutes: 20 },
  { id: 'atlasintel', name: 'AtlasIntel', method: 'online', methodText: 'Recrutamento digital aleatório (RDR): convites por meio digital e questionário respondido online, com pós-estratificação.', unit: 'questionários online', stages: ['Recrutamento digital aleatório', 'Convite ao eleitor', 'Questionário online', 'Pós-estratificação'], nationalN: 3000, stateN: 1200, nationalMuni: 580, stateMuni: 90, undecided: 0.03, houseSd: 0.014, decimals: 1, weighting: 'Pós-estratificação por sexo, idade, escolaridade, renda, região e comportamento eleitoral anterior.', minutes: 12 },
  { id: 'parana', name: 'Paraná Pesquisas', method: 'domiciliar', methodText: 'Entrevistas pessoais domiciliares, por amostragem proporcional ao tamanho (PPT), com auditoria de parte das entrevistas.', unit: 'domicílios', stages: ['Sorteio por PPT', 'Entrevista pessoal', 'Questionário domiciliar', 'Auditoria de campo'], nationalN: 2020, stateN: 1500, nationalMuni: 160, stateMuni: 55, undecided: 0.035, houseSd: 0.014, decimals: 1, weighting: 'Ponderação por gênero, idade, escolaridade e renda familiar.', audit: 'Auditoria de pelo menos 30% das entrevistas.', minutes: 18 },
  { id: 'poderdata', name: 'PoderData', method: 'telefone', methodText: 'Entrevistas telefônicas automatizadas (URA), com sorteio de números de telefone fixo e celular.', unit: 'ligações', stages: ['Sorteio dos números', 'Ligação automatizada (URA)', 'Respostas pelo teclado', 'Validação das respostas'], nationalN: 2400, stateN: 1500, nationalMuni: 680, stateMuni: 60, undecided: 0.05, houseSd: 0.012, decimals: 1, weighting: 'Ponderação por sexo, idade, escolaridade e região de acordo com o IBGE.', minutes: 8 },
];
export const INSTITUTE = Object.fromEntries(INSTITUTES.map((i) => [i.id, i])) as Record<string, Institute>;

export interface PollItem { id: string; label: string; party?: string; color: string; photo?: string; pct: number; /** variação sobre a pesquisa anterior do mesmo instituto */ delta?: number }
export interface Block { key: string; title: string; subtitle: string; question: string; items: PollItem[]; extras: { label: string; pct: number }[]; valid?: PollItem[] }
export interface SegTable { key: SegKey; label: string; rows: { cat: string; n: number; values: number[]; ns: number }[] }
export interface Poll {
  id: string; createdAt: number; instituteId: string; office: Office; uf?: UF; scope: string; round: 1 | 2; n: number; margin: number; marginText: string; confidence: 95;
  registry: string; registeredAt: number; fieldStart: number; fieldEnd: number; contractor: string; municipalities: number; blocks: Block[]; seg: { cols: { id: string; label: string; color: string }[]; tables: SegTable[] };
  certeza: { decided: number; mayChange: number }; trendNote?: string;
  /** matrizes por grupo de eleitores e por estado, conhecimento e avaliação do governo (ausente em pesquisas só com o Forms) */ plus?: PollPlus;
  /** retrato real do jogo na hora da pesquisa (ações de campanha, governo): ver lib/pollBasis.ts */ basis?: PollBasis;
  /** de onde vieram as respostas: jogadores reais (Forms) e/ou cidadãos simulados (NPCs) */ sources?: { forms: number; npc: number; weight: number; formsUrl?: string };
}
export interface Interview { n: number; p: Profile; answer: string; rej: string[]; secs: number }
export interface PollSpec { instituteId: string; office: Office; uf?: UF; n?: number; contractor?: string }
export interface PollCtx { races: Races; opinion?: Opinion; round: 1 | 2; now: number; previous?: Poll[]; contractor?: string; /** 2º turno: de onde vêm os votos dos eliminados (mesma base do resultado) */ transfer?: Transfer;
  /** respostas REAIS dos jogadores (Forms): somadas à estimulada com o peso `weight` (0–1 = fatia delas no resultado) */ real?: RealVotes;
  /** base real (campanha) gravada junto com a pesquisa; o conhecimento dos candidatos nunca fica abaixo do que a campanha já construiu */ basis?: PollBasis;
  /** governo ativo (se houver): a pesquisa passa a avaliar o governo e a “rejeição do governo” */ governo?: GovCtx }
export interface RealVotes { counts: Record<string, number>; bn: number; ns: number; weight: number; formsUrl?: string }

const gauss = (key: string) => gaussian(mulberry32(hashSeed(key)));
const KAPPA = 0.8; // quanto a posição política da pessoa a aproxima ou afasta de cada candidato
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const OFFICE_LABEL: Record<Office, string> = { presidente: 'presidente', governador: 'governador', senador: 'senador' };

/** Arredonda uma lista de % na precisão do instituto sem perder a soma (método do maior resto). */
function roundPct(vals: number[], dec: 0 | 1): number[] {
  const f = dec === 1 ? 10 : 1, target = Math.round(vals.reduce((a, b) => a + b, 0) * f), fl = vals.map((v) => Math.floor(v * f)), rem = target - fl.reduce((a, b) => a + b, 0);
  vals.map((v, i) => [v * f - fl[i], i] as const).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, rem)).forEach(([, i]) => fl[i]++);
  return fl.map((x) => x / f);
}
export const marginOf = (n: number) => 196 * Math.sqrt(0.25 / n);

/** o governo ativo, para a pesquisa avaliar (humor = aprovação esperada de −1 a +1, vinda das ações, da economia e das crises do governante) */
export interface GovCtx { nome: string; ideology: number; mood: number }
const govBlock = (nome: string, g: number[], a: number, d: number, ns: number, n: number, dec: 0 | 1): Block => {
  const pc = (v: number, t: number) => (dec ? Math.round((v / Math.max(1, t)) * 1000) / 10 : Math.round((v / Math.max(1, t)) * 100)), tot = Math.max(1, a + d + ns), col = ['#16a34a', '#84cc16', '#eab308', '#f97316', '#dc2626'], lab = ['Ótimo', 'Bom', 'Regular', 'Ruim', 'Péssimo'];
  return { key: 'governo', title: `Avaliação do governo ${nome}`, subtitle: 'Resposta única, em %', question: `Como você avalia o governo de ${nome}?`, items: lab.map((l, i) => ({ id: `gov${i}`, label: l, party: '', color: col[i], pct: pc(g[i], n) })), extras: [{ label: 'Aprova', pct: pc(a, tot) }, { label: 'Desaprova (rejeição do governo)', pct: pc(d, tot) }, { label: 'Não sabe', pct: pc(ns, tot) }] };
};
export function runPoll(spec: PollSpec, ctx: PollCtx): { poll: Poll; interviews: Interview[] } {
  const inst = INSTITUTE[spec.instituteId], cands = racesFor(ctx.races, spec.office, spec.uf);
  if (!inst) throw new Error('Instituto desconhecido.');
  if (cands.length < 2) throw new Error(spec.office === 'presidente' ? 'Cadastre ao menos 2 presidenciáveis.' : 'Escolha um estado com pelo menos 2 candidatos.');
  const national = spec.office === 'presidente' && !spec.uf, n = spec.n ?? (national ? inst.nationalN : inst.stateN), muni = national ? inst.nationalMuni : inst.stateMuni, key = `${inst.id}|${ctx.now}|${spec.office}|${spec.uf ?? 'BR'}`;
  const rng = mulberry32(hashSeed(key)), seats = spec.office === 'senador' ? ctx.races.senSeats : 1;

  // 1) a "verdade" por trás da pesquisa: a opinião esperada (com o momento dos fatos) + o viés de casa do instituto
  let T = national ? nationalExpected(cands, ctx.opinion, ctx.round, ctx.transfer) : expectedShares(cands, { office: spec.office, uf: spec.uf!, opinion: ctx.opinion, round: ctx.round, seats, transfer: ctx.transfer });
  T = norm(T.map((t, i) => t * Math.exp(gauss(`house|${inst.id}|${cands[i].id}`) * inst.houseSd * 6)));
  const ideo = cands.map((c) => c.ideology ?? 0);

  // 2) calibração: a média das probabilidades individuais (que variam com o perfil) precisa devolver T
  const pop = mulberry32(hashSeed(`pop|${key}`)), prof = Array.from({ length: 1400 }, () => drawProfile(pop, spec.uf)), lam = prof.map((p) => personalLean(pop, stateLean(p.uf), p, 0.28)), a = cands.map(() => 0);
  const probs = (l: number) => { const e = cands.map((_, i) => Math.exp(a[i] + Math.log(Math.max(T[i], 1e-4)) - KAPPA * Math.abs(ideo[i] - l))); return norm(e); };
  for (let it = 0; it < 30; it++) { const avg = cands.map(() => 0); lam.forEach((l) => probs(l).forEach((p, i) => (avg[i] += p / lam.length))); a.forEach((_, i) => (a[i] += Math.log(Math.max(T[i], 1e-4)) - Math.log(Math.max(avg[i], 1e-6)))); }

  // 3) as entrevistas, uma a uma (a mesma pessoa responde a todas as perguntas: estimulada, rejeição, 2º turno…)
  const order = [...T.keys()].sort((x, y) => T[y] - T[x]), pairs: [number, number][] = cands.length === 2 ? [[order[0], order[1]]] : [[order[0], order[1]], [order[0], order[2]], [order[1], order[2]]];
  const K = cands.length, est = new Array(K + 2).fill(0), rej = new Array(K + 3).fill(0), sec = pairs.map(() => new Array(4).fill(0)), cert = [0, 0], govN = [0, 0, 0, 0, 0]; let govA = 0, govD = 0, govNS = 0;
  const segKeys: SegKey[] = ['sexo', 'faixa', 'escolaridade', 'renda', 'regiao', 'religiao'], seg: Record<string, { n: number; v: number[] }> = {}, interviews: Interview[] = [];
  const cat = (k: SegKey, p: Profile) => (k === 'regiao' ? p.regiao : (p as unknown as Record<string, string>)[k]);
  for (let i = 0; i < n; i++) {
    const p = drawProfile(rng, spec.uf), l = personalLean(rng, stateLean(p.uf), p, 0.28), pr = probs(l), low = p.escolaridade === 'Fundamental' ? 1.35 : p.escolaridade === 'Superior' ? 0.7 : 1, old = p.idade >= 60 ? 1.2 : 1;
    // estimulada (resposta única): [candidatos..., branco/nulo/nenhum, não sabe]
    const pNS = Math.min(0.3, inst.undecided * low * old), pBN = 0.055 * (p.renda.startsWith('Até') ? 1.15 : 0.9), r = rng();
    const ans = r < pNS ? K + 1 : r < pNS + pBN ? K : (() => { let t = rng(), c = 0; for (; c < K - 1; c++) if ((t -= pr[c]) <= 0) break; return c; })();
    est[ans]++;
    // rejeição (resposta múltipla estimulada). Coerente com o voto: ninguém rejeita o candidato em quem votou
    const rj: string[] = [], rjIdx = new Set<number>(), rr = rng();
    if (ans >= K && rr < 0.04) { rej[K]++; cands.forEach((c, ci) => { rj.push(c.id); rjIdx.add(ci); }); } else if (rr < 0.04 + 0.08) rej[K + 1]++; else if (rr < 0.15) rej[K + 2]++;
    else { let any = false; cands.forEach((c, ci) => { if (ci === ans) return; const recog = Math.min(0.97, 0.4 + 1.3 * Math.sqrt(T[ci])), q = recog * sigmoid(3.2 * (Math.abs(ideo[ci] - l) - 0.62) - 1.2 * (ctx.opinion?.momentum[c.id] ?? 0) + 0.6); if (rng() < q) { rej[ci]++; rj.push(c.id); rjIdx.add(ci); any = true; } }); if (!any) rej[K + 1]++; }
    // 2º turno: derivado do MESMO eleitor (voto, rejeição e probabilidades): quem votou num dos dois fica com ele; quem rejeita um migra para o outro;
    // quem rejeita os dois anula ou fica indeciso. ~5% indecisos e ~7% branco/nulo nos demais.
    pairs.forEach(([x, y], si) => {
      const rs = rng(), rx = rjIdx.has(x), ry = rjIdx.has(y); let o: number;
      if (ans === x || ans === y) o = rs < 0.04 ? 3 : rs < 0.07 ? 2 : ans === x ? 0 : 1;
      else if (rx && ry) o = rs < 0.5 ? 2 : rs < 0.8 ? 3 : rng() < pr[x] / (pr[x] + pr[y]) ? 0 : 1;
      else if (rx !== ry) o = rs < 0.05 ? 3 : rs < 0.1 ? 2 : rs < 0.2 ? (rx ? 0 : 1) : rx ? 1 : 0;
      else o = rs < 0.05 ? 3 : rs < 0.12 ? 2 : rng() < pr[x] / (pr[x] + pr[y]) ? 0 : 1;
      sec[si][o]++;
    });
    // avaliação do governo (só quando há governo ativo): a mesma pessoa, pelo humor do país + a distância ideológica do governante
    if (ctx.governo) { const g = ctx.governo, z = 1.25 * g.mood - 1.1 * (Math.abs(g.ideology - l) - 0.55) + (rng() + rng() + rng() - 1.5) * 1.6; govN[z > 1.1 ? 0 : z > 0.35 ? 1 : z > -0.35 ? 2 : z > -1.1 ? 3 : 4]++; if (rng() < 0.04) govNS++; else if (z > 0.05) govA++; else govD++; }
    // certeza do voto de quem escolheu candidato
    if (ans < K) cert[rng() < Math.min(0.92, 0.55 + 0.45 * pr[ans] + (p.idade < 25 ? -0.06 : 0.02)) ? 0 : 1]++;
    segKeys.forEach((k) => { const c = cat(k, p), e = (seg[`${k}|${c}`] ??= { n: 0, v: new Array(K + 2).fill(0) }); e.n++; e.v[ans]++; });
    interviews.push({ n: i + 1, p, answer: ans < K ? cands[ans].id : ans === K ? 'bn' : 'ns', rej: rj, secs: Math.round(60 * inst.minutes * (0.7 + rng() * 0.6)) });
  }

  const estSim = est.slice(), knowSim = Object.fromEntries(cands.map((c, i) => [c.id, Math.round(((estSim[i] + rej[i]) / n) * 100)])); // conhece = votaria nele ou o rejeita (para rejeitar é preciso conhecer)

  // 3b) respostas REAIS dos jogadores (Forms) entram na estimulada com o peso escolhido pelo admin
  let realN = 0;
  if (ctx.real) { const rc = cands.map((c) => ctx.real!.counts[c.id] ?? 0); realN = rc.reduce((a, b) => a + b, 0) + ctx.real.bn + ctx.real.ns; if (realN > 0) { const w = Math.min(0.9, Math.max(0.02, ctx.real.weight)), mult = (w / (1 - w)) * n / realN; rc.forEach((v, i) => (est[i] += v * mult)); est[K] += ctx.real.bn * mult; est[K + 1] += ctx.real.ns * mult; } }

  // 4) compilação dos blocos (como no Datafolha: estimulada, espontânea, rejeição, 2º turno, certeza, cruzamentos)
  const prev = (ctx.previous ?? []).filter((q) => q.instituteId === inst.id && q.office === spec.office && q.uf === spec.uf && q.round === ctx.round).sort((x, y) => y.createdAt - x.createdAt)[0];
  const prevPct = Object.fromEntries((prev?.blocks.find((b) => b.key === 'estimulada')?.items ?? []).map((i) => [i.id, i.pct])), item = (c: Candidate, pct: number): PollItem => ({ id: c.id, label: c.name, party: c.party, color: c.color, photo: c.photo, pct });
  const mk = (counts: number[], extrasLabels: string[], dec: 0 | 1) => { const tot = counts.reduce((x, y) => x + y, 0), pcts = roundPct(counts.map((v) => (v / tot) * 100), dec); return { pcts, tot }; };
  const E = mk(est, ['', ''], inst.decimals), est_items = cands.map((c, i) => ({ ...item(c, E.pcts[i]), delta: prev && prevPct[c.id] !== undefined ? Math.round((E.pcts[i] - prevPct[c.id]) * 10) / 10 : undefined })).sort((x, y) => y.pct - x.pct);
  const validTot = est.slice(0, K).reduce((x, y) => x + y, 0), validP = roundPct(est.slice(0, K).map((v) => (v / validTot) * 100), inst.decimals), valid = cands.map((c, i) => item(c, validP[i])).sort((x, y) => y.pct - x.pct);
    const rejPct = rej.slice(0, K).map((v) => Math.round((v / n) * 1000) / 10 * (inst.decimals ? 1 : 1)), rj_items = cands.map((c, i) => ({ ...item(c, inst.decimals ? rejPct[i] : Math.round(rejPct[i])) })).sort((x, y) => y.pct - x.pct);
  const pc = (v: number) => (inst.decimals ? Math.round((v / n) * 1000) / 10 : Math.round((v / n) * 100));
  const scen: Block[] = pairs.map(([x, y], si) => { const q = mk(sec[si], [], inst.decimals); return { key: `segundo${si}`, title: `Segundo turno: ${cands[x].name} × ${cands[y].name}`, subtitle: 'Resposta estimulada e única, em %', question: `Se o segundo turno fosse entre ${cands[x].name} e ${cands[y].name}, em quem você votaria?`, items: [item(cands[x], q.pcts[0]), item(cands[y], q.pcts[1])], extras: [{ label: 'Branco/nulo/nenhum', pct: q.pcts[2] }, { label: 'Não sabe', pct: q.pcts[3] }] }; });
  const where = national ? 'Brasil' : spec.uf!;
  const blocks: Block[] = [
    { key: 'estimulada', title: `Intenção de voto para ${OFFICE_LABEL[spec.office]}${seats > 1 ? ' (1º voto)' : ''}`, subtitle: `Voto único, em % · ${where}`, question: `Se a eleição para ${OFFICE_LABEL[spec.office]} fosse hoje, em quem você votaria?`, items: est_items, extras: [{ label: 'Branco/nulo/nenhum', pct: E.pcts[K] }, { label: 'Não sabe', pct: E.pcts[K + 1] }], valid },
    { key: 'rejeicao', title: 'Rejeição', subtitle: `Estimulada e múltipla, em % · ${where}`, question: `Em quais desses candidatos você não votaria de jeito nenhum?`, items: rj_items, extras: [{ label: 'Rejeita todos', pct: pc(rej[K]) }, { label: 'Não rejeita nenhum', pct: pc(rej[K + 1]) }, { label: 'Não sabe', pct: pc(rej[K + 2]) }] },
    ...scen,
    ...(ctx.governo ? [govBlock(ctx.governo.nome, govN, govA, govD, govNS, n, inst.decimals)] : []),
  ];
  const cols = order.slice(0, 4).map((c) => ({ id: cands[c].id, label: cands[c].name, color: cands[c].color }));
  const tables: SegTable[] = segKeys.map((k) => ({
    key: k, label: SEG_LABEL[k],
    rows: (k === 'regiao' ? ['Norte/Centro-Oeste', 'Nordeste', 'Sudeste', 'Sul'] : SEGMENTS[k as keyof typeof SEGMENTS].map(([c]) => c as string)).map((c) => { const e = seg[`${k}|${c}`] ?? { n: 0, v: new Array(K + 2).fill(0) }; return { cat: c, n: e.n, values: cols.map((co) => Math.round(((e.v[cands.findIndex((x) => x.id === co.id)] ?? 0) / Math.max(1, e.n)) * 100)), ns: Math.round((e.v[K + 1] / Math.max(1, e.n)) * 100) }; }).filter((r) => r.n > 0),
  }));
  const year = new Date(ctx.now).getFullYear(), num = String(Math.floor(rng() * 99999) + 1).padStart(5, '0'), margin = marginOf(n), day = 86_400_000;
  const poll: Poll = {
    id: `${inst.id}-${ctx.now}`, createdAt: ctx.now, instituteId: inst.id, office: spec.office, uf: spec.uf, scope: national ? 'Brasil' : spec.uf!, round: ctx.round, n, margin, confidence: 95,
    marginText: `${inst.decimals ? margin.toFixed(1).replace('.', ',') : Math.round(margin)} pontos percentuais, para mais ou para menos`,
    registry: `${national ? 'BR' : spec.uf}-${num}/${year}`, registeredAt: ctx.now - 7 * day, fieldStart: ctx.now - (inst.method === 'online' || inst.method === 'telefone' ? 2 : 3) * day, fieldEnd: ctx.now - day, contractor: spec.contractor ?? ctx.contractor ?? 'Studio Multiverso BR',
    municipalities: muni, blocks, seg: { cols, tables }, certeza: { decided: Math.round((cert[0] / Math.max(1, cert[0] + cert[1])) * 100), mayChange: Math.round((cert[1] / Math.max(1, cert[0] + cert[1])) * 100) },
    trendNote: prev ? `Comparação com a pesquisa de ${new Date(prev.createdAt).toLocaleDateString('pt-BR')}` : undefined,
  };
  if (realN > 0) { poll.n = n + realN; poll.margin = marginOf(poll.n); poll.marginText = `${inst.decimals ? poll.margin.toFixed(1).replace('.', ',') : Math.round(poll.margin)} pontos percentuais, para mais ou para menos`; }
  poll.sources = { forms: realN, npc: n, weight: ctx.real ? Math.round(ctx.real.weight * 100) / 100 : 0, ...(ctx.real?.formsUrl ? { formsUrl: ctx.real.formsUrl } : {}) };
  poll.plus = buildPlus(interviews.map((x) => ({ n: x.n, p: x.p, answer: x.answer })), cands, T, ctx.opinion, inst.id, key, Object.fromEntries(cands.map((c) => [c.id, Math.min(99, Math.max(knowSim[c.id] ?? 0, ctx.basis?.cands.find((b) => b.id === c.id)?.know ?? 0))])));
  if (ctx.basis) poll.basis = ctx.basis;
  if (ctx.governo && poll.plus) { const tot = Math.max(1, govA + govD + govNS), ap = Math.round((govA / tot) * 100); poll.plus.govApproval = { approve: ap, disapprove: Math.round((govD / tot) * 100) }; }
  return { poll, interviews };
}
export const instituteMeta = (id: string) => INSTITUTE[id];
