'use client';
import { useMemo, useState } from 'react';
import { BANCO, BANCOS } from '@/lib/eco/catalog';
import { limiteCartao, limiteEmprestimo, patrimonio, pmt, SAQUE_DIA, taxaEmprestimo } from '@/lib/eco/engine';
import { useDirectory } from '@/lib/data';
import { useAuth } from '@/lib/auth';
import { brl, useEco } from '@/lib/useEco';
import { Aviso, Campo, Cartao, Vazio } from '@/components/ui2/kit';
import { EcoPage, Num, parseNum, useOp, Valor } from '@/components/eco/kit';
import { useFx } from '@/lib/eco/fx';
import { useToasts } from '@/lib/eco/store';
import { diasDoMes } from '@/lib/tempo';

type Tab = 'pix' | 'caixa' | 'credito' | 'cartao' | 'investir';
/** BANCO — Pix, caixa eletrônico, empréstimo, cartão e investimentos de renda fixa. */
export default function Banco() {
  const [tab, setTab] = useState<Tab>('pix');
  return (
    <EcoPage titulo="Banco">
      {(e) => !e.p || !e.ctx ? <Aviso tipo="alerta">Abra a sua conta na aba Carteira.</Aviso> : !e.p.banco ? <SemConta e={e} /> : (
        <>
          <div className="abas" role="tablist" style={{ marginBottom: 12 }}>{([['pix', 'Pix'], ['caixa', 'Caixa eletrônico'], ['credito', 'Empréstimos'], ['cartao', 'Cartão'], ['investir', 'Investir']] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className="abas__aba" onClick={() => setTab(id)}>{l}</button>)}</div>
          {tab === 'pix' && <Pix e={e} />}{tab === 'caixa' && <Caixa e={e} />}{tab === 'credito' && <Credito e={e} />}{tab === 'cartao' && <CartaoTab e={e} />}{tab === 'investir' && <Investir e={e} />}
        </>
      )}
    </EcoPage>
  );
}
type E = ReturnType<typeof useEco>;
function SemConta({ e }: { e: E }) {
  const op = useOp(e), [b, setB] = useState('bb');
  return <Cartao titulo="Abra uma conta" rotulo="Sem conta bancária"><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>{BANCOS.map((x) => <button key={x.id} type="button" className={`botao${b === x.id ? ' botao--primario' : ''}`} onClick={() => setB(x.id)}>{x.nome}</button>)}</div><button className="botao botao--primario" onClick={() => void op({ t: 'abrirConta', banco: b }, { text: 'Conta aberta', sub: BANCO[b].nome })}>Abrir conta</button></Cartao>;
}

