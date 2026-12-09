'use client';
import { useEffect, useState } from 'react';
import { fmtDur } from '@/lib/format';
import { useRelogio } from '@/lib/useTempo';

/** Chip do calendário do jogo na barra do topo: "Mês 3 · dia 4/7", barra do mês e contagem até o próximo tick (virada de dia). */
export function RelogioJogo({ now }: { now: number }) {
  const { r } = useRelogio(now), [aberto, setAberto] = useState(false);
  useEffect(() => { if (!aberto) return; const f = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [aberto]);
  if (!r) return null;
  const hora = new Date(r.proximoTick).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="rj">
      <button type="button" className="rj__chip" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} title="Calendário do jogo">
        <span className="rj__mes">Mês {r.mes}</span><span className="rj__dia">dia {r.dia}/{r.diasNoMes}</span>
        <span className="rj__barra" aria-hidden="true"><i style={{ width: `${(r.progMes * 100).toFixed(1)}%` }} /></span>
      </button>
      {aberto && (
        <div className="rj__pop" role="dialog" aria-label="Calendário do jogo">
          <b className="rj__titulo">{r.mesAnoLabel}</b>
          <div className="rj__dias" aria-hidden="true">{Array.from({ length: r.diasNoMes }, (_, i) => <span key={i} className={i + 1 < r.dia ? 'passou' : i + 1 === r.dia ? 'hoje' : ''}>{i + 1}</span>)}</div>
          <p>Hoje é o <b>dia {r.dia}</b> de {r.diasNoMes} do <b>mês {r.mes}</b>.</p>
          <p>Próximo tick às <b>{hora}</b> (em {fmtDur(r.faltaTick)}).</p>
          <p>O mês vira em <b>{fmtDur(r.faltaMes)}</b>: salários, parcelas, juros e indicadores.</p>
        </div>
      )}
    </div>
  );
}
