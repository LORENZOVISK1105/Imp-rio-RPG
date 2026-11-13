'use client';
import { useEffect, useRef, useState } from 'react';
import { ACOES, ACAO } from '@/lib/eco/catalog';
import { brl } from '@/lib/useEco';
import { Aviso, Cartao } from '@/components/ui2/kit';
import { EcoPage, Num, Spark, useOp } from '@/components/eco/kit';

const pct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')}%`;
function Row({ id, price, ref0, sel, onSel }: { id: string; price: number; ref0: number; sel: boolean; onSel: () => void }) {
  const prev = useRef(price), [flash, setFlash] = useState<'up' | 'down' | ''>('');
  useEffect(() => { if (price !== prev.current) { setFlash(price > prev.current ? 'up' : 'down'); prev.current = price; const t = setTimeout(() => setFlash(''), 900); return () => clearTimeout(t); } }, [price]);
  const ch = ((price - ref0) / ref0) * 100;
  return (
    <button type="button" onClick={onSel} aria-pressed={sel} style={{ display: 'grid', gridTemplateColumns: '36px 1fr auto', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: 10, border: `1px solid ${sel ? '#22c55e' : 'rgba(128,128,128,.3)'}`, animation: flash ? `eco-flash-${flash} .9s` : undefined }}>
      <img src={`/legado/static/img/bolsa/${id}.svg`} alt="" width={32} height={32} />
      <span><b>{id}</b><br /><small style={{ opacity: 0.65 }}>{ACAO[id].nome}</small></span>
      <span style={{ textAlign: 'right' }}><b className="mono">{brl(price)}</b><br /><small className="mono" style={{ color: ch >= 0 ? '#22c55e' : '#ef4444' }}>{pct(ch)}</small></span>
    </button>
  );
}
/** BOLSA — os 12 papéis do Legado, preços que mexem a cada tick, gráfico, compra e venda com corretagem e IR. */
export default function Bolsa() {
  const [sel, setSel] = useState('ALVR3'), [qtd, setQtd] = useState('10');
  return (
    <EcoPage titulo="Bolsa de valores" needAccount>
      {(e) => {
        const { p, ctx } = e; if (!p || !ctx) return null; const w = ctx.w, ac = ACAO[sel], px = w.price(sel), q = Math.max(0, Math.floor(Number(qtd) || 0)), pos = p.acoes[sel];
        const tpd = Math.max(1, Math.round(ctx.cfg.monthMs / 30 / ctx.cfg.tickMs)), hist = w.history(sel, 90, Math.max(1, Math.round(tpd / 30)));
        const ibovRef = w.ind_at(Math.max(0, w.month - 1)).ibov, ibov = w.ind.ibov;
        return <Bolsa2 e={e} sel={sel} setSel={setSel} qtd={qtd} setQtd={setQtd} ac={ac} px={px} q={q} pos={pos} hist={hist} tpd={tpd} ibov={ibov} ibovRef={ibovRef} />;
      }}
    </EcoPage>
  );
}
function Bolsa2({ e, sel, setSel, qtd, setQtd, ac, px, q, pos, hist, tpd, ibov, ibovRef }: { e: ReturnType<typeof import('@/lib/useEco').useEco>; sel: string; setSel: (s: string) => void; qtd: string; setQtd: (s: string) => void; ac: (typeof ACOES)[number]; px: number; q: number; pos?: { qtd: number; pm: number }; hist: number[]; tpd: number; ibov: number; ibovRef: number }) {
  const run = useOp(e), p = e.p!, w = e.ctx!.w, pl = pos ? (px - pos.pm) * pos.qtd : 0;
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 310px), 1fr))', alignItems: 'start' }}>
      <Cartao titulo="Mercado" rotulo={`Ibovespa ${ibov.toLocaleString('pt-BR')} (${pct(((ibov - ibovRef) / ibovRef) * 100)})`}><div style={{ display: 'grid', gap: 6 }}>{ACOES.map((a) => <Row key={a.id} id={a.id} price={w.price(a.id)} ref0={w.price(a.id, Math.max(0, w.tick - tpd))} sel={sel === a.id} onSel={() => setSel(a.id)} />)}</div></Cartao>
      <div style={{ display: 'grid', gap: 12 }}>
        <Cartao titulo={`${ac.id} · ${ac.nome}`} rotulo={`${ac.setor} · dividendos ~${ac.dy}% ao ano · beta ${ac.beta}`}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}><Num v={px} className="mono" style={{ fontSize: 34, fontWeight: 800 }} /><small className="mono" style={{ opacity: 0.6 }}>atualiza a cada {Math.round(e.ctx!.cfg.tickMs / 1000)} s</small></div>
          <div style={{ margin: '6px 0' }}><Spark data={hist} w={420} h={110} /></div>
          <div className="formulario" style={{ display: 'grid', gap: 8 }}>
            <label className="campo"><span className="campo__rotulo">Quantidade</span><input className="campo__entrada mono" inputMode="numeric" value={qtd} onChange={(ev) => setQtd(ev.target.value.replace(/\D/g, ''))} /></label>
            <p className="mono" style={{ opacity: 0.8 }}>Total: <b>{brl(px * q)}</b> {pos ? `· você tem ${pos.qtd} (PM ${brl(pos.pm)})` : ''}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="botao botao--primario" disabled={e.busy || q < 1} onClick={() => void run({ t: 'acaoComprar', ticker: sel, qtd: q }, { text: 'Comprado', sub: `${q} ${sel} a ${brl(px)}` })}>Comprar</button>
              <button className="botao botao--perigo" disabled={e.busy || q < 1 || !pos} onClick={() => void run({ t: 'acaoVender', ticker: sel, qtd: q }, { text: 'Vendido', kind: 'coins', sub: `${q} ${sel} a ${brl(px)}` })}>Vender</button>
            </div>
            <small style={{ opacity: 0.65 }}>Corretagem 0,05% · IR de 15% sobre o lucro na venda · dividendos pagos todo mês.</small>
          </div>
        </Cartao>
        <Cartao titulo="Minha carteira de ações" rotulo={pos ? `${sel}: ${pl >= 0 ? 'lucro' : 'prejuízo'} ${brl(Math.abs(pl))}` : undefined}>
          {Object.keys(p.acoes).length === 0 ? <Aviso>Você ainda não tem ações.</Aviso> : <table className="tabela"><thead><tr><th>Papel</th><th>Qtd</th><th>PM</th><th>Hoje</th><th>Resultado</th></tr></thead><tbody>{Object.entries(p.acoes).map(([t, x]) => { const now = w.price(t), r = ((now - x.pm) / x.pm) * 100; return <tr key={t} onClick={() => setSel(t)} style={{ cursor: 'pointer' }}><td><b>{t}</b></td><td className="mono">{x.qtd}</td><td className="mono">{brl(x.pm)}</td><td className="mono">{brl(now)}</td><td className="mono" style={{ color: r >= 0 ? '#22c55e' : '#ef4444' }}>{pct(r)}</td></tr>; })}</tbody></table>}
        </Cartao>
      </div>
    </div>
  );
}
