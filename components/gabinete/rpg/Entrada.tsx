'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { decidirProjeto, publishAto } from '@/lib/actions';
import { newId, nextNumber, type Ato } from '@/lib/gabinete';
import { CARGO_CURTO, MEDIDA, STATUS_LABEL, fmtPrazo, prazoRestante, statusDe, type Assin, type Decisao, type Projeto } from '@/lib/rpg';
import { tocar } from '@/lib/rpgSound';
import { fmtTick, tickDe } from '@/lib/tick';
import { useTick } from '@/lib/tickStore';
import { PapelProjeto } from './Documento';
import { enviarAosCanais } from './envio';
import type { Sala } from './tipos';
import { Canetaco, Cena, confete, fotografar, useAgora } from './ui';

export interface DadosEntrada { projetos: Projeto[]; decisoes: Record<string, Decisao>; derrubadas: Record<string, number>; legisladores: number; atos: Ato[] }
/** quantos projetos esperam decisão (para o selo vermelho na mesa) */
export const pendentes = (d: DadosEntrada, now: number) => d.projetos.filter((p) => statusDe(p, d.decisoes[p.id], now, { votosDerrubada: d.derrubadas[p.id], legisladores: d.legisladores }) === 'aguardando').length;

/** CAIXA DE ENTRADA: os projetos do Congresso e os ofícios dos governadores chegam como envelopes lacrados. */
export function Entrada({ sala, d, onClose }: { sala: Sala; d: DadosEntrada; onClose?: () => void }) {
  const now = useAgora(30_000), [aberto, setAberto] = useState<string | null>(null), visto = useRef<Set<string> | null>(null), [novos, setNovos] = useState<string[]>([]);
  useEffect(() => { // projeto que chega com a tela aberta toca o sino e ganha um brilho
    const ids = new Set(d.projetos.map((p) => p.id)); if (visto.current) { const n = [...ids].filter((i) => !visto.current!.has(i)); if (n.length) { tocar('sino'); setNovos((x) => [...x, ...n]); } } visto.current = ids;
  }, [d.projetos]);
  const st = (p: Projeto) => statusDe(p, d.decisoes[p.id], now, { votosDerrubada: d.derrubadas[p.id], legisladores: d.legisladores });
  const pend = d.projetos.filter((p) => st(p) === 'aguardando'), hist = d.projetos.filter((p) => st(p) !== 'aguardando');
  const aberta = d.projetos.find((p) => p.id === aberto);
  return (
    <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.25)' }}>
      <h3>📥 Caixa de entrada</h3>
      {pend.length === 0 ? <p className="rpg-vazio">Nenhum projeto esperando o seu despacho. Quando um senador, deputado ou governador protocolar algo, o envelope chega aqui.</p>
        : <><p className="rpg-muted">Você tem {PRAZO_TXT} para decidir. Passado o prazo sem resposta, a lei é sancionada por decurso de prazo.</p>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))' }}>
            {pend.map((p) => <button key={p.id} type="button" className={`rpg-env ${novos.includes(p.id) ? 'rpg-env--novo' : ''}`} onClick={() => { tocar('papel'); setAberto(p.id); }}>
              <span className="rpg-selo" aria-hidden="true">{p.tipo === 'oficio' ? '📨' : '⚖️'}</span><b>{p.titulo}</b><small>{CARGO_CURTO[p.autor.cargo]} {p.autor.name}{p.autor.uf ? ` · ${p.autor.uf}` : ''}</small><small>⏳ prazo: {fmtPrazo(prazoRestante(p, now))}</small>
            </button>)}
          </div></>}
      {hist.length > 0 && <><h3 style={{ marginTop: 16, fontSize: 16 }}>🗄️ Já despachados</h3><ul className="rpg-lista">{hist.slice(0, 12).map((p) => { const s = STATUS_LABEL[st(p)]; return <li key={p.id}><button type="button" onClick={() => setAberto(p.id)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}><b>{p.titulo}</b><br /><span className="rpg-pill" style={{ color: s.cor }}>{s.emoji} {s.t}</span> <span className="rpg-muted">{p.autor.name}</span></button></li>; })}</ul></>}
      {aberta && <Despacho sala={sala} p={aberta} d={d} status={st(aberta)} onClose={() => setAberto(null)} />}
      {onClose && <button className="rpg-btn" style={{ marginTop: 10 }} onClick={onClose}>Fechar</button>}
    </div>
  );
}
const PRAZO_TXT = '72 horas';

