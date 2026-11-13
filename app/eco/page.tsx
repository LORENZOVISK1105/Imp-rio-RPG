'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BANCO, BANCOS } from '@/lib/eco/catalog';
import { dividasTotal } from '@/lib/eco/engine';
import { brl, brlK, useEco, useLedger, useNews } from '@/lib/useEco';
import { useAuth } from '@/lib/auth';
import { Aviso, Cartao, Vazio } from '@/components/ui2/kit';
import { EcoPage, Num, parseNum, useOp, Valor } from '@/components/eco/kit';
import { fmtDur } from '@/lib/format';

const ICON: Record<string, string> = { pix_in: '💸', pix_out: '📤', saque: '🏧', deposito: '🏦', salario: '🏛️', trabalho: '🛠️', juros: '📈', emprestimo: '🤝', parcela: '🧾', fatura: '💳', compra: '🛍️', venda: '💰', aluguel: '🔑', custo_vida: '🛒', imposto: '📑', dividendos: '💹', investimento: '📊', resgate: '↩️', empresa: '🏢', campanha: '🗳️', doacao: '🗳️', fundo: '🏛️', multa: '⚖️', sujo: '🕶️', lavagem: '🧺', bolsa: '📉', tarifa: '🪙', divida: '⚠️', admin: '🛡️' };

/** CARTEIRA — patrimônio, contas, cartão de banco no estilo do Legado, extrato e o que está acontecendo no país. */
export default function Carteira() {
  const { user } = useAuth(), ledger = useLedger(user?.uid, 60), news = useNews(12);
  return (
    <EcoPage titulo="Carteira">
      {(e) => {
        const { p, ctx } = e;
        if (!p || !ctx) return <Onboarding e={e} />;
        const bank = BANCO[p.banco], dev = dividasTotal(p), acoes = Object.entries(p.acoes).reduce((a, [t, x]) => a + x.qtd * ctx.w.price(t), 0), inv = p.poup + p.cdb.reduce((a, c) => a + c.valor, 0) + acoes, emp = p.empresa ? p.empresa.capital + p.empresa.caixa : 0, preso = p.presoAte > ctx.now;
        const bens = Math.max(0, e.patrimonio - (p.conta + p.esp + inv + p.camp + emp - dev));
        const comp: [string, number, string][] = [['Conta', p.conta, '#22c55e'], ['Dinheiro vivo', p.esp, '#84cc16'], ['Investimentos', inv, '#3b82f6'], ['Bens', bens, '#a855f7'], ['Empresa', emp, '#f59e0b'], ['Campanha', p.camp, '#ef4444']];
        const tot = comp.reduce((a, c) => a + Math.max(0, c[1]), 0) || 1, prox = ctx.cfg.startAt + (ctx.w.month + 1) * ctx.cfg.monthMs - ctx.now;
        return (
          <>
            {preso && <Aviso tipo="erro">🚨 Você está <b>preso</b> por mais {fmtDur(p.presoAte - ctx.now)}. Só dá para usar o banco.</Aviso>}
            <section style={{ borderRadius: 18, padding: 20, background: 'linear-gradient(135deg,#0f2a1f,#0b0e13 70%)', border: '1px solid #1f3d2e', color: '#fff', display: 'grid', gap: 14, marginBottom: 14, animation: 'eco-rise .5s both' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
                <div><p className="rotulo" style={{ opacity: 0.7 }}>PATRIMÔNIO LÍQUIDO</p><Num v={e.patrimonio} className="mono" style={{ fontSize: 'clamp(30px,6vw,52px)', fontWeight: 800, color: e.patrimonio >= 0 ? '#4ade80' : '#f87171' }} /></div>
                <div style={{ textAlign: 'right' }}><p className="rotulo" style={{ opacity: 0.7 }}>PRÓXIMO MÊS DO JOGO EM</p><b className="mono" style={{ fontSize: 22 }}>{fmtDur(prox)}</b><br /><small style={{ opacity: 0.7 }}>score {p.score} · nível {Math.floor(Math.sqrt(p.xp))}</small></div>
              </div>
              <div style={{ display: 'flex', height: 12, borderRadius: 8, overflow: 'hidden', background: 'rgba(255,255,255,.1)' }} role="img" aria-label="Composição do patrimônio">{comp.map(([l, v, c]) => <span key={l} title={`${l}: ${brl(v)}`} style={{ width: `${(Math.max(0, v) / tot) * 100}%`, background: c, transition: 'width 1s' }} />)}</div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>{comp.map(([l, v, c]) => <span key={l}><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: c, marginRight: 5 }} />{l} <b className="mono">{brlK(v)}</b></span>)}{dev > 0 && <span style={{ color: '#f87171' }}>Dívidas <b className="mono">−{brlK(dev)}</b></span>}</div>
            </section>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 300px), 1fr))', alignItems: 'start' }}>
              <div style={{ display: 'grid', gap: 12 }}>
                {bank ? <Link href="/eco/banco" className={`cartao-banco cartao-banco--${bank.classe} eco-card3d`} aria-label={`Conta no ${bank.nome}`}>
                  <div className="cartao-banco__topo"><span className="cartao-banco__tipo">{bank.nome} · Conta corrente</span>{p.cartao && <span className="cartao-banco__principal">Cartão</span>}</div>
                  <div className="cartao-banco__meio"><small>Saldo disponível</small><b><Num v={p.conta} /></b><em>Poupança {brl(p.poup, 0)} · Campanha {brl(p.camp, 0)}</em></div>
                  <div className="cartao-banco__pe"><span>{p.name}</span><span className="cartao-banco__abrir">Abrir o banco</span></div>
                </Link> : <Aviso tipo="alerta">Você ainda não abriu conta. <Link href="/eco/banco"><b>Abrir agora</b></Link></Aviso>}
                <Cartao titulo="Dinheiro vivo" rotulo="Espécie"><p><Num v={p.esp} className="mono" style={{ fontSize: 28, fontWeight: 800 }} /></p><p style={{ opacity: 0.7, fontSize: 12 }}>{p.banco ? 'Saque e depósito no Banco.' : 'Abra uma conta para depositar.'}</p></Cartao>
                {p.sujo > 0 && <Cartao titulo="Dinheiro sujo" rotulo="Submundo"><p style={{ color: '#f59e0b' }}><Num v={p.sujo} className="mono" style={{ fontSize: 22, fontWeight: 800 }} /> · {p.segredos.length} esquema(s) ativo(s). <Link href="/eco/submundo"><b>Ver</b></Link></p></Cartao>}
              </div>
              <Cartao titulo="Extrato" rotulo="Últimos lançamentos">
                {ledger.length === 0 ? <Vazio icone="i-carteira">Sem movimentações ainda.</Vazio> : <ul style={{ display: 'grid', gap: 0, maxHeight: 420, overflowY: 'auto' }}>{ledger.map((l, i) => <li key={l.k} className="eco-row" style={{ display: 'grid', gridTemplateColumns: '30px 1fr auto', gap: 8, alignItems: 'center', padding: '7px 0', borderBottom: '1px solid rgba(128,128,128,.2)', animationDelay: `${Math.min(i, 10) * 30}ms` }}><span style={{ fontSize: 20 }}>{ICON[l.kind] ?? '•'}</span><span><b style={{ fontSize: 13 }}>{l.memo}</b><br /><small className="mono" style={{ opacity: 0.6 }}>{new Date(l.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}{l.where !== 'conta' ? ` · ${l.where}` : ''}</small></span><b className="mono" style={{ color: l.amount >= 0 ? '#22c55e' : '#ef4444' }}>{l.amount >= 0 ? '+' : ''}{brl(l.amount)}</b></li>)}</ul>}
              </Cartao>
              <Cartao titulo="O que está acontecendo" rotulo="Notícias do país">
                {news.length === 0 ? <Vazio icone="i-jornal">Nada de relevante.</Vazio> : <ul style={{ display: 'grid', gap: 8 }}>{news.map((n) => <li key={n.k} style={{ borderLeft: `3px solid ${n.kind === 'vazou' || n.kind === 'preso' ? '#ef4444' : '#22c55e'}`, paddingLeft: 10 }}>{n.text}<br /><small className="mono" style={{ opacity: 0.5 }}>{new Date(n.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></li>)}</ul>}
              </Cartao>
            </div>
          </>
        );
      }}
    </EcoPage>
  );
}