function Pix({ e }: { e: E }) {
  const { user } = useAuth(), dir = useDirectory(true), [q, setQ] = useState(''), [to, setTo] = useState(''), [v, setV] = useState(''), [memo, setMemo] = useState(''), [camp, setCamp] = useState(false), show = useFx((s) => s.show), push = useToasts((s) => s.push), p = e.p!;
  const list = dir.filter((d) => d.uid !== user?.uid && (!q || `${d.name} ${d.handle}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 8), dest = dir.find((d) => d.uid === to), val = parseNum(v);
  const enviar = async () => { if (!dest) return; const r = await e.pix(dest.uid, val, memo, dest.name, camp); if (!r.ok) push({ icon: '⛔', text: r.error ?? 'Falhou', tone: 'bad' }); else { show('stamp', 'Pix enviado', { sub: `${brl(val)} para ${dest.name}` }); setV(''); setMemo(''); } };
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <Cartao titulo="Para quem?" rotulo="Destinatário">
        <input className="campo__entrada" placeholder="Buscar jogador…" value={q} onChange={(ev) => setQ(ev.target.value)} aria-label="Buscar jogador" />
        {list.length === 0 ? <Vazio>Ninguém encontrado.</Vazio> : <ul style={{ display: 'grid', gap: 6, marginTop: 8 }}>{list.map((d) => <li key={d.uid}><button type="button" onClick={() => setTo(d.uid)} aria-pressed={to === d.uid} style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', padding: 8, borderRadius: 10, border: `1px solid ${to === d.uid ? '#22c55e' : 'rgba(128,128,128,.3)'}`, background: to === d.uid ? 'rgba(34,197,94,.12)' : 'transparent' }}><span style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#22c55e,#0ea5e9)', display: 'grid', placeItems: 'center', fontWeight: 800, color: '#fff' }}>{d.name[0]}</span><span><b>{d.name}</b><br /><small className="mono" style={{ opacity: 0.6 }}>{d.handle} · {d.uf}</small></span></button></li>)}</ul>}
      </Cartao>
      <Cartao titulo="Enviar Pix" rotulo={`Saldo ${brl(p.conta)}`}>
        <div className="formulario" style={{ display: 'grid', gap: 10 }}>
          <Valor v={v} set={setV} max={p.conta} />
          <Campo rotulo="Mensagem (opcional)"><input className="campo__entrada" maxLength={60} value={memo} onChange={(ev) => setMemo(ev.target.value)} /></Campo>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={camp} onChange={(ev) => setCamp(ev.target.checked)} /> É doação de campanha (cai na conta de campanha do candidato)</label>
          <button type="button" className="botao botao--primario" disabled={!dest || val <= 0 || val > p.conta || e.busy} onClick={() => void enviar()}>{dest ? `Enviar ${val > 0 ? brl(val) : ''} para ${dest.name}` : 'Escolha o destinatário'}</button>
        </div>
      </Cartao>
    </div>
  );
}

function Caixa({ e }: { e: E }) {
  const op = useOp(e), [cv, setCv] = useState(''), [v, setV] = useState(''), p = e.p!, ctx = e.ctx!, dia = Math.floor((ctx.now - ctx.cfg.startAt) / (ctx.cfg.monthMs / diasDoMes(ctx.cfg.monthMs))), usado = p.saque.dia === dia ? p.saque.total : 0, val = parseNum(v), b = BANCO[p.banco];
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
      <Cartao titulo="Caixa eletrônico" rotulo={b.nome}>
        <div style={{ background: '#0b1b2b', color: '#7dd3fc', borderRadius: 12, padding: 16, border: '3px solid #334155', fontFamily: 'var(--font-mono, monospace)' }}>
          <small>SALDO EM CONTA</small><div style={{ fontSize: 26, fontWeight: 800 }}><Num v={p.conta} /></div><small>NA MÃO</small><div style={{ fontSize: 20 }}><Num v={p.esp} /></div>
          <div style={{ height: 8, background: 'rgba(125,211,252,.2)', borderRadius: 4, marginTop: 10, overflow: 'hidden' }}><div style={{ width: `${(usado / SAQUE_DIA) * 100}%`, height: '100%', background: '#38bdf8', transition: 'width .6s' }} /></div><small>Limite de saque do dia: {brl(usado, 0)} de {brl(SAQUE_DIA, 0)}</small>
        </div>
      </Cartao>
      <Cartao titulo="Conta de campanha" rotulo={`Saldo ${brl(p.camp)}`}><div className="formulario" style={{ display: 'grid', gap: 8 }}><Valor v={cv} set={setCv} max={p.conta} passos={[10000, 100000]} /><button className="botao" disabled={e.busy || parseNum(cv) <= 0} onClick={() => void op({ t: 'campTransf', valor: parseNum(cv) }, { text: 'Transferido', sub: 'para a conta de campanha' })}>Transferir para a campanha</button><small style={{ opacity: 0.7 }}>O dinheiro da campanha paga comícios, TV e entrevistas. Doações por Pix também caem aqui.</small></div></Cartao>
      <Cartao titulo="Sacar ou depositar" rotulo="Dinheiro vivo">
        <div className="formulario" style={{ display: 'grid', gap: 10 }}>
          <Valor v={v} set={setV} max={Math.max(p.conta, p.esp)} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="botao botao--primario" disabled={e.busy || val <= 0} onClick={() => void op({ t: 'sacar', valor: val }, { text: 'Saque realizado', kind: 'coins', sub: `${brl(val)} na mão` })}>🏧 Sacar</button>
            <button className="botao" disabled={e.busy || val <= 0} onClick={() => void op({ t: 'depositar', valor: val }, { text: 'Depósito feito', sub: brl(val) })}>🏦 Depositar</button>
          </div>
          {b.saque > 0 && <small style={{ opacity: 0.7 }}>Tarifa de saque no {b.nome}: {brl(b.saque, 0)}.</small>}
        </div>
      </Cartao>
      <MinhaConta e={e} />
    </div>
  );
}

/** Portabilidade de banco e renegociação de dívidas (o “feirão” com desconto). */
function MinhaConta({ e }: { e: E }) {
  const op = useOp(e), p = e.p!, ctx = e.ctx!, [novo, setNovo] = useState(''), [rv, setRv] = useState(''), atual = BANCO[p.banco], pat = patrimonio(p, ctx);
  const devido = Math.round(p.atraso * 0.65 * 100) / 100, carencia = (p.trocaBancoMes ?? -99) > ctx.w.month - 2, val = parseNum(rv);
  return (
    <Cartao titulo="Minha conta" rotulo={`Cliente ${atual?.nome ?? ''}`}>
      <div className="formulario" style={{ display: 'grid', gap: 10 }}>
        <Campo rotulo="Portabilidade: mudar de banco" ajuda="Leva o seu saldo. Exige nome limpo e o patrimônio que o banco pede; só uma vez a cada 2 meses. O limite do cartão cai 20% na mudança.">
          <select className="campo__selecao" value={novo} onChange={(ev) => setNovo(ev.target.value)}>
            <option value="">Escolha o banco…</option>
            {BANCOS.filter((x) => x.id !== p.banco).map((x) => <option key={x.id} value={x.id} disabled={x.minPat > pat}>{x.nome}{x.minPat > pat ? ` (exige ${brl(x.minPat, 0)})` : ''} · spread {x.spread.toFixed(2).replace('.', ',')}×</option>)}
          </select>
        </Campo>
        <button className="botao" disabled={e.busy || !novo || carencia || p.atraso > 0} onClick={() => void op({ t: 'trocarBanco', banco: novo }, { text: 'Portabilidade feita', sub: BANCO[novo]?.nome })}>🔁 Trocar de banco</button>
        {carencia && <small style={{ opacity: 0.7 }}>Você trocou de banco há pouco: aguarde a carência de 2 meses.</small>}
        {p.atraso > 0 ? (
          <>
            <Aviso tipo="alerta">Você tem {brl(p.atraso)} em atraso. No feirão de renegociação você quita com 35% de desconto: pagando {brl(devido)} a dívida zera e o score sobe.</Aviso>
            <Valor v={rv} set={setRv} max={Math.min(p.conta, devido)} />
            <button className="botao botao--primario" disabled={e.busy || val <= 0} onClick={() => void op({ t: 'renegociar', valor: val }, { text: 'Dívida renegociada', sub: brl(val) })}>🤝 Renegociar dívida</button>
          </>
        ) : <small style={{ opacity: 0.7 }}>Nome limpo: nenhuma conta em atraso.</small>}
      </div>
    </Cartao>
  );
}

function Credito({ e }: { e: E }) {
  const op = useOp(e), p = e.p!, ctx = e.ctx!, lim = limiteEmprestimo(p, ctx), [v, setV] = useState('10000'), [n, setN] = useState(12), val = parseNum(v), tx = taxaEmprestimo(p, ctx, 'pessoal'), parc = val > 0 ? pmt(val, tx, n) : 0;
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <Cartao titulo="Pedir empréstimo" rotulo={`Limite disponível ${brl(lim, 0)}`}>
        <div className="formulario" style={{ display: 'grid', gap: 10 }}>
          <Valor v={v} set={setV} max={lim} passos={[10000, 50000, 100000]} />
          <Campo rotulo={`Prazo: ${n} meses`}><input type="range" min={0} max={3} step={1} value={[6, 12, 24, 36].indexOf(n)} onChange={(ev) => setN([6, 12, 24, 36][Number(ev.target.value)])} /></Campo>
          <div style={{ background: 'rgba(128,128,128,.12)', borderRadius: 10, padding: 12, display: 'grid', gap: 3 }}><span>Juros: <b className="mono">{(tx * 100).toFixed(2).replace('.', ',')}% ao mês</b></span><span>Parcela: <b className="mono">{brl(parc)}</b></span><span>Total a pagar: <b className="mono">{brl(parc * n)}</b></span><small style={{ opacity: 0.7 }}>A taxa depende da Selic ({ctx.w.ind.selic.toFixed(2).replace('.', ',')}%), do seu score ({p.score}) e do banco.</small></div>
          <button className="botao botao--primario" disabled={e.busy || val <= 0 || val > lim} onClick={() => void op({ t: 'emprestimo', valor: val, n }, { text: 'Crédito aprovado', kind: 'coins', sub: `${brl(val)} na sua conta` })}>Contratar</button>
        </div>
      </Cartao>
      <Cartao titulo="Suas dívidas" rotulo={`${p.loans.length} contrato(s)`}>
        {p.loans.length === 0 && p.atraso === 0 ? <Vazio icone="i-carteira">Nenhuma dívida. 👏</Vazio> : <div style={{ display: 'grid', gap: 10 }}>{p.loans.map((l) => <div key={l.id} className="eco-row" style={{ border: '1px solid rgba(128,128,128,.3)', borderRadius: 10, padding: 10, display: 'grid', gap: 4 }}><b>{l.tipo === 'financiamento' ? 'Financiamento' : 'Empréstimo'} · {brl(l.principal, 0)}</b><div style={{ height: 6, borderRadius: 3, background: 'rgba(128,128,128,.25)', overflow: 'hidden' }}><div style={{ width: `${((l.n - l.restantes) / l.n) * 100}%`, height: '100%', background: '#22c55e' }} /></div><small className="mono">{l.n - l.restantes}/{l.n} parcelas · {brl(l.parcela)}/mês · saldo {brl(l.saldo)}</small><button className="botao botao--pequeno" disabled={e.busy || p.conta < l.saldo} onClick={() => void op({ t: 'quitar', id: l.id }, { text: 'Quitado', sub: brl(l.saldo) })}>Quitar ({brl(l.saldo, 0)})</button></div>)}{p.atraso > 0 && <Aviso tipo="erro">Contas em atraso: {brl(p.atraso)} (juros de 8% ao mês).</Aviso>}</div>}
      </Cartao>
    </div>
  );
}

function CartaoTab({ e }: { e: E }) {
  const op = useOp(e), p = e.p!, c = p.cartao, [back, setBack] = useState(false), [v, setV] = useState(''), num = useMemo(() => `5${(Math.abs(hash(e.ctx!.uid)) % 1e15).toString().padStart(15, '0')}`.replace(/(.{4})/g, '$1 ').trim(), [e.ctx]);
  if (!c) return <Cartao titulo="Cartão de crédito" rotulo="Você ainda não tem"><p>Limite estimado: <b className="mono">{brl(limiteCartao(p), 0)}</b> (depende do seu saldo e do score {p.score}).</p><button className="botao botao--primario" disabled={e.busy} onClick={() => void op({ t: 'cartaoPedir' }, { text: 'Cartão aprovado' })}>Solicitar cartão</button></Cartao>;
  const usado = c.fatura + c.gasto, val = parseNum(v), b = BANCO[p.banco];
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <div style={{ perspective: 900 }}>
        <button type="button" onClick={() => setBack(!back)} aria-label="Virar o cartão" style={{ width: '100%', aspectRatio: '1.586', position: 'relative', transformStyle: 'preserve-3d', transition: 'transform .7s', transform: back ? 'rotateY(180deg)' : 'none', cursor: 'pointer' }}>
          <div style={{ position: 'absolute', inset: 0, backfaceVisibility: 'hidden', borderRadius: 18, padding: 20, color: '#fff', background: 'linear-gradient(135deg,#1e293b,#0f172a 60%,#312e81)', display: 'grid', alignContent: 'space-between', textAlign: 'left', boxShadow: '0 20px 40px rgba(0,0,0,.4)' }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><b>{b.nome}</b><span>💳</span></span><span className="mono" style={{ fontSize: 'clamp(15px,3.6vw,22px)', letterSpacing: '.12em' }}>{num}</span><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>{p.name.toUpperCase()}</span><span className="mono">Limite {brl(c.limite, 0)}</span></span></div>
          <div style={{ position: 'absolute', inset: 0, backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', borderRadius: 18, background: 'linear-gradient(135deg,#312e81,#0f172a)', color: '#fff', padding: '28px 0', display: 'grid', alignContent: 'start', gap: 14 }}><i style={{ display: 'block', height: 40, background: '#000' }} /><span style={{ margin: '0 20px', background: '#fff', color: '#000', padding: '6px 10px', textAlign: 'right' }} className="mono">{(Math.abs(hash(e.ctx!.uid)) % 900) + 100}</span><small style={{ margin: '0 20px', opacity: 0.7 }}>Fatura atual {brl(c.gasto)} · fechada {brl(c.fatura)}</small></div>
        </button>
        <small style={{ opacity: 0.6 }}>Toque no cartão para virar.</small>
      </div>
      <Cartao titulo="Fatura" rotulo={`Limite usado ${brl(usado, 0)} de ${brl(c.limite, 0)}`}>
        <div style={{ height: 10, borderRadius: 5, background: 'rgba(128,128,128,.25)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, (usado / c.limite) * 100)}%`, height: '100%', background: usado / c.limite > 0.8 ? '#ef4444' : '#6366f1', transition: 'width .7s' }} /></div>
        <p style={{ margin: '8px 0' }}>Fatura fechada: <b className="mono" style={{ color: c.fatura > 0 ? '#f87171' : undefined }}>{brl(c.fatura)}</b> · em aberto: <b className="mono">{brl(c.gasto)}</b></p>
        {c.fatura > 0 && <Aviso tipo="alerta">Pague a fatura fechada antes do próximo mês: senão entra no rotativo (14% ao mês) e derruba o score.</Aviso>}
        <div className="formulario" style={{ display: 'grid', gap: 8 }}><Valor v={v} set={setV} max={Math.min(usado, p.conta)} /><button className="botao botao--primario" disabled={e.busy || val <= 0} onClick={() => void op({ t: 'pagarFatura', valor: val }, { text: 'Fatura paga', sub: brl(val) })}>Pagar fatura</button></div>
      </Cartao>
    </div>
  );
}
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };

