'use client';
import { useAuth } from '@/lib/auth';
import { votarConsulta } from '@/lib/actions';
import type { ConsultaVotos } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { KIND, numeral, type Ato } from '@/lib/gabinete';
import { useState } from 'react';
import { EstruturaView } from './Estrutura';

/** O ATO como aparece no Diário Oficial do site: papel timbrado, número, ementa, artigos, assinatura — e, na consulta popular, o placar ao vivo. */
export function AtoView({ ato, votos, now }: { ato: Ato; votos?: ConsultaVotos[string]; now: number }) {
  const { user } = useAuth(), k = KIND[ato.kind], [busy, setBusy] = useState(false);
  const v = Object.values(votos ?? {}), n = { sim: v.filter((x) => x === 'sim').length, nao: v.filter((x) => x === 'nao').length, abs: v.filter((x) => x === 'abs').length }, tot = n.sim + n.nao + n.abs, meu = user ? votos?.[user.uid] : undefined, aberta = !!ato.consulta && now < ato.consulta.ate;
  const votar = async (x: 'sim' | 'nao' | 'abs') => { if (!user || busy) return; setBusy(true); try { await votarConsulta(ELECTION_ID, ato.id, user.uid, x); } finally { setBusy(false); } };
  const pct = (a: number) => (tot ? Math.round((a / tot) * 100) : 0);
  return (
    <article id={ato.id} className="cartao-jogo" style={{ borderTop: `4px solid ${k.hex}`, scrollMarginTop: 90 }}>
      <div className="cartao-jogo__corpo" style={{ display: 'grid', gap: 10 }}>
        <header style={{ textAlign: 'center', borderBottom: '1px solid rgba(128,128,128,.3)', paddingBottom: 8 }}>
          <p className="mono" style={{ fontSize: 11, letterSpacing: '.24em', textTransform: 'uppercase', opacity: 0.7 }}>República · Gabinete Presidencial</p>
          <h2 style={{ fontSize: 14, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: k.hex }}>{k.emoji} {numeral(ato)}</h2>
          <p className="mono" style={{ fontSize: 11, opacity: 0.6 }}>{new Date(ato.at).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}</p>
        </header>
        {ato.image && <img src={ato.image} alt="" style={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: 8 }} referrerPolicy="no-referrer" />}
        <h3 style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>{ato.title}</h3>
        {ato.ementa && <p style={{ fontStyle: 'italic', opacity: 0.85, marginLeft: 'auto', maxWidth: '70%' }}>{ato.ementa}</p>}
        {ato.pessoa && <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 10, borderRadius: 10, background: 'rgba(128,128,128,.12)' }}>{ato.pessoa.photo ? <img src={ato.pessoa.photo} alt="" width={56} height={56} style={{ borderRadius: '50%', objectFit: 'cover' }} /> : <span className="retrato retrato--grande"><span className="retrato__iniciais">{ato.pessoa.name.slice(0, 2).toUpperCase()}</span></span>}<div><b>{ato.pessoa.name}</b><div style={{ opacity: 0.8 }}>{ato.pessoa.cargo}</div></div></div>}
        {ato.body && <div style={{ whiteSpace: 'pre-wrap' }}>{ato.body.replace(/\*\*/g, '')}</div>}
        {ato.articles.filter((a) => a.trim()).map((a, i) => <p key={i}><b>Art. {i + 1}º</b> {a}</p>)}
        <EstruturaView ato={ato} />
        {ato.vigencia && <p className="mono" style={{ fontSize: 12 }}>⏳ Vigência: {ato.vigencia}</p>}
        {ato.consulta && (
          <div style={{ border: `1px solid ${k.hex}66`, borderRadius: 10, padding: 12, display: 'grid', gap: 8 }}>
            <b>🗳️ {ato.consulta.pergunta}</b>
            {(['sim', 'nao', 'abs'] as const).map((x) => <div key={x} style={{ display: 'grid', gap: 2 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{x === 'sim' ? 'Sim' : x === 'nao' ? 'Não' : 'Abstenção'}{meu === x ? ' ✔ (seu voto)' : ''}</span><b className="mono">{pct(n[x])}% · {n[x]}</b></div><div style={{ height: 8, borderRadius: 4, background: 'rgba(128,128,128,.25)', overflow: 'hidden' }}><div style={{ width: `${pct(n[x])}%`, height: '100%', background: x === 'sim' ? '#34d399' : x === 'nao' ? '#f87171' : '#94a3b8', transition: 'width .5s' }} /></div></div>)}
            {aberta ? <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{(['sim', 'nao', 'abs'] as const).map((x) => <button key={x} type="button" className={`botao botao--pequeno${meu === x ? ' botao--primario' : ''}`} disabled={busy} onClick={() => void votar(x)}>{x === 'sim' ? 'Sim' : x === 'nao' ? 'Não' : 'Abster-me'}</button>)}<small className="mono" style={{ alignSelf: 'center' }}>Até {new Date(ato.consulta.ate).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · você pode mudar o voto</small></div> : <small className="mono">Consulta encerrada · {tot} resposta{tot === 1 ? '' : 's'}</small>}
          </div>
        )}
        <footer style={{ borderTop: '1px solid rgba(128,128,128,.3)', paddingTop: 8, textAlign: 'right' }}><span style={{ fontFamily: 'cursive', fontSize: 22 }}>{ato.by.name}</span><div className="mono" style={{ fontSize: 11, opacity: 0.7 }}>{ato.by.cargo}</div></footer>
      </div>
    </article>
  );
}
