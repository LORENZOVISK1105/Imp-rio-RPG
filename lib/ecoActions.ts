import { get, push, ref, remove, runTransaction, set, update } from 'firebase/database';
import { db } from './firebase';
import { newPlayer, patrimonio, run, settle } from './eco/engine';
import type { Act, Ctx, EcoCfg, Entry, News, P, Result, Shock } from './eco/types';
import { defaultCfg } from './eco/world';

const base = (eid: string) => `elections/${eid}/eco`;
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : v && typeof v === 'object' ? (Object.values(v as object) as T[]) : []);
/** o Realtime Database apaga listas vazias e null: devolve o jogador completo */
export function normalize(raw: unknown, fallback: P): P {
  const r = (raw ?? {}) as Partial<P>;
  return { ...fallback, ...r, loans: arr(r.loans), cdb: arr(r.cdb), bens: arr(r.bens), segredos: arr(r.segredos), acoes: (r.acoes ?? {}) as P['acoes'], trab: (r.trab ?? {}) as P['trab'], cartao: r.cartao ?? null, empresa: r.empresa ?? null, cargo: r.cargo ?? null, moradia: r.moradia ?? { tipo: 'republica' }, saque: r.saque ?? { dia: -1, total: 0 } } as P;
}
const clean = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
const key = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** grava extrato, notícias e a linha do ranking depois de uma transação que deu certo */
async function afterCommit(eid: string, uid: string, r: Result, ctx: Ctx) {
  const up: Record<string, unknown> = {};
  r.entries.forEach((e: Entry, i) => { up[`${base(eid)}/l/${uid}/${key()}${i}`] = e; });
  r.news.forEach((n: News, i) => { up[`${base(eid)}/news/${key()}${i}`] = n; });
  up[`${base(eid)}/rank/${uid}`] = { name: r.p.name, pat: patrimonio(r.p, ctx), at: ctx.now, cargo: r.p.cargo?.kind ?? null, preso: r.p.presoAte > ctx.now };
  await update(ref(db), up);
}
export interface Outcome { ok: boolean; error?: string; out?: Record<string, unknown>; p?: P; /** tick ligado: a ação entrou na fila e só vale no próximo tick (`at`) */ pendente?: boolean; at?: number }
/** UMA ação do jogador, numa TRANSAÇÃO (o saldo nunca é lido e gravado “fora de hora”): liquida os meses, executa e grava. */
export async function ecoRun(eid: string, uid: string, name: string, a: Act, ctx: Ctx): Promise<Outcome> {
  let last: Result | null = null;
  try {
    const t = await runTransaction(ref(db, `${base(eid)}/p/${uid}`), (cur) => { const p = normalize(cur, newPlayer(name, ctx)), r = run(p, a, ctx); last = r; // se a 1ª chamada veio com o cache vazio (null), devolver null (e não undefined) faz o Firebase refazer com o valor real em vez de abortar
      return r.error ? (cur === null ? null : undefined) : clean(r.p); });
    if (!t.committed || !last || (last as Result).error) return { ok: false, error: (last as Result | null)?.error ?? 'Não foi possível concluir (tente de novo).' };
    const r = last as Result; await afterCommit(eid, uid, r, ctx); return { ok: true, out: r.out, p: r.p };
  } catch { return { ok: false, error: 'Sem conexão com o banco. Tente de novo.' }; }
}
/** só liquida os meses (o que o app faz sozinho quando vira o mês) */
export async function ecoSettle(eid: string, uid: string, name: string, ctx: Ctx): Promise<Outcome> {
  let last: Result | null = null;
  try {
    const t = await runTransaction(ref(db, `${base(eid)}/p/${uid}`), (cur) => { if (cur === null) return null; const r = settle(normalize(cur, newPlayer(name, ctx)), ctx); last = r; return r.entries.length || r.p.mes !== (cur as P).mes ? clean({ ...r.p, seq: ((cur as P).seq ?? 0) + 1 }) : undefined; });
    if (!t.committed || !last) return { ok: true }; const r = last as Result; await afterCommit(eid, uid, r, ctx); return { ok: true, p: r.p };
  } catch { return { ok: false, error: 'Sem conexão.' }; }
}
/** Pix: debita na conta de quem envia e deixa o valor na CAIXA DE ENTRADA do destinatário (ele recebe quando o app dele abrir) */
export async function ecoPix(eid: string, uid: string, name: string, to: string, valor: number, memo: string, ctx: Ctx, camp = false): Promise<Outcome> {
  if (to === uid) return { ok: false, error: 'Você não pode enviar um Pix para si mesmo.' };
  const r = await ecoRun(eid, uid, name, { t: 'pixOut', valor, memo: `Pix para ${memo || 'destinatário'}` }, ctx); if (!r.ok) return r;
  try { await set(ref(db, `${base(eid)}/in/${to}/${key()}`), { from: uid, name, valor, memo: memo.slice(0, 80), camp, at: ctx.now }); return r; }
  catch { await ecoRun(eid, uid, name, { t: 'admin', valor, memo: 'Estorno de Pix não entregue' }, ctx).catch(() => undefined); return { ok: false, error: 'Não foi possível entregar o Pix; o valor foi estornado.' }; }
}
/** o destinatário recolhe a caixa de entrada: cada Pix é “reclamado” uma única vez e creditado */
export async function ecoClaim(eid: string, uid: string, name: string, id: string, item: { from: string; name: string; valor: number; memo: string; camp?: boolean }, ctx: Ctx): Promise<Outcome> {
  const t = await runTransaction(ref(db, `${base(eid)}/in/${uid}/${id}`), (cur) => (cur ? null : undefined)); if (!t.committed) return { ok: false };
  return ecoRun(eid, uid, name, { t: 'pixIn', valor: item.valor, memo: `${item.camp ? 'Doação' : 'Pix'} de ${item.name}${item.memo ? ` · ${item.memo}` : ''}`, camp: item.camp }, ctx);
}
/* ───────────── administração ───────────── */
export const ecoAtivar = (eid: string, o: Partial<EcoCfg> = {}) => set(ref(db, `${base(eid)}/config`), defaultCfg(Date.now(), o));
export const ecoSalvarChoque = (eid: string, s: Shock) => set(ref(db, `${base(eid)}/shocks/${s.id}`), s);
export const ecoApagarChoque = (eid: string, id: string) => remove(ref(db, `${base(eid)}/shocks/${id}`));
export const ecoReset = (eid: string) => remove(ref(db, base(eid)));
export const ecoLerJogador = async (eid: string, uid: string) => (await get(ref(db, `${base(eid)}/p/${uid}`))).val();
export { push };
