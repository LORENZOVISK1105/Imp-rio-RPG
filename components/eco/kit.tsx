'use client';
import { fmtTick } from '@/lib/tick';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { brl, useEco } from '@/lib/useEco';
import { useFx } from '@/lib/eco/fx';
import { useToasts } from '@/lib/eco/store';
import { cashSound, coinSound, errorSound, sirenSound } from '@/lib/sounds';
import { Aviso, Cabecalho, Cartao, Vazio } from '@/components/ui2/kit';

export const ECO_CSS = `
@keyframes eco-pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.06)}100%{transform:scale(1);opacity:1}}
@keyframes eco-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes eco-slide{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes eco-coin{0%{transform:translate3d(0,-12vh,0) rotateY(0);opacity:1}100%{transform:translate3d(var(--dx),108vh,0) rotateY(900deg);opacity:1}}
@keyframes eco-stamp{0%{transform:scale(3) rotate(-18deg);opacity:0}60%{transform:scale(.94) rotate(-7deg);opacity:1}100%{transform:scale(1) rotate(-7deg);opacity:1}}
@keyframes eco-flash-up{0%{background:rgba(34,197,94,.45)}100%{background:transparent}}
@keyframes eco-flash-down{0%{background:rgba(239,68,68,.45)}100%{background:transparent}}
@keyframes eco-bars{0%,100%{box-shadow:inset 0 0 0 0 #000}50%{box-shadow:inset 0 0 120px 20px rgba(220,38,38,.55)}}
@keyframes eco-key{0%{transform:translateY(-80px) rotate(-30deg);opacity:0}60%{transform:translateY(8px) rotate(8deg);opacity:1}100%{transform:none}}
@keyframes eco-shine{from{transform:translateX(-120%)}to{transform:translateX(220%)}}
@keyframes eco-spin{to{transform:rotate(360deg)}}
.eco-card3d{transition:transform .25s;transform-style:preserve-3d}.eco-card3d:hover{transform:perspective(800px) rotateX(4deg) rotateY(-6deg) translateY(-4px)}
.eco-btn-ok{animation:eco-pop .35s both}.eco-row{animation:eco-rise .35s both}
@media (prefers-reduced-motion:reduce){[class*=eco-],[style*=eco-]{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

/** número que “conta” até o valor novo (dinheiro) */
export function Num({ v, dec = 2, cur = true, className, style }: { v: number; dec?: number; cur?: boolean; className?: string; style?: React.CSSProperties }) {
  const [x, setX] = useState(v), from = useRef(v);
  useEffect(() => { const a = from.current, b = v, t0 = performance.now(), dur = Math.min(1400, 350 + Math.abs(b - a) / 50); let r = 0; const f = (t: number) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); setX(a + (b - a) * e); if (k < 1) r = requestAnimationFrame(f); else from.current = b; }; r = requestAnimationFrame(f); return () => cancelAnimationFrame(r); }, [v]);
  return <span className={className} style={{ fontVariantNumeric: 'tabular-nums', ...style }}>{cur ? brl(x, dec) : x.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec })}</span>;
}
export function Spark({ data, w = 120, h = 36, color }: { data: number[]; w?: number; h?: number; color?: string }) {
  if (data.length < 2) return <svg width={w} height={h} />;
  const mn = Math.min(...data), mx = Math.max(...data), sp = mx - mn || 1, pts = data.map((d, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - 3 - ((d - mn) / sp) * (h - 6)).toFixed(1)}`), up = data[data.length - 1] >= data[0], c = color ?? (up ? '#22c55e' : '#ef4444');
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="gráfico"><polygon points={`0,${h} ${pts.join(' ')} ${w},${h}`} fill={c} opacity={0.14} /><polyline points={pts.join(' ')} fill="none" stroke={c} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
/** o efeito de tela cheia (carimbo, moedas, sirene, chaves) — fica no Shell */
export function FxHost() {
  const fx = useFx((s) => s.fx), coins = useMemo(() => Array.from({ length: 46 }, (_, i) => ({ i, l: Math.random() * 100, dx: (Math.random() - 0.5) * 160, d: 1.4 + Math.random() * 1.2, dl: Math.random() * 0.6 })), [fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!fx) return; if (fx.kind === 'coins') cashSound(); else if (fx.kind === 'siren') sirenSound(); else if (fx.tone === 'bad') errorSound(); else coinSound(); }, [fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!fx) return null;
  return (
    <div aria-live="assertive" role="status" style={{ position: 'fixed', inset: 0, zIndex: 90, pointerEvents: 'none', display: 'grid', placeItems: 'center', background: fx.kind === 'siren' ? 'rgba(2,6,15,.55)' : 'rgba(2,6,15,.38)', animation: fx.kind === 'siren' ? 'eco-bars .6s 5' : undefined }}>
      <style>{ECO_CSS}</style>
      {fx.kind === 'coins' && coins.map((c) => <i key={c.i} style={{ position: 'absolute', top: 0, left: `${c.l}%`, width: 22, height: 22, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 60%,#b45309)', border: '2px solid #92400e', ['--dx' as string]: `${c.dx}px`, animation: `eco-coin ${c.d}s ${c.dl}s linear both` }} />)}
      {fx.kind === 'keys' && <div style={{ fontSize: 120, animation: 'eco-key .8s both' }} aria-hidden>🔑</div>}
      <div style={{ display: 'grid', placeItems: 'center', gap: 8, textAlign: 'center', maxWidth: 520, padding: 20 }}>
        {fx.kind === 'siren' && <div style={{ fontSize: 72, animation: 'eco-pop .4s both' }} aria-hidden>🚨</div>}
        <div style={{ border: `7px solid ${fx.tone === 'bad' ? '#ef4444' : '#22c55e'}`, color: fx.tone === 'bad' ? '#ef4444' : '#22c55e', background: 'rgba(255,255,255,.96)', padding: '10px 26px', borderRadius: 10, fontWeight: 900, fontSize: 'clamp(24px,6vw,44px)', letterSpacing: '.06em', textTransform: 'uppercase', animation: 'eco-stamp .55s both', boxShadow: '0 20px 50px rgba(0,0,0,.45)' }}>{fx.text}</div>
        {fx.sub && <p style={{ color: '#fff', fontWeight: 700, fontSize: 18, textShadow: '0 2px 10px #000', animation: 'eco-rise .4s .25s both' }}>{fx.sub}</p>}
      </div>
    </div>
  );
}
/** os avisos do canto da tela */
export function ToastHost() {
  const { toasts, drop } = useToasts();
  return (
    <div aria-live="polite" style={{ position: 'fixed', right: 14, top: 78, zIndex: 85, display: 'grid', gap: 8, width: 'min(340px, calc(100vw - 28px))' }}>
      <style>{ECO_CSS}</style>
      {toasts.map((t) => <button key={t.id} type="button" onClick={() => drop(t.id)} style={{ textAlign: 'left', background: '#14171c', color: '#fff', borderRadius: 12, padding: '10px 14px', border: `1px solid ${t.tone === 'ok' ? '#22c55e' : t.tone === 'bad' ? '#ef4444' : '#3b82f6'}`, boxShadow: '0 14px 34px rgba(0,0,0,.5)', display: 'flex', gap: 10, alignItems: 'center', animation: 'eco-slide .35s both' }}><span style={{ fontSize: 26 }}>{t.icon}</span><span><b style={{ display: 'block' }}>{t.text}</b>{t.sub && <small style={{ opacity: 0.75 }}>{t.sub}</small>}</span></button>)}
    </div>
  );
}
/** envolve uma página da economia: cuida de “carregando”, “economia desativada” e “ainda sem conta” */
export function EcoPage({ titulo, children, needAccount = false }: { titulo: string; needAccount?: boolean; children: (e: ReturnType<typeof useEco>) => ReactNode }) {
  const e = useEco();
  const nav = [['/eco', 'Carteira'], ['/eco/banco', 'Banco'], ['/eco/bolsa', 'Bolsa'], ['/eco/bens', 'Bens'], ['/eco/trabalho', 'Trabalho'], ['/eco/submundo', 'Submundo'], ['/eco/mercado', 'Mercado']];
  return (
    <>
      <style>{ECO_CSS}</style>
      <Cabecalho titulo={titulo} acoes={<span className="mono" style={{ opacity: 0.8 }}>{e.p ? <Num v={e.patrimonio} /> : null}</span>} />
      <nav aria-label="Economia" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '0 0 12px' }}>{nav.map(([h, l]) => <Link key={h} href={h} className="botao botao--pequeno">{l}</Link>)}</nav>
      {e.tickOn && e.p && <FilaBanner e={e} />}
      {e.cfg === undefined ? <p className="mono">Carregando a economia…</p> : !e.cfg ? <Cartao titulo="Economia desativada"><Vazio icone="i-carteira">O administrador ainda não ativou a economia do RP (Painel Admin → Economia).</Vazio></Cartao> : e.loading ? <p className="mono">Carregando…</p> : needAccount && !e.p ? <Aviso tipo="alerta">Você ainda não tem carteira: abra a aba <Link href="/eco"><b>Carteira</b></Link> para começar.</Aviso> : children(e)}
    </>
  );
}

/** TICK: o jogador vê que o que ele faz entra às 8h e o que ainda está na fila (pode cancelar) */
function FilaBanner({ e }: { e: ReturnType<typeof useEco> }) {
  const n = e.fila.length, rot = (f: (typeof e.fila)[number]) => f.item.rot || ({ trabalhar: '💼 Turno de trabalho', sacar: '💵 Saque', depositar: '🏦 Depósito', pixOut: '💸 Pix', crime: '🕶️ Jogada no submundo', acaoComprar: '📈 Compra de ações', acaoVender: '📉 Venda de ações' } as Record<string, string>)[f.item.a.t] || f.item.a.t;
  return (
    <Aviso tipo="info">
      ⏳ <b>Tick das 8h:</b> o que você faz aqui entra na conta em <b>{fmtTick(e.proximo)}</b>. Os valores abaixo são os do último tick.
      {n > 0 && <details style={{ marginTop: 6 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>{n} ação(ões) na fila</summary>
        <ul style={{ margin: '6px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>{e.fila.map((f) => <li key={f.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><span style={{ flex: '1 1 180px' }}>{rot(f)}{'valor' in f.item.a ? ` · ${brl(Number((f.item.a as { valor: number }).valor))}` : ''} <small className="mono" style={{ opacity: 0.6 }}>{new Date(f.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></span><button type="button" className="botao botao--pequeno" onClick={() => void e.cancelar(f.id)}>Cancelar</button></li>)}</ul></details>}
    </Aviso>
  );
}

/** roda uma ação da economia e mostra o efeito certo (carimbo, moedas…) ou o motivo do erro */
export function useOp(e: ReturnType<typeof useEco>) {
  const show = useFx((s) => s.show), push = useToasts((s) => s.push);
  return async (a: Parameters<ReturnType<typeof useEco>['go']>[0], ok: { text: string; kind?: 'stamp' | 'coins' | 'keys' | 'siren'; sub?: string; tone?: 'ok' | 'bad' }) => {
    const r = await e.go(a);
    if (!r.ok) { push({ icon: '⛔', text: r.error ?? 'Não foi possível', tone: 'bad' }); errorSound(); } else if (r.pendente) push({ icon: '⏳', text: 'Registrado: vale no próximo tick', sub: `${ok.text}${ok.sub ? ` · ${ok.sub}` : ''} — entra na conta ${r.at ? fmtTick(r.at) : 'às 8h'}`, tone: 'info' }); else show(ok.kind ?? 'stamp', ok.text, { sub: ok.sub, tone: ok.tone });
    return r;
  };
}
/** campo de valor em R$ com atalhos */
export function Valor({ v, set, max, label = 'Valor (R$)', passos = [100, 1000, 10000] }: { v: string; set: (s: string) => void; max?: number; label?: string; passos?: number[] }) {
  return (
    <label className="campo"><span className="campo__rotulo">{label}</span>
      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <input className="campo__entrada mono" inputMode="decimal" value={v} onChange={(e) => set(e.target.value.replace(/[^\d,.]/g, ''))} placeholder="0,00" style={{ flex: '1 1 140px' }} />
        {passos.map((p) => <button key={p} type="button" className="botao botao--pequeno" onClick={() => set(String((parseNum(v) + p)))}>+{p >= 1000 ? `${p / 1000}k` : p}</button>)}
        {max !== undefined && <button type="button" className="botao botao--pequeno" onClick={() => set(String(Math.floor(max * 100) / 100))}>máx</button>}
      </span></label>
  );
}
export const parseNum = (s: string) => { const t = s.replace(/\./g, '').replace(',', '.'), n = Number(t.includes('.') ? t : s.replace(',', '.')); return Number.isFinite(n) ? n : 0; };
