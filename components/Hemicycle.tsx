'use client';
import { useMemo } from 'react';
import { largestRemainder } from '@/lib/engine/math';

export interface Seat { color: string; state: 'decided' | 'leading' | 'open' }
const CX = 100, CY = 98, R0 = 92, R_IN = 0.46;

/**
 * Gráfico de meia-lua (hemiciclo). Cadeiras em fileiras concêntricas (mais cadeiras nas fileiras externas, proporcional ao raio);
 * depois TODAS as cadeiras são ordenadas pelo ângulo, da esquerda para a direita. Quem chega ordenado (esquerda → centro → direita)
 * ocupa o arco na ordem — assim cada partido forma uma "fatia" contínua, como nos gráficos de parlamento de TV.
 */
function layout(n: number) {
  const rows = Math.max(3, Math.round(Math.sqrt(n) / 1.9)), radii = Array.from({ length: rows }, (_, i) => R_IN + (1 - R_IN) * (i / (rows - 1))), counts = largestRemainder(n, radii);
  const pts: { x: number; y: number; a: number; r: number }[] = [];
  radii.forEach((r, i) => { const c = counts[i]; for (let j = 0; j < c; j++) { const a = c === 1 ? Math.PI / 2 : Math.PI - (Math.PI * j) / (c - 1); pts.push({ x: CX + R0 * r * Math.cos(a), y: CY - R0 * r * Math.sin(a), a, r }); } });
  pts.sort((p, q) => q.a - p.a || p.r - q.r);
  const gap = (R0 * (1 - R_IN)) / (rows - 1), arc = Math.min(...radii.map((r, i) => (counts[i] > 1 ? (Math.PI * R0 * r) / (counts[i] - 1) : 99)));
  return { pts, dot: 0.4 * Math.min(gap, arc) };
}

export function Hemicycle({ seats, big, caption }: { seats: Seat[]; big: string; caption: string }) {
  const { pts, dot } = useMemo(() => layout(seats.length), [seats.length]);
  return (
    <svg viewBox="0 0 200 108" className="w-full" role="img" aria-label={`${big} ${caption}`}>
      {pts.map((p, i) => {
        const s = seats[i];
        return <circle key={i} cx={p.x} cy={p.y} r={dot} className="transition-[fill,opacity] duration-700" fill={s.state === 'open' ? 'transparent' : s.color} stroke={s.state === 'open' ? '#475569' : 'none'} strokeWidth={0.8} opacity={s.state === 'leading' ? 0.5 : 1} />;
      })}
      <text x={CX} y={CY - 14} textAnchor="middle" fill="#fff" fontSize={26} fontWeight={800} fontFamily="var(--font-sans)">{big}</text>
      <text x={CX} y={CY - 3} textAnchor="middle" fill="#94a3b8" fontSize={7.5} fontFamily="var(--font-mono)">{caption}</text>
    </svg>
  );
}
