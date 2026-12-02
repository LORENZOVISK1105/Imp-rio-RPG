'use client';
import { onValue, ref } from 'firebase/database';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { db } from './firebase';
import { governosEm, parseGov, type GovParsed, type RawGov } from './jogo/motor';
import type { Ind } from './eco/types';

/** UMA conexão com os dados de governo (mandatos, ações, movimentos), compartilhada pelo app inteiro. */
interface GovStore { raw: RawGov; parsed: GovParsed; loaded: boolean; connect: (eid: string) => () => void }
const EMPTY: GovParsed = parseGov({});
export const useGovStore = create<GovStore>((set, get) => ({
  raw: {}, parsed: EMPTY, loaded: false,
  connect: (eid) => {
    const base = `elections/${eid}`, keys = ['mandatos', 'gov', 'movs', 'movsApoios', 'govcfg'] as const, off = keys.map((k) => onValue(ref(db, `${base}/${k}`), (s) => { const raw = { ...get().raw, [k === 'movsApoios' ? 'apoios' : k === 'govcfg' ? 'cfg' : k]: s.val() } as RawGov; set({ raw, parsed: parseGov(raw), loaded: true }); }, () => set({ loaded: true })));
    return () => off.forEach((f) => f());
  },
}));
/** governos vivos agora (aprovação, áreas, pendências…) */
export function useGovernos(now: number, ind?: Ind, jogadores = 20) {
  const parsed = useGovStore((s) => s.parsed), loaded = useGovStore((s) => s.loaded), bucket = Math.floor(now / 5000);
  const vivos = useMemo(() => governosEm(parsed, now, ind, jogadores), [parsed, bucket, ind, jogadores]); // eslint-disable-line react-hooks/exhaustive-deps
  return { parsed, vivos, loaded };
}
