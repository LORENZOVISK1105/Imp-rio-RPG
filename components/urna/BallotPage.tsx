'use client';
import { useRef, useState } from 'react';
import { penSound } from '@/lib/sounds';
import { INK_MIN, inkOf, lenOf, markedOf, pathOf, type Race, type Stroke } from './types';

/**
 * UMA FOLHA da cédula (um cargo). O eleitor desenha com o mouse (ou o dedo): um X no quadrado ao lado do candidato.
 * A tinta é de verdade: cada traço vira um caminho na folha; a marca vale quando a soma dos traços sobre a linha do candidato passa de INK_MIN.
 * Marca em mais de um candidato = marca dupla (o scanner vai recusar). Sem teclado/mouse? Cada linha tem um botão “marcar com X”.
 */
export function BallotPage({ race, strokes, nextId, onStroke, onUndo, onClear, readOnly, pageLabel, header }: { race: Race; strokes: Stroke[]; nextId: () => number; onStroke: (s: Stroke) => void; onUndo: () => void; onClear: () => void; readOnly?: boolean; pageLabel: string; header: string }) {
  const rows = useRef<Record<string, HTMLElement | null>>({}), area = useRef<HTMLDivElement>(null), cur = useRef<Stroke | null>(null), [live, setLive] = useState<[number, number][] | null>(null), [pen, setPen] = useState(true);
  const ink = inkOf(strokes), marked = markedOf(race, strokes), over = marked.length > race.seats;
  const rowAt = (y: number) => race.cands.find((c) => { const el = rows.current[c.id]; return el && y >= el.offsetTop && y <= el.offsetTop + el.offsetHeight; })?.id ?? null;
  const pt = (e: React.PointerEvent): [number, number] => { const r = area.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e: React.PointerEvent) => { if (readOnly || !pen) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); cur.current = { id: nextId(), pts: [pt(e)], cand: null, len: 0 }; setLive(cur.current.pts.slice()); penSound(); };
  const move = (e: React.PointerEvent) => { if (!cur.current) return; const p = pt(e), last = cur.current.pts[cur.current.pts.length - 1]; if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2.5) return; cur.current.pts.push(p); setLive(cur.current.pts.slice()); };
  const up = () => {
    const s = cur.current; cur.current = null; setLive(null); if (!s) return;
    s.len = lenOf(s.pts); if (s.len < 10) return; // só um toque: não é traço
    const ys = s.pts.map((p) => p[1]); s.cand = rowAt(ys.reduce((a, b) => a + b, 0) / ys.length); onStroke(s);
  };
  const xMark = (id: string) => { const el = rows.current[id]; if (!el || readOnly) return; const y = el.offsetTop + el.offsetHeight / 2, x = 28; penSound(); const mk = (a: [number, number], b: [number, number]): Stroke => ({ id: nextId(), pts: [a, [(a[0] + b[0]) / 2 + 1, (a[1] + b[1]) / 2 - 1], b], cand: id, len: lenOf([a, b]) }); onStroke(mk([x - 11, y - 11], [x + 11, y + 11])); onStroke(mk([x + 11, y - 11], [x - 11, y + 11])); };
  return (
    <div className="pp-paper relative mx-auto w-full max-w-3xl rounded-sm border border-slate-400 text-slate-900" style={{ minHeight: 440 }}>
      <div className="flex items-center justify-between border-b-4 border-double border-black px-4 py-2"><div><p className="font-mono text-[10px] tracking-[.3em]">CÉDULA OFICIAL</p><h2 className="text-base font-black uppercase tracking-wide">{header}</h2></div><span className="font-mono text-xs">{pageLabel}</span></div>
      <div className="mx-3 mt-3 border-2 border-black">
        <header className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-1.5 text-white"><h3 className="text-sm font-extrabold uppercase">{race.title}</h3><span className="text-[11px]">{race.seats > 1 ? `Marque um X em até ${race.seats}` : 'Marque um X em 1'}</span></header>
        <div className={race.cands.length > 7 ? 'max-h-[400px] overflow-y-auto' : ''}>
          <div ref={area} className="relative select-none">
            <ul>
              {race.cands.map((c) => { const on = marked.includes(c.id); return (
                <li key={c.id} ref={(el) => { rows.current[c.id] = el; }} className={`flex items-center gap-3 border-b border-slate-300 px-3 py-2 ${on ? 'bg-yellow-50' : ''}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center border-2 border-black bg-white" aria-hidden />
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded border border-slate-300 bg-slate-200">{c.photo ? <img src={c.photo} alt="" className="h-full w-full object-cover" /> : null}</span>
                  <span className="min-w-0 flex-1"><b className="block truncate text-sm uppercase">{c.name}</b><span className="text-[11px] text-slate-600">{c.party}</span></span>
                  <b className="font-mono text-xl" style={{ color: c.color }}>{c.number}</b>
                  {!readOnly && <button type="button" className="relative z-10 rounded border border-slate-400 px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100" onClick={() => xMark(c.id)} aria-label={`Marcar X em ${c.name}`} title="Marcar X (teclado/toque)">✕</button>}
                </li>); })}
            </ul>
            <svg className={`absolute inset-0 h-full w-full ${readOnly ? 'pointer-events-none' : pen ? 'pp-pen touch-none' : 'pp-hand'}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Área de marcação: desenhe um X ao lado do candidato">
              <rect width="100%" height="100%" fill="transparent" />
              {strokes.map((s) => <path key={s.id} d={pathOf(s.pts)} fill="none" stroke="#1b2a7a" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.92} />)}
              {live && <path d={pathOf(live)} fill="none" stroke="#1b2a7a" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />}
            </svg>
          </div>
        </div>
        {over && <p className="bg-red-100 px-3 py-1 text-xs font-bold text-red-800">⚠ Marca dupla: o scanner vai recusar esta cédula.</p>}
      </div>
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-xs">
          <span className="font-mono text-slate-600">{marked.length === 0 ? 'Nenhuma marca nesta folha.' : `✓ ${marked.length} marca${marked.length > 1 ? 's' : ''}`}{race.cands.some((c) => (ink[c.id] ?? 0) > 0 && (ink[c.id] ?? 0) < INK_MIN) ? ' · risco muito curto: faça um X maior' : ''}</span>
          <span className="flex gap-1"><button type="button" className="rounded border border-slate-400 px-2 py-1 hover:bg-slate-100" onClick={() => setPen(!pen)} aria-pressed={pen}>{pen ? '✏️ caneta' : '✋ rolar'}</button><button type="button" className="rounded border border-slate-400 px-2 py-1 hover:bg-slate-100 disabled:opacity-40" disabled={!strokes.length} onClick={onUndo}>↶ desfazer</button><button type="button" className="rounded border border-slate-400 px-2 py-1 hover:bg-slate-100 disabled:opacity-40" disabled={!strokes.length} onClick={onClear}>limpar folha</button></span>
        </div>
      )}
    </div>
  );
}
