'use client';
import { limitToLast, onValue, query, ref, remove, set } from 'firebase/database';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './auth';
import { newPlayer, patrimonio, run, settle } from './eco/engine';
import { useToasts } from './eco/store';
import type { Act, Ctx, EcoCfg, Entry, News, P, Shock } from './eco/types';
import { worldAt } from './eco/world';
import { ecoClaim, ecoPix, ecoRun, ecoSettle, normalize, type Outcome } from './ecoActions';
import { db, ELECTION_ID } from './firebase';
import { useProfile } from './profile';
import { useApuracao } from './store';
import { useRpg } from './rpgStore';
import { useTick } from './tickStore';
import { proximoTick, ultimoTick } from './tick';
import type { FilaItem } from './motor';
import { reunirEfeitos, shocksFrom } from './rpg';

const base = `elections/${ELECTION_ID}/eco`;
export interface FilaView { id: string; at: number; item: FilaItem }
/** no tick, TUDO o que o jogador decide espera o próximo tick — exceto o que não é uma decisão econômica (abrir a conta, posse, crédito de Pix, ajustes do admin) e, se o admin quiser, a bolsa */
const IMEDIATAS = new Set(['abrirConta', 'posse', 'pixIn', 'admin', 'soltar']);
export const deveEsperar = (a: Act, tk: { on: boolean; bolsaImediata?: boolean }) => tk.on && !IMEDIATAS.has(a.t) && !(tk.bolsaImediata && (a.t === 'acaoComprar' || a.t === 'acaoVender'));
export const brl = (v: number, c = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c, maximumFractionDigits: c });
export const brlK = (v: number) => (Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toFixed(2).replace('.', ',')} mi` : Math.abs(v) >= 1e4 ? `R$ ${(v / 1e3).toFixed(1).replace('.', ',')} mil` : brl(v, 0));

/** a economia do jogador logado: config, mundo, estado (já liquidado até agora), extrato, e a função `go` para agir */
export function useEco() {
  const { user } = useAuth(), profile = useProfile(user?.uid), { now } = useApuracao(), push = useToasts((s) => s.push);
  const [cfg, setCfg] = useState<EcoCfg | null | undefined>(undefined), [adminShocks, setShocks] = useState<Shock[]>([]), [raw, setRaw] = useState<unknown>(undefined), [busy, setBusy] = useState(false);
  useEffect(() => onValue(ref(db, `${base}/config`), (s) => setCfg((s.val() as EcoCfg | null) ?? null), () => setCfg(null)), []);
  useEffect(() => onValue(ref(db, `${base}/shocks`), (s) => setShocks(Object.values((s.val() ?? {}) as Record<string, Shock>)), () => undefined), []);
  // as leis, decretos e ações do Gabinete viram choques na economia (mesmo cálculo em todo navegador)
  const rp = useRpg(), tk = useTick(), govShocks = useMemo(() => shocksFrom(reunirEfeitos({ atos: rp.atos, projetos: rp.projetos, decisoes: rp.decisoes, derrubadas: rp.derrubadas, legisladores: rp.mandatos.filter((m) => m.office === 'senador' || m.office === 'deputado').length, acoes: rp.acoes, audiencias: rp.audiencias, propostas: rp.propostas, vereditos: rp.vereditos }, Math.floor((now || Date.now()) / 60_000) * 60_000, tk).efeitos, cfg ?? null), [tk.on, tk.hora, now && Math.floor(now / 60_000), rp.atos, rp.projetos, rp.decisoes, rp.derrubadas, rp.mandatos, rp.acoes, rp.audiencias, rp.propostas, rp.vereditos, cfg]);
  useEffect(() => useRpg.getState().connect(ELECTION_ID), []);
  const shocks = useMemo(() => [...adminShocks, ...govShocks], [adminShocks, govShocks]);
  useEffect(() => { if (!user) return; return onValue(ref(db, `${base}/p/${user.uid}`), (s) => setRaw(s.val()), () => setRaw(null)); }, [user]);
  const t = now || Date.now(), name = profile?.name || user?.displayName || 'Jogador';
  const ctx: Ctx | null = useMemo(() => (cfg && user && rp.ready ? { cfg, now: t, w: worldAt(cfg, shocks, t), uid: user.uid } : null), [cfg, shocks, user, t, rp.ready]);
  const stored = useMemo<P | null>(() => (raw && ctx ? normalize(raw, newPlayer(name, ctx)) : null), [raw, ctx?.cfg, name]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = useMemo(() => (stored && ctx ? (tk.on ? stored : settle(stored, ctx).p) : null), [stored, tk.on, ctx?.w.month, ctx?.now && Math.floor(ctx.now / 1000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctxRef = useRef(ctx); ctxRef.current = ctx;
  // TICK: o que o jogador faz fica numa fila e só vale no próximo tick (o servidor processa); aqui mostramos o estado do último tick + a fila
  const tickOn = tk.on, uid = user?.uid, [fila, setFila] = useState<FilaView[]>([]);
  useEffect(() => { if (!uid) return; return onValue(ref(db, `${base}/fila/${uid}`), (s) => setFila(Object.entries((s.val() ?? {}) as Record<string, { at?: number; json?: string }>).map(([id, x]) => { let item: FilaItem | null = null; try { item = JSON.parse(String(x?.json)) as FilaItem; } catch { /* item ilegível */ } return item ? { id, at: Number(x?.at) || 0, item } : null; }).filter((x): x is FilaView => !!x).sort((a, b) => a.at - b.at)), () => undefined); }, [uid]);
  const filaRef = useRef(fila); filaRef.current = fila;
  const tkRef = useRef(tk); tkRef.current = tk;
  // vira o mês: grava a liquidação (salário, parcelas…) e avisa
  const lastMes = useRef(-1);
  useEffect(() => { if (tk.on || !user || !ctx || !stored || stored.mes >= ctx.w.month || lastMes.current === ctx.w.month) return; lastMes.current = ctx.w.month; void ecoSettle(ELECTION_ID, user.uid, name, ctx).then((r) => { if (r.ok && r.p) push({ icon: '📅', text: 'Virou o mês', sub: 'Salário, juros e contas foram processados.', tone: 'info' }); }); }, [user, ctx, stored, name, push, tk.on]);
  /** o estado do jogador depois de TODAS as ações da fila, na ordem, cada uma no instante em que foi feita (é com ele que se valida a próxima) */
  const projetar = useCallback((c: Ctx): P | null => {
    if (!stored) return null; let q: P = stored;
    for (const f of filaRef.current) { const r = run(q, f.item.a, { ...c, now: f.at, w: worldAt(c.cfg, shocksRef.current, f.at) }); if (!r.error) q = r.p; }
    return q;
  }, [stored]);
  const shocksRef = useRef(shocks); shocksRef.current = shocks;
  const enfileirar = async (a: Act, c: Ctx, extra: Partial<FilaItem> = {}): Promise<Outcome> => {
    if (!user) return { ok: false, error: 'Economia indisponível.' };
    if (filaRef.current.length >= 60) return { ok: false, error: 'Muitas ações na fila: espere o próximo tick (às 8h) para continuar.' };
    const at = useApuracao.getState().now || Date.now(), q = projetar(c); if (!q) return { ok: false, error: 'Abra a sua conta primeiro.' };
    const chk = run(q, a, { ...c, now: at }); if (chk.error) return { ok: false, error: chk.error };
    const id = `${at.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    try { await set(ref(db, `${base}/fila/${user.uid}/${id}`), { at, json: JSON.stringify({ a, name, ...extra } satisfies FilaItem) }); } catch { return { ok: false, error: 'Sem conexão com o banco. Tente de novo.' }; }
    return { ok: true, pendente: true, out: {}, at: proximoTick(at, tkRef.current.hora) };
  };
  const cancelar = useCallback(async (id: string) => { if (!user) return; try { await remove(ref(db, `${base}/fila/${user.uid}/${id}`)); } catch { /* sem conexão */ } }, [user]);
  const go = useCallback(async (a: Act): Promise<Outcome> => { const c = ctxRef.current; if (!user || !c) return { ok: false, error: 'Economia indisponível.' }; setBusy(true); try { if (deveEsperar(a, tkRef.current)) return await enfileirar(a, c); return await ecoRun(ELECTION_ID, user.uid, name, a, { ...c, now: useApuracao.getState().now || Date.now() }); } finally { setBusy(false); } }, [user, name, stored]); // eslint-disable-line react-hooks/exhaustive-deps
  const pix = useCallback(async (to: string, valor: number, memo: string, toName: string, camp = false) => {
    const c = ctxRef.current; if (!user || !c) return { ok: false, error: 'Economia indisponível.' } as Outcome; setBusy(true);
    try {
      if (tkRef.current.on) { if (to === user.uid) return { ok: false, error: 'Você não pode enviar um Pix para si mesmo.' } as Outcome; return await enfileirar({ t: 'pixOut', valor, memo: `Pix para ${toName || memo || 'destinatário'}` }, c, { to, toName, camp, rot: memo }); }
      return await ecoPix(ELECTION_ID, user.uid, name, to, valor, toName || memo, { ...c, now: useApuracao.getState().now || Date.now() }, camp);
    } finally { setBusy(false); }
  }, [user, name, stored]); // eslint-disable-line react-hooks/exhaustive-deps
  return { cfg, shocks, ctx, p, stored, loading: cfg === undefined || (!!user && !!cfg && raw === undefined), enabled: !!cfg, hasAccount: !!stored, go, pix, busy, name, tickOn, tick: tk, fila, cancelar, proximo: proximoTick(t, tk.hora), ultimo: ultimoTick(t, tk.hora), patrimonio: p && ctx ? patrimonio(p, ctx) : 0 };
}
export function useLedger(uid: string | undefined, n = 80) {
  const [l, setL] = useState<(Entry & { k: string })[]>([]);
  useEffect(() => { if (!uid) return; return onValue(query(ref(db, `${base}/l/${uid}`), limitToLast(n)), (s) => { const o = (s.val() ?? {}) as Record<string, Entry>; setL(Object.entries(o).map(([k, v]) => ({ ...v, k })).sort((a, b) => b.at - a.at || b.k.localeCompare(a.k))); }, () => undefined); }, [uid, n]);
  return l;
}
export type RankRow = { uid: string; name: string; pat: number; at: number; cargo: string | null; preso: boolean };
export function useRank() {
  const [r, setR] = useState<RankRow[]>([]);
  useEffect(() => onValue(ref(db, `${base}/rank`), (s) => setR(Object.entries((s.val() ?? {}) as Record<string, Omit<RankRow, 'uid'>>).map(([uid, v]) => ({ uid, ...v })).sort((a, b) => b.pat - a.pat)), () => undefined), []);
  return r;
}
export function useNews(n = 30) {
  const [l, setL] = useState<(News & { k: string })[]>([]);
  useEffect(() => onValue(query(ref(db, `${base}/news`), limitToLast(n)), (s) => setL(Object.entries((s.val() ?? {}) as Record<string, News>).map(([k, v]) => ({ ...v, k })).sort((a, b) => b.at - a.at)), () => undefined), [n]);
  return l;
}
/** recolhe os Pix recebidos (a “caixa de entrada”): cada um é creditado uma única vez e aparece como aviso */
export function useInbox(e: { cfg: EcoCfg | null | undefined; ctx: Ctx | null; name: string }) {
  const { user } = useAuth(), tk = useTick(), push = useToasts((s) => s.push), seen = useRef(new Set<string>()), ctxRef = useRef(e.ctx); ctxRef.current = e.ctx;
  useEffect(() => {
    if (!user || !e.cfg || tk.on) return; // no tick quem credita os Pix é o servidor
    return onValue(ref(db, `${base}/in/${user.uid}`), (s) => {
      Object.entries((s.val() ?? {}) as Record<string, { from: string; name: string; valor: number; memo: string; camp?: boolean }>).forEach(([id, item]) => {
        const c = ctxRef.current; if (seen.current.has(id) || !c) return; seen.current.add(id);
        void ecoClaim(ELECTION_ID, user.uid, e.name, id, item, { ...c, now: useApuracao.getState().now || Date.now() }).then((r) => { if (r.ok) push({ icon: item.camp ? '🗳️' : '💸', text: `${item.camp ? 'Doação' : 'Pix'} recebido: ${brl(item.valor)}`, sub: `de ${item.name}${item.memo ? ` · ${item.memo}` : ''}`, tone: 'ok' }); });
      });
    }, () => undefined);
  }, [user, e.cfg, e.name, push, tk.on]);
}
