'use client';
import { get, onDisconnect, onValue, push, ref, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../firebase';
import { CFG_PADRAO, normalizarCfg, roteiro, type DebateCfg, type Estado, type Etapa, type Fala } from './core';
import type { AvatarCfg } from './avatar';

const base = (eid: string, did: string) => `elections/${eid}/debates/${did}`;
export interface Slot { n: number; uid: string; name: string; av?: AvatarCfg; at: number }
export interface Presenca { uid: string; name: string; av?: AvatarCfg; at: number }
export interface Reacao { id: string; uid: string; e: string; at: number }
export const REACOES = ['👏', '😂', '😮', '👎', '❤️', '🔥'] as const;
const parse = <T,>(j: unknown): T | null => { try { return typeof j === 'string' ? (JSON.parse(j) as T) : null; } catch { return null; } };

/** deslocamento entre o relógio deste aparelho e o do servidor (para todos verem o MESMO cronômetro) */
export function useServerOffset() { const [o, setO] = useState(0); useEffect(() => onValue(ref(db, '.info/serverTimeOffset'), (s) => setO(Number(s.val()) || 0)), []); return o; }
export function useDebates(eid: string) {
  const [l, setL] = useState<{ id: string; cfg: DebateCfg; estado: Estado | null }[]>([]);
  useEffect(() => onValue(ref(db, `elections/${eid}/debates`), (s) => setL(Object.entries((s.val() ?? {}) as Record<string, { cfg?: { json?: string }; state?: Estado }>).map(([id, v]) => ({ id, cfg: normalizarCfg(parse(v.cfg?.json)), estado: v.state ?? null })).sort((a, b) => (b.estado?.inicio ?? 0) - (a.estado?.inicio ?? 0))), () => undefined), [eid]);
  return l;
}
export interface Sala { cfg: DebateCfg | null; estado: Estado | null; slots: Slot[]; plateia: Presenca[]; falas: Fala[]; votos: Record<string, number>[]; reacoes: Reacao[]; resultado: unknown; roteiro: Etapa[]; avatares: Record<string, AvatarCfg> }
export function useSala(eid: string, did: string | null): Sala {
  const [raw, setRaw] = useState<Record<string, unknown> | null>(null);
  useEffect(() => { if (!did) return; return onValue(ref(db, base(eid, did)), (s) => setRaw((s.val() as Record<string, unknown>) ?? {}), () => setRaw({})); }, [eid, did]);
  const [avs, setAvs] = useState<Record<string, AvatarCfg>>({});
  useEffect(() => onValue(ref(db, `elections/${eid}/avatares`), (s) => setAvs(Object.fromEntries(Object.entries((s.val() ?? {}) as Record<string, { json?: string }>).map(([u, v]) => [u, parse<AvatarCfg>(v.json)]).filter(([, v]) => v) as [string, AvatarCfg][])), () => undefined), [eid]);
  return useMemo(() => {
    const r = (raw ?? {}) as { cfg?: { json?: string }; state?: Estado; slots?: Record<string, { uid: string; name: string; at: number }>; aud?: Record<string, { name: string; at: number }>; falas?: Record<string, { idx: number; slot: string | number; uid: string; json: string }>; votos?: Record<string, Record<string, number>>; reacoes?: Record<string, { uid: string; e: string; at: number }>; resultado?: { json?: string } };
    const cfg = r.cfg ? normalizarCfg(parse(r.cfg.json)) : null, slots = Object.entries(r.slots ?? {}).map(([n, v]) => ({ n: Number(n), uid: v.uid, name: v.name, at: v.at, av: avs[v.uid] })).sort((a, b) => a.n - b.n);
    const plateia = Object.entries(r.aud ?? {}).map(([uid, v]) => ({ uid, name: v.name, at: v.at, av: avs[uid] })), estado = r.state ?? null;
    const falas = Object.values(r.falas ?? {}).map((f) => { const j = parse<{ texto: string; seg: number; usado: number }>(f.json); return j ? ({ idx: f.idx, slot: Number(f.slot), uid: f.uid, ...j } as Fala) : null; }).filter((x): x is Fala => !!x);
    const votos: Record<string, number>[] = []; Object.entries(r.votos ?? {}).forEach(([k, v]) => { votos[Number(k)] = v; });
    const fixos = estado?.sl ? estado.sl.split(',').map(Number).filter((n) => Number.isFinite(n)) : slots.map((s) => s.n), rt = cfg && estado ? roteiro(cfg, fixos, estado.seed) : [];
    return { cfg, estado, slots, plateia, falas, votos: Array.from(votos, (x) => x ?? {}), reacoes: Object.entries(r.reacoes ?? {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.at - b.at).slice(-40), resultado: r.resultado ? parse(r.resultado.json) : null, roteiro: rt, avatares: avs };
  }, [raw, avs]);
}
/* ───── ações ───── */
export async function criarDebate(eid: string, cfg: DebateCfg) { const id = `d${Date.now().toString(36)}`; await set(ref(db, `${base(eid, id)}/cfg`), { json: JSON.stringify(normalizarCfg(cfg)) }); await set(ref(db, `${base(eid, id)}/state`), { idx: 0, inicio: serverTimestamp(), fase: 'lobby', seed: id }); return id; }
export const salvarCfgDebate = (eid: string, did: string, cfg: DebateCfg) => set(ref(db, `${base(eid, did)}/cfg`), { json: JSON.stringify(normalizarCfg(cfg)) });
export const apagarDebate = (eid: string, did: string) => remove(ref(db, base(eid, did)));
export const salvarAvatar = (eid: string, uid: string, av: AvatarCfg) => set(ref(db, `elections/${eid}/avatares/${uid}`), { json: JSON.stringify(av) });
/** pega um púlpito (o primeiro livre ou o pedido). Transação: dois jogadores nunca ficam no mesmo. */
export async function tomarPulpito(eid: string, did: string, uid: string, name: string, n?: number): Promise<number | null> {
  const max = normalizarCfg(parse(((await get(ref(db, `${base(eid, did)}/cfg/json`))).val() as string) ?? '{}')).maxParticipantes, ocupados = (await get(ref(db, `${base(eid, did)}/slots`))).val() ?? {};
  if (Object.values(ocupados as Record<string, { uid: string }>).some((s) => s.uid === uid)) return Number(Object.entries(ocupados as Record<string, { uid: string }>).find(([, s]) => s.uid === uid)![0]);
  const ordem = n !== undefined ? [n] : Array.from({ length: max }, (_, i) => i);
  for (const k of ordem) { if (k < 0 || k >= max) continue; const r = await runTransaction(ref(db, `${base(eid, did)}/slots/${k}`), (cur) => (cur ? undefined : { uid, name, at: Date.now() })); if (r.committed) { await update(ref(db, `${base(eid, did)}/slots/${k}`), { at: serverTimestamp() }); void remove(ref(db, `${base(eid, did)}/aud/${uid}`)); onDisconnect(ref(db, `${base(eid, did)}/slots/${k}`)).remove(); return k; } }
  return null;
}
export async function sairPulpito(eid: string, did: string, n: number) { await remove(ref(db, `${base(eid, did)}/slots/${n}`)); }
/** entra na plateia (presença some sozinha ao fechar a aba) */
export function entrarPlateia(eid: string, did: string, uid: string, name: string) { const r = ref(db, `${base(eid, did)}/aud/${uid}`); void set(r, { name, at: serverTimestamp() }); void onDisconnect(r).remove(); return () => { void remove(r); }; }
export const avancarEtapa = (eid: string, did: string, de: number, para: Partial<Estado> & { fase: Estado['fase'] }) => runTransaction(ref(db, `${base(eid, did)}/state`), (cur: Estado | null) => { if (!cur || cur.idx !== de) return undefined; return { ...cur, ...para, inicio: serverTimestamp() as unknown as number, idx: para.idx ?? cur.idx }; });
export const setEstado = (eid: string, did: string, e: Partial<Estado>) => update(ref(db, `${base(eid, did)}/state`), e);
export const enviarFala = (eid: string, did: string, f: Fala) => set(ref(db, `${base(eid, did)}/falas/${f.idx}-${f.slot}`), { idx: f.idx, slot: String(f.slot), uid: f.uid, json: JSON.stringify({ texto: f.texto.slice(0, 1200), seg: f.seg, usado: Math.round(f.usado) }) });
export const votar = (eid: string, did: string, rodada: number, uid: string, slot: number) => set(ref(db, `${base(eid, did)}/votos/${rodada}/${uid}`), slot);
export const reagir = (eid: string, did: string, uid: string, e: string) => push(ref(db, `${base(eid, did)}/reacoes`), { uid, e, at: serverTimestamp() });
export const salvarResultado = (eid: string, did: string, r: unknown) => set(ref(db, `${base(eid, did)}/resultado`), { json: JSON.stringify(r).slice(0, 3000) });
export const legendaAoVivo = (eid: string, did: string, slot: number, texto: string) => set(ref(db, `${base(eid, did)}/live/${slot}`), { t: texto.slice(-240), at: serverTimestamp() });
export function useLegenda(eid: string, did: string | null) { const [l, setL] = useState<Record<string, { t: string; at: number }>>({}); useEffect(() => { if (!did) return; return onValue(ref(db, `${base(eid, did)}/live`), (s) => setL((s.val() ?? {}) as never), () => undefined); }, [eid, did]); return l; }
export { CFG_PADRAO };

/** admin: começa o debate com os púlpitos ocupados AGORA (o roteiro fica congelado) */
export const iniciarDebate = (eid: string, did: string, slots: number[]) => update(ref(db, `${base(eid, did)}/state`), { fase: 'andando', idx: 0, inicio: serverTimestamp(), sl: slots.join(','), pausadoEm: null });
export const pausarDebate = (eid: string, did: string) => update(ref(db, `${base(eid, did)}/state`), { fase: 'pausado', pausadoEm: serverTimestamp() });
export const retomarDebate = (eid: string, did: string, st: Estado, agoraServidor: number) => update(ref(db, `${base(eid, did)}/state`), { fase: 'andando', inicio: st.inicio + Math.max(0, agoraServidor - (st.pausadoEm ?? agoraServidor)), pausadoEm: null });
export const encerrarDebate = (eid: string, did: string) => update(ref(db, `${base(eid, did)}/state`), { fase: 'fim' });
