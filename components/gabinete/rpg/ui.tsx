'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { floreio, ESTILOS, MEDIDAS, MAX_MEDIDAS, SEGS, assinaturaOk, novaAssinatura, type Assin, type EstiloAss, type Medida, type Aprov } from '@/lib/rpg';
import { reduzMovimento, tocar } from '@/lib/rpgSound';
import './rpg.css';

/** relógio que reage a cada `ms` (prazos, cooldowns, contagem de audiências) */
export function useAgora(ms = 1000) { const [t, setT] = useState(() => Date.now()); useEffect(() => { const i = setInterval(() => setT(Date.now()), ms); return () => clearInterval(i); }, [ms]); return t; }

export const Brasao = ({ className = 'rpg-papel__brasao' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#1f6b4a" stroke="#d6a848" strokeWidth="3" /><path d="M32 9 52 32 32 55 12 32Z" fill="#f3d98b" stroke="#8a6a1f" strokeWidth="1.5" /><circle cx="32" cy="32" r="11" fill="#1d4f9c" stroke="#fff" strokeWidth="1.5" /><path d="m32 24 2.4 5.2 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6-4.2-3.8 5.6-.6Z" fill="#fff" /></svg>
);

/** O CARIMBO: aparece “batendo” com som. */
export const Carimbo = ({ cor = 'verde', children }: { cor?: 'verde' | 'verm' | 'azul'; children: ReactNode }) => <span className={`rpg-carimbo rpg-carimbo--${cor}`}>{children}</span>;

/** a assinatura bonita (o nome em letra de assinatura + um floreio desenhado), com animação de “escrevendo” */
export function Assinatura({ a, animar = true, large }: { a: Assin; animar?: boolean; large?: boolean }) {
  const f = ESTILOS.find((x) => x.id === a.estilo) ?? ESTILOS[0], tam = a.nome.length > 22 ? 40 : a.nome.length > 14 ? 50 : 60, larg = Math.min(300, Math.max(120, a.nome.length * tam * 0.42));
  const d = useMemo(() => floreio(a.seed), [a.seed]);
  return (
    <span className={`rpg-ass ${animar ? '' : 'rpg-estaticas'}`} style={large ? ({ transform: 'scale(1.15)' } as CSSProperties) : undefined} data-assinatura={a.nome}>
      <svg viewBox="0 0 320 96" role="img" aria-label={`Assinatura de ${a.nome}`}>
        <g className="rpg-escreve"><text className="rpg-ass__tinta" fill="#0d2a6b" x="160" y="54" textAnchor="middle" fontFamily={f.css} fontSize={tam} textLength={larg} lengthAdjust="spacingAndGlyphs" style={{ fontFamily: f.css }}>{a.nome}</text></g>
        <path className={animar ? 'rpg-traco' : undefined} d={d} pathLength={1} fill="none" stroke="#0d2a6b" strokeWidth={2.2} strokeLinecap="round" {...(animar ? {} : { strokeDasharray: 'none' })} transform="translate(0 22) scale(1 .5)" />
      </svg>
      <span className="rpg-ass__linha">{a.nome}</span>
    </span>
  );
}

/** Cena: tela cheia escura com o conteúdo “sobre a mesa”. Fecha com o X ou Esc. */
export function Cena({ onClose, children, titulo }: { onClose: () => void; children: ReactNode; titulo?: string }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o; }; }, [onClose]);
  return (
    <div className="rpg rpg-cena" role="dialog" aria-modal="true" aria-label={titulo ?? 'Documento'}>
      <div className="rpg-cena__corpo"><button className="rpg-cena__x" onClick={onClose} aria-label="Fechar">✕</button>{children}</div>
    </div>
  );
}

