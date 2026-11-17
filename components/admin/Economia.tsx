'use client';
import { useGoverno$ } from '@/lib/rpgStore';
import { useTick } from '@/lib/tickStore';
import { ultimoTick } from '@/lib/tick';
import { onValue, ref } from 'firebase/database';
import { useEffect, useMemo, useState } from 'react';
import { ecoApagarChoque, ecoAtivar, ecoReset, ecoRun, ecoSalvarChoque, normalize } from '@/lib/ecoActions';
import { newPlayer, patrimonio, dividasTotal } from '@/lib/eco/engine';
import type { EcoCfg, P, Shock } from '@/lib/eco/types';
import { indSeries, worldAt } from '@/lib/eco/world';
import { db, ELECTION_ID } from '@/lib/firebase';
import { brl, brlK, useRank } from '@/lib/useEco';
import { useApuracao } from '@/lib/store';
import { Aviso, Campo, Cartao, Vazio } from '@/components/ui2/kit';
import { Spark } from '@/components/eco/kit';

const base = `elections/${ELECTION_ID}/eco`;
/** ECONOMIA (admin): ativar o relógio econômico, aplicar choques nos indicadores, auditar jogadores e ajustar saldos. */
export function EconomiaAdmin() {
  const { now } = useApuracao(), [cfg, setCfg] = useState<EcoCfg | null | undefined>(undefined), [shocks, setShocks] = useState<Shock[]>([]), [players, setPlayers] = useState<Record<string, unknown>>({}), rank = useRank();
  const [f, setF] = useState({ horas: 24, tick: 30, cash: 20000 }), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null);
  const [sh, setSh] = useState<{ off: number; key: Shock['key']; delta: number; note: string }>({ off: 1, key: 'selic', delta: 1, note: '' }), [adj, setAdj] = useState<{ uid: string; valor: string; memo: string }>({ uid: '', valor: '', memo: 'Ajuste do administrador' });
  useEffect(() => onValue(ref(db, `${base}/config`), (s) => setCfg((s.val() as EcoCfg | null) ?? null), () => setCfg(null)), []);
  useEffect(() => onValue(ref(db, `${base}/shocks`), (s) => setShocks(Object.values((s.val() ?? {}) as Record<string, Shock>).sort((a, b) => a.month - b.month)), () => undefined), []);
  useEffect(() => onValue(ref(db, `${base}/p`), (s) => setPlayers((s.val() ?? {}) as Record<string, unknown>), () => undefined), []);
  const tkCfg = useTick(), { govShocks } = useGoverno$(now), allShocks = useMemo(() => [...shocks, ...govShocks], [shocks, govShocks]);
  const ctx = useMemo(() => (cfg ? { cfg, now: now || Date.now(), w: worldAt(cfg, allShocks, now || Date.now()), uid: 'admin' } : null), [cfg, allShocks, now]);
  const rows = useMemo(() => Object.entries(players).map(([uid, raw]) => { const p: P = normalize(raw, newPlayer('?', ctx ?? ({ cfg: cfg!, now: 0, w: null as never, uid }))); const pub = rank.find((r) => r.uid === uid); const real = ctx ? patrimonio(p, ctx) : 0; return { uid, p, real, pub: pub?.pat ?? 0, flag: !!pub && Math.abs(pub.pat - real) > Math.max(5000, Math.abs(real) * 0.1) }; }).sort((a, b) => b.real - a.real), [players, ctx, rank, cfg]);
  if (cfg === undefined) return <p className="mono">Carregando…</p>;
  if (!cfg) return (
    <Cartao titulo="Ativar a economia do RP" rotulo="Ainda desativada">
      <p>Liga o relógio econômico: indicadores (PIB, Selic, inflação…), bolsa, banco, bens, trabalho, submundo e o ranking. Os jogadores passam a ver o menu “Economia”.</p>
      <div className="formulario" style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 200px), 1fr))', margin: '10px 0' }}>
        <Campo rotulo="Duração de um MÊS do jogo (horas reais)" ajuda="Salário, parcelas e juros rodam por mês. 24 = um mês por dia."><input type="number" min={1} className="campo__entrada" value={f.horas} onChange={(e) => setF({ ...f, horas: Number(e.target.value) || 24 })} /></Campo>
        <Campo rotulo="Bolsa atualiza a cada (segundos)"><input type="number" min={5} className="campo__entrada" value={f.tick} onChange={(e) => setF({ ...f, tick: Number(e.target.value) || 30 })} /></Campo>
        <Campo rotulo="Dinheiro inicial de cada jogador (R$)"><input type="number" min={0} className="campo__entrada" value={f.cash} onChange={(e) => setF({ ...f, cash: Number(e.target.value) || 0 })} /></Campo>
      </div>
      <button type="button" className="botao botao--primario" onClick={() => void ecoAtivar(ELECTION_ID, { monthMs: f.horas * 3_600_000, tickMs: f.tick * 1000, startCash: f.cash, startAt: ultimoTick(Date.now(), tkCfg.hora) /* o mês do jogo vira junto com o tick das 8h */ }).then(() => setMsg({ t: 'sucesso', s: 'Economia ativada.' }))}>Ativar economia</button>
      {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
    </Cartao>
  );
  const m = ctx!.w.month, serie = indSeries(cfg, allShocks, m).slice(-12), i = ctx!.w.ind;
  const ajustar = async () => { const v = Number(adj.valor.replace(',', '.')); if (!adj.uid || !v) return setMsg({ t: 'erro', s: 'Escolha o jogador e o valor (negativo tira).' }); const r = await ecoRun(ELECTION_ID, adj.uid, '?', { t: 'admin', valor: v, memo: adj.memo || 'Ajuste do administrador' }, ctx!); setMsg(r.ok ? { t: 'sucesso', s: 'Ajuste feito (fica no extrato do jogador).' } : { t: 'erro', s: r.error ?? 'Falhou' }); };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Cartao titulo="Relógio econômico" rotulo={`Mês ${m + 1} · 1 mês = ${cfg.monthMs / 3_600_000} h · bolsa a cada ${cfg.tickMs / 1000} s`}>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 150px), 1fr))' }}>{([['Selic', i.selic, '%', 'selic'], ['Inflação', i.inflacao, '%', 'inflacao'], ['PIB', i.pib, '%', 'pib'], ['Desemprego', i.desemprego, '%', 'desemprego'], ['Dólar', i.cambio, '', 'cambio']] as const).map(([n, v, u, k]) => <div key={n}><small className="rotulo">{n.toUpperCase()}</small><br /><b className="mono" style={{ fontSize: 22 }}>{v.toFixed(2).replace('.', ',')}{u}</b><br /><Spark data={serie.map((s) => s[k])} w={140} h={30} color="#60a5fa" /></div>)}</div>
      </Cartao>
      <Cartao titulo="Choques na economia" rotulo="Eventos que mexem nos indicadores">
        <div className="formulario" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 140px), 1fr))' }}>
          <Campo rotulo="Daqui a (meses)"><input type="number" min={0} className="campo__entrada" value={sh.off} onChange={(e) => setSh({ ...sh, off: Number(e.target.value) || 0 })} /></Campo>
          <Campo rotulo="Indicador"><select className="campo__selecao" value={sh.key} onChange={(e) => setSh({ ...sh, key: e.target.value as Shock['key'] })}>{['selic', 'inflacao', 'pib', 'desemprego', 'cambio'].map((k) => <option key={k}>{k}</option>)}</select></Campo>
          <Campo rotulo="Variação (+/−)"><input type="number" step={0.25} className="campo__entrada" value={sh.delta} onChange={(e) => setSh({ ...sh, delta: Number(e.target.value) || 0 })} /></Campo>
          <Campo rotulo="Motivo (aparece na notícia)"><input className="campo__entrada" value={sh.note} maxLength={80} onChange={(e) => setSh({ ...sh, note: e.target.value })} placeholder="Crise internacional" /></Campo>
        </div>
        <button type="button" className="botao botao--primario" style={{ margin: '8px 0' }} onClick={() => void ecoSalvarChoque(ELECTION_ID, { id: Math.random().toString(36).slice(2, 8), month: m + sh.off, key: sh.key, delta: sh.delta, note: sh.note }).then(() => setMsg({ t: 'sucesso', s: 'Choque agendado.' }))}>Agendar choque</button>
        {shocks.length === 0 ? <Vazio>Nenhum choque.</Vazio> : shocks.map((s) => <div key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0' }}><span style={{ flex: 1 }}>Mês {s.month + 1}: <b>{s.key}</b> {s.delta >= 0 ? '+' : ''}{s.delta} {s.note && `· ${s.note}`}</span><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => void ecoApagarChoque(ELECTION_ID, s.id)}>×</button></div>)}
      </Cartao>
      <Cartao titulo={`Jogadores (${rows.length})`} rotulo="Auditoria: ⚠️ = o ranking público não bate com o cálculo do motor">
        {rows.length === 0 ? <Vazio>Ninguém abriu a carteira ainda.</Vazio> : <div style={{ overflowX: 'auto' }}><table className="tabela"><thead><tr><th>Jogador</th><th>Patrimônio (motor)</th><th>Conta</th><th>Vivo</th><th>Sujo</th><th>Dívidas</th><th>Cargo</th><th></th></tr></thead><tbody>
          {rows.map((r) => <tr key={r.uid}><td>{r.flag ? '⚠️ ' : ''}<b>{r.p.name}</b>{r.p.presoAte > ctx!.now ? ' 🚨' : ''}</td><td className="mono">{brlK(r.real)}</td><td className="mono">{brlK(r.p.conta)}</td><td className="mono">{brlK(r.p.esp)}</td><td className="mono">{brlK(r.p.sujo)}</td><td className="mono">{brlK(dividasTotal(r.p))}</td><td>{r.p.cargo?.kind ?? '—'}</td><td style={{ whiteSpace: 'nowrap' }}><button type="button" className="botao botao--pequeno" onClick={() => setAdj({ ...adj, uid: r.uid })}>Ajustar</button>{r.p.presoAte > ctx!.now && <button type="button" className="botao botao--pequeno" onClick={() => void ecoRun(ELECTION_ID, r.uid, r.p.name, { t: 'soltar' }, ctx!)}>Soltar</button>}</td></tr>)}</tbody></table></div>}
        <div className="formulario" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 180px), 1fr))', marginTop: 10 }}>
          <Campo rotulo="Jogador"><select className="campo__selecao" value={adj.uid} onChange={(e) => setAdj({ ...adj, uid: e.target.value })}><option value="">Escolha…</option>{rows.map((r) => <option key={r.uid} value={r.uid}>{r.p.name}</option>)}</select></Campo>
          <Campo rotulo="Valor (R$, negativo tira)"><input className="campo__entrada" value={adj.valor} onChange={(e) => setAdj({ ...adj, valor: e.target.value })} /></Campo>
          <Campo rotulo="Motivo"><input className="campo__entrada" maxLength={60} value={adj.memo} onChange={(e) => setAdj({ ...adj, memo: e.target.value })} /></Campo>
        </div>
        <button type="button" className="botao" style={{ marginTop: 6 }} onClick={() => void ajustar()}>Aplicar ajuste</button>
        {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      </Cartao>
      <Cartao titulo="Zona de perigo" rotulo="Reiniciar a economia"><p>Apaga todas as carteiras, extratos, ranking e choques e desliga a economia.</p><button type="button" className="botao botao--perigo" onClick={() => { if (prompt('Digite ZERAR para confirmar') === 'ZERAR') void ecoReset(ELECTION_ID); }}>Zerar economia</button></Cartao>
    </div>
  );
}
