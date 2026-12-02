'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { copyNodeAsImage, downloadNode } from '@/lib/copyImage';
import { INSTITUTE, type Poll } from '@/lib/polls';
import { BlockCard, POLL_W, SegCard, TrendCard } from './PollCard';

/** Mostra o cartão (960 px de largura fixa, para o PNG sair idêntico) reduzido para caber na tela. */
function Scaled({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), [s, setS] = useState(1), [h, setH] = useState(600);
  useLayoutEffect(() => {
    const fit = () => { if (!outer.current || !inner.current) return; setS(Math.min(1, outer.current.clientWidth / POLL_W)); setH(inner.current.offsetHeight); };
    fit(); const ro = new ResizeObserver(fit); if (outer.current) ro.observe(outer.current); if (inner.current) ro.observe(inner.current); return () => ro.disconnect();
  }, []);
  return (
    <div className="w-full min-w-0 max-w-full">
      <div ref={outer} className="w-full max-w-full overflow-hidden rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,.5)]" style={{ height: h * s }}><div ref={inner} style={{ width: POLL_W, transform: `scale(${s})`, transformOrigin: 'top left' }}>{children}</div></div>
      {s < 0.7 && <p className="mt-1 text-center text-[11px] text-slate-400">Toque em “Copiar imagem” para ver em tamanho real no Discord.</p>}
    </div>
  );
}

/** Uma pesquisa completa: abas por bloco (como o Datafolha divulga), copiar/baixar a imagem de cada infográfico e, para o admin, publicar. */
export function PollViewer({ poll, trend, actions }: { poll: Poll; trend: Poll[]; actions?: ReactNode }) {
  const tabs = useMemo(() => [...poll.blocks.filter((b) => b.key !== 'espontanea').map((b) => ({ key: b.key, label: b.key === 'estimulada' ? 'Intenção de voto' : b.key === 'espontanea' ? 'Espontânea' : b.key === 'governo' ? 'Governo' : b.key === 'rejeicao' ? 'Rejeição' : `2º turno ${b.key.replace('segundo', '')[0] ? Number(b.key.replace('segundo', '')) + 1 : ''}` })), { key: 'segmentos', label: 'Por segmento' }, ...(trend.length > 1 ? [{ key: 'tendencia', label: 'Evolução' }] : [])], [poll, trend.length]);
  const [view, setView] = useState('estimulada'), [msg, setMsg] = useState(''), node = useRef<HTMLDivElement>(null);
  useEffect(() => { setView('estimulada'); }, [poll.id]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3500); return () => clearTimeout(t); }, [msg]);
  const file = `pesquisa-${INSTITUTE[poll.instituteId].name.toLowerCase().replace(/\W+/g, '-')}-${poll.scope.toLowerCase()}-${view}.png`;
  const copy = async () => { if (!node.current) return; setMsg('Gerando imagem…'); try { setMsg((await copyNodeAsImage(node.current, file)) === 'copiada' ? 'Imagem copiada! Cole no Discord com Ctrl+V.' : 'Seu navegador não permitiu copiar: a imagem foi baixada.'); } catch { setMsg('Não foi possível gerar a imagem.'); } };
  const block = poll.blocks.find((b) => b.key === view);
  return (
    <div className="space-y-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto rounded-full bg-black/25 p-1 text-sm [scrollbar-width:none] sm:mx-0">{tabs.map((t) => <button key={t.key} onClick={() => setView(t.key)} className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 font-medium transition sm:px-4 ${view === t.key ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-white/10'}`}>{t.label}</button>)}</div>
        <div className="flex flex-wrap items-center gap-2">
          {msg && <span role="status" className="text-xs text-sky-300">{msg}</span>}
          <button onClick={copy} className="btn-primary !py-2 text-sm">Copiar imagem</button>
          <button onClick={() => node.current && downloadNode(node.current, file)} className="btn-ghost !py-2 text-sm">Baixar PNG</button>
          {actions}
        </div>
      </div>
      <Scaled>
        {block ? <BlockCard ref={node} poll={poll} block={block} /> : view === 'segmentos' ? <SegCard ref={node} poll={poll} /> : <TrendCard ref={node} polls={trend} />}
      </Scaled>
    </div>
  );
}
