'use client';
import { useEffect, useRef } from 'react';
import { freezePlan } from './actions';
import { useAuth } from './auth';
import { useApuracao } from './store';

/** Quando o relógio chega à apuração e ainda não há plano, o navegador do admin o congela; qualquer outro navegador pede ao servidor (/api/freeze, se configurado). */
export function useAutoFreeze(eid: string) {
  const { role } = useAuth();
  const { meta, planData, phase, now, testing } = useApuracao();
  const busy = useRef(false);
  useEffect(() => {
    if (testing || !meta || planData || busy.current || (phase !== 'counting' && phase !== 'finished')) return;
    busy.current = true;
    const run = role === 'admin' ? freezePlan(eid) : fetch('/api/freeze', { method: 'POST' }).then(() => undefined);
    Promise.resolve(run).catch(() => undefined).finally(() => setTimeout(() => { busy.current = false; }, 5000)); // tenta de novo em 5 s se falhar
  }, [role, meta, planData, phase, now, eid, testing]);
}