/** O CANETAÇO. Escreva o seu nome de verdade; o site confere, “escreve” de caneta e embeleza a assinatura. */
export function Canetaco({ nome, rotulo = 'Assinar', cor = 'ouro', onAssinar, onCancel, aviso }: { nome: string; rotulo?: string; cor?: 'ouro' | 'verde' | 'verm'; onAssinar: (a: Assin) => void | Promise<void>; onCancel?: () => void; aviso?: string }) {
  const [txt, setTxt] = useState(''), [estilo, setEstilo] = useState<EstiloAss>('saint'), [ass, setAss] = useState<Assin | null>(null), [erro, setErro] = useState(''), [busy, setBusy] = useState(false);
  const ok = assinaturaOk(txt, nome);
  const go = async () => {
    if (!ok) { tocar('erro'); setErro(`Escreva o seu nome como está no seu perfil: “${nome}”.`); return; }
    setErro(''); const a = novaAssinatura(txt, estilo); setAss(a); tocar('caneta'); setBusy(true);
    await new Promise((r) => setTimeout(r, reduzMovimento() ? 50 : 1900));
    try { await onAssinar(a); } finally { setBusy(false); }
  };
  return (
    <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.25)' }}>
      {aviso && <p className="rpg-muted" style={{ margin: '0 0 8px' }}>{aviso}</p>}
      <label className="rpg-lab">✍️ Escreva o seu nome para assinar
        <input className="rpg-in" value={txt} onChange={(e) => { setTxt(e.target.value.slice(0, 60)); setErro(''); }} disabled={busy} placeholder={nome} aria-label="Escreva o seu nome para assinar" autoComplete="off" onKeyDown={(e) => e.key === 'Enter' && void go()} />
      </label>
      <div className="rpg-linhabtn" style={{ margin: '8px 0' }} role="group" aria-label="Estilo da assinatura">
        {ESTILOS.map((e) => <button key={e.id} className="rpg-btn" aria-pressed={estilo === e.id} disabled={busy} onClick={() => setEstilo(e.id)} style={{ fontFamily: e.css, fontSize: 22, borderColor: estilo === e.id ? '#f3d98b' : undefined }}>{nome.split(' ')[0]} <small style={{ fontFamily: 'system-ui', fontSize: 11, opacity: .7 }}>{e.nome}</small></button>)}
      </div>
      {ass && <div style={{ background: '#f6efdd', borderRadius: 8, padding: '8px 8px 2px', color: '#1c2433', textAlign: 'center' }}><Assinatura a={ass} /></div>}
      {erro && <p role="alert" style={{ color: '#fca5a5', margin: '8px 0 0' }}>{erro}</p>}
      <div className="rpg-linhabtn" style={{ marginTop: 10 }}>
        <button className={`rpg-btn rpg-btn--${cor}`} onClick={() => void go()} disabled={busy || !txt.trim()}>{busy ? '🖋️ Assinando…' : `🖋️ ${rotulo}`}</button>
        {onCancel && <button className="rpg-btn" onClick={onCancel} disabled={busy}>Cancelar</button>}
      </div>
    </div>
  );
}

