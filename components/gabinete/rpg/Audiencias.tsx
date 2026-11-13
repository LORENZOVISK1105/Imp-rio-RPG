'use client';
import { useState } from 'react';
import { abrirAudiencia, encerrarAudiencia, enviarProposta, julgarProposta } from '@/lib/actions';
import { newId } from '@/lib/gabinete';
import { MAX_PROPOSTA, TEMAS_AUD, fmtPrazo, type Audiencia, type Proposta, type Veredito } from '@/lib/rpg';
import { tocar } from '@/lib/rpgSound';
import type { Rascunho } from './Papelada';
import type { Sala } from './tipos';
import { Carimbo, confete, useAgora } from './ui';

export interface DadosAud { audiencias: Audiencia[]; propostas: Proposta[]; vereditos: Veredito[] }
const ver = (d: DadosAud, p: Proposta) => d.vereditos.find((v) => v.propostaId === p.id && v.audId === p.aud);

/** A PÁGINA DO CADERNO: uma proposta do povo, escrita “à mão”, com carimbo de acatada/rejeitada. */
function Pagina({ p, v, children }: { p: Proposta; v?: Veredito; children?: React.ReactNode }) {
  return (
    <article className="rpg-caderno" aria-label={`Proposta de ${p.name}`}>
      {v && <Carimbo cor={v.aceita ? 'verde' : 'verm'}>{v.aceita ? 'Acatada' : 'Rejeitada'}</Carimbo>}
      <h4 style={{ paddingRight: v ? 110 : 0 }}>{p.titulo}</h4>
      <p>{p.texto}</p>
      <p className="rpg-caderno__meta">{p.name}{p.uf ? ` · ${p.uf}` : ''} · {p.tema}</p>
      {v?.nota && <p style={{ color: v.aceita ? '#14783f' : '#b01515' }}>↳ {v.nota}</p>}
      {children}
    </article>
  );
}

