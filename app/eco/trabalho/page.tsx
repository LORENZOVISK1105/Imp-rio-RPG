'use client';
import { useEffect, useState } from 'react';
import { JOBS, SETORES, SETOR } from '@/lib/eco/catalog';
import { nivelOf } from '@/lib/eco/engine';
import { brl, brlK } from '@/lib/useEco';
import { Aviso, Cartao } from '@/components/ui2/kit';
import { EcoPage, Num, parseNum, useOp, Valor } from '@/components/eco/kit';
import { Turno } from '@/components/eco/Jobs';
import { Mesa } from '@/components/eco/Mesa';
import { MESA, premioMaximo, macroMesa } from '@/lib/eco/mesa';

const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
/** TRABALHO E NEGÓCIOS — turnos com minigame (rende XP e dinheiro) e a sua empresa (abrir, aportar, retirar lucro, fechar). */
export default function Trabalho() {
  const [job, setJob] = useState<string | null>(null), [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return (
    <EcoPage titulo="Trabalho e negócios" needAccount>
      {(e) => <Corpo e={e} job={job} setJob={setJob} />}
    </EcoPage>
  );
}
function Corpo({ e, job, setJob }: { e: ReturnType<typeof import('@/lib/useEco').useEco>; job: string | null; setJob: (s: string | null) => void }) {
  const op = useOp(e), p = e.p!, ctx = e.ctx!, niv = nivelOf(p.xp), prox = (niv + 1) ** 2 - p.xp, preso = p.presoAte > ctx.now, J = JOBS.find((j) => j.id === job);
  const [nome, setNome] = useState(''), [ap, setAp] = useState(''), [re, setRe] = useState(''), [mesaAberta, setMesaAberta] = useState(false), mesaEspera = Math.max(0, Math.ceil(((p.trab.mesa ?? 0) + MESA.cd * 1000 - ctx.now) / 1000)), mesaBloq = niv < MESA.nivel, mesaOff = mesaBloq || mesaEspera > 0 || preso;
  return (
    <>
      {preso && <Aviso tipo="erro">Você está preso e não pode trabalhar.</Aviso>}
      <section className={`mesa-hero${mesaOff ? ' off' : ''}`} aria-label="Mesa de Operações">
        <div className="mesa-hero__brilho" aria-hidden="true" />
        <div className="mesa-hero__txt">
          <small>ALTO RISCO · ALTA RECOMPENSA</small>
          <h3>🏦 Mesa de Operações</h3>
          <p>Compre empresas em 4 fases: due diligence, valuation, negociação e fechamento. Uma fase fraca derruba tudo — e você arrisca {brl(MESA.margem, 0)} de margem.</p>
          <div className="mesa-hero__nums"><span>Prêmio de até <b>{brl(premioMaximo(ctx.w.ind), 0)}</b></span><span>Mercado {macroMesa(ctx.w.ind.pib, ctx.w.ind.selic) >= 1 ? '🔥 aquecido' : '❄️ frio'}</span><span>Reabre a cada {MESA.cd / 3600} h</span></div>
        </div>
        <button type="button" className="btn-primary mesa-hero__go" disabled={mesaOff} onClick={() => setMesaAberta(true)}>{mesaBloq ? `🔒 Nível ${MESA.nivel}` : mesaEspera > 0 ? `⏳ ${Math.floor(mesaEspera / 3600)}h${String(Math.floor((mesaEspera % 3600) / 60)).padStart(2, '0')}` : 'Abrir a mesa'}</button>
      </section>
      {mesaAberta && <Mesa nome={p.name} ultimo={p.trab.mesa ?? 0} selic={ctx.w.ind.selic} pib={ctx.w.ind.pib} conta={p.conta} onCancel={() => setMesaAberta(false)} onSubmit={async (resp) => { const r = await op({ t: 'operacao', resp }, { text: 'Operação concluída', kind: 'coins' }); return { ok: r.ok, error: r.error, out: r.out }; }} />}
      <Cartao titulo="Turnos" rotulo={`Nível ${niv} · faltam ${prox} turno(s) para o ${niv + 1}`}>
        <div style={{ height: 8, borderRadius: 4, background: 'rgba(128,128,128,.25)', overflow: 'hidden', marginBottom: 10 }}><div style={{ width: `${((p.xp - niv * niv) / ((niv + 1) ** 2 - niv * niv)) * 100}%`, height: '100%', background: '#a855f7', transition: 'width .6s' }} /></div>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))' }}>
          {JOBS.map((j) => { const bloq = niv < j.nivel, espera = Math.max(0, Math.ceil(((p.trab[j.id] ?? 0) + j.cd * 1000 - ctx.now) / 1000)), off = bloq || espera > 0 || preso; return (
            <button key={j.id} type="button" disabled={off} onClick={() => setJob(j.id)} className="cartao-jogo eco-card3d" style={{ textAlign: 'left', padding: 12, display: 'grid', gap: 3, opacity: off ? 0.55 : 1, cursor: off ? 'not-allowed' : 'pointer' }}>
              <span style={{ fontSize: 32 }}>{j.icone}</span><b>{j.nome}</b><small style={{ opacity: 0.7 }}>{j.nota}</small><b className="mono">até {brl(j.base * 1.4 * (1 + (ctx.w.ind.pib - 2) * 0.03), 0)}</b>
              <small style={{ color: bloq ? '#f59e0b' : espera ? '#94a3b8' : '#22c55e' }}>{bloq ? `🔒 nível ${j.nivel}` : espera ? `⏳ volta em ${mmss(espera)}` : '✅ Disponível agora'}</small>
              {!bloq && <span aria-hidden style={{ display: 'block', height: 5, borderRadius: 3, background: 'rgba(128,128,128,.25)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${espera ? Math.max(0, Math.min(100, 100 - (espera / j.cd) * 100)) : 100}%`, background: espera ? '#38bdf8' : '#22c55e', transition: 'width 1s linear, background .3s' }} /></span>}</button>); })}
        </div>
        {(() => { const fila = JOBS.filter((j) => niv >= j.nivel).map((j) => Math.max(0, Math.ceil(((p.trab[j.id] ?? 0) + j.cd * 1000 - ctx.now) / 1000))); const livre = fila.filter((x) => x === 0).length, prox2 = Math.min(...fila.filter((x) => x > 0), Infinity); return <p className="mono" style={{ margin: '8px 0', fontSize: 13 }}>{livre} turno(s) livre(s) agora{Number.isFinite(prox2) ? ` · próximo libera em ${mmss(prox2)}` : ''}</p>; })()}
        <small style={{ opacity: 0.65 }}>O pagamento sobe e desce com o PIB ({ctx.w.ind.pib.toFixed(2).replace('.', ',')}%).</small>
      </Cartao>
      {J && <Turno id={J.id} nome={J.nome} icone={J.icone} nivel={niv} semente={`${p.name}|${p.trab[J.id] ?? 0}`} onCancel={() => setJob(null)} onDone={async (s) => { setJob(null); const r = await op({ t: 'trabalhar', job: J.id, score: s }, { text: s > 0.85 ? 'Turno perfeito!' : 'Turno concluído', kind: 'coins' }); if (r.ok && r.out?.pay) void 0; }} />}
      <div style={{ height: 12 }} />
      <Cartao titulo="Sua empresa" rotulo={p.empresa ? `${SETOR[p.empresa.setor].icone} ${p.empresa.nome} · nível ${p.empresa.nivel}` : 'Empreender'}>
        {!p.empresa ? (
          <>
            <input className="campo__entrada" placeholder="Nome da empresa" maxLength={40} value={nome} onChange={(ev) => setNome(ev.target.value)} style={{ marginBottom: 10 }} />
            <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))' }}>{SETORES.map((s) => <button key={s.id} type="button" className="cartao-jogo eco-card3d" disabled={e.busy || preso || nome.trim().length < 2 || p.conta < s.capital} onClick={() => void op({ t: 'empresaAbrir', setor: s.id, nome }, { text: 'Empresa aberta', sub: nome })} style={{ textAlign: 'left', padding: 12, display: 'grid', gap: 3, opacity: p.conta < s.capital ? 0.55 : 1 }}><span style={{ fontSize: 30 }}>{s.icone}</span><b>{s.nome}</b><small style={{ opacity: 0.7 }}>{s.nota}</small><b className="mono">Capital {brlK(s.capital)}</b><small className="mono">margem ~{(s.margem * 100).toFixed(0)}% ao mês · risco {(s.vol * 100).toFixed(0)}</small></button>)}</div>
          </>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}><div><small className="rotulo">CAPITAL</small><br /><Num v={p.empresa.capital} className="mono" style={{ fontSize: 22, fontWeight: 800 }} /></div><div><small className="rotulo">CAIXA (LUCROS)</small><br /><Num v={p.empresa.caixa} className="mono" style={{ fontSize: 22, fontWeight: 800, color: p.empresa.caixa >= 0 ? '#22c55e' : '#ef4444' }} /></div></div>
            <p style={{ opacity: 0.75, fontSize: 13 }}>Todo mês a empresa gera resultado conforme o setor, o PIB e a Selic. Prejuízo demais leva à falência.</p>
            <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
              <div><Valor v={ap} set={setAp} max={p.conta} passos={[10000, 100000]} label="Aportar capital" /><button className="botao botao--pequeno" disabled={e.busy || parseNum(ap) <= 0} onClick={() => void op({ t: 'empresaAportar', valor: parseNum(ap) }, { text: 'Aporte feito' })}>Aportar</button></div>
              <div><Valor v={re} set={setRe} max={Math.max(0, p.empresa.caixa)} passos={[10000, 100000]} label="Retirar lucros" /><button className="botao botao--pequeno" disabled={e.busy || parseNum(re) <= 0} onClick={() => void op({ t: 'empresaRetirar', valor: parseNum(re) }, { text: 'Lucro retirado', kind: 'coins' })}>Retirar</button></div>
            </div>
            <button className="botao botao--perigo botao--pequeno" style={{ justifySelf: 'start' }} onClick={() => confirm('Encerrar a empresa? Você recebe 70% do valor.') && void op({ t: 'empresaFechar' }, { text: 'Empresa encerrada' })}>Encerrar empresa</button>
          </div>
        )}
      </Cartao>
    </>
  );
}
