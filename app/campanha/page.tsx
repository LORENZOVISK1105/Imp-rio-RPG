'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { fmtDT } from '@/lib/calendarFmt';
import { ACTIONS, ACTION, ENERGY_MAX, campaignOpinion, canDo, logEfetivo, metricsOf, resourcesOf, type ActionKind } from '@/lib/campaign';
import { useTick } from '@/lib/tickStore';
import { fmtTick, tickDe } from '@/lib/tick';
import { candidateId } from '@/lib/candidacy';
import { STAGE_LABEL, stageAt } from '@/lib/cronograma';
import { useCampanha, useCandidacies, useDirectory } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { fmtDur } from '@/lib/format';
import { useProfile } from '@/lib/profile';
import { OFFICE_LABEL } from '@/lib/seats';
import { STATES } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import type { Candidate } from '@/lib/types';
import { ActionModal } from '@/components/campanha/ActionModal';
import { CUSTO_VERBA, FUNDO } from '@/lib/eco/catalog';
import { brl, useEco } from '@/lib/useEco';
import { useFx } from '@/lib/eco/fx';
import { Aviso, Cabecalho, Cartao, Vazio } from '@/components/ui2/kit';
import { Santinho } from '@/components/ui2/Santinho';

const CSS = `@keyframes cp-fade{from{opacity:0}to{opacity:1}}@keyframes cp-rise{from{opacity:0;transform:translateY(16px) scale(.97)}to{opacity:1;transform:none}}@keyframes cp-pop{0%{transform:scale(.4);opacity:0}70%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}@keyframes cp-spin{to{transform:rotate(360deg)}}@keyframes cp-glow{0%,100%{box-shadow:0 0 0 rgba(250,204,21,0)}50%{box-shadow:0 0 26px rgba(250,204,21,.35)}}.cp-card{transition:transform .18s,border-color .18s}.cp-card:not(:disabled):hover{transform:translateY(-3px);border-color:#facc15!important}`;
const Ring = ({ v, label, color, inv }: { v: number; label: string; color: string; inv?: boolean }) => { const r = 38, c = 2 * Math.PI * r, tone = inv ? (v > 35 ? '#f87171' : color) : color; return (
  <div style={{ display: 'grid', placeItems: 'center', gap: 4 }}><svg viewBox="0 0 100 100" width={96} height={96} role="img" aria-label={`${label}: ${v.toFixed(0)}%`}><circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="9" /><circle cx="50" cy="50" r={r} fill="none" stroke={tone} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} transform="rotate(-90 50 50)" style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)' }} /><text x="50" y="56" textAnchor="middle" fontSize="22" fontWeight="800" fill="#fff" className="mono">{v.toFixed(0)}</text></svg><small className="mono" style={{ fontSize: 10, letterSpacing: '.12em', textTransform: 'uppercase', opacity: 0.75 }}>{label}</small></div>); };