/** primeiro acesso: o jogador recebe dinheiro vivo e escolhe o banco onde abre a conta */
function Onboarding({ e }: { e: ReturnType<typeof useEco> }) {
  const op = useOp(e), [bank, setBank] = useState('bb'), [dep, setDep] = useState('');
  useEffect(() => { setDep(String(e.cfg?.startCash ?? 0)); }, [e.cfg]);
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Cartao titulo="Bem-vindo à economia do RP" rotulo="Primeiro passo"><p>Você começa com <b className="mono">{brl(e.cfg?.startCash ?? 0, 0)}</b> em dinheiro vivo. Escolha o banco para abrir a sua conta, guardar o dinheiro, ter cartão, pedir empréstimo e investir.</p></Cartao>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%, 250px), 1fr))' }}>
        {BANCOS.map((b) => <button key={b.id} type="button" onClick={() => setBank(b.id)} aria-pressed={bank === b.id} className={`cartao-banco cartao-banco--${b.classe} eco-card3d`} style={{ textAlign: 'left', outline: bank === b.id ? '3px solid #facc15' : 'none', outlineOffset: 3, cursor: 'pointer' }}>
          <div className="cartao-banco__topo"><span className="cartao-banco__tipo">{b.nome}</span>{bank === b.id && <span className="cartao-banco__principal">Escolhido</span>}</div>
          <div className="cartao-banco__meio"><small>{b.nota}</small><b>{b.minPat ? `Patrimônio ${brlK(b.minPat)}+` : 'Conta aberta'}</b><em>Spread {b.spread.toFixed(2)}× · Saque {b.saque ? brl(b.saque, 0) : 'grátis'}</em></div>
          <div className="cartao-banco__pe"><span>Conta corrente</span></div></button>)}
      </div>
      <Valor v={dep} set={setDep} label="Depositar na conta agora (R$)" max={e.cfg?.startCash} passos={[1000, 5000]} />
      <div><button type="button" className="botao botao--primario" disabled={e.busy} onClick={async () => { const r = await op({ t: 'abrirConta', banco: bank }, { text: 'Conta aberta', sub: BANCO[bank].nome }); if (r.ok && parseNum(dep) > 0) await e.go({ t: 'depositar', valor: Math.min(parseNum(dep), e.cfg?.startCash ?? 0) }); }}>Abrir minha conta</button></div>
    </div>
  );
}
