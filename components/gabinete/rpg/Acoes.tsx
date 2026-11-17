'use client';
import { useState } from 'react';
import { publishAto, registrarAcao } from '@/lib/actions';
import { newId, type Ato } from '@/lib/gabinete';
import { ACOES, RESULTADO, cooldownLeft, resolverAcao, fmtPrazo, type AcaoDef, type AcaoLog, type Aprov, type Escolha } from '@/lib/rpg';
import { STATES, UFS, type UF } from '@/lib/states';
import type { Ind } from '@/lib/eco/types';
import { tocar } from '@/lib/rpgSound';
import { fmtTick, tickDe } from '@/lib/tick';
import { useTick } from '@/lib/tickStore';
import { enviarAosCanais } from './envio';
import type { Sala } from './tipos';
import { Cena, confete, useAgora } from './ui';

/** AÇÕES DE GOVERNO: jogadas épicas com cena, escolha e consequência de verdade (aprovação e economia). */
export function Acoes({ sala, logs, aprov, ind }: { sala: Sala; logs: AcaoLog[]; aprov: Aprov; ind?: Ind }) {
  const now = useAgora(30_000), [ativa, setAtiva] = useState<AcaoDef | null>(null);
  return (
    <div className="rpg-cartao">
      <h3>⭐ Ações de governo</h3><p className="rpg-muted">Governar não é só assinar papel. Cada jogada tem uma cena, uma escolha e um resultado que depende do momento do país, e ninguém pode refazer o sorteio.</p>
      <div className="rpg-esc">{ACOES.map((a) => { const cd = cooldownLeft(logs, a.id, now); return <button key={a.id} type="button" disabled={cd > 0} onClick={() => { tocar('clique'); setAtiva(a); }} style={cd > 0 ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}><span style={{ fontSize: 32 }}>{a.emoji}</span><b>{a.nome}</b><small>{cd > 0 ? `⏳ disponível em ${fmtPrazo(cd)}` : a.desc}</small></button>; })}</div>
      {ativa && <Cenario def={ativa} sala={sala} aprov={aprov} ind={ind} onClose={() => setAtiva(null)} />}
    </div>
  );
}