/** QG DE CAMPANHA — cada ação custa energia/verba e muda o conhecimento, a aprovação e a rejeição; o motor lê tudo e usa no voto simulado do dia da eleição. */
export default function Campanha() {
  const { user } = useAuth(), profile = useProfile(user?.uid), { meta, now, races, cmap, offices, engine } = useApuracao(), log = useCampanha(ELECTION_ID), tk = useTick(), logE = useMemo(() => logEfetivo(log, now, tk), [log, now, tk.on, tk.hora]), cands = useCandidacies(ELECTION_ID, user?.uid, true), dir = useDirectory(true);
  const eco = useEco(), fx = useFx((x) => x.show), [open, setOpen] = useState<ActionKind | null>(null), mineC = cands.find((c) => c.uid === user?.uid && c.status === 'deferida'), me = mineC ? candidateId(mineC) : undefined;
  const st = stageAt(meta, now, engine?.config.schedule.countEnd), aberta = !!meta && now >= meta.campStart && now < meta.voteStart, from = meta?.campStart ?? now;
  const ids = useMemo(() => { const s = new Set<string>(races.presidente.map((c) => c.id)); if (mineC?.uf) [...(races[mineC.office === 'governador' ? 'governador' : mineC.office === 'senador' ? 'senador' : 'deputado']?.[mineC.uf] ?? [])].forEach((c) => s.add(c.id)); return s; }, [races, mineC]);
  const list = Object.values(cmap).filter((c) => ids.has(c.id)), res = user ? resourcesOf(log, user.uid, now, from) : { energia: 0, verba: 0 }, selfM = me ? metricsOf(logE, me, now) : undefined;
  const rivals = useMemo<Candidate[]>(() => { if (!mineC) return []; const l = mineC.office === 'presidente' ? races.presidente : races[mineC.office]?.[mineC.uf!] ?? []; return l.filter((c) => c.id !== me); }, [mineC, races, me]);
  const nameOf = (id: string) => cmap[id]?.name ?? 'o candidato', op = useMemo(() => campaignOpinion(logE, races, now), [logE, races, now]);
  const proj = useMemo(() => { const l = races.presidente, z = l.reduce((a, c) => a + Math.exp(2 * (op.momentum[c.id] ?? 0)), 0) || 1; return Object.fromEntries(l.map((c) => [c.id, (100 * Math.exp(2 * (op.momentum[c.id] ?? 0))) / z])); }, [races, op]);
  const mine = ACTIONS.filter((a) => (mineC ? true : a.para === 'eleitor') && (a.para === 'eleitor' || !!mineC)), who = (uid: string, actor?: string) => (actor ? cmap[actor]?.name : dir.find((d) => d.uid === uid)?.name) ?? 'Alguém';
  const nth = (k: ActionKind) => log.filter((l) => l.uid === user?.uid && l.kind === k).length;
  return (
    <>
      <style>{CSS}</style>
      <Cabecalho titulo="Campanha" acoes={<Link className="botao" href="/eleicoes/candidatos">Candidatos</Link>} />
      {!meta ? <Aviso>O cronograma ainda não foi definido.</Aviso> : <Aviso tipo={aberta ? 'sucesso' : 'info'}>{STAGE_LABEL[st]} · campanha de <b>{fmtDT(meta.campStart)}</b> até <b>{fmtDT(meta.campEnd)}</b>{aberta && <> · a urna abre em <b className="mono">{fmtDur(meta.voteStart - now)}</b></>}. {aberta ? 'Tudo que você faz aqui é lido pelo motor e pesa no voto.' : 'As ações só funcionam durante a campanha.'}</Aviso>}
      {mineC && me && selfM ? (
        <section style={{ borderRadius: 18, overflow: 'hidden', border: `1px solid ${mineC.color}66`, background: `linear-gradient(135deg, ${mineC.color}33, #0b0e13 60%)`, padding: 18, display: 'grid', gap: 16, marginBottom: 14, animation: 'cp-rise .5s both' }}>
          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', alignItems: 'center' }}>
            <Santinho name={mineC.name} number={mineC.number} party={mineC.party} partyName={mineC.partyName} color={mineC.color} photo={mineC.thumb || profile?.thumb} office={mineC.office} uf={mineC.uf} slogan={mineC.slogan} vice={mineC.vice} status="SUA CAMPANHA" />
            <div style={{ display: 'flex', gap: 14, justifyContent: 'space-around', flexWrap: 'wrap' }}><Ring v={selfM.know} label="Conhecimento" color="#60a5fa" /><Ring v={selfM.approval} label="Aprovação" color="#34d399" /><Ring v={selfM.rejection} label="Rejeição" color="#f87171" inv /></div>
          </div>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))' }}>
            <div><small className="mono" style={{ opacity: 0.75 }}>⚡ ENERGIA {res.energia.toFixed(0)}/{ENERGY_MAX}</small><div style={{ height: 12, borderRadius: 8, background: 'rgba(255,255,255,.1)', overflow: 'hidden', marginTop: 4 }}><div style={{ width: `${res.energia}%`, height: '100%', background: res.energia < 25 ? '#ef4444' : 'linear-gradient(90deg,#facc15,#22c55e)', transition: 'width .8s' }} /></div><small style={{ opacity: 0.6 }}>volta 8 por hora</small></div>
            <div><small className="mono" style={{ opacity: 0.75 }}>💰 {eco.enabled && eco.p ? 'CONTA DE CAMPANHA' : 'VERBA'}</small><p style={{ fontSize: 26, fontWeight: 800 }} className="mono">{eco.enabled && eco.p ? brl(eco.p.camp, 0) : res.verba}</p></div>
            {mineC.office === 'presidente' && <div><small className="mono" style={{ opacity: 0.75 }}>📈 TENDÊNCIA (estimativa)</small><p style={{ fontSize: 26, fontWeight: 800 }} className="mono">{(proj[me] ?? 0).toFixed(1).replace('.', ',')}%</p></div>}
          </div>
        </section>
      ) : (
        <Cartao titulo="Você é cabo eleitoral" rotulo="Participe sem ser candidato">
          <p>Quem não é candidato também influencia: divulgue, faça militância ou denuncie. <b>⚡ {res.energia.toFixed(0)}/{ENERGY_MAX}</b> de energia. Quer disputar? <Link href="/candidatura"><b>Registre a sua candidatura</b></Link>.</p>
        </Cartao>
      )}
      {eco.enabled && mineC && (
        <Cartao titulo="Financiamento da campanha" rotulo="Dinheiro de verdade">
          {!eco.p ? <p>Abra a sua carteira em <Link href="/eco"><b>Economia</b></Link> para receber o fundo eleitoral e pagar a campanha.</p> : (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {!eco.p.fundo && <button type="button" className="botao botao--primario" disabled={eco.busy} onClick={() => void eco.go({ t: 'fundo', valor: FUNDO[mineC.office] ?? 0 }).then((r) => r.ok && fx('coins', 'Fundo eleitoral', { sub: brl(FUNDO[mineC.office] ?? 0, 0) }))}>Receber o fundo eleitoral ({brl(FUNDO[mineC.office] ?? 0, 0)})</button>}
              <Link className="botao" href="/eco/banco">Transferir da conta pessoal / pedir doações (Pix)</Link>
              <small style={{ opacity: 0.75 }}>Cada ponto de verba vale {brl(CUSTO_VERBA, 0)}. Quem não tem dinheiro, pede empréstimo ou doação.</small>
            </div>)}
        </Cartao>
      )}
      <Cartao titulo="Ações" rotulo={mineC ? 'Faça a sua campanha' : 'Ajude um candidato'}>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 230px), 1fr))' }}>
          {mine.map((a) => { const dinheiro = eco.enabled && !!eco.p, falta = dinheiro && a.verba > 0 && (eco.p!.camp < a.verba * CUSTO_VERBA), why = !aberta ? 'Fora da campanha' : user ? (canDo(dinheiro ? { ...a, verba: 0 } : a, log, user.uid, now, from) ?? (falta ? `Falta dinheiro (R$ ${(a.verba * CUSTO_VERBA).toLocaleString('pt-BR')})` : null)) : 'Entre'; return (
            <button key={a.id} type="button" className="cp-card" disabled={!!why} onClick={() => setOpen(a.id)} style={{ textAlign: 'left', padding: 12, borderRadius: 12, background: '#14171c', border: '1px solid #2c3035', color: '#fff', cursor: why ? 'not-allowed' : 'pointer', opacity: why ? 0.55 : 1, display: 'grid', gap: 4 }}>
              <span style={{ fontSize: 28 }}>{a.emoji}</span><b>{a.label}</b><small style={{ opacity: 0.75, minHeight: 34 }}>{a.desc}</small>
              <span className="mono" style={{ fontSize: 11, opacity: 0.85 }}>⚡{a.energia}{a.verba > 0 ? (eco.enabled && eco.p ? ` · 💰${brl(a.verba * CUSTO_VERBA, 0)}` : ` · 💰${a.verba}`) : a.verba < 0 ? ' · 💰+' : ''}</span>
              <small style={{ color: why ? '#fbbf24' : '#94a3b8' }}>{why ?? `Risco: ${a.risco}`}</small></button>); })}
        </div>
      </Cartao>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', alignItems: 'start' }}>
        <Cartao titulo="Termômetro" rotulo="Como a opinião vê cada candidato">
          {list.length === 0 ? <Vazio icone="i-pessoas">Sem candidatos na lista oficial ainda.</Vazio> : list.map((c) => { const m = metricsOf(logE, c.id, now); return (
            <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 4, padding: '8px 0', borderBottom: '1px solid rgba(128,128,128,.2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: '50%', background: c.color }} /><b style={{ flex: 1 }}>{c.name}</b><small className="mono" style={{ opacity: 0.7 }}>{c.party} · {c.number}</small></div>
              {([['Conhecimento', m.know, '#60a5fa'], ['Aprovação', m.approval, '#34d399'], ['Rejeição', m.rejection, '#f87171']] as const).map(([l, v, col]) => <div key={l} style={{ display: 'grid', gridTemplateColumns: '92px 1fr 36px', gap: 6, alignItems: 'center', fontSize: 11 }}><span style={{ opacity: 0.75 }}>{l}</span><span style={{ height: 6, borderRadius: 4, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${v}%`, background: col, transition: 'width 1s' }} /></span><b className="mono">{v.toFixed(0)}</b></div>)}
            </div>); })}
        </Cartao>
        <Cartao titulo="Diário da campanha" rotulo="O que está acontecendo">
          {log.length === 0 ? <Vazio icone="i-megafone">Nenhuma ação ainda. Seja o primeiro!</Vazio> : <ul style={{ display: 'grid', gap: 8 }}>{log.filter((l) => !tk.on || tickDe(l.at, tk.hora) <= now || l.uid === user?.uid).slice(-25).reverse().map((l) => { const espera = tk.on && tickDe(l.at, tk.hora) > now; const bad = !espera && l.out.flags.some((f) => f === 'gafe' || f === 'bumerangue' || f === 'crise'); if (espera) return <li key={l.id} style={{ borderLeft: '3px solid #facc15', paddingLeft: 10 }}><b>{ACTION[l.kind].emoji} {who(l.uid, l.actor)}</b> — ação registrada<br /><small style={{ opacity: 0.75 }}>⏳ o resultado entra no tick de {fmtTick(tickDe(l.at, tk.hora))}</small></li>; return <li key={l.id} style={{ borderLeft: `3px solid ${bad ? '#ef4444' : '#22c55e'}`, paddingLeft: 10, animation: 'cp-fade .4s both' }}><b>{ACTION[l.kind].emoji} {who(l.uid, l.actor)}</b> — {l.out.title}<br /><small style={{ opacity: 0.75 }}>{l.out.text}</small><br /><small className="mono" style={{ opacity: 0.5 }}>{new Date(l.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}{l.uf ? ` · ${STATES[l.uf].name}` : ''}</small></li>; })}</ul>}
        </Cartao>
      </div>
      {open && user && <ActionModal tk={tk} eco={eco.enabled && eco.p ? { camp: eco.p.camp, pay: (v, memo) => eco.go({ t: 'campPagar', valor: v, memo }), receive: (v, memo) => eco.go({ t: 'campReceber', valor: v, memo }) } : null} kind={open} uid={user.uid} actor={me} self={selfM} nth={nth(open)} rivals={rivals} all={list} nameOf={nameOf} myUf={mineC?.uf ?? profile?.uf ?? ''} onClose={() => setOpen(null)} />}
      <p className="mono" style={{ opacity: 0.55, fontSize: 11, marginTop: 10 }}>{offices ? offices.map((o) => OFFICE_LABEL[o]).join(' · ') : ''}</p>
    </>
  );
}
