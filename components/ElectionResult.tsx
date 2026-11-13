'use client';
import { LayoutGroup, motion } from 'framer-motion';
import { useApuracao } from '@/lib/store';
import type { Candidate, Outcome, RankRow, Tag } from '@/lib/types';
import { FluidCounter } from './FluidCounter';

const BADGE: Partial<Record<Tag, { text: string; cls: string }>> = {
  elected: { text: 'ELEITO(A)', cls: 'bg-emerald-400 text-emerald-950' },
  runoff: { text: '2º TURNO DEFINIDO', cls: 'bg-amber-300 text-amber-950' },
  out: { text: 'ELIMINADO(A)', cls: 'bg-white/10 text-slate-300' },
  defeated: { text: 'NÃO ELEITO(A)', cls: 'bg-white/10 text-slate-300' },
};

export function Face({ c, size }: { c: Candidate; size: number }) {
  return (
    <div className="grid shrink-0 place-items-center overflow-hidden rounded-full font-bold text-slate-900" style={{ width: size, height: size, background: c.color, fontSize: size / 2.4 }}>
      {c.photo ? <img src={c.photo} alt={c.name} className="h-full w-full object-cover" /> : c.name[0]}
    </div>
  );
}

/** Ranking estrito 1º, 2º, 3º… com selos oficiais ao lado de cada foto. A ordem é a de votos e muda com animação (layout). */
export function FinalRanking({ ranking, candidates, outcome, seed }: { ranking: RankRow[]; candidates: Candidate[]; outcome: Outcome | null; seed: string | null }) {
  const flash = useApuracao((st) => st.flash), now = useApuracao((st) => st.now);
  return (
    <LayoutGroup>
      <ol className="space-y-2.5">
        {ranking.map((r, i) => {
          const c = candidates.find((x) => x.id === r.id), badge = r.tag && BADGE[r.tag];
          if (!c) return null;
          const dim = r.tag === 'out' || r.tag === 'defeated', flashing = (flash[r.id] ?? 0) > now && !!badge;
          return (
            <motion.li layout key={r.id} transition={{ type: 'spring', stiffness: 220, damping: 28 }} className={`glass flex items-center gap-3 p-3.5 ${dim ? 'opacity-55' : ''} ${flashing ? 'flash-row' : ''}`} style={{ borderColor: i === 0 && !dim ? c.color : undefined, ['--flash' as string]: c.color + 'aa' }}>
              {flashing && <span className="ribbon absolute right-0 top-2 z-10 rounded-l-md px-3 py-1 text-[11px] font-black tracking-widest text-slate-950" style={{ background: c.color }}>{badge!.text}</span>}
              <span className="w-9 text-center font-mono text-xl font-bold text-slate-400">{i + 1}º</span>
              <Face c={c} size={52} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{c.name}</div>
                <div className="font-mono text-[11px] text-slate-400">{c.number} · {c.party} · <FluidCounter value={r.votes} duration={1} /> votos</div>
                {badge && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded px-2 py-0.5 text-[11px] font-extrabold tracking-wider ${badge.cls}`}>{badge.text}</span>
                    {outcome?.early && (r.tag === 'elected' || r.tag === 'runoff') && <span className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] text-slate-300">matematicamente definido</span>}
                  </div>
                )}
              </div>
              <div className="text-right text-2xl font-bold"><FluidCounter value={r.share * 100} decimals={1} suffix="%" duration={1} /></div>
            </motion.li>
          );
        })}
      </ol>
      {seed && <p className="px-1 pt-2 font-mono text-[11px] text-slate-500">Semente da apuração: <b className="text-slate-300">{seed}</b> — qualquer um refaz o resultado.</p>}
    </LayoutGroup>
  );
}