function Cenario({ def, sala, aprov, ind, onClose }: { def: AcaoDef; sala: Sala; aprov: Aprov; ind?: Ind; onClose: () => void }) {
  const [esc, setEsc] = useState<Escolha | null>(null), [uf, setUf] = useState<UF | ''>(''), [fase, setFase] = useState<'escolher' | 'rolando' | 'fim'>('escolher'), [log, setLog] = useState<AcaoLog | null>(null), [erro, setErro] = useState(''), [corte, setCorte] = useState(0), [envio, setEnvio] = useState('');
  const precisa = def.cena === 'fita' && def.id === 'inaugurar';
  const executar = async () => {
    if (!esc) return; if (def.uf && !uf) { setErro('Escolha o estado.'); return; }
    setErro(''); setFase('rolando'); tocar('sino');
    const id = newId(), res = resolverAcao(def, esc.id, { id, ind, aprov }), at = Date.now(), manchete = def.manchete(esc, res, uf || undefined);
    const l: AcaoLog = { id, at, acao: def.id, escolha: esc.id, res, ...(uf ? { uf } : {}), manchete, by: sala.uid };
    await new Promise((r) => setTimeout(r, def.cena === 'fita' ? 300 : 2200));
    try {
      await registrarAcao(sala.eid, l);
      const year = new Date().getFullYear(), ato: Ato = { id: newId(), kind: 'anuncio', at, year, title: manchete, ementa: `${def.emoji} ${def.nome}${esc ? ` · ${esc.nome}` : ''}${uf ? ` · ${STATES[uf].name}` : ''}`, body: RESULTADO[res].rotulo + '.', articles: [], by: { uid: sala.uid, name: sala.nome, cargo: sala.cargo } };
      await publishAto(sala.eid, ato);
      setLog(l); setFase('fim'); tocar(res === 'ruim' ? 'erro' : 'fanfarra'); if (res === 'otimo' || res === 'bom') confete(res === 'otimo' ? 70 : 30);
    } catch { setErro('Não foi possível registrar a jogada. Confira seu acesso ao Gabinete.'); setFase('escolher'); }
  };
  const divulgar = async (id: string) => { if (!log) return; const c = sala.canais.find((x) => x.id === id); if (!c) return; const ato: Ato = { id: log.id, kind: 'anuncio', at: log.at, year: new Date(log.at).getFullYear(), title: log.manchete, ementa: `${def.emoji} ${def.nome}`, body: RESULTADO[log.res].rotulo + '.', articles: [], by: { uid: sala.uid, name: sala.nome, cargo: sala.cargo } }; const f = await enviarAosCanais([c], ato); setEnvio(f.length ? `⚠️ ${f[0]}` : `Divulgado em ${c.name}.`); };
  const tk = useTick(), r = log ? RESULTADO[log.res] : null;
  return (
    <Cena onClose={onClose} titulo={def.nome}>
      <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.4)' }}>
        <h3>{def.emoji} {def.nome}</h3>
        {fase === 'escolher' && (<>
          <p className="rpg-muted">{def.desc}</p>
          <div className="rpg-esc" role="group" aria-label="Escolhas">{def.escolhas.map((e) => <button key={e.id} type="button" aria-pressed={esc?.id === e.id} onClick={() => { tocar('clique'); setEsc(e); }}><span style={{ fontSize: 28 }}>{e.emoji}</span><b>{e.nome}</b><small>{e.desc}</small>{e.dica && <small style={{ color: '#f3d98b' }}>💡 {e.dica}</small>}</button>)}</div>
          {def.uf && <label className="rpg-lab">Estado<select className="rpg-in" value={uf} onChange={(e) => setUf(e.target.value as UF)}><option value="">Escolha…</option>{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select></label>}
          {precisa && esc && (def.uf ? !!uf : true) && <Fita onCut={() => { setCorte(1); tocar('carimbo'); void executar(); }} />}
          {erro && <p role="alert" style={{ color: '#fca5a5' }}>{erro}</p>}
          {!precisa && <div className="rpg-linhabtn" style={{ marginTop: 12 }}><button className="rpg-btn rpg-btn--ouro" disabled={!esc} onClick={() => void executar()}>▶️ Executar</button></div>}
        </>)}
        {fase === 'rolando' && <div className="rpg-tela" aria-live="polite"><div><div className="rpg-tela__emoji">{def.cena === 'tv' ? '📡' : def.cena === 'mapa' ? '🛰️' : def.cena === 'fita' ? '✂️' : '🗂️'}</div><p style={{ margin: '10px 0 0', fontWeight: 700 }}>{corte ? 'A fita foi cortada!' : def.cena === 'tv' ? '🔴 AO VIVO — as câmeras estão ligadas…' : 'Aguarde o desfecho…'}</p></div></div>}
        {fase === 'fim' && log && r && (<>
          <div className="rpg-tela"><div><div className="rpg-tela__emoji">{def.emoji}</div><p className="rpg-manchete">{log.manchete}</p><span className="rpg-resultado" style={{ color: r.cor }}>{r.emoji} {r.rotulo}</span></div></div>
          <p className="rpg-muted" style={{ marginTop: 10 }}>{tk.on ? `Os efeitos desta jogada entram no motor no tick de ${fmtTick(tickDe(log.at, tk.hora))}.` : log.res === 'ruim' ? 'A aprovação cai e a economia sente o tranco.' : log.res === 'neutro' ? 'Quase nada muda.' : 'A aprovação sobe e os efeitos já entram no motor.'} A manchete saiu no Diário Oficial.</p>
          {envio && <p role="status" className="rpg-muted">{envio}</p>}
          <div className="rpg-linhabtn" style={{ marginTop: 8 }}>{sala.canais.map((c) => <button key={c.id} className="rpg-btn" onClick={() => void divulgar(c.id)}>{c.kind === 'discord' ? '💬' : '🟢'} Divulgar em {c.name}</button>)}<button className="rpg-btn rpg-btn--ouro" onClick={onClose}>Voltar à mesa</button></div>
        </>)}
      </div>
    </Cena>
  );
}

/** corte da fita: arraste a tesoura (ou use o teclado) até o fim */
function Fita({ onCut }: { onCut: () => void }) {
  const [v, setV] = useState(0), [feito, setFeito] = useState(false);
  const mover = (x: number) => { setV(x); if (x >= 96 && !feito) { setFeito(true); onCut(); } };
  return (
    <div style={{ marginTop: 12 }}>
      <p className="rpg-muted" style={{ margin: 0 }}>✂️ Arraste a tesoura até o fim da fita para inaugurar!</p>
      <div className="rpg-fita"><div className="rpg-fita__fio" style={{ clipPath: feito ? 'inset(0 0 0 100%)' : undefined, opacity: feito ? 0 : 1, transition: 'opacity .6s' }} /><span className="rpg-fita__tesoura" style={{ left: `${4 + v * 0.92}%` }} aria-hidden="true">✂️</span>
        <input type="range" min={0} max={100} value={v} aria-label="Cortar a fita" onChange={(e) => mover(+e.target.value)} onTouchStart={() => tocar('papel')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'grab', margin: 0 }} disabled={feito} /></div>
    </div>
  );
}
