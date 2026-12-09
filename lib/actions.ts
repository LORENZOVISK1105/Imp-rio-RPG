import { get, ref, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database';
import { db } from './firebase';
import { clampCountMinutes, COUNT_MANUAL, manualCountMs } from './apuracaoConfig';
import { validateRaces } from './engine/ApurationEngine';
import { archiveRound } from './archive';
import { judgeCandidacies, type Candidacy, type CandStatus } from './candidacy';
import { validateAgenda, type Agenda, type Extra } from './cronograma';
import { finalOpinion, planDoc } from './freeze';
import { buildTransfer } from './runoff';
import type { UF } from './states';
import type { CandOffice } from './seats';
import type { Candidate, Endorse, Opinion, Races, Snapshot } from './types';
import type { Ato } from './gabinete';

const base = (eid: string) => `elections/${eid}`;
const j = async <T,>(eid: string, path: string): Promise<T | null> => { const v = (await get(ref(db, `${base(eid)}/${path}`))).val(); try { return v?.json ? (JSON.parse(v.json) as T) : null; } catch { return null; } };

/* ───────────── Cronograma (admin) ───────────── */
export interface Rascunho { title?: string; round: 1 | 2; agenda: Agenda; extras: Extra[]; offices: CandOffice[]; senSeats?: 1 | 2 }
const dbOf = (o: Rascunho) => { const a = o.agenda, n = (v: number | undefined) => (v ? v : null); return { title: o.title?.trim() || null, round: o.round, regStart: o.round === 1 ? n(a.regStart) : null, regEnd: o.round === 1 ? n(a.regEnd) : null, campStart: a.campStart, campEnd: a.campEnd, voteStart: a.voteStart, voteEnd: a.voteEnd, countStart: a.countStart, posse: n(a.posse), govEnd: n(a.govEnd), extrasJson: o.extras.length ? JSON.stringify(o.extras) : null, ...(o.senSeats ? { senSeats: o.senSeats } : {}) }; };
/** guarda o rascunho (só o admin vê; os jogadores ainda não enxergam nada) */
export const saveRascunho = (eid: string, o: Rascunho) => set(ref(db, `${base(eid)}/draft`), { json: JSON.stringify(o) });
/**
 * INICIAR A TEMPORADA: valida as datas e os cargos, publica o cronograma e TRAVA os cargos (ninguém muda os cargos depois; só reiniciando o evento).
 * É a única forma de o evento aparecer para os jogadores.
 */
export async function iniciarTemporada(eid: string, o: Rascunho) {
  const bad = validateAgenda(o.agenda, o.round); if (bad) throw new Error(bad);
  if (!o.offices.length) throw new Error('Escolha pelo menos um cargo em disputa.');
  const cur = (await get(ref(db, `${base(eid)}/offices`))).val(); if (cur) throw new Error('Os cargos desta temporada já foram travados.');
  await update(ref(db, base(eid)), { offices: o.offices, meta: { ...dbOf(o), started: serverTimestamp() }, draft: null });
}
/** depois de iniciada: só as DATAS ainda mudam (e só as que ainda não começaram); os cargos ficam como estão */
export async function saveCronograma(eid: string, o: Omit<Rascunho, 'offices'>) {
  const bad = validateAgenda(o.agenda, o.round); if (bad) throw new Error(bad);
  await update(ref(db, `${base(eid)}/meta`), dbOf({ ...o, offices: [] }));
}

/* ───────────── Candidaturas e motor de confirmação ───────────── */
export const submitCandidacy = (eid: string, c: Candidacy) => set(ref(db, `${base(eid)}/candidacies/${c.uid}`), c);
export const withdrawCandidacy = (eid: string, uid: string) => update(ref(db, `${base(eid)}/candidacies/${uid}`), { status: 'retirada', reason: null, manual: null, at: Date.now() });
/** admin: deferir/indeferir à mão (o motor respeita a decisão e remonta as listas) */
export async function manualVerdict(eid: string, uid: string, status: Extract<CandStatus, 'deferida' | 'indeferida' | 'pendente'>, reason?: string) {
  await update(ref(db, `${base(eid)}/candidacies/${uid}`), status === 'pendente' ? { status, reason: null, manual: null } : { status, reason: reason?.trim() || (status === 'deferida' ? null : 'Indeferida pela Justiça Eleitoral.'), manual: true });
}
/**
 * O MOTOR JULGA as candidaturas: lê todas, aplica as regras (lib/candidacy.ts), grava o veredito de cada uma e monta as listas oficiais em `meta.racesJson`.
 * Só antes de a urna abrir (depois, as cédulas já usam os ids das listas). Roda sozinho quando o registro acaba (useAutoMotor) e o admin pode forçar.
 */
export async function judgeNow(eid: string): Promise<{ counts: Record<CandStatus, number>; warnings: string[] }> {
  const m = (await get(ref(db, `${base(eid)}/meta`))).val() as { voteStart?: number; senSeats?: 1 | 2 } | null, offs = (await get(ref(db, `${base(eid)}/offices`))).val() as CandOffice[] | null;
  if (!m) throw new Error('Defina o cronograma antes.');
  if (m.voteStart && Date.now() >= m.voteStart) throw new Error('A urna já abriu: as listas não podem mais mudar.');
  const raw = ((await get(ref(db, `${base(eid)}/candidacies`))).val() ?? {}) as Record<string, Candidacy>, list = Object.values(raw);
  const r = judgeCandidacies(list, m.senSeats === 1 ? 1 : 2, Array.isArray(offs) ? offs : undefined), up: Record<string, unknown> = {};
  for (const c of list) { const v = r.verdicts[c.uid]; if (v && (v.status !== c.status || (v.reason ?? null) !== (c.reason ?? null))) { up[`candidacies/${c.uid}/status`] = v.status; up[`candidacies/${c.uid}/reason`] = v.reason ?? null; } }
  const any = r.races.presidente.length || Object.values(r.races.governador).some((l) => l?.length) || Object.values(r.races.senador).some((l) => l?.length) || Object.values(r.races.deputado ?? {}).some((l) => l?.length);
  up['meta/racesJson'] = any ? JSON.stringify(r.races) : null; up['meta/judgedAt'] = serverTimestamp(); up['meta/judgeWarnings'] = r.warnings.length ? JSON.stringify(r.warnings) : null;
  await update(ref(db, base(eid)), up);
  return { counts: r.counts, warnings: r.warnings };
}

/* ───────────── Votação e contagem ───────────── */
/**
 * SIGILO: o voto é gravado em DOIS lugares num único update atômico —
 *   turnout/{uid} = true   → "este eleitor depositou a cédula" (o admin vê, o voto não)
 *   ballots/{id aleatório} → a cédula, SEM uid e SEM horário (as rules a escondem até o fim da votação)
 * A cédula leva o estado do eleitor (necessário para contar governador/senador/deputado por estado); as rules conferem que é o dele.
 */
export async function castVote(eid: string, uid: string, ballot: string) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  await update(ref(db, base(eid)), { [`turnout/${uid}`]: true, [`ballots/${id}`]: ballot });
}
export const registerUser = (u: { uid: string; displayName: string | null; email: string | null; photoURL: string | null }) => update(ref(db, `users/${u.uid}`), { name: u.displayName ?? '', email: u.email ?? '', photo: u.photoURL ?? '' });

