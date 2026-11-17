'use client';
import { onValue, ref } from 'firebase/database';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { db, ELECTION_ID } from './firebase';
import type { Ato } from './gabinete';
import type { Ind, Shock } from './eco/types';
import { worldAt } from './eco/world';
import type { EcoCfg } from './eco/types';
import { useTick } from './tickStore';
import { unitOf, aprovacao, aprovSerie, reunirEfeitos, shocksFrom, type AcaoLog, type Audiencia, type Decisao, type Mandato, type Projeto, type Proposta, type Veredito, type Efeito } from './rpg';

/**
 * UMA conexão com tudo do Gabinete RPG (projetos, decisões, ações, audiências, propostas, mandatos, atos) — aberta uma vez pelo Shell.
 * Daqui saem os `efeitos`, os `shocks` do governo (que entram na economia) e a aprovação (que entra no motor da urna).
 */
type J = { json?: string };
const parse = <T,>(v: J | null | undefined): T | null => { try { return v?.json ? (JSON.parse(v.json) as T) : null; } catch { return null; } };
const list = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, J>).map((x) => parse<T>(x)).filter(Boolean) as T[];
const flat = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, Record<string, J>>).flatMap((g) => list<T>(g));
interface RpgStore {
  ready: boolean; atos: Ato[]; projetos: Projeto[]; decisoes: Record<string, Decisao>; derrubadas: Record<string, number>; votantes: Record<string, string[]>; acoes: AcaoLog[]; audiencias: Audiencia[]; propostas: Proposta[]; vereditos: Veredito[];
  mandatos: Mandato[]; adminShocks: Shock[]; ecoCfg: EcoCfg | null; connect: (eid: string) => () => void;
}
let conns = 0;
export const useRpg = create<RpgStore>((set) => ({
  ready: false, atos: [], projetos: [], decisoes: {}, derrubadas: {}, votantes: {}, acoes: [], audiencias: [], propostas: [], vereditos: [], mandatos: [], adminShocks: [], ecoCfg: null,
  connect(eid) {
    if (conns++ > 0) return () => { conns--; };
    const g = `elections/${eid}/gabinete`, offs: (() => void)[] = [], on = (path: string, fn: (v: unknown) => void) => offs.push(onValue(ref(db, path), (s) => fn(s.val()), () => undefined));
    on(`${g}/atos`, (v) => set({ atos: list<Ato>(v).sort((a, b) => b.at - a.at), ready: true }));
    on(`${g}/projetos`, (v) => set({ projetos: list<Projeto>(v).sort((a, b) => b.at - a.at) }));
    on(`${g}/decisoes`, (v) => set({ decisoes: Object.fromEntries(list<Decisao>(v).map((d) => [d.projetoId, d])) }));
    on(`${g}/derrubadas`, (v) => { const e = Object.entries((v ?? {}) as Record<string, Record<string, unknown>>); set({ derrubadas: Object.fromEntries(e.map(([k, m]) => [k, Object.keys(m ?? {}).length])), votantes: Object.fromEntries(e.map(([k, m]) => [k, Object.keys(m ?? {})])) }); });
    on(`${g}/acoes`, (v) => set({ acoes: list<AcaoLog>(v).sort((a, b) => b.at - a.at) }));
    on(`${g}/audiencias`, (v) => set({ audiencias: list<Audiencia>(v).sort((a, b) => b.at - a.at) }));
    on(`${g}/propostas`, (v) => set({ propostas: flat<Proposta>(v).sort((a, b) => a.at - b.at) }));
    on(`${g}/vereditos`, (v) => set({ vereditos: flat<Veredito>(v) }));
    on(`elections/${eid}/mandatos`, (v) => set({ mandatos: Object.entries((v ?? {}) as Record<string, Omit<Mandato, 'uid'>>).map(([uid, m]) => ({ uid, ...m })) }));
    on(`elections/${eid}/eco/shocks`, (v) => set({ adminShocks: Object.values((v ?? {}) as Record<string, Shock>) }));
    on(`elections/${eid}/eco/config`, (v) => set({ ecoCfg: (v as EcoCfg | null) ?? null }));
    return () => { conns--; if (conns === 0) offs.forEach((f) => f()); };
  },
}));

/** tudo que o governo fez que pesa agora: efeitos, choques da economia e aprovação */
export function useGoverno$(now: number) {
  const s = useRpg(), tk = useTick(); useEffect(() => s.connect(ELECTION_ID), []); // eslint-disable-line react-hooks/exhaustive-deps
  const legisladores = s.mandatos.filter((m) => m.office === 'senador' || m.office === 'deputado').length;
  const r = useMemo(() => reunirEfeitos({ atos: s.atos, projetos: s.projetos, decisoes: s.decisoes, derrubadas: s.derrubadas, legisladores, acoes: s.acoes, audiencias: s.audiencias, propostas: s.propostas, vereditos: s.vereditos }, Math.floor(now / 1000) * 1000, tk), [tk.on, tk.hora, s.atos, s.projetos, s.decisoes, s.derrubadas, legisladores, s.acoes, s.audiencias, s.propostas, s.vereditos, now]);
  const govShocks = useMemo(() => shocksFrom(r.efeitos, s.ecoCfg), [r.efeitos, s.ecoCfg]);
  const ind: Ind | undefined = useMemo(() => (s.ecoCfg ? worldAt(s.ecoCfg, [...s.adminShocks, ...govShocks], now || Date.now()).ind : undefined), [s.ecoCfg, s.adminShocks, govShocks, now]);
  const unit = unitOf(s.ecoCfg), aprov = useMemo(() => aprovacao(r.efeitos, now || Date.now(), { unit, ind }), [r.efeitos, now, unit, ind]);
  const serie = useMemo(() => aprovSerie(r.efeitos, now || Date.now(), { unit, ind }, 20), [r.efeitos, Math.floor((now || 0) / 60_000), unit, ind]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, efeitos: r.efeitos as Efeito[], sancionadas: r.sancionadas, govShocks, shocks: [...s.adminShocks, ...govShocks], ind, aprov, serie, unit, legisladores };
}
