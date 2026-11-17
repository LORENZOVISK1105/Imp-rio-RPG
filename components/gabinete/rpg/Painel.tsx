'use client';
import { SEGS, aprovacao, climaAprov, decaimento, type AcaoLog, type Aprov, type Efeito } from '@/lib/rpg';
import type { Ind } from '@/lib/eco/types';
import { fmtTick } from '@/lib/tick';
import { useTick } from '@/lib/tickStore';
import { Medidor, Segmentos, Spark } from './ui';

const TIPO: Record<Efeito['tipo'], string> = { lei: '⚖️ Lei', decreto: '📜 Decreto', mp: '⚡ MP', emergencia: '🚨 Emergência', indulto: '🕊️ Indulto', acao: '⭐ Ação', audiencia: '🗣️ Audiência', oficio: '📨 Ofício', estadual: '🏙️ Estadual' };
const fmt = (v: number, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
/** PAINEL DO GOVERNO: o termômetro (aprovação por grupo), a economia que o governo está mexendo e o que ainda pesa. */
export function Painel({ aprov, serie, ind, efeitos, now, unit, acoes }: { aprov: Aprov; serie: { t: number; v: number }[]; ind?: Ind; efeitos: Efeito[]; now: number; unit: number; acoes: AcaoLog[] }) {
  const tk = useTick(), c = climaAprov(aprov.geral), aguardando = efeitos.filter((e) => e.at > now), vivos = efeitos.filter((e) => e.at <= now && decaimento(now - e.at, unit) > 0.2).slice(-8).reverse();
  return (
    <div className="rpg-grid2">
      <div className="rpg-cartao">
        <h3>📊 Aprovação por grupo</h3>{tk.on && <p className="rpg-muted" style={{ margin: '0 0 6px' }}>⏳ Os números mudam só no tick das {String(tk.hora).padStart(2, '0')}h.</p>}<p style={{ margin: '0 0 8px' }}><b style={{ color: c.cor }}>{c.emoji} {c.rotulo}</b> <span className="rpg-muted">· a população fictícia reage a cada lei, decreto e jogada; isto entra nos votos simulados da próxima eleição.</span></p>
        <Segmentos aprov={aprov} />
        <h3 style={{ marginTop: 14, fontSize: 16 }}>Evolução</h3><Spark pts={serie} />
      </div>
      <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
        <div className="rpg-cartao">
          <h3>🏦 Economia do país</h3>
          {ind ? <div className="rpg-kpis"><div className="rpg-kpi"><small>Selic</small><b>{fmt(ind.selic)}%</b></div><div className="rpg-kpi"><small>Inflação</small><b>{fmt(ind.inflacao)}%</b></div><div className="rpg-kpi"><small>PIB</small><b>{fmt(ind.pib)}%</b></div><div className="rpg-kpi"><small>Desemprego</small><b>{fmt(ind.desemprego)}%</b></div><div className="rpg-kpi"><small>Dólar</small><b>R$ {fmt(ind.cambio)}</b></div></div> : <p className="rpg-muted">A economia do jogo ainda não foi ligada pelo administrador. As leis já valem para a aprovação e passam a mexer na economia quando ela for ligada.</p>}
          {ind && <p className="rpg-muted" style={{ marginBottom: 0 }}>Clima da economia sobre a aprovação: <b>{aprov.ecoMood >= 0 ? '+' : ''}{fmt(aprov.ecoMood, 1)} pts</b></p>}
        </div>
        <div className="rpg-cartao">
          {tk.on && aguardando.length > 0 && <><h3>⏳ Entram no próximo tick</h3><ul className="rpg-lista" style={{ marginBottom: 12 }}>{aguardando.map((e) => <li key={e.id}><b>{TIPO[e.tipo]}</b> · {e.titulo}<br /><span className="rpg-muted">entra em vigor em {fmtTick(e.at)}</span></li>)}</ul></>}
          <h3>🔥 O que ainda pesa</h3>
          {vivos.length === 0 ? <p className="rpg-vazio">Nada em vigor mexendo nos números. Publique um decreto com medidas ou sancione uma lei.</p> : <ul className="rpg-lista">{vivos.map((e) => { const a = aprovacao([e], now, { unit }).geral - 50; const w = decaimento(now - e.at, unit); return <li key={e.id}><b>{TIPO[e.tipo]}</b> · {e.titulo}<br /><span className="rpg-pill" style={{ color: a >= 0 ? '#34d399' : '#f87171' }}>{a >= 0 ? '▲' : '▼'} {fmt(Math.abs(a), 1)} pts</span> <span className="rpg-muted">{Math.round(w * 100)}% do peso{e.ufs?.length ? ` · ${e.ufs.join(', ')}` : ''}</span></li>; })}</ul>}
        </div>
        {acoes.length > 0 && <div className="rpg-ticker" aria-label="Manchetes"><div>{acoes.slice(0, 6).map((a) => `📰 ${a.manchete}`).join('   •   ')}</div></div>}
      </div>
    </div>
  );
}
export { Medidor, SEGS };