/**
 * Congela o plano (roda sozinho no navegador do admin quando a apuração chega ao horário; ver useAutoFreeze; o servidor também faz em /api/freeze).
 * Lê as CÉDULAS anônimas (as rules só as liberam depois do fim da votação) e conta cada voto por candidato. Só a primeira gravação do plano é aceita.
 */
export async function freezePlan(eid: string) {
  const m = (await get(ref(db, `${base(eid)}/meta`))).val();
  if (!m) throw new Error('Eleição não encontrada.');
  if (!m.countStart || Date.now() < m.countStart - 2000) throw new Error('Ainda não é a hora da apuração.');
  const src = await planSources(eid, m);
  await set(ref(db, `${base(eid)}/plan`), planDoc({ ...src, salt: serverTimestamp(), countMs: manualCountMs(m) }));
}
/** tudo o que o plano precisa, lido do banco COM AS PERMISSÕES de quem está logado (qualquer jogador consegue: cédulas e opinião abrem depois do fim da votação) */
async function planSources(eid: string, m: { racesJson?: string; voteStart?: number }) {
  const races: Races = JSON.parse(m.racesJson ?? '{}'), safe = async <T,>(f: () => Promise<T>, d: T): Promise<T> => { try { return await f(); } catch { return d; } };
  const facts = await safe(async () => (await j<Opinion>(eid, 'opinion')) ?? undefined, undefined);
  const ballots = Object.values((await get(ref(db, `${base(eid)}/ballots`))).val() ?? {});
  // “total de contas”: o admin lê /users; os demais usam o diretório público (cada login cria uma entrada)
  const playersTotal = await safe(async () => Object.keys((await get(ref(db, 'users'))).val() ?? {}).length, 0).then(async (n) => n || (await safe(async () => Object.keys((await get(ref(db, 'directory'))).val() ?? {}).length, 0)));
  const R: Races = { presidente: races.presidente ?? [], governador: races.governador ?? {}, senador: races.senador ?? {}, deputado: races.deputado ?? {}, senSeats: races.senSeats ?? 2 };
  const [campanha, polls, approvals] = await Promise.all(['campanha', 'polls', 'approvals'].map(async (k) => (await get(ref(db, `${base(eid)}/${k}`))).val()));
  const [ecoCfg, ecoShocks, ecoNews] = await Promise.all(['eco/config', 'eco/shocks', 'eco/news'].map(async (k) => (await get(ref(db, `${base(eid)}/${k}`))).val()));
  const [mandatos, gov, movs, apoios, gcfg] = await Promise.all(['mandatos', 'gov', 'movs', 'movsApoios', 'govcfg'].map(async (k) => (await safe(async () => (await get(ref(db, `${base(eid)}/${k}`))).val(), null))));
  const opinion = finalOpinion({ facts, campanha, polls, approvals, races: R, at: m.voteStart ?? Date.now(), campaignMs: (m as { campStart?: number }).campStart && m.voteStart ? m.voteStart - (m as { campStart?: number }).campStart! : undefined, eco: { config: ecoCfg, shocks: ecoShocks, news: ecoNews }, gov: { mandatos, gov, movs, apoios, cfg: gcfg } });
  return { races: R, ballots, opinion, playersTotal };
}
/**
 * CONFERÊNCIA DO PLANO. O plano é uma função pública das cédulas e da opinião: qualquer um pode refazer a conta e comparar. Devolve o que diverge.
 * `votos` = contagem das cédulas (o que importa contra fraude); `opiniao` pode divergir por pesquisa publicada depois do congelamento (é só um aviso).
 */
