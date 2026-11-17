/**
 * O MOTOR DO TICK (servidor): roda todo dia no horário do tick (8h de Brasília) e “vira o dia” da economia.
 *  1) lê a fila de ações de cada jogador (`eco/fila/{uid}/{id}`), feitas desde o último tick;
 *  2) aplica cada uma com O MESMO MOTOR DE SEMPRE (`run`), na ordem, como se fosse no instante em que o jogador a fez (preço da bolsa, mês e regras daquele momento);
 *     o que falha (saldo insuficiente, etc.) vira “recusada” no extrato — o resto segue;
 *  3) liquida os meses que viraram, entrega os Pix e atualiza o ranking.
 * Seguro contra repetição: cada jogador guarda `tk`/`tkIds` (o que já foi aplicado) na MESMA gravação do saldo; se o servidor cair no meio, rodar de novo não duplica nada.
 * Não depende de Firebase nem de Next: recebe um `Db` (REST com o segredo no servidor; um objeto em memória nos testes).
 */
import { newPlayer, patrimonio, run, settle } from './eco/engine';
import type { Act, Ctx, EcoCfg, Entry, News, P, Shock } from './eco/types';
import { worldAt } from './eco/world';
import { fonteFromDb, reunirEfeitos, shocksFrom } from './rpg';
import { tickCfg, ultimoTick } from './tick';

export interface Db {
  get(path: string): Promise<{ v: unknown; etag: string }>;
  /** grava só se o `etag` ainda for o lido (`null_etag` = só se não existir). Devolve false quando alguém mexeu antes. */
  put(path: string, v: unknown, ifMatch?: string): Promise<boolean>;
  /** várias gravações de uma vez (caminhos a partir da raiz; null apaga) */
  patch(up: Record<string, unknown>): Promise<void>;
}
export interface FilaItem { a: Act; /** destinatário do Pix */ to?: string; toName?: string; camp?: boolean; name?: string; rot?: string }
export interface Resumo { ok: boolean; motivo?: 'desligado' | 'em dia' | 'ocupado' | 'sem-economia'; tick?: number; jogadores?: number; acoes?: number; recusadas?: number; pix?: number; erro?: string }

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : v && typeof v === 'object' ? (Object.values(v as object) as T[]) : []);
/** o Realtime Database apaga listas vazias e null: devolve o jogador completo (igual ao `normalize` do navegador) */
export function normalizar(raw: unknown, fallback: P): P {
  const r = (raw ?? {}) as Partial<P>;
  return { ...fallback, ...r, loans: arr(r.loans), cdb: arr(r.cdb), bens: arr(r.bens), segredos: arr(r.segredos), acoes: (r.acoes ?? {}) as P['acoes'], trab: (r.trab ?? {}) as P['trab'], cartao: r.cartao ?? null, empresa: r.empresa ?? null, cargo: r.cargo ?? null, moradia: r.moradia ?? { tipo: 'republica' }, saque: r.saque ?? { dia: -1, total: 0 }, tkIds: arr<string>(r.tkIds) } as P;
}
const limpo = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
const parse = (j: unknown): FilaItem | null => { try { const x = JSON.parse(String(j)) as FilaItem; return x && typeof x === 'object' && x.a && typeof (x.a as { t?: unknown }).t === 'string' ? x : null; } catch { return null; } };
const LOCK_MS = 5 * 60_000;