function Despacho({ sala, p, d, status, onClose }: { sala: Sala; p: Projeto; d: DadosEntrada; status: ReturnType<typeof statusDe>; onClose: () => void }) {
  const tk = useTick(), dec = d.decisoes[p.id], [modo, setModo] = useState<'ler' | 'sancionar' | 'vetar' | 'atender' | 'negar'>('ler'), [razoes, setRazoes] = useState(''), [erro, setErro] = useState(''), [sel, setSel] = useState<string[]>([]), [ok, setOk] = useState<{ ato?: Ato; d: Decisao } | null>(null), [falhas, setFalhas] = useState<string[]>([]);
  const foto = useRef<HTMLDivElement>(null), ofi = p.tipo === 'oficio', pend = status === 'aguardando' && !dec;
  const decidir = async (ass: Assin, tipo: Decisao['tipo']) => {
    const at = Date.now(), pres = { uid: sala.uid, name: sala.nome };
    let ato: Ato | undefined;
    if (!ofi) { // a sanção vira Lei no Diário; o veto vira Veto
      const kind = tipo === 'sancionou' ? 'lei' : 'veto', year = new Date().getFullYear();
      ato = { id: newId(), kind, at, year, number: nextNumber(d.atos, kind, year), title: tipo === 'sancionou' ? p.titulo : `Veto ao projeto: ${p.titulo}`, ementa: p.ementa, body: tipo === 'vetou' ? razoes.trim() : '', articles: tipo === 'sancionou' ? p.artigos.filter((a) => a.trim()) : [], by: { uid: sala.uid, name: sala.nome, cargo: sala.cargo }, projetoId: p.id, assinatura: ass, ...(tipo === 'sancionou' && p.medidas.length ? { medidas: p.medidas } : {}), vigencia: tipo === 'sancionou' ? 'Imediata' : undefined };
    }
    const dd: Decisao = { projetoId: p.id, at, tipo, ...(razoes.trim() ? { razoes: razoes.trim() } : {}), assinatura: ass, by: pres, ...(ato ? { atoId: ato.id } : {}) };
    try { if (ato) await publishAto(sala.eid, ato); await decidirProjeto(sala.eid, dd); } catch { setErro('Não foi possível registrar a decisão. Confira se você ainda tem acesso ao Gabinete.'); return; }
    tocar('carimbo'); if (tipo === 'sancionou' || tipo === 'atendeu') confete(); setOk({ ato, d: dd });
    if (sel.length && ato) { await new Promise((r) => setTimeout(r, 450)); const img = foto.current ? await fotografar(foto.current) : undefined; setFalhas(await enviarAosCanais(sala.canais.filter((c) => sel.includes(c.id)), ato, img)); }
  };
  return (
    <Cena onClose={onClose} titulo={p.titulo}>
      {!ok ? <PapelProjeto p={p} d={dec} st={status} /> : <PapelProjeto p={p} d={ok.d} st={statusDe(p, ok.d, Date.now())} />}
      {pend && !ok && modo === 'ler' && (
        <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.35)' }}>
          <p className="rpg-muted" style={{ marginTop: 0 }}>⏳ Prazo: {fmtPrazo(prazoRestante(p, Date.now()))}. {p.medidas.length > 0 && <>Se virar lei: {p.medidas.map((m) => MEDIDA[m]?.emoji).join(' ')} mexe na economia e na aprovação.</>}</p>
          <div className="rpg-linhabtn">
            {ofi ? <><button className="rpg-btn rpg-btn--verde" onClick={() => setModo('atender')}>✅ Atender o pedido</button><button className="rpg-btn rpg-btn--verm" onClick={() => setModo('negar')}>🚫 Negar</button></>
              : <><button className="rpg-btn rpg-btn--verde" onClick={() => setModo('sancionar')}>✍️ Sancionar</button><button className="rpg-btn rpg-btn--verm" onClick={() => setModo('vetar')}>🛑 Vetar</button></>}
            <button className="rpg-btn" onClick={onClose}>Deixar para depois</button>
          </div>
        </div>
      )}
      {pend && !ok && modo !== 'ler' && (
        <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.35)' }}>
          {(modo === 'vetar' || modo === 'negar' || modo === 'atender') && <label className="rpg-lab">{modo === 'vetar' ? 'Razões do veto (obrigatório)' : 'Resposta ao governador (opcional)'}<textarea className="rpg-in" value={razoes} maxLength={300} onChange={(e) => setRazoes(e.target.value)} /></label>}
          {modo === 'sancionar' && sala.canais.length > 0 && <div style={{ margin: '4px 0 8px' }}>{sala.canais.map((c) => <label key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 36 }}><input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} /> {c.kind === 'discord' ? '💬' : '🟢'} Anunciar a sanção em {c.name}</label>)}</div>}
          {erro && <p role="alert" style={{ color: '#fca5a5' }}>{erro}</p>}
          {(modo !== 'vetar' || razoes.trim().length >= 5) ? <Canetaco nome={sala.nome} cor={modo === 'sancionar' || modo === 'atender' ? 'verde' : 'verm'} rotulo={modo === 'sancionar' ? 'Sancionar com o canetaço' : modo === 'vetar' ? 'Vetar com o canetaço' : modo === 'atender' ? 'Atender' : 'Negar'} onAssinar={(a) => decidir(a, modo === 'sancionar' ? 'sancionou' : modo === 'vetar' ? 'vetou' : modo === 'atender' ? 'atendeu' : 'negou')} onCancel={() => setModo('ler')} /> : <><p className="rpg-muted">Escreva as razões do veto para liberar a assinatura.</p><button className="rpg-btn" onClick={() => setModo('ler')}>Cancelar</button></>}
        </div>
      )}
      {ok && <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.35)' }}><b>{ok.d.tipo === 'sancionou' ? (tk.on ? `✅ Lei sancionada e publicada no Diário Oficial. Os efeitos entram em vigor no tick de ${fmtTick(tickDe(ok.d.at, tk.hora))}.` : '✅ Lei sancionada e publicada no Diário Oficial.') : ok.d.tipo === 'vetou' ? '🛑 Veto registrado. O Congresso pode derrubá-lo.' : '📨 Resposta enviada ao governador.'}</b>{falhas.map((f) => <p key={f} role="alert" style={{ color: '#fca5a5', margin: '4px 0' }}>⚠️ {f}</p>)}<div className="rpg-linhabtn" style={{ marginTop: 8 }}><button className="rpg-btn rpg-btn--ouro" onClick={onClose}>Fechar</button></div></div>}
      {ok?.ato && <div aria-hidden="true" data-sem-foto style={{ position: 'fixed', left: -12000, top: 0, width: 760, pointerEvents: 'none' }}><PapelProjeto ref={foto} p={p} d={ok.d} st={statusDe(p, ok.d, Date.now())} animar={false} /></div>}
    </Cena>
  );
}
export const useEntradaMemo = (d: DadosEntrada) => useMemo(() => d, [d]);
