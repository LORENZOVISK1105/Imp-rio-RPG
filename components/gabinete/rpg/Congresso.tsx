'use client';
import { useRef, useState } from 'react';
import { protocolarProjeto, votarDerrubada } from '@/lib/actions';
import { newId } from '@/lib/gabinete';
import { CARGO_LABEL, MAX_PROJ, STATUS_LABEL, fmtPrazo, prazoRestante, quorumDerrubar, statusDe, validarProjeto, type Assin, type Decisao, type Mandato, type Projeto, type ProjTipo } from '@/lib/rpg';
import { tocar } from '@/lib/rpgSound';
import { PapelProjeto } from './Documento';
import type { Sala } from './tipos';
import { Artigos, Canetaco, Cena, Medidas, confete, useAgora } from './ui';

export interface DadosCongresso { projetos: Projeto[]; decisoes: Record<string, Decisao>; derrubadas: Record<string, number>; legisladores: number; meusVotos: Set<string> }
const vazio = (tipo: ProjTipo): Pick<Projeto, 'titulo' | 'ementa' | 'justificativa' | 'artigos' | 'medidas' | 'pedido'> => ({ titulo: '', ementa: '', justificativa: '', artigos: tipo === 'pl' ? [''] : [], medidas: [], pedido: '' });

/** GABINETE DO PARLAMENTAR (senador/deputado) e do GOVERNADOR: escreve o projeto (ou ofício), assina e protocola; o envelope voa até o Planalto. */
export function GabineteMandato({ sala, m, d }: { sala: Sala; m: Mandato; d: DadosCongresso }) {
  const now = useAgora(30_000), gov = m.office === 'governador', leg = m.office === 'senador' || m.office === 'deputado';
  const [tipo, setTipo] = useState<ProjTipo | null>(null), [f, setF] = useState(() => vazio('pl')), [passo, setPasso] = useState<'escrever' | 'assinar' | 'enviado'>('escrever'), [erro, setErro] = useState(''), [ver, setVer] = useState<string | null>(null), [voou, setVoou] = useState(false);
  const meus = d.projetos.filter((p) => p.autor.uid === sala.uid), pronto = useRef<Projeto | null>(null);
  const montar = (a: Assin): Projeto => ({ id: newId(), tipo: tipo!, at: Date.now(), autor: { uid: sala.uid, name: sala.nome, cargo: m.office, ...(m.uf ? { uf: m.uf } : {}), ...(m.party ? { party: m.party } : {}) }, titulo: f.titulo.trim(), ementa: f.ementa.trim(), justificativa: f.justificativa.trim(), artigos: f.artigos.map((x) => x.trim()).filter(Boolean), medidas: f.medidas, ...(tipo === 'oficio' ? { pedido: (f.pedido ?? '').trim() } : {}), assinatura: a });
  const rascunho = (): Projeto => ({ ...montar({ nome: sala.nome, estilo: 'saint', seed: 1, at: 0 }) });
  const revisar = () => { const bad = validarProjeto(rascunho()); if (bad) { tocar('erro'); setErro(bad); return; } setErro(''); tocar('papel'); setPasso('assinar'); };
  const protocolar = async (a: Assin) => { const p = montar(a); try { await protocolarProjeto(sala.eid, p); } catch { setErro('Não foi possível protocolar. Você só pode propor depois que a posse for registrada pelo motor.'); return; } pronto.current = p; tocar('sino'); setVoou(true); confete(24); setPasso('enviado'); };
  const nome = (k: ProjTipo) => (k === 'pl' ? 'Projeto de lei' : 'Ofício ao presidente');
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="rpg-cartao">
        <h3>{leg ? '📘 Propor um projeto de lei' : '🏙️ Gabinete do governador'}</h3>
        <p className="rpg-muted">{leg ? 'O texto vai para o gabinete do presidente, que sanciona ou veta em até 72 horas. Sem resposta, vira lei por decurso de prazo. Se for vetado, o Congresso pode derrubar o veto.' : 'Peça ao presidente verbas e ações para o seu estado. Atendido o ofício, o humor do seu estado melhora.'}</p>
        <div className="rpg-linhabtn">
          {leg && <button className="rpg-btn rpg-btn--ouro" onClick={() => { setTipo('pl'); setF(vazio('pl')); setPasso('escrever'); setErro(''); tocar('papel'); }}>📘 Novo projeto de lei</button>}
          {gov && <button className="rpg-btn rpg-btn--ouro" onClick={() => { setTipo('oficio'); setF(vazio('oficio')); setPasso('escrever'); setErro(''); tocar('papel'); }}>📨 Novo ofício ao presidente</button>}
        </div>
      </div>
      {tipo && (
        <Cena onClose={() => { setTipo(null); setVoou(false); }} titulo={nome(tipo)}>
          {passo === 'escrever' && (<>
            <div className="rpg-papel">
              <header className="rpg-papel__cab"><b>{tipo === 'pl' ? '📘 Projeto de lei' : '📨 Ofício'}</b><small>{CARGO_LABEL[m.office]}{m.uf ? ` · ${m.uf}` : ''} · {sala.nome}</small></header>
              <label>Título<input maxLength={MAX_PROJ.titulo} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
              <label>Ementa (resumo)<input maxLength={MAX_PROJ.ementa} value={f.ementa} onChange={(e) => setF({ ...f, ementa: e.target.value })} /></label>
              {tipo === 'oficio' && <label>O que você pede<textarea maxLength={MAX_PROJ.pedido} value={f.pedido} onChange={(e) => setF({ ...f, pedido: e.target.value })} /></label>}
              {tipo === 'pl' && <div style={{ marginTop: 8 }}><b>Artigos</b><Artigos valor={f.artigos} onChange={(v) => setF({ ...f, artigos: v })} max={MAX_PROJ.artigos} limite={MAX_PROJ.artigo} /></div>}
              <label>Justificação <span className="rpg-contador">{f.justificativa.length}/{MAX_PROJ.justificativa}</span><textarea maxLength={MAX_PROJ.justificativa} value={f.justificativa} onChange={(e) => setF({ ...f, justificativa: e.target.value })} /></label>
              <div style={{ marginTop: 14 }}><b style={{ fontFamily: 'Playfair Display, serif' }}>⚙️ O que isto faz de verdade</b><p style={{ margin: '2px 0 0', fontSize: 14, opacity: 0.75 }}>Se virar lei, cada medida mexe na {tipo === 'oficio' ? 'aprovação do seu estado' : 'economia e na aprovação da população'}.</p><Medidas valor={f.medidas} onChange={(v) => setF({ ...f, medidas: v })} so={tipo === 'oficio' ? (x) => !!x.estadual : undefined} /></div>
            </div>
            {erro && <p role="alert" style={{ color: '#fca5a5' }}>{erro}</p>}
            <div className="rpg-linhabtn"><button className="rpg-btn rpg-btn--ouro" onClick={revisar}>🖋️ Ir para a assinatura</button><button className="rpg-btn" onClick={() => setTipo(null)}>Cancelar</button></div>
          </>)}
          {passo === 'assinar' && (<>
            <PapelProjeto p={rascunho()} /><Canetaco nome={sala.nome} rotulo="Assinar e protocolar" aviso="Escreva o seu nome de próprio punho. Depois de protocolado, o texto chega ao gabinete do presidente." onAssinar={protocolar} onCancel={() => setPasso('escrever')} />
            {erro && <p role="alert" style={{ color: '#fca5a5' }}>{erro}</p>}
          </>)}
          {passo === 'enviado' && pronto.current && (<>
            <div className={voou ? 'rpg-env rpg-voa' : 'rpg-env'} style={{ maxWidth: 320, justifySelf: 'center' }} aria-hidden="true"><span className="rpg-selo">📨</span><b>{pronto.current.titulo}</b><small>Rumo ao Palácio do Planalto…</small></div>
            <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.4)' }}><b>✅ Protocolado!</b> O presidente já tem o documento na caixa de entrada.<div className="rpg-linhabtn" style={{ marginTop: 8 }}><button className="rpg-btn rpg-btn--ouro" onClick={() => { setTipo(null); setVoou(false); }}>Voltar ao gabinete</button></div></div>
          </>)}
        </Cena>
      )}
      <div className="rpg-cartao">
        <h3>🗄️ Meus documentos</h3>
        {meus.length === 0 ? <p className="rpg-vazio">Nada protocolado ainda.</p> : <ul className="rpg-lista">{meus.map((p) => { const st = statusDe(p, d.decisoes[p.id], now, { votosDerrubada: d.derrubadas[p.id], legisladores: d.legisladores }), s = STATUS_LABEL[st]; return <li key={p.id}><button type="button" onClick={() => setVer(p.id)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}><b>{p.titulo}</b><br /><span className="rpg-pill" style={{ color: s.cor }}>{s.emoji} {s.t}</span> {st === 'aguardando' && p.tipo === 'pl' && <span className="rpg-muted">prazo {fmtPrazo(prazoRestante(p, now))}</span>}</button></li>; })}</ul>}
      </div>
      {ver && (() => { const p = d.projetos.find((x) => x.id === ver)!; return <Cena onClose={() => setVer(null)} titulo={p.titulo}><PapelProjeto p={p} d={d.decisoes[p.id]} st={statusDe(p, d.decisoes[p.id], Date.now(), { votosDerrubada: d.derrubadas[p.id], legisladores: d.legisladores })} animar={false} /></Cena>; })()}
    </div>
  );
}

