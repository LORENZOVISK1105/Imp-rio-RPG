'use client';
import { useEffect, useRef, useState } from 'react';
import { penSound } from '@/lib/sounds';

/** O TURNO: 3 rodadas de timing. Uma barra vai e volta; aperte PARAR com o marcador na zona verde. Quanto mais perto do centro, mais o turno paga. */
export function Minigame({ nome, icone, dificuldade, onDone, onCancel }: { nome: string; icone: string; dificuldade: number; onDone: (score: number) => void; onCancel: () => void }) {
  const [round, setRound] = useState(0), [pos, setPos] = useState(0), [scores, setScores] = useState<number[]>([]), [last, setLast] = useState<number | null>(null), run = useRef(true), t0 = useRef(performance.now()), p = useRef(0);
  useEffect(() => {
    run.current = true; let r = 0; const sp = 0.0009 * (1 + dificuldade * 0.25 + round * 0.3);
    const f = (t: number) => { if (!run.current) return; const k = ((t - t0.current) * sp) % 2, v = k < 1 ? k : 2 - k; p.current = v; setPos(v); r = requestAnimationFrame(f); };
    r = requestAnimationFrame(f); return () => { run.current = false; cancelAnimationFrame(r); };
  }, [round, dificuldade]);
  const stop = () => {
    if (last !== null) return; run.current = false; penSound();
    const s = Math.pow(Math.max(0, 1 - Math.abs(p.current - 0.5) / 0.5), 1.4); setLast(s);
    setTimeout(() => { const all = [...scores, s]; setLast(null); if (round >= 2) onDone(all.reduce((a, b) => a + b, 0) / all.length); else { setScores(all); setRound(round + 1); t0.current = performance.now(); } }, 900);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`Turno: ${nome}`} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(2,6,15,.85)', display: 'grid', placeItems: 'center', padding: 14 }}>
      <div style={{ width: 'min(480px,100%)', background: '#14171c', color: '#fff', borderRadius: 16, padding: 20, border: '1px solid #2c3035', display: 'grid', gap: 14, textAlign: 'center' }}>
        <div style={{ fontSize: 46 }}>{icone}</div><h3 style={{ fontSize: 22, fontWeight: 800 }}>{nome}</h3><p className="mono" style={{ opacity: 0.7 }}>Rodada {round + 1} de 3</p>
        <div style={{ position: 'relative', height: 40, borderRadius: 20, background: 'linear-gradient(90deg,#7f1d1d,#b45309 25%,#15803d 45%,#15803d 55%,#b45309 75%,#7f1d1d)', border: '3px solid #334155' }} aria-hidden>
          <i style={{ position: 'absolute', top: -6, bottom: -6, left: `calc(${pos * 100}% - 4px)`, width: 8, borderRadius: 4, background: '#fff', boxShadow: '0 0 12px #fff' }} />
        </div>
        <div style={{ minHeight: 28, fontWeight: 800, fontSize: 20, color: last !== null ? (last > 0.8 ? '#4ade80' : last > 0.45 ? '#facc15' : '#f87171') : '#94a3b8' }} aria-live="polite">{last === null ? 'Pare no verde!' : last > 0.85 ? 'PERFEITO!' : last > 0.6 ? 'Boa!' : last > 0.35 ? 'Mais ou menos…' : 'Errou feio'}</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}><button className="botao botao--primario" style={{ minWidth: 160, fontSize: 18 }} onClick={stop} disabled={last !== null}>PARAR</button><button className="botao botao--fantasma" onClick={onCancel} disabled={last !== null}>Desistir</button></div>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>{[0, 1, 2].map((i) => <i key={i} style={{ width: 14, height: 14, borderRadius: '50%', background: i < scores.length ? '#22c55e' : i === round ? '#facc15' : '#334155' }} />)}</div>
      </div>
    </div>
  );
}
