'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { OFFICE_LABEL } from '@/lib/useAnnouncements';
import { STATES } from '@/lib/states';
import { useApuracao, type Stamp } from '@/lib/store';
import { Face } from './ElectionResult';

/**
 * Anúncios perto do mapa (e não por cima da apuração):
 *  • presidente (nível Brasil): carimbo grande "ELEITO(A)" / "2º TURNO" no canto do mapa, como nas transmissões; bate, espalha uma onda e some;
 *  • governador/senador (nível estado): cartõezinhos que entram pela direita, com o rosto de quem ganhou, e saem sozinhos.
 */
export function MapAnnouncements({ bigClassName = 'bottom-4 right-4', smallClassName = 'right-3 top-3' }: { bigClassName?: string; smallClassName?: string } = {}) {
  const stamps = useApuracao((s) => s.stamps), cmap = useApuracao((s) => s.cmap);
  const big = stamps.filter((s) => !s.uf).slice(-1), small = stamps.filter((s) => s.uf).slice(-3);
  const color = (s: Stamp) => (s.kind === 'elected' ? '#34d399' : '#fcd34d');
  return (
    <>
      <div className={`pointer-events-none absolute z-10 ${bigClassName}`}>
        <AnimatePresence>
          {big.map((s) => (
            <motion.div key={s.id} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.5 } }} className="text-right">
              <div className="stamp stamp-ring inline-block rounded-md border-[3px] bg-[#070b16]/90 px-5 py-2.5" style={{ borderColor: color(s), color: color(s), ['--c' as string]: color(s) + '99' }}>
                <div className="text-3xl font-black tracking-[0.2em] lg:text-4xl">{s.title}</div>
                {s.early && <div className="mt-0.5 text-center font-mono text-[10px] tracking-[0.25em] opacity-80">MATEMATICAMENTE DEFINIDO</div>}
              </div>
              <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#070b16]/85 px-3 py-1.5 text-sm font-semibold text-slate-100">{s.ids.slice(0, 2).map((id) => cmap[id] && <Face key={id} c={cmap[id]} size={26} />)}{s.names}</div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className={`pointer-events-none absolute z-10 w-64 space-y-2 ${smallClassName}`}>
        <AnimatePresence initial={false}>
          {small.map((s) => (
            <motion.div key={s.id} layout initial={{ x: 90, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 90, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              className="flex items-center gap-3 rounded-xl border bg-[#0a1020] p-2.5 shadow-2xl" style={{ borderColor: color(s) + '88' }}>
              <div className="flex -space-x-2">{s.ids.slice(0, 2).map((id) => cmap[id] && <Face key={id} c={cmap[id]} size={34} />)}</div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5"><span className="rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-slate-950" style={{ background: color(s) }}>{s.title}</span><span className="font-mono text-[10px] text-slate-400">{OFFICE_LABEL[s.office]} · {s.uf}</span></div>
                <div className="mt-0.5 truncate text-[13px] font-semibold">{s.names}</div>
                <div className="truncate text-[10px] text-slate-500">{STATES[s.uf!].name}{s.early ? ' · matemat. definido' : ''}</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
