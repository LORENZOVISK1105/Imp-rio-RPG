'use client';
import { LayoutGroup, motion } from 'framer-motion';
import { useApuracao, useBatchSeconds } from '@/lib/store';
import { FluidCounter } from './FluidCounter';
import type { Candidate, RankRow, Tag } from '@/lib/types';

const TAG: Record<Tag, string> = { leader: 'Líder', elected: 'Eleito', runoff: 'Vai ao 2º turno', out: 'Fora do 2º turno', defeated: 'Derrotado' };

function Row({ r, c, rank, dur }: { r: RankRow; c: Candidate; rank: number; dur: number }) {
  const dim = r.tag === 'out' || r.tag === 'defeated', flashUntil = useApuracao((st) => st.flash[c.id] ?? 0), now = useApuracao((st) => st.now), flashing = flashUntil > now && (r.tag === 'elected' || r.tag === 'runoff');
  const sub = r.tag && r.tag !== 'leader' ? TAG[r.tag] : rank === 0 ? 'Líder' : `${r.gap.toFixed(1).replace('.', ',')} pontos atrás`;
  return (
    // layout: quando alguém ultrapassa, o Framer anima a troca de posição (FLIP) — a "virada" vira um momento visível.
    <motion.li layout transition={{ type: 'spring', stiffness: 220, damping: 28 }}
      className={`glass relative grid grid-cols-[48px_1fr_auto] items-center gap-x-3 gap-y-1.5 p-3.5 ${dim ? 'opacity-45 grayscale' : ''} ${flashing ? 'flash-row' : ''}`}
      style={{ borderColor: rank === 0 && !dim ? c.color : undefined, ['--flash' as string]: c.color + 'aa' }}>
      {flashing && <span className="ribbon absolute right-0 top-2 z-10 rounded-l-md px-3 py-1 text-[11px] font-black tracking-widest text-slate-950" style={{ background: c.color }}>{TAG[r.tag!].toUpperCase()}</span>}
      <div className="row-span-2 grid h-12 w-12 place-items-center overflow-hidden rounded-full text-lg font-bold text-slate-900" style={{ background: c.color }}>
        {c.photo ? <img src={c.photo} alt="" className="h-full w-full object-cover" /> : c.name[0]}
      </div>
      <div className="min-w-0"><div className="truncate font-semibold">{c.name}</div><div className="font-mono text-[11px] text-slate-400">{c.number} · {c.party}</div></div>
      <div className="text-right text-3xl font-bold leading-none"><FluidCounter value={r.share * 100} decimals={1} suffix="%" duration={dur} /></div>
      <div className="relative col-span-2 h-2 rounded-full bg-white/10">
        <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: c.color }} initial={false} animate={{ width: `${r.share * 100}%` }} transition={{ duration: dur, ease: 'linear' }} />
        <div className="absolute -inset-y-1 left-1/2 w-px bg-white/30" title="50%" />
      </div>
      <div className="col-span-3 flex justify-between font-mono text-[11px] text-slate-400">
        <span><FluidCounter value={r.votes} duration={dur} /> votos</span><span className={r.tag === 'elected' ? 'font-semibold text-emerald-300' : ''}>{sub}</span>
      </div>
    </motion.li>
  );
}

/** O mesmo placar serve ao Brasil e a cada estado: quem decide o contexto é a página, que passa o ranking certo. */
export function Scoreboard({ ranking }: { ranking: RankRow[] }) {
  const cmap = useApuracao((st) => st.cmap);
  const dur = useBatchSeconds();
  return (
    <LayoutGroup>
      <ul className="space-y-2.5">
        {ranking.map((r, i) => { const c = cmap[r.id]; return c ? <Row key={r.id} r={r} c={c} rank={i} dur={dur} /> : null; })}
      </ul>
    </LayoutGroup>
  );
}
