'use client';
import { onValue, ref } from 'firebase/database';
import { useEffect, useMemo, useState } from 'react';
import type { EcoCfg } from './eco/types';
import { db, ELECTION_ID } from './firebase';
import { relogio, type Relogio } from './tempo';

/** a configuração da economia (leve: só o documento de config) */
export function useEcoCfg(): EcoCfg | null | undefined {
  const [cfg, setCfg] = useState<EcoCfg | null | undefined>(undefined);
  useEffect(() => onValue(ref(db, `elections/${ELECTION_ID}/eco/config`), (s) => setCfg((s.val() as EcoCfg | null) ?? null), () => setCfg(null)), []);
  return cfg;
}
/** o relógio do jogo no instante `now` (null se a economia não foi ativada) */
export function useRelogio(now: number): { cfg: EcoCfg | null; r: Relogio | null } {
  const cfg = useEcoCfg() ?? null, sec = Math.floor(now / 1000);
  const r = useMemo(() => (cfg ? relogio(cfg, sec * 1000) : null), [cfg, sec]);
  return { cfg, r };
}
