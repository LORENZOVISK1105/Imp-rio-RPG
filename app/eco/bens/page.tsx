'use client';
import { useState } from 'react';
import { CARROS, CIDADE, CIDADES, IMOVEIS, LUXO, MODELO, type Modelo } from '@/lib/eco/catalog';
import { pmt, taxaEmprestimo, valorBem } from '@/lib/eco/engine';
import { brl, brlK, useEco } from '@/lib/useEco';
import { Aviso, Cartao, Vazio } from '@/components/ui2/kit';
import { EcoPage, Num, useOp } from '@/components/eco/kit';

type E = ReturnType<typeof useEco>;
type Tab = 'moradia' | 'garagem' | 'lojas';
const img = (m: string) => `/legado/static/img/bens/${MODELO[m]?.img ?? m}.svg`;
/** BENS — moradia (comprar, financiar, morar, alugar), garagem e lojas. Preços acompanham o índice imobiliário (inflação + PIB). */
export default function Bens() {
  const [tab, setTab] = useState<Tab>('moradia');
  return (
    <EcoPage titulo="Bens e moradia" needAccount>
      {(e) => (
        <>
          <div className="abas" role="tablist" style={{ marginBottom: 12 }}>{([['moradia', 'Moradia'], ['garagem', 'Garagem'], ['lojas', 'Lojas']] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className="abas__aba" onClick={() => setTab(id)}>{l}</button>)}</div>
          <Meus e={e} tab={tab} />
          <Loja e={e} lista={tab === 'moradia' ? IMOVEIS : tab === 'garagem' ? CARROS : LUXO} />
        </>
      )}
    </EcoPage>
  );
}
function Meus({ e, tab }: { e: E; tab: Tab }) {
  const op = useOp(e), p = e.p!, ctx = e.ctx!, tipo = tab === 'moradia' ? 'casa' : tab === 'garagem' ? 'carro' : 'luxo', meus = p.bens.filter((b) => b.tipo === tipo);
  return (
    <Cartao titulo={tab === 'moradia' ? 'Meus imóveis' : tab === 'garagem' ? 'Minha garagem' : 'Meus objetos'} rotulo={tab === 'moradia' ? `Mora: ${p.moradia.tipo === 'propria' ? 'casa própria' : p.moradia.tipo === 'aluguel' ? `alugado (${brl(p.moradia.aluguel ?? 0, 0)}/mês)` : 'república (barato, sem conforto)'}` : undefined}>
      {meus.length === 0 ? <Vazio icone="i-casa">Nada por aqui ainda.</Vazio> : (
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%, 250px), 1fr))' }}>
          {meus.map((b) => { const v = valorBem(b, ctx), g = ((v - b.compra) / b.compra) * 100, fin = p.loans.find((l) => l.bem === b.id), mora = p.moradia.bem === b.id; return (
            <div key={b.id} className="eco-row" style={{ border: '1px solid rgba(128,128,128,.3)', borderRadius: 12, padding: 10, display: 'grid', gap: 4 }}>
              <img src={img(b.cat)} alt="" height={90} style={{ objectFit: 'contain', width: '100%' }} /><b>{b.nome}</b>
              <small className="mono">Valor hoje <b>{brl(v, 0)}</b> <span style={{ color: g >= 0 ? '#22c55e' : '#ef4444' }}>({g >= 0 ? '+' : ''}{g.toFixed(1).replace('.', ',')}%)</span></small>
              {fin && <small className="mono" style={{ color: '#f59e0b' }}>Financiado · saldo {brl(fin.saldo, 0)}</small>}{b.alugada && <small style={{ color: '#22c55e' }}>🔑 Alugado: renda mensal</small>}{mora && <small style={{ color: '#22c55e' }}>🏠 Você mora aqui</small>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {b.tipo === 'casa' && !mora && !b.alugada && <button className="botao botao--pequeno" disabled={e.busy} onClick={() => void op({ t: 'morar', tipo: 'propria', bem: b.id }, { text: 'Mudança feita', kind: 'keys' })}>Morar aqui</button>}
                {b.tipo === 'casa' && !mora && <button className="botao botao--pequeno" disabled={e.busy} onClick={() => void op({ t: 'alugar', id: b.id, sim: !b.alugada }, { text: b.alugada ? 'Imóvel liberado' : 'Imóvel alugado' })}>{b.alugada ? 'Parar de alugar' : 'Alugar'}</button>}
                <button className="botao botao--pequeno botao--perigo" disabled={e.busy} onClick={() => void op({ t: 'bemVender', id: b.id }, { text: 'Vendido', kind: 'coins', sub: brl(v * 0.96, 0) })}>Vender</button>
              </div></div>); })}
        </div>)}
      {tab === 'moradia' && <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="botao botao--pequeno" onClick={() => void op({ t: 'morar', tipo: 'aluguel', cat: 'apartamento_compacto' }, { text: 'Aluguel fechado' })}>Alugar um apê compacto</button><button className="botao botao--pequeno" onClick={() => void op({ t: 'morar', tipo: 'republica' }, { text: 'Mudou para a república' })}>Voltar para a república</button></div>}
    </Cartao>
  );
}
function Loja({ e, lista }: { e: E; lista: Modelo[] }) {
  const [cid, setCid] = useState('poa'), [buy, setBuy] = useState<Modelo | null>(null), p = e.p!, ctx = e.ctx!;
  return (
    <>
      <div style={{ margin: '14px 0 8px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><b>À venda</b>{lista[0].local && <select className="campo__selecao" aria-label="Cidade" value={cid} onChange={(ev) => setCid(ev.target.value)} style={{ maxWidth: 220 }}>{CIDADES.map((c) => <option key={c.id} value={c.id}>{c.nome}/{c.uf} (×{c.mult})</option>)}</select>}<small className="mono" style={{ opacity: 0.7 }}>Índice imobiliário {ctx.w.imob_at(ctx.w.month).toFixed(3).replace('.', ',')}</small></div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%, 230px), 1fr))' }}>
        {lista.map((m) => { const preco = m.preco * (m.local ? CIDADE[cid].mult * ctx.w.imob_at(ctx.w.month) : 1); return (
          <button key={m.id} type="button" className="cartao-jogo eco-card3d" onClick={() => setBuy(m)} style={{ textAlign: 'left', padding: 10, display: 'grid', gap: 4, cursor: 'pointer' }}><img src={img(m.id)} alt="" height={100} style={{ objectFit: 'contain', width: '100%' }} /><b>{m.nome}{m.local ? ` · ${CIDADE[cid].nome}` : ''}</b><small style={{ opacity: 0.7 }}>{m.nota}</small><b className="mono" style={{ fontSize: 18 }}>{brlK(preco)}</b></button>); })}
      </div>
      {buy && <BuyModal e={e} m={buy} cid={cid} onClose={() => setBuy(null)} />}
      {p.score < 400 && <Aviso tipo="alerta">Seu score está baixo: o financiamento e o cartão ficam mais difíceis.</Aviso>}
    </>
  );
}
function BuyModal({ e, m, cid, onClose }: { e: E; m: Modelo; cid: string; onClose: () => void }) {
  const op = useOp(e), p = e.p!, ctx = e.ctx!, preco = m.preco * (m.local ? CIDADE[cid].mult * ctx.w.imob_at(ctx.w.month) : 1), ent = preco * 0.2, n = m.tipo === 'casa' ? 120 : 48, tx = taxaEmprestimo(p, ctx, 'financiamento'), parc = pmt(preco - ent, tx, n);
  const go = async (forma: 'vista' | 'financiado' | 'cartao') => { const r = await op({ t: 'bemComprar', cat: m.id, cidade: m.local ? cid : undefined, forma }, { text: m.tipo === 'casa' ? 'Casa nova!' : 'Comprado!', kind: m.tipo === 'casa' ? 'keys' : 'stamp', sub: m.nome }); if (r.ok) onClose(); };
  return (
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(2,6,15,.8)', display: 'grid', placeItems: 'center', padding: 14 }}>
      <div onClick={(ev) => ev.stopPropagation()} style={{ width: 'min(460px,100%)', background: '#14171c', color: '#fff', borderRadius: 16, padding: 18, border: '1px solid #2c3035', animation: 'eco-pop .3s both' }}>
        <img src={img(m.id)} alt="" height={120} style={{ objectFit: 'contain', width: '100%' }} /><h3 style={{ fontSize: 22, fontWeight: 800 }}>{m.nome}{m.local ? ` em ${CIDADE[cid].nome}` : ''}</h3>
        <p className="mono" style={{ fontSize: 26, fontWeight: 800 }}>{brl(preco, 0)}</p>
        <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
          <button className="botao botao--primario" disabled={e.busy || p.conta < preco} onClick={() => void go('vista')}>À vista ({brl(preco, 0)}){p.conta < preco ? ` — faltam ${brl(preco - p.conta, 0)}` : ''}</button>
          {m.tipo !== 'luxo' && <button className="botao" disabled={e.busy || p.conta < ent} onClick={() => void go('financiado')}>Financiar: entrada {brl(ent, 0)} + {n}x de {brl(parc, 0)}</button>}
          <button className="botao" disabled={e.busy || !p.cartao} onClick={() => void go('cartao')}>No cartão{!p.cartao ? ' (você não tem cartão)' : ''}</button>
          <button className="botao botao--fantasma" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
