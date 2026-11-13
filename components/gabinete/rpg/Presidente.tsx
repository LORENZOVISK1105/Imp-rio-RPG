'use client';
import { useEffect, useState } from 'react';
import { numeral, type Ato } from '@/lib/gabinete';
import { useGoverno$ } from '@/lib/rpgStore';
import { mudo, setMudo, tocar } from '@/lib/rpgSound';
import { Acoes } from './Acoes';
import { AudienciasPresidente } from './Audiencias';
import { PapelAto } from './Documento';
import { Entrada, pendentes } from './Entrada';
import { Painel } from './Painel';
import { Papelada, type Rascunho } from './Papelada';
import type { Sala } from './tipos';
import { Brasao, Cena, Medidor, useAgora } from './ui';

type Aba = 'entrada' | 'audiencias' | 'acoes' | 'painel' | 'arquivo';
/** O GABINETE DO PRESIDENTE: a sala, a placa de latão, o medidor de aprovação e os objetos da mesa. */
export function Presidente({ sala }: { sala: Sala }) {
  const now = useAgora(1000), g = useGoverno$(now), [aba, setAba] = useState<Aba | null>('entrada'), [papel, setPapel] = useState<Rascunho | null | false>(false), [m, setM] = useState(false), [ver, setVer] = useState<Ato | null>(null);
  useEffect(() => setM(mudo()), []);
  const pend = pendentes({ projetos: g.projetos, decisoes: g.decisoes, derrubadas: g.derrubadas, legisladores: g.legisladores, atos: g.atos }, now);
  const abrir = (a: Aba) => { tocar('clique'); setAba(aba === a ? null : a); };
  const obj = (a: Aba, e: string, t: string, s: string, badge?: number) => <button key={a} type="button" className="rpg-obj" aria-pressed={aba === a} onClick={() => abrir(a)}>{!!badge && <span className="rpg-badge" aria-label={`${badge} pendente(s)`}>{badge}</span>}<span className="rpg-obj__e" aria-hidden="true">{e}</span><span className="rpg-obj__t">{t}</span><span className="rpg-obj__s">{s}</span></button>;
  const meusAtos = g.atos.filter((a) => a.by.uid === sala.uid || sala.admin).slice(0, 30);
  return (
    <div className="rpg">
      <section className="rpg-sala" aria-label="Gabinete presidencial">
        <button type="button" className="rpg-som" aria-label={m ? 'Ligar sons' : 'Silenciar sons'} aria-pressed={m} onClick={() => { setMudo(!m); setM(!m); }}>{m ? '🔇' : '🔊'}</button>
        <div className="rpg-topo">
          <div className="rpg-placa"><span className="rpg-brasao"><Brasao className="rpg-papel__brasao" /></span><div className="rpg-placa__txt"><div className="rpg-placa__cargo">{sala.cargo}</div><h2 className="rpg-placa__nome">{sala.nome}</h2><p className="rpg-placa__sub">Palácio do Planalto · Gabinete Presidencial</p></div></div>
          <Medidor v={g.aprov.geral} tendencia={g.aprov.tendencia} />
        </div>
        <div className="rpg-mesa" role="group" aria-label="Objetos da mesa">
          {obj('entrada', '📥', 'Caixa de entrada', 'Leis e ofícios', pend)}
          <button type="button" className="rpg-obj" onClick={() => { tocar('papel'); setPapel(null); }}><span className="rpg-obj__e" aria-hidden="true">🖋️</span><span className="rpg-obj__t">Papelada</span><span className="rpg-obj__s">Decretos, leis, MPs…</span></button>
          {obj('acoes', '⭐', 'Ações de governo', 'Jogadas épicas')}
          {obj('audiencias', '🗣️', 'Audiências', 'Caderno do povo')}
          {obj('painel', '📊', 'Painel', 'Aprovação e economia')}
          {obj('arquivo', '🗄️', 'Arquivo', 'Atos assinados')}
        </div>
      </section>
      <div className="rpg-palco">
        {aba === 'entrada' && <Entrada sala={sala} d={{ projetos: g.projetos, decisoes: g.decisoes, derrubadas: g.derrubadas, legisladores: g.legisladores, atos: g.atos }} />}
        {aba === 'audiencias' && <AudienciasPresidente sala={sala} d={{ audiencias: g.audiencias, propostas: g.propostas, vereditos: g.vereditos }} onDecreto={(r) => setPapel(r)} />}
        {aba === 'acoes' && <Acoes sala={sala} logs={g.acoes} aprov={g.aprov} ind={g.ind} />}
        {aba === 'painel' && <Painel aprov={g.aprov} serie={g.serie} ind={g.ind} efeitos={g.efeitos} now={now} unit={g.unit} acoes={g.acoes} />}
        {aba === 'arquivo' && (
          <div className="rpg-cartao"><h3>🗄️ Arquivo de atos</h3>{meusAtos.length === 0 ? <p className="rpg-vazio">Nenhum ato assinado ainda.</p> : <ul className="rpg-lista">{meusAtos.map((a) => <li key={a.id}><button type="button" onClick={() => { tocar('papel'); setVer(a); }} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}><b>{numeral(a)}</b> · {a.title}<br /><span className="rpg-muted">{new Date(a.at).toLocaleString('pt-BR')}{a.medidas?.length ? ` · ${a.medidas.length} medida(s)` : ''}</span></button></li>)}</ul>}</div>
        )}
      </div>
      {papel !== false && <Papelada sala={sala} atos={g.atos} inicial={papel ?? undefined} onClose={() => setPapel(false)} />}
      {ver && <Cena onClose={() => setVer(null)} titulo={ver.title}><PapelAto ato={ver} animar={false} /></Cena>}
    </div>
  );
}
