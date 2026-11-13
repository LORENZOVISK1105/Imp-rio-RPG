'use client';
import { limitToLast, onValue, query, ref } from 'firebase/database';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './auth';
import { newPlayer, patrimonio, settle } from './eco/engine';
import { useToasts } from './eco/store';
import type { Act, Ctx, EcoCfg, Entry, News, P, Shock } from './eco/types';
import { worldAt } from './eco/world';
import { ecoClaim, ecoPix, ecoRun, ecoSettle, normalize, type Outcome } from './ecoActions';
import { db, ELECTION_ID } from './firebase';
import { useProfile } from './profile';
import { useApuracao } from './store';
import { useRpg } from './rpgStore';
import { reunirEfeitos, shocksFrom } from './rpg';

const base = `elections/${ELECTION_ID}/eco`;
export const brl = (v: number, c = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c, maximumFractionDigits: c });
export const brlK = (v: number) => (Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toFixed(2).replace('.', ',')} mi` : Math.abs(v) >= 1e4 ? `R$ ${(v / 1e3).toFixed(1).replace('.', ',')} mil` : brl(v, 0));

/** a economia do jogador logado: config, mundo, estado (já liquidado até agora), extrato, e a função `go` para agir */
export function useEco() {
  const { user } = useAuth(), profile = useProfile(user?.uid), { now } = useApuracao(), push = useToasts((s) => s.push);
  const [cfg, setCfg] = useState<EcoCfg | null | undefined>(undefined), [adminShocks, setShocks] = useState<Shock[]>([]), [raw, setRaw] = useState<unknown>(undefined), [busy, setBusy] = useState(false);
  useEffect(() => onValue(ref(db, `${base}/config`), (s) => setCfg((s.val() as EcoCfg | null) ?? null), () => setCfg(null)), []);
  useEffect(() => onValue(ref(db, `${base}/shocks`), (s) => setShocks(Object.values((s.val() ?? {}) as Record<string, Shock>)), () => undefined), []);
  // as leis, decretos e ações do Gabinete viram choques na economia (mesmo cálculo em todo navegador)
  const rp = useRpg(), govShocks = useMemo(() => shocksFrom(reunirEfeitos({ atos: rp.atos, projetos: rp.projetos, decisoes: rp.decisoes, derrubadas: rp.derrubadas, legisladores: rp.mandatos.filter((m) => m.office === 'senador' || m.office === 'deputado').length, acoes: rp.acoes, audiencias: rp.audiencias, propostas: rp.propostas, vereditos: rp.vereditos }, Math.floor((now || Date.now()) / 60_000) * 60_000).efeitos, cfg ?? null), [now && Math.floor(now / 60_000), rp.atos, rp.projetos, rp.decisoes, rp.derrubadas, rp.mandatos, rp.acoes, rp.audiencias, rp.propostas, rp.vereditos, cfg]);
  useEffect(() => useRpg.getState().connect(ELECTION_ID), []);
  const shocks = useMemo(() => [...adminShocks, ...govShocks], [adminShocks, govShocks]);
  useEffect(() => { if (!user) return; return onValue(ref(db, `${base}/p/${user.uid}`), (s) => setRaw(s.val()), () => setRaw(null)); }, [user]);
  const t = now || Date.now(), name = profile?.name || user?.displayName || 'Jogador';
  const ctx: Ctx | null = useMemo(() => (cfg && user && rp.ready ? { cfg, now: t, w: worldAt(cfg, shocks, t), uid: user.uid } : null), [cfg, shocks, user, t, rp.ready]);
  const stored = useMemo<P | null>(() => (raw && ctx ? normalize(raw, newPlayer(name, ctx)) : null), [raw, ctx?.cfg, name]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = useMemo(() => (stored && ctx ? settle(stored, ctx).p : null), [stored, ctx?.w.month, ctx?.now && Math.floor(ctx.now / 1000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctxRef = useRef(ctx); ctxRef.current = ctx;
  // vira o mês: grava a liquidação (salário, parcelas…) e avisa
  const lastMes = useRef(-1);
  useEffect(() => { if (!user || !ctx || !stored || stored.mes >= ctx.w.month || lastMes.current === ctx.w.month) return; lastMes.current = ctx.w.month; void ecoSettle(ELECTION_ID, user.uid, name, ctx).then((r) => { if (r.ok && r.p) push({ icon: '📅', text: 'Virou o mês', sub: 'Salário, juros e contas foram processados.', tone: 'info' }); }); }, [user, ctx, stored, name, push]);
  const go = useCallback(async (a: Act): Promise<Outcome> => { const c = ctxRef.current; if (!user || !c) return { ok: false, error: 'Economia indisponível.' }; setBusy(true); try { return await ecoRun(ELECTION_ID, user.uid, name, a, { ...c, now: useApuracao.getState().now || Date.now() }); } finally { setBusy(false); } }, [user, name]);
  const pix = useCallback(async (to: string, valor: number, memo: string, toName: string, camp = false) => { const c = ctxRef.current; if (!user || !c) return { ok: false, error: 'Economia indisponível.' } as Outcome; setBusy(true); try { return await ecoPix(ELECTION_ID, user.uid, name, to, valor, toName || memo, { ...c, now: useApuracao.getState().now || Date.now() }, camp); } finally { setBusy(false); } }, [user, name]);
  return { cfg, shocks, ctx, p, stored, loading: cfg === undefined || (!!user && !!cfg && raw === undefined), enabled: !!cfg, hasAccount: !!stored, go, pix, busy, name, patrimonio: p && ctx ? patrimonio(p, ctx) : 0 };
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
  const { user } = useAuth(), push = useToasts((s) => s.push), seen = useRef(new Set<string>()), ctxRef = useRef(e.ctx); ctxRef.current = e.ctx;
  useEffect(() => {
    if (!user || !e.cfg) return;
    return onValue(ref(db, `${base}/in/${user.uid}`), (s) => {
      Object.entries((s.val() ?? {}) as Record<string, { from: string; name: string; valor: number; memo: string; camp?: boolean }>).forEach(([id, item]) => {
        const c = ctxRef.current; if (seen.current.has(id) || !c) return; seen.current.add(id);
        void ecoClaim(ELECTION_ID, user.uid, e.name, id, item, { ...c, now: useApuracao.getState().now || Date.now() }).then((r) => { if (r.ok) push({ icon: item.camp ? '🗳️' : '💸', text: `${item.camp ? 'Doação' : 'Pix'} recebido: ${brl(item.valor)}`, sub: `de ${item.name}${item.memo ? ` · ${item.memo}` : ''}`, tone: 'ok' }); });
      });
    }, () => undefined);
  }, [user, e.cfg, e.name, push]);
}
