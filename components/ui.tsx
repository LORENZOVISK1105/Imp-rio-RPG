'use client';
import type { ReactNode } from 'react';

export const PHASE_LABEL: Record<string, string> = { loading: 'CARREGANDO', scheduled: 'AGENDADA', voting: 'VOTAÇÃO ABERTA', between: 'URNAS FECHADAS', counting: 'AO VIVO', finished: 'ENCERRADA' };

/** Logo oficial do evento (Justiça Eleitoral · Voto impresso). O halo azul a separa do fundo escuro. */
export function Logo({ size = 56, className = '' }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.png" width={size} height={size} alt="Justiça Eleitoral · Voto impresso" draggable={false} className={`select-none drop-shadow-[0_6px_26px_rgba(56,110,255,.4)] ${className}`} />;
}

/** Cartão padrão do site: título + subtítulo + ação à direita. Mantém todas as telas com o mesmo ritmo visual. */
export function Card({ title, subtitle, right, children, className = '', pad = true, id }: { title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean; id?: string }) {
  return (
    <section id={id} className={`glass ${pad ? 'p-5' : ''} ${className}`}>
      {(title || right) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div><h3 className="card-title">{title}</h3>{subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}</div>{right}
        </header>
      )}
      {children}
    </section>
  );
}

export function PhaseChip({ phase }: { phase: string }) {
  const live = phase === 'counting', ok = phase === 'voting';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tracking-wider ${live ? 'border-red-500/50 bg-red-500/15 text-red-300' : ok ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' : 'border-white/15 bg-white/5 text-slate-300'}`}>
      {(live || ok) && <i className={`h-1.5 w-1.5 animate-pulse rounded-full ${live ? 'bg-red-400' : 'bg-emerald-300'}`} />}{PHASE_LABEL[phase] ?? phase}
    </span>
  );
}

/** Interruptor acessível (role=switch) com título e descrição ao lado. */
export function Toggle({ on, onChange, label, desc, big = false, disabled = false }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; desc?: ReactNode; big?: boolean; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className={`group flex w-full items-center gap-4 rounded-2xl border text-left transition disabled:opacity-50 ${big ? 'p-5' : 'p-3.5'} ${on ? 'border-emerald-400/40 bg-emerald-400/[0.07]' : 'border-white/10 bg-black/20 hover:bg-white/[0.04]'}`}>
      <span className={`relative shrink-0 rounded-full transition ${big ? 'h-8 w-14' : 'h-6 w-11'} ${on ? 'bg-emerald-400' : 'bg-slate-600'}`}><i className={`absolute top-1 rounded-full bg-white shadow transition-all ${big ? 'h-6 w-6' : 'h-4 w-4'} ${on ? (big ? 'left-7' : 'left-6') : 'left-1'}`} /></span>
      <span className="min-w-0"><span className={`block font-semibold ${big ? 'text-base' : 'text-sm'}`}>{label}</span>{desc && <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">{desc}</span>}</span>
    </button>
  );
}
