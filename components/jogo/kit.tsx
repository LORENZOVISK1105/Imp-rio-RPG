'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { avaliarTexto, rotuloNota, type Avaliacao, type Contexto } from '@/lib/jogo/avaliador';
import { penSound } from '@/lib/sounds';

/** Estilos e peças compartilhadas pelos minigames, pela campanha, pelo governo e pelo debate. Tudo responsivo (celular primeiro). */
export const JOGO_CSS = `@keyframes jg-fade{from{opacity:0}to{opacity:1}}@keyframes jg-rise{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}@keyframes jg-pop{0%{transform:scale(.5);opacity:0}70%{transform:scale(1.1)}100%{transform:scale(1);opacity:1}}@keyframes jg-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}@keyframes jg-shake{0%,100%{transform:none}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}@keyframes jg-spin{to{transform:rotate(360deg)}}
.jg-modal{position:fixed;inset:0;z-index:85;background:rgba(2,6,15,.86);display:grid;place-items:center;padding:10px;overflow-y:auto;animation:jg-fade .2s both}
.jg-box{width:min(640px,100%);max-height:calc(100dvh - 20px);overflow-y:auto;background:#14171c;border:1px solid #2c3035;border-radius:16px;padding:16px;color:#fff;box-shadow:0 30px 80px rgba(0,0,0,.6);animation:jg-rise .3s both;display:grid;gap:12px;overscroll-behavior:contain}
.jg-chip{border:1px solid #384152;background:#1b2029;color:#e5e7eb;border-radius:999px;padding:8px 12px;font-size:14px;cursor:pointer;min-height:40px}.jg-chip[aria-pressed=true]{background:#2563eb;border-color:#60a5fa;color:#fff}
.jg-card{border:1px solid #2c3441;background:#171b22;border-radius:12px;padding:12px;display:grid;gap:8px}.jg-opt{text-align:left;border:1px solid #384152;background:#1b2029;color:#e5e7eb;border-radius:10px;padding:10px 12px;cursor:pointer;font-size:14px;line-height:1.35;min-height:44px}.jg-opt:hover{border-color:#60a5fa}.jg-opt[aria-pressed=true]{background:#1d3a6b;border-color:#60a5fa}
.jg-area{width:100%;resize:vertical;min-height:110px;border-radius:10px;border:1px solid #384152;background:#0f1218;color:#fff;padding:10px;font:inherit;font-size:15px;line-height:1.45}.jg-area:focus{outline:2px solid #3b82f6;outline-offset:1px}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}`;

export const Modal = ({ titulo, emoji, sub, children, onClose, travado }: { titulo: string; emoji?: string; sub?: string; children: ReactNode; onClose?: () => void; travado?: boolean }) => (
  <div role="dialog" aria-modal="true" aria-label={titulo} className="jg-modal" onClick={() => !travado && onClose?.()}>
    <div className="jg-box" onClick={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{emoji && <span style={{ fontSize: 38 }}>{emoji}</span>}<div style={{ flex: 1, minWidth: 0 }}><h3 style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2 }}>{titulo}</h3>{sub && <p style={{ opacity: 0.7, fontSize: 13 }}>{sub}</p>}</div>{onClose && !travado && <button aria-label="Fechar" className="botao botao--fantasma" onClick={onClose}>✕</button>}</div>
      {children}
    </div>
  </div>
);

