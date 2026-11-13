'use client';
import { useBatchSeconds } from '@/lib/store';
import type { BlankNull as BN, Turnout } from '@/lib/types';
import { FluidCounter } from './FluidCounter';

const ROWS = [{ key: 'blank', label: 'Em Branco', color: '#5b82a8' }, { key: 'nul', label: 'Nulos', color: '#f0d4ff' }] as const;

/** Brancos e nulos no estilo do painel do TSE: quadradinho de cor + total, o rótulo embaixo e o % (sobre TODOS os votos apurados) à direita. */
export function BlankNullRows({ data, turnout }: { data?: BN | null; turnout?: Turnout | null }) {
  const dur = useBatchSeconds();
  if (!data && !turnout) return null;
  return (
    <div className="space-y-3.5 border-t border-white/10 pt-4">
      {data && ROWS.map((r) => (
        <div key={r.key} className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-mono text-[15px]"><i className="h-3.5 w-3.5 rounded-[3px]" style={{ background: r.color }} /><FluidCounter value={data[r.key]} duration={dur} /></div>
            <div className="mt-0.5 text-[13px] text-slate-400">{r.label}</div>
          </div>
          <b className="text-xl tabular-nums"><FluidCounter value={(r.key === 'blank' ? data.blankPct : data.nulPct) * 100} decimals={2} suffix="%" duration={dur} /></b>
        </div>
      ))}
      {turnout && turnout.electorate > 0 && (
        <div className="space-y-3 border-t border-white/10 pt-3.5">
          {([['Comparecimento', turnout.turnout, turnout.turnoutPct, '#34d399'], ['Abstenção', turnout.abstention, turnout.abstentionPct, '#fbbf24']] as const).map(([l, v, p, c]) => (
            <div key={l} className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2 font-mono text-[15px]"><i className="h-3.5 w-3.5 rounded-[3px]" style={{ background: c }} /><FluidCounter value={v} duration={dur} /></div><div className="mt-0.5 text-[13px] text-slate-400">{l}</div></div><b className="text-xl tabular-nums"><FluidCounter value={p * 100} decimals={2} suffix="%" duration={dur} /></b></div>
          ))}
          <p className="font-mono text-[11px] text-slate-500">Eleitorado apurado: <FluidCounter value={turnout.electorate} duration={dur} /></p>
        </div>
      )}
    </div>
  );
}