const fx = (m: Medida) => {
  const out: { t: string; up: boolean }[] = [];
  for (const e of m.eco ?? []) { const lab = { selic: 'Selic', inflacao: 'Inflação', pib: 'PIB', desemprego: 'Desemprego', cambio: 'Dólar' }[e.key]; const bom = e.key === 'pib' ? e.delta > 0 : e.key === 'selic' || e.key === 'cambio' ? e.delta < 0 : e.delta < 0; out.push({ t: `${lab} ${e.delta > 0 ? '▲' : '▼'}`, up: bom }); }
  return out.slice(0, 3);
};
/** escolha de medidas (cada uma mexe de verdade na economia e na aprovação) */
export function Medidas({ valor, onChange, so }: { valor: string[]; onChange: (v: string[]) => void; so?: (m: Medida) => boolean }) {
  const lista = MEDIDAS.filter((m) => !so || so(m));
  return (
    <div>
      <div className="rpg-contador">{valor.length}/{MAX_MEDIDAS} medidas</div>
      <div className="rpg-medidas">
        {lista.map((m) => {
          const on = valor.includes(m.id);
          return <button type="button" key={m.id} className="rpg-medida" aria-pressed={on} disabled={!on && valor.length >= MAX_MEDIDAS} onClick={() => { tocar('clique'); onChange(on ? valor.filter((x) => x !== m.id) : [...valor, m.id]); }}>
            <span>{m.emoji} {m.nome}</span><small>{m.desc}</small>
            <span className="rpg-medida__fx">{fx(m).map((x) => <span key={x.t} className={`rpg-fx ${x.up ? 'rpg-fx--up' : 'rpg-fx--dn'}`}>{x.t}</span>)}{Object.entries(m.seg).filter(([, v]) => Math.abs(v ?? 0) >= 4).map(([k, v]) => <span key={k} className={`rpg-fx ${(v ?? 0) > 0 ? 'rpg-fx--up' : 'rpg-fx--dn'}`}>{SEGS.find((s) => s.id === k)?.emoji}{(v ?? 0) > 0 ? '+' : '−'}</span>)}</span>
          </button>;
        })}
      </div>
    </div>
  );
}

