'use client';
import { useMemo, useState } from 'react';
import { CartesianGrid, Customized, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { relaxY } from '@/lib/relax';
import { useHistory } from '@/lib/apuracaoHistory';
import type { Candidate } from '@/lib/types';

const pt = (v: number, d = 1) => v.toFixed(d).replace('.', ',');
/** Eixo Y "redondo": de 4 em 4 pontos percentuais (de 10 em 10 quando a disputa é muito aberta). */
export function yAxisFor(values: number[]): { domain: [number, number]; ticks: number[] } {
  if (!values.length) return { domain: [0, 40], ticks: [0, 10, 20, 30, 40] };
  const lo = Math.min(...values), hi = Math.max(...values), step = hi - lo > 44 ? 10 : 4, a = Math.max(0, Math.floor((lo - 0.5) / step) * step), b = Math.min(100, Math.max(a + step * 2, Math.ceil((hi + 0.5) / step) * step));
  return { domain: [a, b], ticks: Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step) };
}

/** Bolinha + % colorida no fim de cada linha. Fica numa camada à parte porque precisa afastar rótulos vizinhos (valores próximos se sobreporiam). */
function EndLabels({ xAxisMap, yAxisMap, series, data }: { xAxisMap?: Record<string, { scale: (v: number) => number }>; yAxisMap?: Record<string, { scale: (v: number) => number }>; series: { id: string; color: string }[]; data: { apurado: number; [k: string]: number }[] }) {
  const xs = xAxisMap && Object.values(xAxisMap)[0], ys = yAxisMap && Object.values(yAxisMap)[0], last = data[data.length - 1];
  if (!xs || !ys || !last) return null;
  const rows = series.filter((s) => typeof last[s.id] === 'number').map((s) => ({ ...s, v: last[s.id], y: ys.scale(last[s.id]) })), ly = relaxY(rows.map((r) => r.y), 13), x = xs.scale(last.apurado);
  return (
    <g pointerEvents="none">
      {rows.map((r, k) => (
        <g key={r.id}>
          {Math.abs(ly[k] - r.y) > 1 && <line x1={x} y1={r.y} x2={x + 9} y2={ly[k]} stroke={r.color} strokeOpacity={0.5} strokeWidth={1} />}
          <circle cx={x} cy={r.y} r={3.2} fill={r.color} stroke="#202225" strokeWidth={1.2} />
          <text x={x + 12} y={ly[k]} dy="0.34em" fill={r.color} fontSize={11} fontWeight={700} fontFamily="var(--font-mono)">{pt(r.v)}%</text>
        </g>
      ))}
    </g>
  );
}

/**
 * "Ao longo da apuração": linhas finas e contínuas (uma por candidato) — X = % dos precincts apuradas (0–100), Y = % dos votos válidos.
 * A série só vai até o % já apurado. Recolhido: título à esquerda e legenda inline à direita; aberto: o gráfico.
 * Lê `historyData` da store municipal (uma fotografia a cada 1% de apuração; reconstruída ao entrar no meio da apuração).
 */
export function EvolutionLineChart({ cands, defaultOpen = true, height = 210, bare = false }: { cands: Candidate[]; defaultOpen?: boolean; height?: number; bare?: boolean }) {
  const data = useHistory((s) => s.historyData), [openState, setOpen] = useState(defaultOpen), open = bare || openState;
  const series = useMemo(() => cands.map((c) => ({ id: c.id, name: c.name, color: c.color })), [cands]);
  const axis = useMemo(() => yAxisFor(data.flatMap((p) => series.map((s) => p[s.id]).filter((v) => typeof v === 'number'))), [data, series]);
  const dataKey = (p: { apurado: number }) => p.apurado;
  return (
    <section aria-label="Ao longo da apuração">
      {!bare && <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left">
        <span className="flex shrink-0 items-center gap-2 text-[15px] font-bold text-white">Ao longo da apuração<span aria-hidden className={`text-xs text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}>▾</span></span>
        <span className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-1">
          {series.map((s) => <span key={s.id} className="flex items-center gap-1.5 text-[12px] text-slate-300"><i className="h-[3px] w-4 rounded-full" style={{ background: s.color }} />{s.name}</span>)}
        </span>
      </button>}
      {open && (
        <div className="px-3 pb-4 fade-in" style={{ height: height + 28 }}>
          {data.length < 2 ? <p className="grid h-full place-items-center font-mono text-xs text-slate-500">O gráfico aparece quando os primeiros precincts reportarem.</p> : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 10, right: 62, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,.09)" strokeDasharray="2 5" vertical={false} />
                <XAxis type="number" dataKey={dataKey} domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v: number) => (v === 0 ? '0% dos precincts' : `${v}%`)} stroke="rgba(255,255,255,.14)" tick={{ fill: '#8c939b', fontSize: 11, fontFamily: 'var(--font-mono)' }} tickMargin={8} />
                <YAxis type="number" domain={axis.domain} ticks={axis.ticks} tickFormatter={(v: number) => `${v}%`} width={42} axisLine={false} tickLine={false} tick={{ fill: '#8c939b', fontSize: 11, fontFamily: 'var(--font-mono)' }} />
                {series.map((s) => <Line key={s.id} type="monotone" dataKey={s.id} stroke={s.color} strokeWidth={1.7} dot={false} activeDot={false} isAnimationActive={false} connectNulls />)}
                <Customized component={<EndLabels series={series} data={data} />} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      )}
    </section>
  );
}