/** AUDIÊNCIAS POPULARES — o presidente abre, o povo propõe, ele acata ou rejeita no caderno. */
export function AudienciasPresidente({ sala, d, onDecreto }: { sala: Sala; d: DadosAud; onDecreto: (r: Rascunho) => void }) {
  const now = useAgora(15_000), [tema, setTema] = useState<string>(TEMAS_AUD[0]), [pergunta, setPergunta] = useState(''), [horas, setHoras] = useState(24), [msg, setMsg] = useState(''), [sel, setSel] = useState<string | null>(null), [notas, setNotas] = useState<Record<string, string>>({});
  const abrir = async () => {
    if (pergunta.trim().length < 8) { setMsg('Escreva a pergunta que o povo vai responder (mín. 8 letras).'); return; }
    const at = Date.now(), a: Audiencia = { id: newId(), at, ate: at + horas * 3_600_000, tema, pergunta: pergunta.trim().slice(0, 160), por: { uid: sala.uid, name: sala.nome } };
    try { await abrirAudiencia(sala.eid, a); tocar('sino'); setPergunta(''); setMsg('Audiência aberta! O povo já pode enviar propostas na tela do Gabinete.'); setSel(a.id); } catch { setMsg('Não foi possível abrir a audiência.'); }
  };
  const julgar = async (p: Proposta, aceita: boolean) => { try { await julgarProposta(sala.eid, { propostaId: p.id, audId: p.aud, aceita, ...(notas[p.id]?.trim() ? { nota: notas[p.id].trim().slice(0, MAX_PROPOSTA.nota) } : {}), at: Date.now() }); tocar('carimbo'); if (aceita) confete(14); } catch { setMsg('Não foi possível registrar o veredito.'); } };
  const aud = d.audiencias.find((a) => a.id === sel) ?? null, props = aud ? d.propostas.filter((p) => p.aud === aud.id) : [];
  return (
    <div className="rpg-grid2">
      <div className="rpg-cartao">
        <h3>🗣️ Abrir audiência popular</h3><p className="rpg-muted">Faça uma pergunta ao povo. Quem joga envia propostas; no caderno você acata ou rejeita cada uma. Acatar rende aprovação; ignorar tudo, não.</p>
        <label className="rpg-lab">Tema<select className="rpg-in" value={tema} onChange={(e) => setTema(e.target.value)}>{TEMAS_AUD.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="rpg-lab">Pergunta ao povo<input className="rpg-in" maxLength={160} value={pergunta} onChange={(e) => setPergunta(e.target.value)} placeholder="Como melhorar o transporte público?" /></label>
        <label className="rpg-lab">Duração<select className="rpg-in" value={horas} onChange={(e) => setHoras(+e.target.value)}>{[6, 12, 24, 48, 72].map((h) => <option key={h} value={h}>{h} horas</option>)}</select></label>
        {msg && <p role="status" className="rpg-muted">{msg}</p>}
        <div className="rpg-linhabtn" style={{ marginTop: 10 }}><button className="rpg-btn rpg-btn--ouro" onClick={() => void abrir()}>📢 Abrir audiência</button></div>
        <h3 style={{ marginTop: 18, fontSize: 16 }}>Audiências</h3>
        {d.audiencias.length === 0 ? <p className="rpg-vazio">Nenhuma ainda.</p> : <ul className="rpg-lista">{d.audiencias.map((a) => { const aberta = now < a.ate, n = d.propostas.filter((p) => p.aud === a.id).length; return <li key={a.id}><button type="button" onClick={() => setSel(a.id)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }} aria-pressed={sel === a.id}><b>{a.pergunta}</b><br /><span className="rpg-pill" style={{ color: aberta ? '#34d399' : '#94a3b8' }}>{aberta ? `🟢 aberta · ${fmtPrazo(a.ate - now)}` : '⚪ encerrada'}</span> <span className="rpg-muted">{a.tema} · {n} proposta(s)</span></button></li>; })}</ul>}
      </div>
      <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.2)' }}>
        <h3>📒 Caderno de propostas</h3>
        {!aud ? <p className="rpg-vazio">Escolha uma audiência para abrir o caderno.</p> : (
          <>
            <p className="rpg-muted"><b>{aud.pergunta}</b> · {now < aud.ate ? <>termina em {fmtPrazo(aud.ate - now)}</> : 'encerrada'}</p>
            {now < aud.ate && <button className="rpg-btn" onClick={() => void encerrarAudiencia(sala.eid, aud, Date.now())} style={{ marginBottom: 8 }}>⏹️ Encerrar agora</button>}
            {props.length === 0 ? <p className="rpg-vazio">Ainda ninguém enviou propostas.</p> : <div style={{ display: 'grid', gap: 14 }}>{props.map((p) => {
              const v = ver(d, p);
              return <Pagina key={p.id} p={p} v={v}>
                {!v ? <div style={{ marginTop: 8 }}><input className="rpg-in" style={{ background: 'rgba(255,255,255,.6)', color: '#1c2433' }} maxLength={MAX_PROPOSTA.nota} placeholder="Anotação para o autor (opcional)" value={notas[p.id] ?? ''} onChange={(e) => setNotas({ ...notas, [p.id]: e.target.value })} aria-label="Anotação" />
                  <div className="rpg-linhabtn" style={{ marginTop: 6 }}><button className="rpg-btn rpg-btn--verde" onClick={() => void julgar(p, true)}>✅ Acatar</button><button className="rpg-btn rpg-btn--verm" onClick={() => void julgar(p, false)}>🚫 Rejeitar</button></div></div>
                  : v.aceita && <button className="rpg-btn" style={{ marginTop: 6 }} onClick={() => onDecreto({ kind: 'decreto', title: p.titulo, ementa: `Atende à proposta popular de ${p.name}.`, body: p.texto, articles: [p.texto.slice(0, 340)] })}>📜 Transformar em decreto</button>}
              </Pagina>;
            })}</div>}
          </>
        )}
      </div>
    </div>
  );
}