export async function verifyPlan(eid: string): Promise<{ ok: boolean; votos: boolean; opiniao: boolean; detalhe: string[] }> {
  const m = (await get(ref(db, `${base(eid)}/meta`))).val(), plan = (await get(ref(db, `${base(eid)}/plan`))).val();
  if (!m || !plan) return { ok: true, votos: true, opiniao: true, detalhe: ['Ainda não há plano.'] };
  const src = await planSources(eid, m), ref0 = planDoc({ ...src, salt: plan.salt }), det: string[] = [];
  const key = (o: unknown) => JSON.stringify(Object.fromEntries(Object.entries((o ?? {}) as Record<string, number>).sort(([x], [y]) => x.localeCompare(y))));
  const votos = key(plan.realVotes) === key(ref0.realVotes) && key(plan.fakeVotes) === key(ref0.fakeVotes) && (plan.stats?.playersVoted ?? 0) === ref0.stats.playersVoted;
  if (!votos) det.push('A contagem de votos do plano NÃO bate com as cédulas do banco.');
  const op = (x: unknown) => { try { return JSON.stringify(JSON.parse(String(x ?? 'null'))); } catch { return 'x'; } };
  const opiniao = op(plan.opinionJson) === op((ref0 as { opinionJson?: string }).opinionJson);
  if (!opiniao) det.push('A opinião do plano difere da recalculada (pode ser uma pesquisa publicada depois do congelamento).');
  return { ok: votos, votos, opiniao, detalhe: det };
}
/** admin: apaga o plano e congela de novo (emergência: plano adulterado ou travado). Reinicia a contagem. */
export async function refazerPlano(eid: string) { await remove(ref(db, `${base(eid)}/plan`)); await freezePlan(eid); }
/** admin: duração da apuração (manual ou “o motor decide”) e congelamento automático por qualquer jogador. Só antes de o plano existir. */
export async function saveApuracaoConfig(eid: string, o: { mode: 'auto' | 'manual'; minutes?: number; autoFreeze?: boolean }) {
  if ((await get(ref(db, `${base(eid)}/plan`))).exists()) throw new Error('A apuração já começou: a duração está travada no plano.');
  const min = clampCountMinutes(o.minutes); if (o.mode === 'manual' && !min) throw new Error(`Informe a duração (de ${COUNT_MANUAL.minMin} min a ${COUNT_MANUAL.maxMin / 60} h).`);
  await update(ref(db, `${base(eid)}/meta`), { countMode: o.mode, countMinutes: o.mode === 'manual' ? min : null, ...(typeof o.autoFreeze === 'boolean' ? { autoFreeze: o.autoFreeze } : {}) });
}

