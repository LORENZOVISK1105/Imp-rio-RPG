import { get, ref, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database';
import { db } from './firebase';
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
import { tickCfg } from './tick';
import type { AcaoLog, Audiencia, Decisao, Projeto, Proposta, Veredito } from './rpg';

const base = (eid: string) => `elections/${eid}`;
const j = async <T,>(eid: string, path: string): Promise<T | null> => { const v = (await get(ref(db, `${base(eid)}/${path}`))).val(); try { return v?.json ? (JSON.parse(v.json) as T) : null; } catch { return null; } };

/* ───────────── Cronograma (admin) ───────────── */
export interface Rascunho { title?: string; round: 1 | 2; agenda: Agenda; extras: Extra[]; offices: CandOffice[]; senSeats?: 1 | 2 }
const dbOf = (o: Rascunho) => { const a = o.agenda, n = (v: number | undefined) => (v ? v : null); return { title: o.title?.trim() || null, round: o.round, regStart: o.round === 1 ? n(a.regStart) : null, regEnd: o.round === 1 ? n(a.regEnd) : null, campStart: a.campStart, campEnd: a.campEnd, voteStart: a.voteStart, voteEnd: a.voteEnd, countStart: a.countStart, posse: n(a.posse), extrasJson: o.extras.length ? JSON.stringify(o.extras) : null, ...(o.senSeats ? { senSeats: o.senSeats } : {}) }; };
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
  const races: Races = JSON.parse(m.racesJson ?? '{}'), facts = (await j<Opinion>(eid, 'opinion')) ?? undefined;
  const ballots = Object.values((await get(ref(db, `${base(eid)}/ballots`))).val() ?? {}), playersTotal = Object.keys((await get(ref(db, 'users'))).val() ?? {}).length;
  const R: Races = { presidente: races.presidente ?? [], governador: races.governador ?? {}, senador: races.senador ?? {}, deputado: races.deputado ?? {}, senSeats: races.senSeats ?? 2 };
  const [campanha, polls, approvals] = await Promise.all(['campanha', 'polls', 'approvals'].map(async (k) => (await get(ref(db, `${base(eid)}/${k}`))).val()));
  const [ecoCfg, ecoShocks, ecoNews] = await Promise.all(['eco/config', 'eco/shocks', 'eco/news'].map(async (k) => (await get(ref(db, `${base(eid)}/${k}`))).val()));
  const [gab, mandatos, governo] = await Promise.all(['gabinete', 'mandatos', 'governo'].map(async (k) => (await get(ref(db, `${base(eid)}/${k}`))).val()));
  const opinion = finalOpinion({ facts, campanha, polls, approvals, races: R, at: m.voteStart ?? Date.now(), eco: { config: ecoCfg, shocks: ecoShocks, news: ecoNews }, gov: { gabinete: gab, mandatos, governo }, tick: tickCfg((await get(ref(db, `${base(eid)}/tick`))).val()) });
  await set(ref(db, `${base(eid)}/plan`), planDoc({ races: R, ballots, opinion, playersTotal, salt: serverTimestamp() }));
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
export const resetElection = (eid: string) => update(ref(db, base(eid)), { meta: null, offices: null, draft: null, plan: null, ballots: null, turnout: null, archive: null, facts: null, opinion: null, candidacies: null, governo: null, mandatos: null, gabinete: null, anuncios: null, banners: null, live: null, liveCfg: null, campanha: null, pesquisas: null, polls: null, approvals: null });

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
export const deletePoll = (eid: string, id: string) => remove(ref(db, `${base(eid)}/polls/${id}`));

import type { Survey, Answer, Approval } from './survey';
export const saveSurvey = (eid: string, s: Survey) => set(ref(db, `${base(eid)}/pesquisas/lista/${s.id}`), { at: s.createdAt, opens: s.opens, closes: s.closes, json: JSON.stringify(s) });
export const deleteSurvey = (eid: string, id: string) => update(ref(db, base(eid)), { [`pesquisas/lista/${id}`]: null, [`pesquisas/respostas/${id}`]: null, [`pesquisas/participantes/${id}`]: null });
/** a resposta e a marca de “já respondeu” entram juntas (uma resposta por conta; as rules recusam a segunda) */
export const answerSurvey = (eid: string, sid: string, uid: string, a: Answer) => update(ref(db, base(eid)), { [`pesquisas/participantes/${sid}/${uid}`]: true, [`pesquisas/respostas/${sid}/${uid}`]: { json: JSON.stringify(a) } });
export const publishApproval = (eid: string, a: Approval) => set(ref(db, `${base(eid)}/approvals/${a.id}`), { at: a.createdAt, json: JSON.stringify(a) });
export const deleteApproval = (eid: string, id: string) => remove(ref(db, `${base(eid)}/approvals/${id}`));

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

/* ───────────── GABINETE RPG ───────────── */
const gb = (eid: string) => `${base(eid)}/gabinete`;
/** posse em lote: um nó por eleito (quem tem mandato pode propor leis, abrir o gabinete de senador/deputado/governador) */
export const empossarTodos = (eid: string, ms: { uid: string; name: string; office: string; uf?: string; candidateId?: string; party?: string }[]) => set(ref(db, `${base(eid)}/mandatos`), Object.fromEntries(ms.map(({ uid, ...m }) => [uid, { ...m, since: Date.now() }])));
export const protocolarProjeto = (eid: string, p: Projeto) => set(ref(db, `${gb(eid)}/projetos/${p.id}`), { uid: p.autor.uid, at: p.at, json: JSON.stringify(p) });
export const decidirProjeto = (eid: string, d: Decisao) => set(ref(db, `${gb(eid)}/decisoes/${d.projetoId}`), { at: d.at, json: JSON.stringify(d) });
export const votarDerrubada = (eid: string, id: string, uid: string, v: boolean) => (v ? set(ref(db, `${gb(eid)}/derrubadas/${id}/${uid}`), true) : remove(ref(db, `${gb(eid)}/derrubadas/${id}/${uid}`)));
export const registrarAcao = (eid: string, a: AcaoLog) => set(ref(db, `${gb(eid)}/acoes/${a.id}`), { uid: a.by, at: a.at, json: JSON.stringify(a) });
export const abrirAudiencia = (eid: string, a: Audiencia) => set(ref(db, `${gb(eid)}/audiencias/${a.id}`), { at: a.at, ate: a.ate, json: JSON.stringify(a) });
export const encerrarAudiencia = (eid: string, a: Audiencia, ate: number) => set(ref(db, `${gb(eid)}/audiencias/${a.id}`), { at: a.at, ate, json: JSON.stringify({ ...a, ate }) });
/** a proposta de cada cidadão vive em `uid_1` / `uid_2` (no máximo 2 por audiência, garantido pelas regras do banco) */
export const enviarProposta = (eid: string, p: Proposta, slot: 1 | 2) => set(ref(db, `${gb(eid)}/propostas/${p.aud}/${p.uid}_${slot}`), { uid: p.uid, at: p.at, json: JSON.stringify({ ...p, id: `${p.uid}_${slot}` }) });
export const julgarProposta = (eid: string, v: Veredito) => set(ref(db, `${gb(eid)}/vereditos/${v.audId}/${v.propostaId}`), { json: JSON.stringify(v) });
