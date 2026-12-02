'use client';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth';
import { cargosFrom } from '@/lib/eco/cargos';
import { useApuracao } from '@/lib/store';
import { useEco, useInbox } from '@/lib/useEco';
import { FxHost, ToastHost } from './kit';

/** O que a economia faz sozinha enquanto você navega: recolhe Pix recebidos, liquida a virada do mês, dá posse (salário) a quem foi eleito e mostra avisos e efeitos. */
export function EcoRuntime() {
  const e = useEco(), { user } = useAuth(), { engine, races, cmap, planData, phase } = useApuracao(), done = useRef('');
  useInbox({ cfg: e.cfg, ctx: e.ctx, name: e.name });
  useEffect(() => {
    if (!user || !e.ctx || !e.stored || e.stored.cargo || phase !== 'finished') return;
    const mine = cargosFrom({ engine, races, cmap, real: planData?.realVotes, wPlayers: planData?.weights?.players, opinion: planData?.opinion }).find((c) => c.uid === user.uid);
    if (!mine || done.current === mine.cargo.kind + (mine.cargo.uf ?? '')) return; done.current = mine.cargo.kind + (mine.cargo.uf ?? '');
    void e.go({ t: 'posse', cargo: { ...mine.cargo, mes: e.ctx.w.month } });
  }, [user, e.ctx?.w.month, e.stored, phase, engine, races, cmap, planData]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><ToastHost /><FxHost /></>;
}
