'use client';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth';
import { cargosFrom } from '@/lib/eco/cargos';
import { useApuracao } from '@/lib/store';
import { useEco, useInbox } from '@/lib/useEco';
import { useTick } from '@/lib/tickStore';
import { ultimoTick } from '@/lib/tick';
import { FxHost, ToastHost } from './kit';

/** O que a economia faz sozinha enquanto você navega: recolhe Pix recebidos, liquida a virada do mês, dá posse (salário) a quem foi eleito e mostra avisos e efeitos. */
export function EcoRuntime() {
  const e = useEco(), { user } = useAuth(), { engine, races, cmap, planData, phase, now } = useApuracao(), done = useRef('');
  useInbox({ cfg: e.cfg, ctx: e.ctx, name: e.name });
  // TICK: se já passou das 8h e o servidor ainda não virou o dia (o cron pode atrasar), qualquer visita pede para ele virar — é seguro e só roda uma vez por tick
  const tk = useTick(), tent = useRef(0);
  useEffect(() => {
    if (!now) return; const dev = ultimoTick(now, tk.hora); // tick desligado com ação ainda na fila: pede para descarregar
    if (tk.on ? (tk.ultimo ?? 0) >= dev : e.fila.length === 0) return; if (Date.now() - tent.current < 5 * 60_000) return; tent.current = Date.now();
    try { void fetch('/api/motor', { method: 'POST' }).catch(() => undefined); } catch { /* sem rede */ }
  }, [tk.on, tk.hora, tk.ultimo, e.fila.length, now && Math.floor(now / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!user || !e.ctx || !e.stored || e.stored.cargo || phase !== 'finished') return;
    const mine = cargosFrom({ engine, races, cmap, real: planData?.realVotes, wPlayers: planData?.weights?.players, opinion: planData?.opinion }).find((c) => c.uid === user.uid);
    if (!mine || done.current === mine.cargo.kind + (mine.cargo.uf ?? '')) return; done.current = mine.cargo.kind + (mine.cargo.uf ?? '');
    void e.go({ t: 'posse', cargo: { ...mine.cargo, mes: e.ctx.w.month } });
  }, [user, e.ctx?.w.month, e.stored, phase, engine, races, cmap, planData]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><ToastHost /><FxHost /></>;
}
