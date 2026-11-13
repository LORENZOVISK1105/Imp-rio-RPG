'use client';
import { useEffect, useRef, useState } from 'react';
import { dropSound, printSound } from '@/lib/sounds';

/**
 * A cédula é DOBRADA em três e ENSACADA num envelope de sigilo, passo a passo: dobra 1 → dobra 2 → o papel desliza para dentro do envelope → a aba fecha → o lacre estala.
 * `stage` 0..5; cada passo tem a sua transição de CSS. “Pular” termina na hora.
 */
export function Envelope({ onSealed }: { onSealed: () => void }) {
  const [stage, setStage] = useState(0), cb = useRef(onSealed);
  cb.current = onSealed; // a função do pai muda a cada render; o efeito roda UMA vez e chama sempre a mais nova
  useEffect(() => {
    const T = [[700, 1], [1800, 2], [2900, 3], [4100, 4], [5100, 5]] as const;
    const ids = T.map(([ms, st]) => setTimeout(() => { setStage(st); if (st === 1 || st === 2) printSound(); if (st === 4) dropSound(); if (st === 5) cb.current(); }, ms));
    return () => ids.forEach(clearTimeout);
  }, []);
  const H = [270, 270, 178, 120, 120, 120][stage], inside = stage >= 3, closed = stage >= 4;
  return (
    <div className="relative mx-auto" style={{ width: 280, height: 360, perspective: 900 }} aria-label="Dobrando a cédula e colocando no envelope de sigilo">
      {/* aba aberta (atrás do papel) */}
      <div className="absolute left-0 right-0" style={{ top: 214, height: 76, transformOrigin: 'top', transform: closed ? 'rotateX(0deg)' : 'rotateX(180deg)', transition: 'transform .9s cubic-bezier(.5,0,.2,1)', zIndex: closed ? 6 : 1, background: 'linear-gradient(#c9a86a,#b8934f)', clipPath: 'polygon(0 0, 100% 0, 50% 100%)', backfaceVisibility: 'visible' }} />
      {/* costas do envelope */}
      <div className="absolute inset-x-0 bottom-0 rounded-b-lg" style={{ height: 146, background: 'linear-gradient(#d9b977,#c9a86a)', boxShadow: '0 20px 40px rgba(0,0,0,.45)', zIndex: 2 }} />
      {/* o papel */}
      <div className="pp-paper absolute left-1/2 overflow-hidden rounded-sm" style={{ width: 200, marginLeft: -100, top: stage < 3 ? 6 : 6 + (270 - H) * 0 + 110, height: H, transition: 'height .9s ease, top 1.1s cubic-bezier(.5,0,.2,1), transform .9s', transform: stage === 1 ? 'rotate(-1deg)' : stage === 2 ? 'rotate(1deg)' : 'none', zIndex: 3, transformOrigin: 'bottom' }}>
        <div className="p-3 font-mono text-[8px] leading-tight text-slate-500"><b className="block text-center text-[9px] text-slate-800">CÉDULA OFICIAL</b>{Array.from({ length: 16 }, (_, i) => <div key={i} className="mt-1.5 flex items-center gap-1"><span className="h-2 w-3 border border-slate-700" /><span className="h-1 flex-1 bg-slate-300" /></div>)}</div>
        {[0.33, 0.66].map((y, i) => <div key={i} className="absolute inset-x-0" style={{ top: `${y * 100}%`, height: 6, opacity: stage > i ? 1 : 0, transition: 'opacity .5s', background: 'linear-gradient(rgba(0,0,0,.22),rgba(255,255,255,.4),rgba(0,0,0,0))' }} />)}
      </div>
      {/* frente (bolso) */}
      <div className="absolute inset-x-0 bottom-0 rounded-b-lg" style={{ height: 146, zIndex: 4, background: 'linear-gradient(#e6c887,#d6b574)', clipPath: 'polygon(0 0, 50% 52%, 100% 0, 100% 100%, 0 100%)' }} />
      <div className="absolute left-1/2 grid place-items-center rounded-full text-center font-black uppercase text-white" style={{ bottom: 66, marginLeft: -26, width: 52, height: 52, zIndex: 7, background: 'radial-gradient(#d33,#a11)', boxShadow: '0 3px 8px rgba(0,0,0,.5)', fontSize: 8, lineHeight: 1, animation: stage >= 5 ? 'pp-pop .45s ease-out both' : undefined, opacity: stage >= 5 ? 1 : 0 }}>SIGILO<br />✔</div>
      <p className="absolute inset-x-0 -bottom-7 text-center font-mono text-xs text-slate-300">{['Estendendo a cédula…', 'Primeira dobra…', 'Segunda dobra…', 'Deslizando para dentro do envelope…', 'Fechando a aba…', 'Lacrado. O voto é secreto.'][stage]}</p>
      {stage < 5 && <button type="button" className="absolute -top-2 right-0 z-10 rounded border border-white/20 bg-black/40 px-2 py-0.5 text-[10px] text-slate-200" onClick={() => { setStage(5); cb.current(); }}>pular</button>}
    </div>
  );
}