function Investir({ e }: { e: E }) {
  const op = useOp(e), p = e.p!, ctx = e.ctx!, i = ctx.w.ind, [pv, setPv] = useState(''), [cv, setCv] = useState(''), [mes, setMes] = useState(6), rp = i.selic > 8.5 ? 0.5 : (0.7 * i.selic) / 12, rc = (i.selic * 0.98) / 12;
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <Cartao titulo="Poupança" rotulo={`Rende ${rp.toFixed(2).replace('.', ',')}% ao mês`}>
        <p style={{ marginBottom: 8 }}>Guardado: <Num v={p.poup} className="mono" style={{ fontSize: 24, fontWeight: 800 }} /></p>
        <div className="formulario" style={{ display: 'grid', gap: 8 }}><Valor v={pv} set={setPv} max={Math.max(p.conta, p.poup)} />
          <div style={{ display: 'flex', gap: 8 }}><button className="botao botao--primario" disabled={e.busy} onClick={() => void op({ t: 'poupar', valor: parseNum(pv) }, { text: 'Guardado', sub: brl(parseNum(pv)) })}>Guardar</button><button className="botao" disabled={e.busy} onClick={() => void op({ t: 'resgatarPoup', valor: parseNum(pv) }, { text: 'Resgatado' })}>Resgatar</button></div></div>
      </Cartao>
      <Cartao titulo="CDB" rotulo={`Rende ${rc.toFixed(2).replace('.', ',')}% ao mês (98% da Selic)`}>
        <div className="formulario" style={{ display: 'grid', gap: 8 }}><Valor v={cv} set={setCv} max={p.conta} /><Campo rotulo="Prazo"><select className="campo__selecao" value={mes} onChange={(ev) => setMes(Number(ev.target.value))}>{[3, 6, 12].map((m) => <option key={m} value={m}>{m} meses</option>)}</select></Campo><button className="botao botao--primario" disabled={e.busy || parseNum(cv) < 1000} onClick={() => void op({ t: 'cdbAplicar', valor: parseNum(cv), meses: mes }, { text: 'Aplicado', sub: `CDB de ${mes} meses` })}>Aplicar (mín. R$ 1.000)</button></div>
        {p.cdb.length > 0 && <ul style={{ display: 'grid', gap: 6, marginTop: 10 }}>{p.cdb.map((c) => <li key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}><span><b className="mono">{brl(c.valor)}</b><br /><small style={{ opacity: 0.65 }}>vence no mês {c.venc} {ctx.w.month < c.venc ? '(resgate antecipado: −1%)' : '(liberado)'}</small></span><button className="botao botao--pequeno" onClick={() => void op({ t: 'cdbResgatar', id: c.id }, { text: 'Resgatado' })}>Resgatar</button></li>)}</ul>}
      </Cartao>
    </div>
  );
}