/** artigos: lista editável */
export function Artigos({ valor, onChange, max = 12, limite = 360 }: { valor: string[]; onChange: (v: string[]) => void; max?: number; limite?: number }) {
  return (
    <div>
      {valor.map((a, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', gap: 6, alignItems: 'start', marginTop: 8 }}>
          <b style={{ paddingTop: 8 }}>Art. {i + 1}º</b>
          <textarea value={a} maxLength={limite} rows={2} aria-label={`Artigo ${i + 1}`} onChange={(e) => onChange(valor.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" className="rpg-btn" aria-label={`Remover artigo ${i + 1}`} onClick={() => onChange(valor.filter((_, j) => j !== i))} style={{ minHeight: 40, padding: '0 10px' }}>✕</button>
        </div>
      ))}
      <button type="button" className="rpg-btn" style={{ marginTop: 8 }} disabled={valor.length >= max} onClick={() => { tocar('papel'); onChange([...valor, '']); }}>＋ Adicionar artigo</button>
    </div>
  );
}

/** o medidor (velocímetro) de aprovação */
export function Medidor({ v, tendencia }: { v: number; tendencia?: number }) {
  const ang = -90 + (Math.max(0, Math.min(100, v)) / 100) * 180, cor = v >= 55 ? '#34d399' : v >= 45 ? '#facc15' : v >= 30 ? '#fb923c' : '#f87171';
  return (
    <div className="rpg-medidor" role="img" aria-label={`Aprovação do governo: ${v.toFixed(1)}%`}>
      <svg viewBox="0 0 160 96"><path d="M12 80A68 68 0 0 1 148 80" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="14" strokeLinecap="round" />
        <path d="M12 80A68 68 0 0 1 148 80" fill="none" stroke={cor} strokeWidth="14" strokeLinecap="round" pathLength={100} strokeDasharray={`${v} 100`} style={{ transition: 'stroke-dasharray 1.2s' }} />
        <g className="rpg-agulha" style={{ transform: `rotate(${ang}deg)` }}><path d="M80 80 76 76 80 22 84 76Z" fill="#f3e9d2" /><circle cx="80" cy="80" r="6" fill="#d6a848" /></g></svg>
      <div className="rpg-medidor__v" style={{ color: cor }}>{v.toFixed(1).replace('.', ',')}%</div>
      <div className="rpg-medidor__t">Aprovação {tendencia ? <b style={{ color: tendencia > 0 ? '#34d399' : '#f87171' }}>{tendencia > 0 ? '▲' : '▼'} {Math.abs(tendencia).toFixed(1).replace('.', ',')}</b> : null}</div>
    </div>
  );
}

export function Segmentos({ aprov }: { aprov: Aprov }) {
  return <div>{SEGS.map((s) => { const v = aprov.segs[s.id], cor = v >= 55 ? '#34d399' : v >= 45 ? '#facc15' : v >= 30 ? '#fb923c' : '#f87171'; return <div className="rpg-seg" key={s.id}><span aria-hidden="true">{s.emoji}</span><div><div style={{ fontSize: 13, marginBottom: 2 }}>{s.nome}</div><div className="rpg-barra"><i style={{ width: `${v}%`, background: cor }} /></div></div><b style={{ textAlign: 'right' }}>{v.toFixed(0)}%</b></div>; })}</div>;
}

export function Spark({ pts, cor = '#f3d98b' }: { pts: { t: number; v: number }[]; cor?: string }) {
  if (pts.length < 2) return null;
  const min = Math.min(...pts.map((p) => p.v)) - 2, max = Math.max(...pts.map((p) => p.v)) + 2, x = (i: number) => (i / (pts.length - 1)) * 300, y = (v: number) => 60 - ((v - min) / Math.max(1, max - min)) * 56;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  return <svg className="rpg-spark" viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="Evolução da aprovação"><path d={`${d} L300 64 L0 64Z`} fill={cor} opacity=".12" /><path d={d} fill="none" stroke={cor} strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>;
}

/** confete (vitórias) */
export function confete(n = 46) {
  if (typeof document === 'undefined' || reduzMovimento()) return;
  const cores = ['#f3d98b', '#34d399', '#60a5fa', '#f87171', '#fff'];
  for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.className = 'rpg-confete'; e.style.left = `${Math.random() * 100}vw`; e.style.background = cores[i % cores.length]; e.style.setProperty('--dx', `${(Math.random() - 0.5) * 240}px`); e.style.setProperty('--rot', `${Math.random() * 720}deg`); e.style.animationDelay = `${Math.random() * 0.5}s`; document.body.appendChild(e); setTimeout(() => e.remove(), 3200); }
}

/** as fontes do papel, embutidas em base64 para a “foto” (o capturador não enxerga a fonte usada dentro do SVG da assinatura) */
const FONTES: [string, string, string][] = [['Mrs Saint Delafield', '/rpg/fontes/mrs-saint-delafield-latin-400-normal.woff2', '400'], ['Herr Von Muellerhoff', '/rpg/fontes/herr-von-muellerhoff-latin-400-normal.woff2', '400'], ['Mr Dafoe', '/rpg/fontes/mr-dafoe-latin-400-normal.woff2', '400'], ['Playfair Display', '/legado/static/fontes/playfair-display/playfair-display-latin-800-normal.woff2', '800'], ['Cormorant RPG', '/legado/static/fontes/cormorant-garamond/cormorant-garamond-latin-wght-normal.woff2', '300 700']];
let fontCss: Promise<string> | null = null;
const b64 = async (url: string) => { const r = await fetch(url); const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const embutir = () => (fontCss ??= Promise.all(FONTES.map(async ([f, u, w]) => { try { return `@font-face{font-family:'${f}';font-weight:${w};src:url(data:font/woff2;base64,${await b64(u)}) format('woff2');}`; } catch { return ''; } })).then((a) => a.join('\n')));
/** foto do documento (PNG) — vai anexada ao Discord. Carrega só quando preciso. */
export async function fotografar(el: HTMLElement): Promise<string | undefined> {
  try { const { toPng } = await import('html-to-image'); await document.fonts?.ready; return await toPng(el, { pixelRatio: 1.6, backgroundColor: '#f6efdd', cacheBust: true, fontEmbedCSS: await embutir(), filter: (n) => !(n instanceof HTMLElement && n.dataset.semFoto !== undefined) }); } catch { return undefined; }
}
export const useRef$ = <T extends HTMLElement>() => useRef<T>(null);