/** O PLENÁRIO: leis vetadas esperando o Congresso. Cada parlamentar vota para derrubar o veto; com maioria, a lei entra em vigor. */
export function Plenario({ sala, d, m }: { sala: Sala; d: DadosCongresso; m?: Mandato }) {
  const now = useAgora(30_000), pode = m && (m.office === 'senador' || m.office === 'deputado'), vetadas = d.projetos.filter((p) => p.tipo === 'pl' && d.decisoes[p.id]?.tipo === 'vetou'), need = quorumDerrubar(d.legisladores), [msg, setMsg] = useState('');
  return (
    <div className="rpg-cartao">
      <h3>🏛️ Plenário · vetos</h3><p className="rpg-muted">São {d.legisladores} parlamentar(es) com mandato. Para derrubar um veto é preciso a maioria: {need} voto(s).</p>
      {vetadas.length === 0 ? <p className="rpg-vazio">Nenhum veto em votação.</p> : <ul className="rpg-lista">{vetadas.map((p) => { const n = d.derrubadas[p.id] ?? 0, st = statusDe(p, d.decisoes[p.id], now, { votosDerrubada: n, legisladores: d.legisladores }), meu = d.meusVotos.has(p.id), s = STATUS_LABEL[st];
        return <li key={p.id}><b>{p.titulo}</b> <span className="rpg-muted">por {p.autor.name}</span><br /><span className="rpg-pill" style={{ color: s.cor }}>{s.emoji} {s.t}</span> <span className="rpg-muted">{n}/{need} votos</span><div className="rpg-barra" style={{ margin: '6px 0' }}><i style={{ width: `${Math.min(100, (n / need) * 100)}%`, background: '#a78bfa' }} /></div>
          {d.decisoes[p.id]?.razoes && <p className="rpg-muted" style={{ margin: '0 0 6px' }}>Razões do veto: {d.decisoes[p.id].razoes}</p>}
          {pode && st === 'vetada' && <button className="rpg-btn rpg-btn--ouro" onClick={() => void votarDerrubada(sala.eid, p.id, sala.uid, !meu).then(() => { tocar('martelo'); if (!meu) confete(20); }).catch(() => setMsg('Não foi possível votar.'))}>{meu ? '↩️ Retirar meu voto' : '⚔️ Votar para derrubar o veto'}</button>}</li>; })}</ul>}
      {msg && <p role="alert" style={{ color: '#fca5a5' }}>{msg}</p>}
    </div>
  );
}

