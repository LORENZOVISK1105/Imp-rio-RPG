'use client';
import { useState } from 'react';
import { CRIMES, CRIME } from '@/lib/eco/catalog';
import { brl, useEco } from '@/lib/useEco';
import { fmtDur } from '@/lib/format';
import { Aviso, Cartao } from '@/components/ui2/kit';
import { EcoPage, Num, parseNum, useOp, Valor } from '@/components/eco/kit';
import { useFx } from '@/lib/eco/fx';
import { useToasts } from '@/lib/eco/store';

/** SUBMUNDO — dinheiro sujo: rende rápido, mas cada esquema acumula risco de VAZAR (operação, multa, prisão e escândalo que derruba a candidatura). Lave o dinheiro para usá-lo. */
export default function Submundo() { return <EcoPage titulo="Submundo" needAccount>{(e) => <Corpo e={e} />}</EcoPage>; }
function Corpo({ e }: { e: ReturnType<typeof useEco> }) {
  const [roll, setRoll] = useState<string | null>(null), [v, setV] = useState('');
  return (
    <>
      {(() => {
        const p = e.p!, ctx = e.ctx!, op = useOp(e), preso = p.presoAte > ctx.now, show = useFx.getState().show, push = useToasts.getState().push;
        const fazer = async (id: string) => {
          setRoll(id); await new Promise((r) => setTimeout(r, 1800)); const r = await e.go({ t: 'crime', kind: id }); setRoll(null);
          if (!r.ok) return push({ icon: '⛔', text: r.error ?? 'Não deu', tone: 'bad' });
          if (r.pendente) return push({ icon: '⏳', text: 'Jogada registrada', sub: 'O resultado (e o risco) saem no próximo tick, às 8h.', tone: 'info' });
          if (r.out?.ok) show('stamp', 'Deu certo', { sub: `+${brl(Number(r.out.valor), 0)} em dinheiro sujo` }); else show('siren', 'PRESO EM FLAGRANTE', { tone: 'bad', sub: `Multa de ${brl(Number(r.out?.multa ?? 0), 0)} e ${Math.round(40)} min de cadeia` });
        };
        return (
          <div style={{ filter: 'saturate(.85)' }}>
            {preso && <Aviso tipo="erro">🚨 Preso por mais <b>{fmtDur(p.presoAte - ctx.now)}</b>. Ninguém opera daqui de dentro.</Aviso>}
            <section style={{ background: 'linear-gradient(135deg,#1c1208,#0b0e13 70%)', border: '1px solid #3b2a12', borderRadius: 16, padding: 16, color: '#fff', display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
              <div><small className="rotulo" style={{ opacity: 0.7 }}>DINHEIRO SUJO</small><br /><Num v={p.sujo} className="mono" style={{ fontSize: 34, fontWeight: 800, color: '#f59e0b' }} /></div>
              <div><small className="rotulo" style={{ opacity: 0.7 }}>ESQUEMAS ATIVOS</small><br /><b className="mono" style={{ fontSize: 28 }}>{p.segredos.length}</b></div>
              <small style={{ opacity: 0.75, maxWidth: 420 }}>Cada mês cada esquema pode vazar: a chance cresce com o valor{p.cargo ? ' (e com o seu cargo)' : ''}. Se vazar, o dinheiro é apreendido, há multa, cadeia e a notícia derruba a sua imagem na eleição.</small>
            </section>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%, 230px), 1fr))', marginBottom: 12 }}>
              {CRIMES.map((c) => { const bloq = c.id === 'desvio' && !p.cargo; return (
                <button key={c.id} type="button" disabled={preso || bloq || e.busy || roll !== null} onClick={() => void fazer(c.id)} className="cartao-jogo eco-card3d" style={{ textAlign: 'left', padding: 14, display: 'grid', gap: 4, opacity: preso || bloq ? 0.5 : 1, position: 'relative', overflow: 'hidden' }}>
                  <span style={{ fontSize: 34, animation: roll === c.id ? 'eco-spin 1s linear infinite' : undefined }}>{c.icone}</span><b>{c.nome}</b><small style={{ opacity: 0.7 }}>{c.nota}</small>
                  <small className="mono">Rende {brl(c.min, 0)} a {brl(c.max, 0)}</small><small className="mono" style={{ color: '#f59e0b' }}>Sucesso {Math.round(c.chance * 100)}% · vaza {Math.round(c.vaza * 100)}%/mês</small>{bloq && <small style={{ color: '#f87171' }}>🔒 exige cargo eleito</small>}
                  {roll === c.id && <span style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.6)', display: 'grid', placeItems: 'center', fontWeight: 800 }}>Negociando…</span>}</button>); })}
            </div>
            <Cartao titulo="Lavagem de dinheiro" rotulo="Transforme o sujo em limpo">
              <div className="formulario" style={{ display: 'grid', gap: 8 }}>
                <Valor v={v} set={setV} max={p.sujo} passos={[10000, 100000]} />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="botao botao--primario" disabled={e.busy || preso || !p.empresa || parseNum(v) <= 0 || p.sujo < parseNum(v)} onClick={() => void op({ t: 'lavar', via: 'empresa', valor: parseNum(v) }, { text: 'Dinheiro limpo', kind: 'coins', sub: 'via sua empresa (−18%)' })}>🏢 Pela empresa (taxa 18%){!p.empresa ? ' — exige empresa' : ''}</button>
                  <button className="botao botao--perigo" disabled={e.busy || preso || parseNum(v) <= 0 || p.sujo < parseNum(v)} onClick={() => void op({ t: 'lavar', via: 'laranja', valor: parseNum(v) }, { text: 'Lavado', kind: 'coins', sub: 'via laranja (−30%)' })}>🍊 Por um laranja (taxa 30%, 8% de ser delatado)</button>
                </div>
              </div>
            </Cartao>
          </div>
        );
      })()}
    </>
  );
}