/** Para qualquer cidadão: as audiências abertas e o formulário “escreva a sua proposta” no caderno. */
export function AudienciasCidadao({ sala, d, titulo = true }: { sala: Sala; d: DadosAud; titulo?: boolean }) {
  const now = useAgora(15_000), abertas = d.audiencias.filter((a) => now < a.ate), [tema, setTema] = useState<string>(TEMAS_AUD[0]), [t, setT] = useState(''), [x, setX] = useState(''), [aud, setAud] = useState<string>(''), [msg, setMsg] = useState('');
  const alvo = abertas.find((a) => a.id === aud) ?? abertas[0], minhas = alvo ? d.propostas.filter((p) => p.aud === alvo.id && p.uid === sala.uid) : [];
  const enviar = async () => {
    if (!alvo) return; if (t.trim().length < 4 || x.trim().length < 10) { setMsg('Dê um título e explique a sua ideia (mín. 10 letras).'); return; }
    const slot: 1 | 2 = minhas.some((p) => p.id.endsWith('_1')) ? 2 : 1; if (minhas.length >= 2) { setMsg('Você já enviou as 2 propostas desta audiência.'); return; }
    const p: Proposta = { id: `${sala.uid}_${slot}`, aud: alvo.id, uid: sala.uid, name: sala.nome, uf: sala.dir.find((e) => e.uid === sala.uid)?.uf, at: Date.now(), titulo: t.trim().slice(0, MAX_PROPOSTA.titulo), texto: x.trim().slice(0, MAX_PROPOSTA.texto), tema };
    try { await enviarProposta(sala.eid, p, slot); tocar('papel'); setT(''); setX(''); setMsg('Proposta entregue no caderno do presidente! ✍️'); } catch { setMsg('Não foi possível enviar (a audiência pode ter acabado).'); }
  };
  return (
    <div className="rpg" style={{ display: 'grid', gap: 12 }}>
      {titulo && <h3 style={{ margin: 0, fontFamily: 'Playfair Display, serif' }}>🗣️ Audiências populares</h3>}
      {abertas.length === 0 ? <p className="rpg-muted">Nenhuma audiência aberta agora. Quando o presidente abrir uma, você poderá enviar propostas aqui.</p> : (
        <div className="rpg-cartao">
          {abertas.length > 1 && <label className="rpg-lab">Audiência<select className="rpg-in" value={alvo?.id} onChange={(e) => setAud(e.target.value)}>{abertas.map((a) => <option key={a.id} value={a.id}>{a.pergunta}</option>)}</select></label>}
          <p style={{ margin: '4px 0' }}><b>{alvo.pergunta}</b><br /><span className="rpg-muted">Tema: {alvo.tema} · termina em {fmtPrazo(alvo.ate - now)}</span></p>
          {minhas.length < 2 ? <>
            <label className="rpg-lab">Tema<select className="rpg-in" value={tema} onChange={(e) => setTema(e.target.value)}>{TEMAS_AUD.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label className="rpg-lab">Título da proposta<input className="rpg-in" maxLength={MAX_PROPOSTA.titulo} value={t} onChange={(e) => setT(e.target.value)} /></label>
            <label className="rpg-lab">Sua ideia ({x.length}/{MAX_PROPOSTA.texto})<textarea className="rpg-in" maxLength={MAX_PROPOSTA.texto} value={x} onChange={(e) => setX(e.target.value)} /></label>
            <div className="rpg-linhabtn" style={{ marginTop: 10 }}><button className="rpg-btn rpg-btn--ouro" onClick={() => void enviar()}>✍️ Enviar ao caderno</button></div></> : <p className="rpg-muted">Você já usou as 2 propostas desta audiência.</p>}
          {msg && <p role="status" className="rpg-muted">{msg}</p>}
        </div>
      )}
      {d.propostas.filter((p) => p.uid === sala.uid).length > 0 && <div style={{ display: 'grid', gap: 12 }}><b>Suas propostas</b>{d.propostas.filter((p) => p.uid === sala.uid).map((p) => <Pagina key={p.id} p={p} v={ver(d, p)} />)}</div>}
    </div>
  );
}
