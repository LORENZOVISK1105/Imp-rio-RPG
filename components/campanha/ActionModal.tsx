'use client';
import { useMemo, useState } from 'react';
import { pushAction } from '@/lib/actions';
import { CUSTO_VERBA } from '@/lib/eco/catalog';
import { ACTION, TEMAS, resolver, type ActionKind, type LogEntry, type Metrics, type Outcome } from '@/lib/campaign';
import type { Desempenho } from '@/lib/jogo/acoes';
import { temasQuentes } from '@/lib/jogo/conteudo';
import { ELECTION_ID } from '@/lib/firebase';
import { chime, dropSound, errorSound } from '@/lib/sounds';
import { STATES, UFS, type UF } from '@/lib/states';
import type { Candidate } from '@/lib/types';
import { Barra, JOGO_CSS, Modal } from '@/components/jogo/kit';
import { Interacao } from './Interacoes';

const Delta = ({ v, label, good }: { v: number; label: string; good: boolean }) => (
  <span className="mono" style={{ display: 'grid', placeItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,.06)', minWidth: 84, animation: 'jg-pop .5s both' }}><small style={{ opacity: 0.65, fontSize: 10, letterSpacing: '.12em', textTransform: 'uppercase' }}>{label}</small><b style={{ fontSize: 22, color: v === 0 ? '#94a3b8' : (v > 0) === good ? '#34d399' : '#f87171' }}>{v > 0 ? '+' : ''}{v.toFixed(1).replace('.', ',')}</b></span>
);
export interface EcoBridge { camp: number; pay: (v: number, memo: string) => Promise<{ ok: boolean; error?: string }>; receive: (v: number, memo: string) => Promise<{ ok: boolean; error?: string }> }

/**
 * O FLUXO DE UMA AÇÃO: 1) escolher estado/alvo/tema → 2) JOGAR a interação (escrever, escolher, montar…) → 3) o MOTOR analisa o desempenho → 4) resultado explicado.
 * Nada é sorteado. O custo só é cobrado quando a ação é concluída; desistir no meio não custa nada.
 */
export function ActionModal({ kind, uid, actor, self, rivals, all, nameOf, myUf, eco, log, now, ind, meIdeology, escandalos, atras, onClose }: {
  eco?: EcoBridge | null; kind: ActionKind; uid: string; actor?: string; self?: Metrics; rivals: Candidate[]; all: Candidate[]; nameOf: (id: string) => string; myUf?: UF | ''; log: LogEntry[]; now: number;
  ind?: { inflacao: number; desemprego: number; pib: number }; meIdeology?: number; escandalos?: { quem: string; texto: string; forca: number; at: number }[]; atras: boolean; onClose: () => void;
}) {
  const d = ACTION[kind], [uf, setUf] = useState<UF | ''>(myUf ?? ''), [alvo, setAlvo] = useState(''), [tema, setTema] = useState<string>(TEMAS[0]), [stage, setStage] = useState<'cfg' | 'jogo' | 'analise' | 'out'>('cfg'), [out, setOut] = useState<Outcome | null>(null), [err, setErr] = useState('');
  const targets = d.alvo === 'rival' ? rivals : all.filter((c) => c.id !== actor), me = actor ?? '', rank = useMemo(() => Object.entries(temasQuentes(uf || undefined, ind)).sort((a, b) => b[1] - a[1]), [uf, ind]);
  const recentes = log.filter((l) => l.uid === uid && l.kind === kind && now - l.at < 12 * 3_600_000).length, nth = log.filter((l) => l.uid === uid && l.kind === kind).length, custo = eco && d.verba > 0 ? d.verba * CUSTO_VERBA : 0;
  const need = d.uf && !uf ? 'Escolha o estado.' : d.alvo && !alvo ? 'Escolha o alvo.' : '';
  const comecar = () => { if (need) return setErr(need); if (custo && eco!.camp < custo) return setErr(`A conta de campanha tem R$ ${eco!.camp.toLocaleString('pt-BR')} e esta ação custa R$ ${custo.toLocaleString('pt-BR')}.`); setErr(''); setStage('jogo'); };
  const prox = Math.max(0, 1 - Math.abs((meIdeology ?? 0) - 0) / 2);
  const concluir = async (desemp: Desempenho, extra?: { txt?: string; crise?: string }) => {
    const o = resolver({ actor: me, kind, uf: uf || undefined, alvo: alvo || undefined, tema: d.tema || kind === 'ataque' || kind === 'denunciar' ? tema : undefined, recentes, self, nameOf, d: desemp, custoVerba: d.verba });
    const e: LogEntry = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, uid, at: Date.now(), kind, ...(me ? { actor: me } : {}), ...(uf ? { uf } : {}), ...(alvo ? { alvo } : {}), ...(d.tema ? { tema } : {}), out: o, ...(extra?.txt ? { txt: extra.txt.slice(0, 280) } : {}), ...(extra?.crise ? { crise: extra.crise } : {}) };
    setStage('analise');
    try {
      if (custo) { const pg = await eco!.pay(custo, `Campanha: ${d.label}`); if (!pg.ok) { setStage('cfg'); return setErr(pg.error ?? 'Não foi possível pagar a ação.'); } }
      await Promise.all([pushAction(ELECTION_ID, e), new Promise((r) => setTimeout(r, 1800))]);
      if (eco && o.verba > 0) await eco.receive(o.verba * CUSTO_VERBA, `Campanha: ${d.label}`);
      setOut(o); setStage('out'); if (o.flags.some((f) => f === 'gafe' || f === 'bumerangue' || f === 'crise')) errorSound(); else if (o.flags.includes('viral')) chime(); else dropSound();
    } catch { setStage('cfg'); setErr('Não foi possível registrar. A campanha pode ter encerrado ou você está sem permissão.'); }
  };
  const mine = out?.effects.filter((x) => x.id === me || (!me && x.id === alvo)).reduce((a, x) => ({ exp: a.exp + x.exp, apr: a.apr + x.apr, rej: a.rej + x.rej }), { exp: 0, apr: 0, rej: 0 }), victim = out?.effects.find((x) => x.id !== me && x.id !== '' && x.id === alvo && (d.id === 'ataque' || d.id === 'denunciar'));
  const bad = out?.flags.some((f) => f === 'gafe' || f === 'bumerangue' || f === 'crise');
  return (
    <>
      <style>{JOGO_CSS}</style>
      <Modal titulo={d.label} emoji={d.emoji} sub={d.desc} onClose={onClose} travado={stage === 'analise'}>
        {stage === 'cfg' && (
          <div style={{ display: 'grid', gap: 10 }}>
            <p className="mono" style={{ fontSize: 12, opacity: 0.8 }}>⚡ {d.energia} de energia{d.verba > 0 ? (eco ? ` · 💰 R$ ${(d.verba * CUSTO_VERBA).toLocaleString('pt-BR')} da conta de campanha` : ` · 💰 ${d.verba} de verba`) : d.verba < 0 ? ' · 💰 traz dinheiro' : ''} · espera de {d.cooldown} min · risco: {d.risco}{recentes > 0 ? ` · você já fez isso ${recentes}× nas últimas 12 h (o eleitor cansa)` : ''}</p>
            {d.uf && <label className="campo"><span className="campo__rotulo">Estado</span><select className="campo__selecao" value={uf} onChange={(e) => setUf(e.target.value as UF)}><option value="">Escolha…</option>{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select></label>}
            {d.alvo && <label className="campo"><span className="campo__rotulo">{d.alvo === 'rival' ? 'Quem atacar' : 'Candidato'}</span><select className="campo__selecao" value={alvo} onChange={(e) => setAlvo(e.target.value)}><option value="">Escolha…</option>{targets.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.party})</option>)}</select></label>}
            {(d.tema || kind === 'ataque' || kind === 'denunciar') && <label className="campo"><span className="campo__rotulo">Tema</span><select className="campo__selecao" value={tema} onChange={(e) => setTema(e.target.value)}>{TEMAS.map((t) => <option key={t}>{t}</option>)}</select></label>}
            {(d.tema && kind !== 'ataque') && <div className="jg-card"><small style={{ opacity: 0.7 }}>O que {uf ? STATES[uf as UF].name : 'o país'} quer ouvir agora</small>{rank.slice(0, 3).map(([t, v]) => <Barra key={t} rotulo={t} v={v} />)}</div>}
            {err && <p role="alert" style={{ color: '#f87171', fontWeight: 700 }}>{err}</p>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="botao" onClick={onClose}>Cancelar</button><button className="botao botao--primario" style={{ minHeight: 44 }} onClick={comecar}>Começar</button></div>
          </div>)}
        {stage === 'jogo' && <Interacao kind={kind} uf={uf || undefined} tema={tema} alvo={alvo || undefined} alvoNome={alvo ? nameOf(alvo) : 'o rival'} self={self} ind={ind} log={log} uid={uid} actor={actor} nth={nth} atras={atras} proximidade={prox} escandalos={escandalos} now={now} onDone={(dd, ex) => void concluir(dd, ex)} />}
        {stage === 'analise' && (
          <div style={{ display: 'grid', placeItems: 'center', gap: 12, padding: '28px 0' }} aria-live="polite"><div style={{ fontSize: 56, animation: 'jg-spin 1.4s linear infinite' }}>🧠</div><b className="mono" style={{ opacity: 0.85 }}>O motor está analisando o que você fez…</b></div>)}
        {stage === 'out' && out && (
          <div style={{ display: 'grid', gap: 10, animation: 'jg-rise .4s both' }}>
            <div style={{ borderRadius: 12, padding: 14, background: bad ? 'rgba(239,68,68,.14)' : 'rgba(16,185,129,.14)', border: `1px solid ${bad ? '#ef4444' : '#10b981'}` }}>
              <b style={{ fontSize: 20 }}>{out.flags.includes('viral') ? '🚀 ' : bad ? '⚠️ ' : '✅ '}{out.title}</b>
              <p style={{ marginTop: 4 }}>{out.text}</p>{out.crowd ? <p className="mono" style={{ marginTop: 4, opacity: 0.8 }}>Público: {out.crowd.toLocaleString('pt-BR')}</p> : null}
            </div>
            {typeof out.nota === 'number' && <Barra rotulo="Nota do motor para o que você fez" v={out.nota} />}
            {out.porque && <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: 'grid', gap: 2 }}>{out.porque.map((t) => <li key={t} style={{ color: t.startsWith('✔') ? '#86efac' : t.startsWith('✘') ? '#fca5a5' : '#cbd5e1', listStyle: 'none', marginLeft: -18 }}>{t}</li>)}</ul>}
            {mine && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Delta v={mine.exp} label="Conhecimento" good /><Delta v={mine.apr} label="Aprovação" good /><Delta v={mine.rej} label="Rejeição" good={false} />{out.verba > 0 ? <Delta v={out.verba} label="Verba" good /> : null}</div>}
            {victim && <p className="mono" style={{ fontSize: 12, opacity: 0.85 }}>Efeito no alvo: aprovação {victim.apr.toFixed(1)} · rejeição +{victim.rej.toFixed(1)}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="botao botao--primario" style={{ minHeight: 44 }} onClick={onClose}>Continuar</button></div>
          </div>)}
      </Modal>
    </>
  );
}
