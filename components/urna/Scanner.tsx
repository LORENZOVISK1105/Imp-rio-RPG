'use client';
import { useEffect, useRef, useState } from 'react';
import { dropSound, errorSound, scanSound } from '@/lib/sounds';

export interface ScanResult { kind: 'ok' | 'over' | 'under'; races: string[] }
type Stage = 'idle' | 'feeding' | 'holding' | 'rejected' | 'swallow' | 'done';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SEALED = <div className="grid h-full w-full place-items-center text-center" style={{ background: 'linear-gradient(#e6c887,#d2ae6b)' }}><span className="px-2 text-[10px] font-black uppercase leading-tight text-amber-950">Envelope<br />de sigilo<br /><span className="font-mono text-[8px] font-normal">cédula dobrada</span></span></div>;

/**
 * SCANNER ÓPTICO + URNA. O eleitor arrasta o envelope até a boca do scanner. Os rolos giram, o papel é PUXADO para dentro (sai por baixo da boca),
 * a luz vermelha varre, e a máquina lê: marca dupla → cospe a cédula de volta e apita; disputa em branco → segura e pergunta; tudo certo → engole a cédula
 * até a urna, que faz “tum”. Só então o voto é gravado (onAccept).
 */
export function Scanner({ evaluate, onAccept, onFix, onSpoil, spoilLeft }: { evaluate: () => ScanResult; onAccept: () => Promise<void>; onFix: () => void; onSpoil: () => void; spoilLeft: number }) {
  const [stage, setStage] = useState<Stage>('idle'), [py, setPy] = useState(0), [ms, setMs] = useState(0), [lcd, setLcd] = useState<[string, string]>(['INSIRA A CÉDULA', '#9ca3af']), [res, setRes] = useState<ScanResult | null>(null), [thunk, setThunk] = useState(0), [err, setErr] = useState('');
  const feed = useRef<HTMLDivElement>(null), start = useRef({ x: 0, y: 0 }), [drag, setDrag] = useState<{ x: number; y: number; on: boolean }>({ x: 0, y: 0, on: false }), [near, setNear] = useState(false), live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  const go = async (to: number, t: number) => { setMs(t); setPy(to); await sleep(t + 40); };
  const swallow = async () => {
    setStage('swallow'); setLcd(['CÉDULA ACEITA', '#34d399']); await go(190, 1300); dropSound(); setThunk((n) => n + 1); await sleep(650);
    try { await onAccept(); if (live.current) setStage('done'); } catch { errorSound(); setErr('Não foi possível depositar. A votação pode ter encerrado.'); await go(0, 700); setStage('rejected'); setLcd(['ERRO AO GRAVAR', '#f87171']); }
  };
  const feedIn = async () => {
    setErr(''); setStage('feeding'); scanSound(); setLcd(['PUXANDO A CÉDULA…', '#60a5fa']); await go(46, 900); setLcd(['LENDO MARCAS…', '#60a5fa']); await go(84, 1100);
    const r = evaluate(); setRes(r);
    if (r.kind === 'over') { errorSound(); setLcd(['MARCA DUPLA', '#f87171']); await go(0, 900); setStage('rejected'); return; }
    if (r.kind === 'under') { setLcd(['DISPUTA EM BRANCO', '#fbbf24']); setStage('holding'); return; }
    await swallow();
  };
  const eject = async (then: () => void) => { setLcd(['DEVOLVENDO…', '#fbbf24']); await go(0, 800); then(); };
  const down = (e: React.PointerEvent) => { if (stage !== 'idle') return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); start.current = { x: e.clientX - drag.x, y: e.clientY - drag.y }; setDrag({ ...drag, on: true }); };
  const hit = (el: HTMLElement) => { const s = feed.current?.getBoundingClientRect(), p = el.getBoundingClientRect(); return !!s && p.left + p.width / 2 > s.left - 40 && p.left + p.width / 2 < s.right + 40 && p.bottom > s.top - 20 && p.top < s.bottom + 40; };
  const move = (e: React.PointerEvent) => { if (!drag.on) return; setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, on: true }); setNear(hit(e.currentTarget as HTMLElement)); };
  const up = (e: React.PointerEvent) => { if (!drag.on) return; const ok = hit(e.currentTarget as HTMLElement); setDrag({ x: 0, y: 0, on: false }); setNear(false); if (ok) void feedIn(); };
  const busy = stage === 'feeding' || stage === 'swallow';
  return (
    <div className="mx-auto w-full max-w-[560px] select-none" style={{ animation: stage === 'rejected' ? 'pp-shake .5s' : undefined }}>
      {/* MÁQUINA */}
      <div className="relative rounded-t-2xl border-2 border-slate-500 px-4 pb-0 pt-3 shadow-2xl" style={{ background: 'linear-gradient(#cfd5dc,#aab2bb)' }}>
        <div className="flex items-center justify-between"><span className="font-mono text-[10px] font-bold tracking-[.25em] text-slate-700">SCANNER ÓPTICO · OVC-2026</span><span className="flex gap-1.5">{['#22c55e', '#f59e0b', '#ef4444'].map((c, i) => <i key={c} className="h-2.5 w-2.5 rounded-full" style={{ background: c, boxShadow: `0 0 6px ${c}`, animation: busy ? `pp-blink ${0.5 + i * 0.2}s infinite` : undefined, opacity: busy || i === 0 ? 1 : 0.35 }} />)}</span></div>
        <div className="mt-2 grid min-h-[58px] place-items-center rounded-md border-2 border-slate-700 bg-black px-3 py-2 text-center font-mono text-sm font-bold" style={{ color: lcd[1], textShadow: `0 0 8px ${lcd[1]}` }} role="status" aria-live="polite">{lcd[0]}{res && res.races.length > 0 && (stage === 'holding' || stage === 'rejected') && <small className="mt-1 block text-[11px] font-normal">{res.races.join(' · ')}</small>}</div>
        {/* boca de alimentação */}
        <div className="relative mx-auto mt-3" style={{ width: 200, height: 160 }}>
          <div ref={feed} className="absolute inset-x-0 top-0 overflow-hidden rounded-t-md" style={{ height: 150, outline: near ? '3px dashed #34d399' : stage === 'idle' ? '2px dashed rgba(71,85,105,.5)' : 'none', outlineOffset: 4 }}>
            {stage !== 'idle' && stage !== 'done' && <div className="absolute left-1/2 top-0 overflow-hidden rounded-sm border border-amber-800/60 shadow-lg" style={{ width: 128, height: 148, marginLeft: -64, transform: `translateY(${py}px)`, transition: `transform ${ms}ms cubic-bezier(.45,.05,.35,1)` }}>{SEALED}</div>}
            {stage === 'idle' && <div className="grid h-full place-items-center text-center font-mono text-[11px] text-slate-600">arraste o envelope<br />até aqui ↓</div>}
          </div>
          {/* fenda e rolos */}
          <div className="absolute inset-x-[-10px] bottom-0 h-[10px] rounded-full bg-black" style={{ boxShadow: 'inset 0 2px 5px rgba(255,255,255,.2), 0 3px 0 #64748b' }}>
            {busy && <div className="absolute inset-y-0 w-1/3 rounded-full" style={{ background: 'linear-gradient(90deg,transparent,rgba(239,68,68,.95),transparent)', animation: 'pp-scanline .8s linear infinite' }} />}
          </div>
          {[-70, 70].map((x) => <i key={x} className="absolute bottom-[-6px] h-5 w-5 rounded-full border-2 border-slate-800" style={{ left: `calc(50% + ${x}px)`, background: 'conic-gradient(#475569,#94a3b8,#475569,#94a3b8,#475569)', animation: busy ? 'pp-spin .35s linear infinite' : undefined }} />)}
        </div>
      </div>
      {/* URNA */}
      <div className="relative rounded-b-xl border-2 border-t-0 border-blue-950 px-4 pb-4 pt-4 text-center shadow-2xl" style={{ background: 'linear-gradient(#1e3a8a,#172554)', animation: thunk ? `pp-thunk .4s ${thunk % 2 ? '' : 'ease'}` : undefined }} key={`box${thunk}`}>
        <div className="font-mono text-[11px] font-bold tracking-[.35em] text-blue-100">URNA OFICIAL</div>
        <div className="mx-auto mt-2 h-14 w-40 rounded-md border border-blue-300/30" style={{ background: 'repeating-linear-gradient(90deg,rgba(255,255,255,.08) 0 6px,transparent 6px 12px)' }} />
        <div className="mt-2 text-[11px] text-blue-200/80">{stage === 'done' ? 'Cédula dentro da urna.' : 'Cédulas só entram depois de lidas pelo scanner.'}</div>
      </div>
      {/* PROMPTS */}
      <div className="mt-3 grid gap-2">
        {stage === 'holding' && <><button className="botao" onClick={() => void eject(onFix)}>← Devolver e marcar a(s) disputa(s) em branco</button><button className="botao botao--primario" onClick={() => void swallow()}>Depositar assim mesmo (voto em branco)</button></>}
        {stage === 'rejected' && <><button className="botao" onClick={onFix}>← Corrigir a cédula (apagar a marca dupla)</button>{spoilLeft > 0 && <button className="botao botao--perigo" onClick={onSpoil}>Anular e receber outra cédula ({spoilLeft} restante{spoilLeft > 1 ? 's' : ''})</button>}<button className="botao" onClick={() => { setErr(''); void (async () => { setStage('feeding'); await go(84, 700); await swallow(); })(); }}>Depositar assim mesmo (a disputa com marca dupla é anulada)</button></>}
        {err && <p role="alert" className="text-center text-sm font-bold text-red-300">{err}</p>}
      </div>
      {/* ENVELOPE ARRASTÁVEL */}
      {stage === 'idle' && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="button" tabIndex={0} aria-label="Envelope com a cédula: arraste até a boca do scanner ou aperte Enter" onKeyDown={(e) => { if (e.key === 'Enter') void feedIn(); }}
            className="touch-none overflow-hidden rounded-sm border-2 border-amber-800/60 shadow-2xl" style={{ width: 128, height: 148, cursor: drag.on ? 'grabbing' : 'grab', transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.on ? -5 : 0}deg)`, transition: drag.on ? 'none' : 'transform .3s', zIndex: 10, position: 'relative' }}>{SEALED}</div>
          <button type="button" className="botao botao--pequeno" onClick={() => void feedIn()}>Prefiro não arrastar: inserir a cédula</button>
        </div>
      )}
    </div>
  );
}
