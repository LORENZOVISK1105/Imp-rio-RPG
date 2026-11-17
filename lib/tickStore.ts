'use client';
import { onValue, ref } from 'firebase/database';
import { useEffect } from 'react';
import { create } from 'zustand';
import { db, ELECTION_ID } from './firebase';
import { TICK_OFF, tickCfg, type TickCfg } from './tick';

/** a configuração do tick (`elections/{id}/tick`), lida uma vez para o site inteiro. Sem nó = desligado. */
interface S { cfg: TickCfg; loaded: boolean; connect: (eid: string) => () => void }
let n = 0, off: (() => void) | null = null;
export const useTickStore = create<S>((set) => ({
  cfg: TICK_OFF, loaded: false,
  connect(eid) {
    if (n++ === 0) off = onValue(ref(db, `elections/${eid}/tick`), (s) => set({ cfg: tickCfg(s.val()), loaded: true }), () => set({ loaded: true }));
    return () => { if (--n === 0) { off?.(); off = null; } };
  },
}));
/** use em qualquer tela: devolve a configuração atual do tick e garante a conexão */
export function useTick(): TickCfg { useEffect(() => useTickStore.getState().connect(ELECTION_ID), []); return useTickStore((s) => s.cfg); }
