'use client';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { fmtDT } from '@/lib/calendarFmt';
import { blocksOf, nextMark, parseExtras, stageAt, STAGE_LABEL } from '@/lib/cronograma';
import { useCandidacies, useVoted } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { fmtDur } from '@/lib/format';
import { OFFICE_LABEL } from '@/lib/seats';
import { useApuracao } from '@/lib/store';
import { Aviso, Cabecalho, Cartao, Ico, grade } from '@/components/ui2/kit';

/** RESUMO — onde o evento está, o que vem a seguir e o que VOCÊ pode fazer agora. */
export default function Resumo() {
  const { user } = useAuth(), { meta, now, races, snap, engine, phase, offices } = useApuracao(), voted = useVoted(ELECTION_ID, user?.uid), cands = useCandidacies(ELECTION_ID, user?.uid, true);
  const countEnd = engine?.config.schedule.countEnd, st = stageAt(meta, now, countEnd), prox = nextMark(meta, now), blocks = blocksOf(meta, parseExtras(meta?.extrasJson), countEnd);
  const mine = cands.find((c) => c.uid === user?.uid && c.status !== 'retirada'), deferidas = cands.filter((c) => c.status === 'deferida').length;
  const vagas = offices ? offices.map((o) => OFFICE_LABEL[o]) : [races.presidente.length ? 'Presidente' : '', Object.values(races.governador).some((l) => l?.length) ? 'Governador' : '', Object.values(races.senador).some((l) => l?.length) ? 'Senador' : '', Object.values(races.deputado ?? {}).some((l) => l?.length) ? 'Deputado Federal' : ''].filter(Boolean);
  const acao: { href: string; label: string; texto: string; destaque?: boolean }[] = [];
  if (st === 'registro') acao.push({ href: '/candidatura', label: mine ? 'Ver minha candidatura' : 'Quero me candidatar', texto: 'O registro de candidaturas está aberto.', destaque: !mine });
  if (st === 'votacao') acao.push({ href: '/urna', label: voted ? 'Você já votou' : 'Ir votar', texto: voted ? 'Sua cédula está na urna.' : 'A urna está aberta. Pegue a sua cédula.', destaque: !voted });
  if (st === 'apuracao' || st === 'encerrada') acao.push({ href: '/apuracao', label: 'Ver a apuração', texto: st === 'apuracao' ? 'A contagem está em andamento.' : 'Veja o resultado final.', destaque: true });
  if (st === 'campanha' || st === 'pos_campanha') acao.push({ href: '/campanha', label: 'Ver a campanha', texto: 'Conheça quem está na disputa.' });
  const lider = snap?.ranking?.[0] && snap.ranking[0].votes > 0 ? races.presidente.find((c) => c.id === snap.ranking[0].id) : null;
  return (
    <>
      <Cabecalho titulo={meta?.title?.trim() || 'Eleição'} acoes={<><Link className="botao" href="/temporada/calendario"><Ico id="i-calendario" /> Calendário</Link><Link className="botao" href="/eleicoes/candidatos"><Ico id="i-pessoas" /> Candidatos</Link></>} />
      {!meta && <Aviso>O administrador ainda não definiu o cronograma. Assim que ele salvar as datas, o evento aparece aqui.</Aviso>}
      {meta && (
        <Cartao destaque rotulo={`${meta.round}º turno`} titulo={STAGE_LABEL[st]}>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
            {prox && <div><p className="rotulo">{prox.label} em</p><p className="mono" style={{ fontSize: 34, fontWeight: 800 }}>{fmtDur(prox.at - now)}</p><small className="mono">{fmtDT(prox.at)}</small></div>}
            {st === 'apuracao' && snap && <div><p className="rotulo">Precincts apurados</p><p className="mono" style={{ fontSize: 34, fontWeight: 800 }}>{snap.apuradoPct.toFixed(1).replace('.', ',')}%</p>{lider && <small>Na frente: <b>{lider.name}</b></small>}</div>}
            {phase === 'finished' && snap?.outcome && <div><p className="rotulo">Resultado</p><p style={{ fontSize: 22, fontWeight: 800 }}>{snap.outcome.kind === 'elected' ? `${races.presidente.find((c) => c.id === snap.outcome!.ids[0])?.name ?? ''} eleito(a)` : '2º turno'}</p></div>}
            <div style={{ display: 'grid', gap: 6, marginLeft: 'auto' }}>{acao.map((a) => <Link key={a.href} href={a.href} className={`botao${a.destaque ? ' botao--primario' : ''}`}>{a.label}</Link>)}</div>
          </div>
          {acao[0] && <p style={{ opacity: 0.8, marginTop: 8 }}>{acao[0].texto}</p>}
        </Cartao>
      )}
      <div style={grade(320)}>
        <Cartao titulo="Em disputa" rotulo="Vagas">{vagas.length ? <ul style={{ display: 'grid', gap: 4 }}>{vagas.map((v) => <li key={v}><Ico id="i-visto" /> {v}</li>)}</ul> : <p>As disputas aparecem quando o motor publicar a lista de candidatos.</p>}<p className="mono" style={{ marginTop: 8, opacity: 0.7, fontSize: 12 }}>{deferidas} candidatura{deferidas === 1 ? '' : 's'} deferida{deferidas === 1 ? '' : 's'}{mine ? ` · a sua: ${mine.status}` : ''}</p></Cartao>
        <Cartao titulo="Sua urna" rotulo="Voto impresso">{voted ? <p><Ico id="i-sucesso" /> Cédula depositada. Obrigado por votar!</p> : st === 'votacao' ? <p>A urna está aberta. <Link href="/urna"><b>Votar agora</b></Link></p> : <p>A urna só abre no dia marcado. Cada conta vota uma única vez, em cédula de papel, com sigilo.</p>}</Cartao>
        <Cartao titulo="Marcos" rotulo="Agenda"><ol style={{ display: 'grid', gap: 4 }}>{blocks.filter((b) => b.id !== 'extra').map((b, i) => <li key={i} style={{ opacity: (b.to ?? b.from) < now ? 0.55 : 1 }}><b>{b.label}</b> <small className="mono">{fmtDT(b.from)}</small></li>)}</ol></Cartao>
      </div>
      {races.presidente.length > 0 && <p className="mono" style={{ opacity: 0.6, fontSize: 12 }}>{OFFICE_LABEL.presidente}: {races.presidente.map((c) => c.name).join(' · ')}</p>}
    </>
  );
}