/** 2º turno (se a eleição tiver): arquiva o 1º turno, limpa plano/cédulas/comparecimento e publica o 2º só com quem foi para a disputa. */
export async function startRunoff(eid: string, o: { title?: string; prev: Races; races: Races; agenda: Agenda; snap: Snapshot; cmap: Record<string, Candidate>; keep?: Record<string, Endorse> }) {
  const bad = validateAgenda(o.agenda, 2) ?? validateRaces(o.races); if (bad) throw new Error(bad);
  const transfer = buildTransfer(o.snap, o.prev, o.races, `${eid}|${o.snap.seed ?? ''}`, o.keep), a = o.agenda;
  await update(ref(db, base(eid)), {
    'archive/round1': { racesJson: JSON.stringify(o.prev), roundJson: JSON.stringify(archiveRound(o.snap, o.cmap, 1)), at: serverTimestamp() },
    plan: null, ballots: null, turnout: null, governo: null,
    meta: { ...(o.title ? { title: o.title } : {}), round: 2, racesJson: JSON.stringify(o.races), transferJson: JSON.stringify(transfer), campStart: a.campStart, campEnd: a.campEnd, voteStart: a.voteStart, voteEnd: a.voteEnd, countStart: a.countStart, ...(a.posse ? { posse: a.posse } : {}) },
  });
  return transfer;
}
export const saveTransfer = (eid: string, transferJson: string) => set(ref(db, `${base(eid)}/meta/transferJson`), transferJson);
/** Reset total: zera o evento inteiro (candidaturas, agenda, cédulas, resultado, Gabinete). Os perfis dos jogadores ficam. */
/**
 * NOVO CICLO ELEITORAL (sem resetar o RP): apaga só o que é DA ELEIÇÃO que acabou — datas, cargos, candidaturas, cédulas, plano da apuração, pesquisas, campanha e fatos —
 * e MANTÉM o governo e o gabinete (o eleito segue governando até a próxima posse), a economia, os perfis e o Diário Oficial. Depois é só marcar as novas datas.
 */
export const iniciarNovoCiclo = (eid: string) => update(ref(db, base(eid)), { meta: null, offices: null, draft: null, plan: null, ballots: null, turnout: null, archive: null, facts: null, opinion: null, candidacies: null, campanha: null, pesquisas: null, polls: null, approvals: null, live: null, liveCfg: null, anuncios: null, banners: null });
export const resetElection = (eid: string) => update(ref(db, base(eid)), { meta: null, offices: null, draft: null, plan: null, ballots: null, turnout: null, archive: null, facts: null, opinion: null, candidacies: null, governo: null, gabinete: null, anuncios: null, banners: null, live: null, liveCfg: null, campanha: null, pesquisas: null, polls: null, approvals: null });

/* ───────────── Fatos da campanha (o "momento" dos candidatos) ───────────── */
import type { Fact } from './analyzer';
export const saveFact = (eid: string, f: Fact) => set(ref(db, `${base(eid)}/facts/${f.id}`), { at: f.at, json: JSON.stringify(f) });
export const deleteFact = (eid: string, id: string) => remove(ref(db, `${base(eid)}/facts/${id}`));
export const saveOpinion = (eid: string, op: Opinion, count: number) => set(ref(db, `${base(eid)}/opinion`), { json: JSON.stringify(op), count, at: Date.now() });

