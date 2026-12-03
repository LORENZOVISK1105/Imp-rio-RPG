'use client';
import type { ReactNode } from 'react';
import type { PollItem } from '@/lib/polls';

/** Pequenas peças do visual "Legado" (grafite + menta + mono) usadas no hub Eleições, nas Pesquisas e nos Candidatos. */
export const Eyebrow = ({ children, className = '' }: { children: ReactNode; className?: string }) => <p className={`lg-mono ${className}`}>{children}</p>;

/** Rosto quadrado arredondado do candidato (foto, ou a inicial na cor do partido quando não há foto). */
export function CandAvatar({ name, color, photo, size = 32 }: { name: string; color: string; photo?: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden font-extrabold text-white/95 shadow-[inset_0_0_0_1px_rgba(255,255,255,.12)]" style={{ width: size, height: size, borderRadius: size * 0.26, background: photo ? '#222' : `linear-gradient(145deg, ${color}, ${color}88)`, fontSize: size * 0.44 }}>
      {photo ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={photo} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : (name.replace(/^(Dr\.|Dra\.|Delegad[oa]|Coronel|Professora)\s/, '')[0] ?? '?')}
    </span>
  );
}
const INST_COLOR: Record<string, string> = { datafolha: '#0e8bb3', quaest: '#2db7b5', ipec: '#7c5cff', atlasintel: '#f59e0b', parana: '#ef4444', poderdata: '#64748b', verita: '#f87171' };
/** "Logo" redondo do instituto: anel colorido + sigla (os institutos do RP não têm arte própria). */
export function InstLogo({ id, name, size = 28 }: { id: string; name: string; size?: number }) {
  const c = INST_COLOR[id] ?? '#94a3b8';
  return <span className="grid shrink-0 place-items-center rounded-full font-extrabold tracking-tight text-white" style={{ width: size, height: size, background: `radial-gradient(circle at 30% 25%, ${c}, ${c}aa)`, boxShadow: `0 0 0 2px #212427, 0 0 0 3px ${c}88`, fontSize: size * 0.34 }}>{name.slice(0, 2)}</span>;
}
export const Dot = ({ color, size = 8 }: { color: string; size?: number }) => <i className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color }} />;
export const PartyTag = ({ party, color }: { party: string; color: string }) => <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-black/20 px-2 py-[2px] font-mono text-[10px] font-semibold tracking-wide text-slate-300"><Dot color={color} size={7} />{party}</span>;
export const Chip = ({ children, tone = 'mint' }: { children: ReactNode; tone?: 'mint' | 'amber' | 'grey' | 'red' }) => <span className={`inline-flex items-center rounded-full border px-2 py-[2px] font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] ${tone === 'mint' ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' : tone === 'amber' ? 'border-amber-300/40 bg-amber-300/10 text-amber-200' : tone === 'red' ? 'border-red-400/40 bg-red-400/10 text-red-300' : 'border-white/15 bg-white/5 text-slate-300'}`}>{children}</span>;

/**
 * Barras de intenção de voto: trilho escuro, barra na cor do candidato e uma FAIXA translúcida = margem de erro (pct ± margem) sobreposta,
 * exatamente como nas pesquisas de referência. Anima ao entrar (barGrow, com atraso escalonado).
 */
export function VoteBars({ items, margin, extras = [], max, size = 'md', photo = true }: { items: PollItem[]; margin: number; extras?: { label: string; pct: number }[]; max?: number; size?: 'sm' | 'md'; photo?: boolean }) {
  const top = Math.max(...items.map((i) => i.pct), 1), scale = max ?? Math.max(40, Math.ceil((top + margin + 2) / 5) * 5), big = size === 'md';
  const bar = (pct: number, color: string, i: number, band = true) => (
    <div className="relative h-[8px] w-full rounded-full bg-white/[0.07]">
      <i className="bar-grow absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (pct / scale) * 100)}%`, background: color, animationDelay: `${i * 90}ms` }} />
      {band && margin > 0 && <i className="bar-grow absolute -inset-y-[1px] rounded-[3px]" style={{ left: `${(Math.max(0, pct - margin) / scale) * 100}%`, width: `${((Math.min(scale, pct + margin) - Math.max(0, pct - margin)) / scale) * 100}%`, background: 'rgba(255,255,255,.17)', border: '1px solid rgba(255,255,255,.12)', animationDelay: `${i * 90 + 160}ms` }} />}
    </div>
  );
  // celular: nome + % na 1ª linha e a barra embaixo, na largura toda. A partir de 640 px: nome | barra | %.
  const row = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-white/[0.06] py-2.5 last:border-0';
  const cols = big ? 'sm:grid-cols-[minmax(0,230px)_minmax(0,1fr)_3rem]' : 'sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)_3rem]';
  return (
    <ul className="min-w-0">
      {items.map((it, i) => (
        <li key={it.id} className={`${row} ${cols}`}>
          <div className="order-1 flex min-w-0 items-center gap-2.5">{photo && <CandAvatar name={it.label} color={it.color} photo={it.photo} size={big ? 30 : 26} />}<span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{it.label}</span>{it.party && <span className="shrink-0"><PartyTag party={it.party} color={it.color} /></span>}</div>
          <span className="order-2 text-right font-mono text-[19px] font-bold tabular-nums sm:order-3">{Math.round(it.pct)}<span className="text-[10px] text-slate-500">%</span></span>
          <div className="order-3 col-span-2 sm:order-2 sm:col-span-1">{bar(it.pct, it.color, i)}</div>
        </li>
      ))}
      {extras.map((e, k) => (
        <li key={e.label} className={`${row} ${cols}`}>
          <div className={`order-1 min-w-0 truncate text-[13px] text-slate-400 ${photo ? 'pl-[42px]' : 'pl-1'}`}>{e.label}</div>
          <span className="order-2 text-right font-mono text-[15px] font-bold text-slate-300 sm:order-3">{Math.round(e.pct)}<span className="text-[10px] text-slate-500">%</span></span>
          <div className="order-3 col-span-2 sm:order-2 sm:col-span-1">{bar(e.pct, '#4b5158', items.length + k, false)}</div>
        </li>
      ))}
    </ul>
  );
}