const cor = (v: number, inv = false) => { const x = inv ? 1 - v : v; return x >= 0.66 ? '#22c55e' : x >= 0.4 ? '#eab308' : '#ef4444'; };
export const Barra = ({ rotulo, v, inv, dica }: { rotulo: string; v: number; inv?: boolean; dica?: string }) => (
  <div title={dica} style={{ display: 'grid', gap: 3 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, opacity: 0.85 }}><span>{rotulo}</span><b className="mono">{Math.round(v * 100)}</b></div><div style={{ height: 8, borderRadius: 6, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`, background: cor(v, inv), transition: 'width .6s cubic-bezier(.2,.8,.2,1), background .3s' }} /></div></div>
);
/** o painel do MOTOR: mostra, critério por critério, como o texto foi lido e por quê */
export function PainelAvaliacao({ a, compacto }: { a: Avaliacao; compacto?: boolean }) {
  return (
    <div className="jg-card" aria-live="polite">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}><small className="mono" style={{ opacity: 0.7, letterSpacing: '.1em' }}>🧠 MOTOR · LEITURA DO TEXTO</small><b style={{ fontSize: 18, color: cor(a.nota) }}>{rotuloNota(a.nota)} · {Math.round(a.nota * 100)}</b></div>
      <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>
        <Barra rotulo="Clareza" v={a.claridade} /><Barra rotulo="Relevância" v={a.relevancia} /><Barra rotulo="Concretude" v={a.concretude} /><Barra rotulo="Empatia" v={a.empatia} />
        {!compacto && <><Barra rotulo="Originalidade" v={a.originalidade} /><Barra rotulo="Risco de gafe" v={a.risco} inv /></>}
      </div>
      {(a.positivos.length > 0 || a.negativos.length > 0) && <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: 'grid', gap: 2 }}>{a.positivos.map((t) => <li key={t} style={{ color: '#86efac' }}>{t}</li>)}{a.negativos.map((t) => <li key={t} style={{ color: '#fca5a5' }}>{t}</li>)}</ul>}
    </div>
  );
}
/** Caixa de texto com avaliação AO VIVO (o jogador vê o motor lendo enquanto escreve) */
export function TextoLive({ valor, onChange, ctx, placeholder, rows = 5, maxChars = 900, compacto, desligarLeitura }: { valor: string; onChange: (v: string) => void; ctx: Contexto; placeholder?: string; rows?: number; maxChars?: number; compacto?: boolean; desligarLeitura?: boolean }) {
  const [deb, setDeb] = useState(valor); useEffect(() => { const t = setTimeout(() => setDeb(valor), 250); return () => clearTimeout(t); }, [valor]);
  const a = useMemo(() => avaliarTexto(deb, ctx), [deb, ctx.tema, ctx.objetivo, ctx.min, ctx.max, ctx.exige?.join('|'), ctx.anteriores?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <textarea className="jg-area" rows={rows} maxLength={maxChars} value={valor} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} aria-label="Escreva o seu texto" />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, opacity: 0.7 }}><span>{a.palavras} palavras · ideal {ctx.min ?? 18}–{ctx.max ?? 140}</span><span>{valor.length}/{maxChars}</span></div>
      {!desligarLeitura && valor.trim().length > 0 && <PainelAvaliacao a={a} compacto={compacto} />}
    </div>
  );
}
/** Cronômetro circular animado: muda de cor e pulsa quando falta pouco */
export function Cronometro({ total, restante, tam = 96, rotulo }: { total: number; restante: number; tam?: number; rotulo?: string }) {
  const r = 42, c = 2 * Math.PI * r, f = total > 0 ? Math.max(0, Math.min(1, restante / total)) : 0, urgente = restante <= Math.max(5, total * 0.15), mm = Math.floor(restante / 60), ss = Math.floor(restante % 60);
  return (
    <div role="timer" aria-label={`${rotulo ?? 'Tempo'}: ${mm}:${String(ss).padStart(2, '0')}`} style={{ position: 'relative', width: tam, height: tam, animation: urgente && restante > 0 ? 'jg-pulse .8s infinite' : undefined }}>
      <svg viewBox="0 0 100 100" width={tam} height={tam}><circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="9" /><circle cx="50" cy="50" r={r} fill="none" stroke={f > 0.5 ? '#22c55e' : f > 0.2 ? '#eab308' : '#ef4444'} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform="rotate(-90 50 50)" style={{ transition: 'stroke-dashoffset .25s linear, stroke .3s' }} /></svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}><div><b className="mono" style={{ fontSize: tam * 0.26 }}>{mm}:{String(ss).padStart(2, '0')}</b>{rotulo && <div style={{ fontSize: tam * 0.1, opacity: 0.7 }}>{rotulo}</div>}</div></div>
    </div>
  );
}
/** contagem regressiva em segundos baseada em relógio (não derrapa); chama onFim uma vez */
export function useContagem(total: number, ativo: boolean, onFim?: () => void) {
  const [rest, setRest] = useState(total), fim = useRef(onFim); fim.current = onFim;
  useEffect(() => { setRest(total); }, [total]);
  useEffect(() => { if (!ativo) return; const t0 = performance.now(); let feito = false; const id = setInterval(() => { const r = Math.max(0, total - (performance.now() - t0) / 1000); setRest(r); if (r <= 0 && !feito) { feito = true; clearInterval(id); fim.current?.(); } }, 200); return () => clearInterval(id); }, [ativo, total]);
  return rest;
}
export const Passos = ({ n, atual, rotulos }: { n: number; atual: number; rotulos?: string[] }) => (
  <div style={{ display: 'flex', gap: 6, justifyContent: 'center', alignItems: 'center' }}>{Array.from({ length: n }, (_, i) => <span key={i} title={rotulos?.[i]} style={{ width: i === atual ? 26 : 12, height: 12, borderRadius: 8, background: i < atual ? '#22c55e' : i === atual ? '#facc15' : '#334155', transition: 'all .3s' }} />)}</div>
);

/** JOGO DE RITMO — anéis se fecham sobre alvos; toque (ou Espaço) no instante certo. Pontua pelo tempo de reação. `beats` alvos em `duracao` s. */
export function Ritmo({ beats = 8, duracao = 14, rotulo = 'Acerte o ritmo!', emoji = '✊', alturaPx = 240, janela = 330, onDone, semente = 1 }: { beats?: number; duracao?: number; rotulo?: string; emoji?: string; alturaPx?: number; janela?: number; onDone: (score: number, acertos: number) => void; semente?: number }) {
  const alvos = useMemo(() => { let s = semente * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280); return Array.from({ length: beats }, (_, i) => ({ x: 12 + rnd() * 76, y: 18 + rnd() * 64, t: 1100 + (i * (duracao * 1000 - 1600)) / Math.max(1, beats - 1) })); }, [beats, duracao, semente]);
  const [agora, setAgora] = useState(0), [res, setRes] = useState<(number | null)[]>(() => Array(beats).fill(null)), t0 = useRef(0), done = useRef(false), resR = useRef(res), pontos = useRef<{ i: number; txt: string; k: number }[]>([]);
  resR.current = res;
  // BUG DO "MINIGAME RESETANDO": `onDone` costuma chegar como função nova a CADA renderização do pai (a tela de trabalho re-renderiza todo segundo).
  // Quando ela estava nas dependências do efeito, o relógio do jogo recomeçava toda vez. Agora ela fica num ref e o efeito só roda UMA vez por jogo.
  const doneCb = useRef(onDone); doneCb.current = onDone;
  useEffect(() => { t0.current = performance.now(); let raf = 0; const f = (t: number) => { const el = t - t0.current; setAgora(el); if (el > duracao * 1000 + 400) { if (!done.current) { done.current = true; const r = resR.current.map((x) => x ?? 0); doneCb.current(r.reduce((a, b) => a + b, 0) / r.length, r.filter((x) => x > 0.5).length); } return; } raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [duracao]);
  const bater = (i: number) => { const el = performance.now() - t0.current, dt = Math.abs(el - alvos[i].t); if (resR.current[i] !== null) return; const sc = dt > janela ? 0 : Math.pow(1 - dt / janela, 1.2); penSound(); setRes((r) => r.map((x, k) => (k === i ? sc : x))); pontos.current = [...pontos.current.slice(-5), { i, txt: sc > 0.8 ? 'PERFEITO' : sc > 0.5 ? 'Bom' : sc > 0 ? 'Quase' : 'Cedo/tarde', k: Date.now() }]; };
  const ativo = () => alvos.findIndex((a, i) => res[i] === null && agora > a.t - 900 && agora < a.t + janela);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); const i = alvos.findIndex((a, j) => resR.current[j] === null && performance.now() - t0.current > a.t - 900 && performance.now() - t0.current < a.t + janela); if (i >= 0) bater(i); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }); // eslint-disable-line react-hooks/exhaustive-deps
  const total = res.filter((x) => x !== null).length;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><b>{rotulo}</b><span className="mono">{total}/{beats} · Toque nos alvos (ou Espaço)</span></div>
      <div style={{ position: 'relative', height: alturaPx, borderRadius: 14, background: 'radial-gradient(circle at 50% 30%,#1e293b,#0b1020)', border: '1px solid #334155', overflow: 'hidden', touchAction: 'manipulation' }}>
        {alvos.map((a, i) => { const dt = agora - a.t, vis = res[i] === null && dt > -900 && dt < janela, k = Math.max(0, Math.min(1, -dt / 900)); if (res[i] !== null) { const sc = res[i]!; return <span key={i} aria-hidden style={{ position: 'absolute', left: `${a.x}%`, top: `${a.y}%`, transform: 'translate(-50%,-50%)', fontSize: 22, color: sc > 0.5 ? '#4ade80' : '#f87171', animation: 'jg-pop .3s both' }}>{sc > 0.5 ? '✔' : '✘'}</span>; } if (!vis) return null; return (
          <button key={i} onPointerDown={(e) => { e.preventDefault(); bater(i); }} aria-label={`Alvo ${i + 1}`} style={{ position: 'absolute', left: `${a.x}%`, top: `${a.y}%`, width: 64, height: 64, transform: 'translate(-50%,-50%)', borderRadius: '50%', border: 0, background: 'rgba(59,130,246,.35)', color: '#fff', fontSize: 28, cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
            <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '3px solid #fff', transform: `scale(${1 + k * 1.8})`, opacity: 1 - k * 0.6 }} />{emoji}</button>); })}
        {agora < 900 && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 28, fontWeight: 800, background: 'rgba(0,0,0,.35)' }}>Prepare-se…</div>}
        {ativo() < 0 && agora >= 900 && total < beats && <div aria-hidden style={{ position: 'absolute', bottom: 8, left: 0, right: 0, textAlign: 'center', fontSize: 12, opacity: 0.6 }}>…</div>}
      </div>
      <div style={{ height: 6, borderRadius: 4, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${Math.min(100, (agora / (duracao * 1000)) * 100)}%`, background: '#3b82f6' }} /></div>
    </div>
  );
}
export const Btn = ({ children, onClick, disabled, primario, style }: { children: ReactNode; onClick?: () => void; disabled?: boolean; primario?: boolean; style?: CSSProperties }) => <button type="button" className={`botao${primario ? ' botao--primario' : ''}`} style={{ minHeight: 44, ...style }} onClick={onClick} disabled={disabled}>{children}</button>;