export async function rodarTick(db: Db, eid: string, now: number): Promise<Resumo> {
  const B = `elections/${eid}`;
  const cfgT = tickCfg((await db.get(`${B}/tick`)).v);
  // tick DESLIGADO com ações ainda na fila (o admin desligou no meio do dia): descarrega a fila agora, para ninguém ficar com ação presa
  const flush = !cfgT.on;
  if (flush && !(await db.get(`${B}/eco/fila`)).v) return { ok: true, motivo: 'desligado' };
  const T = flush ? now : ultimoTick(now, cfgT.hora);
  if (!flush && (cfgT.ultimo ?? 0) >= T) return { ok: true, motivo: 'em dia', tick: T };
  // trava: duas visitas ao mesmo tempo não rodam o tick duas vezes
  const lockP = `${B}/tick/lock`;
  if (!(await db.put(lockP, { at: now }, 'null_etag'))) {
    const l = await db.get(lockP), at = (l.v as { at?: number } | null)?.at ?? 0;
    if (now - at < LOCK_MS || !(await db.put(lockP, { at: now }, l.etag))) return { ok: true, motivo: 'ocupado', tick: T };
  }
  try {
    const cfg = (await db.get(`${B}/eco/config`)).v as EcoCfg | null;
    let jogadores = 0, acoes = 0, recusadas = 0, pix = 0;
    if (cfg) {
      // a economia do dia do tick: choques do admin + choques do governo (leis, decretos e ações já em vigor)
      const [adm, gab, mand] = await Promise.all([db.get(`${B}/eco/shocks`), db.get(`${B}/gabinete`), db.get(`${B}/mandatos`)]);
      const shocks: Shock[] = [...arr<Shock>(adm.v), ...shocksFrom(reunirEfeitos(fonteFromDb(gab.v, mand.v), T, cfgT).efeitos, cfg)];
      const mk = (uid: string, at: number): Ctx => ({ cfg, now: at, w: worldAt(cfg, shocks, at), uid });
      const fila = ((await db.get(`${B}/eco/fila`)).v ?? {}) as Record<string, Record<string, { at?: number; json?: string }>>;
      const todos = new Set<string>([...Object.keys(((await db.get(`${B}/eco/p`)).v ?? {}) as object), ...Object.keys(fila)]);
      const entradas: Record<string, { id: string; at: number; item: FilaItem }[]> = {};
      for (const [uid, m] of Object.entries(fila)) entradas[uid] = Object.entries(m ?? {}).map(([id, x]) => ({ id, at: Number(x?.at) || 0, item: parse(x?.json) })).filter((x): x is { id: string; at: number; item: FilaItem } => !!x.item && x.at < T).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
      const caixas: Record<string, { id: string; v: { from: string; name: string; valor: number; memo: string; camp?: boolean; at: number } }[]> = {};

      for (const uid of todos) {
        const acts = entradas[uid] ?? [], pPath = `${B}/eco/p/${uid}`;
        for (let tent = 0; tent < 4; tent++) {
          const lido = await db.get(pPath);
          if (lido.v === null && !acts.length) break;
          const ctxT = mk(uid, T), nome = acts.find((x) => x.item.name)?.item.name ?? 'Jogador';
          let p = normalizar(lido.v, newPlayer(nome, ctxT));
          const ja = new Set(p.tk === T ? p.tkIds ?? [] : []), entries: Entry[] = [], news: News[] = [], feitos: string[] = [], novos: Record<string, unknown> = {}, aplicadas: typeof acts = [];
          let rec = 0, px = 0;
          for (const x of acts) {
            if (ja.has(x.id)) { feitos.push(x.id); continue; } // já aplicada num rodar anterior que caiu no meio
            const r = run(p, x.item.a, mk(uid, x.at));
            feitos.push(x.id);
            if (r.error) { rec++; entries.push({ at: x.at, kind: 'recusada', amount: 0, where: 'conta', memo: `Recusada no tick: ${x.item.rot ?? x.item.a.t} · ${r.error}` }); continue; }
            p = r.p; entries.push(...r.entries); news.push(...r.news); aplicadas.push(x);
            if (x.item.a.t === 'pixOut' && x.item.to && x.item.to !== uid) { px++; novos[`${B}/eco/in/${x.item.to}/tk${T.toString(36)}_${uid}_${x.id}`] = { from: uid, name: p.name, valor: (x.item.a as { valor: number }).valor, memo: String(x.item.rot ?? '').slice(0, 80), camp: !!x.item.camp, at: T }; }
          }
          const fim = settle(p, ctxT); p = fim.p; entries.push(...fim.entries); news.push(...fim.news);
          p = { ...p, tk: T, tkIds: [...new Set([...ja, ...feitos])].slice(-300), seq: (lido.v ? (lido.v as P).seq ?? 0 : 0) + 1 };
          const up: Record<string, unknown> = { ...novos };
          entries.forEach((e, i) => (up[`${B}/eco/l/${uid}/tk${T.toString(36)}_${i}`] = e));
          news.forEach((n, i) => (up[`${B}/eco/news/tk${T.toString(36)}_${uid}_${i}`] = { ...n, at: T }));
          up[`${B}/eco/rank/${uid}`] = { name: p.name, pat: patrimonio(p, ctxT), at: T, cargo: p.cargo?.kind ?? null, preso: p.presoAte > T };
          await db.patch(up); // extrato, notícias, ranking e Pix com chaves fixas: repetir é inofensivo
          if (!(await db.put(pPath, limpo(p), lido.etag))) continue; // alguém mexeu no saldo no meio: refaz com o valor novo
          if (feitos.length) await db.patch(Object.fromEntries(feitos.map((id) => [`${B}/eco/fila/${uid}/${id}`, null])));
          jogadores++; acoes += aplicadas.length; recusadas += rec; pix += px; break;
        }
      }
      // Pix na caixa de entrada: o servidor credita (e, no tick, o navegador não recolhe mais nada)
      const inbox = ((await db.get(`${B}/eco/in`)).v ?? {}) as Record<string, Record<string, { from: string; name: string; valor: number; memo: string; camp?: boolean; at: number }>>;
      for (const [uid, m] of Object.entries(inbox)) caixas[uid] = Object.entries(m ?? {}).filter(([, v]) => v && Number(v.at) <= T && Number(v.valor) > 0).map(([id, v]) => ({ id, v })).sort((a, b) => a.v.at - b.v.at || a.id.localeCompare(b.id));
      for (const [uid, itens] of Object.entries(caixas)) {
        if (!itens.length) continue; const pPath = `${B}/eco/p/${uid}`;
        for (let tent = 0; tent < 4; tent++) {
          const lido = await db.get(pPath); if (lido.v === null) break; // sem conta: o Pix espera na caixa
          let p = normalizar(lido.v, newPlayer('Jogador', mk(uid, T))); const ja = new Set(p.tk === T ? p.tkIds ?? [] : []), entries: Entry[] = [], ids: string[] = [];
          for (const { id, v } of itens) { if (ja.has(id)) { ids.push(id); continue; } const r = run(p, { t: 'pixIn', valor: v.valor, memo: `${v.camp ? 'Doação' : 'Pix'} de ${v.name}${v.memo ? ` · ${v.memo}` : ''}`, camp: v.camp }, mk(uid, T)); ids.push(id); if (r.error) continue; p = r.p; entries.push(...r.entries); }
          p = { ...p, tk: T, tkIds: [...new Set([...ja, ...ids])].slice(-300), seq: ((lido.v as P).seq ?? 0) + 1 };
          const up: Record<string, unknown> = {}; entries.forEach((e, i) => (up[`${B}/eco/l/${uid}/tkin${T.toString(36)}_${i}`] = e)); up[`${B}/eco/rank/${uid}`] = { name: p.name, pat: patrimonio(p, mk(uid, T)), at: T, cargo: p.cargo?.kind ?? null, preso: p.presoAte > T };
          await db.patch(up);
          if (!(await db.put(pPath, limpo(p), lido.etag))) continue;
          await db.patch(Object.fromEntries(ids.map((id) => [`${B}/eco/in/${uid}/${id}`, null]))); break;
        }
      }
    }
    if (!flush) await db.patch({ [`${B}/tick/ultimo`]: T, [`${B}/tick/resumo`]: { at: now, tick: T, jogadores, acoes, recusadas, pix } });
    return { ok: true, tick: T, jogadores, acoes, recusadas, pix, ...(cfg ? {} : { motivo: 'sem-economia' as const }) };
  } catch (e) {
    return { ok: false, erro: (e as Error).message?.slice(0, 160) ?? 'erro' };
  } finally {
    await db.patch({ [lockP]: null }).catch(() => undefined);
  }
}