/* ───────────── Anúncios gerais (admin) ───────────── */
export const saveAnuncio = (eid: string, a: { id: string; at: number }) => set(ref(db, `${base(eid)}/anuncios/${a.id}`), { at: a.at, json: JSON.stringify(a) });
export const deleteAnuncio = (eid: string, id: string) => remove(ref(db, `${base(eid)}/anuncios/${id}`));

/* ───────────── Pesquisas ───────────── */
import type { Poll } from './polls';
export const publishPoll = (eid: string, p: Poll) => set(ref(db, `${base(eid)}/polls/${p.id}`), { at: p.createdAt, json: JSON.stringify(p) });
/** apaga e CONFERE: se o banco recusar (regras antigas publicadas), o erro aparece em vez de sumir em silêncio */
async function apagarConferindo(caminho: string, quando = 'apagar') {
  await remove(ref(db, caminho));
  if ((await get(ref(db, caminho))).exists()) throw new Error(`O Firebase não deixou ${quando}. Publique o arquivo database.rules.json (Realtime Database → Regras) e tente de novo.`);
}
export const deletePoll = (eid: string, id: string) => apagarConferindo(`${base(eid)}/polls/${id}`, 'apagar a pesquisa');

import type { Survey, Answer, Approval } from './survey';
export const saveSurvey = (eid: string, s: Survey) => set(ref(db, `${base(eid)}/pesquisas/lista/${s.id}`), { at: s.createdAt, opens: s.opens, closes: s.closes, json: JSON.stringify(s) });
export async function deleteSurvey(eid: string, id: string) {
  // 1) a pesquisa some da lista (é o que importa para os jogadores); 2) respostas e participantes saem junto — se as regras antigas recusarem, a pesquisa já foi apagada
  await apagarConferindo(`${base(eid)}/pesquisas/lista/${id}`, 'apagar a pesquisa');
  await Promise.allSettled([remove(ref(db, `${base(eid)}/pesquisas/respostas/${id}`)), remove(ref(db, `${base(eid)}/pesquisas/participantes/${id}`))]);
}
/** a resposta e a marca de “já respondeu” entram juntas (uma resposta por conta; as rules recusam a segunda) */
export const answerSurvey = (eid: string, sid: string, uid: string, a: Answer) => update(ref(db, base(eid)), { [`pesquisas/participantes/${sid}/${uid}`]: true, [`pesquisas/respostas/${sid}/${uid}`]: { json: JSON.stringify(a) } });
export const publishApproval = (eid: string, a: Approval) => set(ref(db, `${base(eid)}/approvals/${a.id}`), { at: a.createdAt, json: JSON.stringify(a) });
export const deleteApproval = (eid: string, id: string) => apagarConferindo(`${base(eid)}/approvals/${id}`, 'apagar a pesquisa');

/* ───────────── Campanha ───────────── */
import type { LogEntry } from './campaign';
/** registra uma ação de campanha (cada jogador só escreve as suas; as rules conferem o dono e a janela da campanha) */
export const pushAction = (eid: string, e: LogEntry) => set(ref(db, `${base(eid)}/campanha/${e.id}`), { uid: e.uid, at: e.at, json: JSON.stringify(e) });

/* ───────────── Banners ao vivo (admin) ───────────── */
export const saveBanner = (eid: string, b: { id: string; at: number }) => set(ref(db, `${base(eid)}/banners/${b.id}`), { at: b.at, json: JSON.stringify(b) });
export const deleteBanner = (eid: string, id: string) => remove(ref(db, `${base(eid)}/banners/${id}`));
export const saveLiveCfg = (eid: string, c: object) => set(ref(db, `${base(eid)}/liveCfg`), c);

