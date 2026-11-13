'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { fmtAgo } from '@/lib/format';
import type { Candidate } from '@/lib/types';
import { CandidatePortrait } from '../CandidatePortrait';

const hhmm = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** "A", "A e B", "A, B e C" */
export const joinNames = (n: string[]) => (n.length <= 1 ? n[0] ?? '' : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`);
export const climaxText = (names: string[], kind: 'runoff' | 'elected') => (kind === 'runoff' ? `${joinNames(names)} vão ao 2º turno` : `${joinNames(names)} ${names.length > 1 ? 'são eleitos' : 'é eleito(a)'}`);

/**
 * ClimaxBanner — pílula flutuante e translúcida no topo-centro do mapa quando a disputa fica DEFINIDA:
 * fotos circulares de quem passou + "A e B vão ao 2º turno" (ou "A é eleito(a)") + o horário em que isso aconteceu (no hover, há quanto tempo).
 * Entra de cima com mola (Framer Motion). `at` = instante exato da definição (a store o descobre por busca binária no motor).
 */
export function ClimaxBanner({ show, kind, ids, at, cmap, now }: { show: boolean; kind: 'runoff' | 'elected' | null; ids: string[]; at: number | null; cmap: Record<string, Candidate>; now: number }) {
  const cands = ids.map((id) => cmap[id]).filter(Boolean) as Candidate[], ok = show && !!kind && cands.length > 0;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-14">
      <AnimatePresence>
        {ok && (
          <motion.div key={`${kind}|${ids.join()}`} role="status" aria-live="polite" initial={{ y: -46, opacity: 0, scale: 0.94 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -30, opacity: 0, transition: { duration: 0.3 } }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            title={at ? `Definido às ${hhmm(at)} · ${fmtAgo(at, now)}` : undefined}
            className="pointer-events-auto flex max-w-full items-center gap-3 rounded-full border border-white/12 bg-[#181a1c]/80 py-1.5 pl-1.5 pr-5 shadow-[0_12px_40px_rgba(0,0,0,.5)] backdrop-blur-md">
            <span className="flex shrink-0 -space-x-2.5">{cands.slice(0, 3).map((c) => <span key={c.id} className="block h-9 w-9 overflow-hidden rounded-full border-2 bg-[#202225]" style={{ borderColor: c.color }}><CandidatePortrait id={c.id} name={c.name} color={c.color} photo={c.photo} className="!aspect-square h-full w-full" /></span>)}</span>
            <span className="min-w-0 truncate text-[13.5px] font-bold text-white">{climaxText(cands.map((c) => c.name), kind!)}</span>
            {at && <><span aria-hidden className="text-slate-500">·</span><span className="shrink-0 font-mono text-[12px] tabular-nums text-slate-400">{hhmm(at)}</span></>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
