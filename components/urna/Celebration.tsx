'use client';
import { useEffect, useMemo, useRef } from 'react';

const COLORS = ['#22c55e', '#facc15', '#38bdf8', '#f472b6', '#fb923c', '#a78bfa', '#ef4444', '#ffffff'];
/** ANIMAÇÃO FINAL: o voto foi registrado. Anéis de pulso, círculo com o ✔ sendo desenhado, letras que sobem, selo “EU VOTEI” carimbando, chuva de confete e o seu áudio da urna. */
export function Celebration({ name, onClose }: { name: string; onClose: () => void }) {
  const bits = useMemo(() => Array.from({ length: 90 }, (_, i) => ({ i, left: Math.random() * 100, dx: (Math.random() - 0.5) * 240, rot: (Math.random() - 0.5) * 1440, d: 2.4 + Math.random() * 2.4, delay: Math.random() * 1.2, c: COLORS[i % COLORS.length], w: 6 + Math.random() * 7, h: 10 + Math.random() * 10 })), []);
  const close = useRef(onClose); close.current = onClose;
  // o áudio toca UMA vez (efeito sem dependências) e a animação fecha sozinha depois de 9 s
  useEffect(() => { const a = new Audio('/sounds/confirma-urna.mp3'); a.volume = 0.9; void a.play().catch(() => undefined); const t = setTimeout(() => close.current(), 9000); return () => { clearTimeout(t); }; }, []);
  const word = 'VOTO REGISTRADO!'.split('');
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center overflow-hidden" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(6,78,59,.96), rgba(2,6,23,.98))', animation: 'pp-fade .4s both' }} role="dialog" aria-label="Voto registrado" onClick={onClose}>
      {bits.map((b) => <i key={b.i} className="absolute top-0 block" style={{ left: `${b.left}%`, width: b.w, height: b.h, background: b.c, borderRadius: 2, ['--dx' as string]: `${b.dx}px`, ['--rot' as string]: `${b.rot}deg`, animation: `pp-confetti ${b.d}s ${b.delay}s linear both` }} />)}
      <div className="relative flex flex-col items-center gap-5 px-6 text-center">
        <div className="relative grid h-44 w-44 place-items-center">
          {[0, 0.35, 0.7].map((d) => <i key={d} className="absolute inset-0 rounded-full border-4 border-emerald-400" style={{ animation: `pp-ring 1.8s ${d}s ease-out infinite` }} />)}
          <svg viewBox="0 0 120 120" className="relative h-44 w-44"><circle cx="60" cy="60" r="52" fill="rgba(16,185,129,.18)" stroke="#34d399" strokeWidth="6" strokeDasharray="330" strokeDashoffset="330" style={{ animation: 'pp-draw .9s .1s ease-out forwards' }} /><path d="M34 62 L53 80 L88 40" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="90" strokeDashoffset="90" style={{ animation: 'pp-draw .6s .9s ease-out forwards' }} /></svg>
        </div>
        <h2 className="flex flex-wrap justify-center text-3xl font-black tracking-wide text-white sm:text-5xl" aria-label="Voto registrado!">{word.map((ch, i) => <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', animation: `pp-letter .5s ${1.2 + i * 0.05}s both` }}>{ch === ' ' ? ' ' : ch}</span>)}</h2>
        <p className="max-w-md text-emerald-100/90" style={{ animation: 'pp-fade .6s 2.2s both' }}>Obrigado por votar, <b>{name}</b>. Sua cédula está dentro da urna, lacrada e sem ligação com o seu nome.</p>
        <div className="grid h-36 w-36 place-items-center rounded-full border-[6px] border-red-500 bg-white text-center font-black uppercase leading-tight text-red-600 shadow-2xl" style={{ animation: 'pp-stamp .55s 2.4s both', opacity: 0 }}><span>I VOTED<br /><small className="text-[11px] tracking-[.25em]">EU VOTEI</small></span></div>
        <button type="button" className="botao botao--primario" style={{ animation: 'pp-fade .5s 3.2s both', opacity: 0 }} onClick={onClose}>Continuar</button>
      </div>
    </div>
  );
}