/* ───────────── Posse e Gabinete ───────────── */
export const empossar = (eid: string, g: { uid: string; name: string; office: string; candidateId: string }) => set(ref(db, `${base(eid)}/governo`), { ...g, since: serverTimestamp() });
export const publishAto = (eid: string, a: Ato) => set(ref(db, `${base(eid)}/gabinete/atos/${a.id}`), { at: a.at, json: JSON.stringify(a) });
export const deleteAto = (eid: string, id: string) => update(ref(db, base(eid)), { [`gabinete/atos/${id}`]: null, [`gabinete/consultas/${id}`]: null });
export const saveCanais = (eid: string, json: string) => set(ref(db, `${base(eid)}/gabinete/canais`), { json });
export const votarConsulta = (eid: string, aid: string, uid: string, v: 'sim' | 'nao' | 'abs') => set(ref(db, `${base(eid)}/gabinete/consultas/${aid}/${uid}`), v);
/** marca uma tarefa automática como feita UMA vez só (dois navegadores de admin abertos não duplicam). true = foi você. */
export async function claim(eid: string, key: string): Promise<boolean> {
  const r = await runTransaction(ref(db, `${base(eid)}/motor/${key.replace(/[.#$\[\]/]/g, '_')}`), (cur) => (cur ? undefined : Date.now()));
  return r.committed;
}

/* ───────────── Governo: mandatos, respostas, atos, movimentos ───────────── */
import type { Mandato, Resposta, EntradaAto, Mov, GovCfg, TipoMov, Area } from './jogo/governo';
const mapKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** admin: dá posse a um eleito (presidente, governador ou senador). O presidente também vira o `governo` do Gabinete. */
export async function empossarMandato(eid: string, m: Omit<Mandato, 'since'>) {
  await set(ref(db, `${base(eid)}/mandatos/${m.uid}`), { name: m.name, cargo: m.cargo, ...(m.uf ? { uf: m.uf } : {}), candidateId: m.candidateId, since: serverTimestamp() });
  if (m.cargo === 'presidente') await empossar(eid, { uid: m.uid, name: m.name, office: 'Presidente', candidateId: m.candidateId });
}
export const removerMandato = (eid: string, uid: string) => remove(ref(db, `${base(eid)}/mandatos/${uid}`));
const logGov = (eid: string, uid: string, t: 'r' | 'a' | 'm', obj: unknown) => set(ref(db, `${base(eid)}/gov/${uid}/${mapKey()}`), { at: serverTimestamp(), t, json: JSON.stringify(obj).slice(0, 2400) });
/** o governante responde a uma situação (já avaliada pelo motor) */
export const registrarResposta = (eid: string, uid: string, r: Omit<Resposta, 'at' | 'uid'>) => logGov(eid, uid, 'r', r);
export const registrarAto = (eid: string, uid: string, a: Omit<EntradaAto, 'at'>) => logGov(eid, uid, 'a', a);
export const responderMovimento = (eid: string, uid: string, mid: string, txt: string) => logGov(eid, uid, 'm', { mid, at: Date.now(), txt: txt.slice(0, 280) });
/** cidadão: cria um movimento contra um governante */
export async function criarMovimento(eid: string, uid: string, m: { alvo: string; tipo: TipoMov; titulo: string; motivo: string; area: Area }) {
  const id = mapKey(); await set(ref(db, `${base(eid)}/movs/${id}`), { uid, at: serverTimestamp(), json: JSON.stringify({ id, uid, ...m, at: Date.now(), apoios: 1 } satisfies Mov).slice(0, 1500) }); return id;
}
export const apoiarMovimento = (eid: string, mid: string, uid: string) => set(ref(db, `${base(eid)}/movsApoios/${mid}/${uid}`), serverTimestamp());
export const encerrarMovimento = (eid: string, mid: string) => update(ref(db, base(eid)), { [`movs/${mid}`]: null, [`movsApoios/${mid}`]: null });
export const saveGovCfg = (eid: string, c: GovCfg) => set(ref(db, `${base(eid)}/govcfg`), { turnoMs: Math.max(600_000, c.turnoMs), prazoTurnos: Math.max(1, Math.round(c.prazoTurnos)), ativo: c.ativo });

/** Ano do selo "ELEIÇÕES ____": 2 a 6 letras/números (ex.: 2027). Vazio volta ao ano da votação. */
export async function saveBrandYear(eid: string, year: string) {
  const y = year.trim();
  if (y && !/^[0-9A-Za-z]{2,6}$/.test(y)) throw new Error('Use de 2 a 6 caracteres, só letras e números (ex.: 2027).');
  await update(ref(db, `${base(eid)}/meta`), { brandYear: y || null });
}
