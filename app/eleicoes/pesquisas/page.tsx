'use client';
import { useMemo, useState } from 'react';
import { answerSurvey } from '@/lib/actions';
import { useAuth } from '@/lib/auth';
import { buildCalendar, fmtDM } from '@/lib/calendar';
import { pollsDoTurno, useApprovals, useParticipacao, usePolls, useSurveys } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { fmtDur } from '@/lib/format';
import { INSTITUTE } from '@/lib/polls';
import { OFFICE_LABEL } from '@/lib/seats';
import { useApuracao } from '@/lib/store';
import { surveyOpen } from '@/lib/survey';
import { ApprovalCard } from '@/components/pesquisas/ApprovalCard';
import { Entrevista } from '@/components/pesquisas/Entrevista';
import { PollDashboard } from '@/components/PollDashboard';
import { SiteEleitoral } from '@/components/legado/SiteEleitoral';

/** PESQUISAS — moldura do Legado/V18. No topo: as pesquisas ABERTAS onde você pode ser entrevistado; abaixo, o painel de resultados publicados. */
export default function Pesquisas() {
  const { user } = useAuth(), { meta, now, cmap } = useApuracao(), allPolls = usePolls(ELECTION_ID), polls = pollsDoTurno(allPolls, meta?.round), surveys = useSurveys(ELECTION_ID), part = useParticipacao(ELECTION_ID, user?.uid), approvals = useApprovals(ELECTION_ID), cal = buildCalendar(meta, now);
  const [active, setActive] = useState<string | null>(null), s = surveys.find((x) => x.id === active), abertas = surveys.filter((x) => (surveyOpen(x, now) || now < x.opens) && (x.kind === 'aprovacao' || !meta?.round || x.round === meta.round));
  const ultima = polls.length ? Math.max(...polls.map((p) => p.registeredAt || p.createdAt)) : 0, cands = useMemo(() => (s ? s.cands.map((id) => cmap[id]).filter(Boolean) : []), [s, cmap]);
  const ja = (id: string) => !!user && !!part[id]?.[user.uid];
  return (
    <SiteEleitoral direita={ultima ? `Última em ${fmtDM(ultima)}` : 'Nenhuma ainda'} rodape={`Pesquisas registradas · ${cal?.title ?? 'eleições'}`}>
      <div className="res__placar"><div className="res__placar-titulo"><h2 className="res__disputa" id="sel-pesquisas">Pesquisas</h2><p className="res__vagas">{polls.length + approvals.length ? `${polls.length + approvals.length} registradas` : 'Nenhuma registrada ainda'}</p></div></div>
      {s && user ? (
        <div style={{ padding: '8px 0 24px' }}><Entrevista survey={s} cands={cands} count={Object.keys(part[s.id] ?? {}).length} onCancel={() => setActive(null)} onSubmit={(a) => answerSurvey(ELECTION_ID, s.id, user.uid, a)} /></div>
      ) : (
        <>
          {abertas.length > 0 && (
            <section aria-label="Pesquisas abertas" style={{ display: 'grid', gap: 10, margin: '8px 0 18px' }}>
              <p className="lg-mono">VOCÊ FOI SORTEADO PARA SER ENTREVISTADO</p>
              {abertas.map((x) => { const n = Object.keys(part[x.id] ?? {}).length, open = surveyOpen(x, now), inst = INSTITUTE[x.instituteId]; return (
                <article key={x.id} className="lg-card pesq-aberta" style={{ border: open && !ja(x.id) ? '1px solid #34d399' : undefined, boxShadow: open && !ja(x.id) ? '0 0 26px rgba(52,211,153,.18)' : undefined }}>
                  <div style={{ minWidth: 0 }}><b style={{ fontSize: 17 }}>{x.title}</b><p className="lg-mono" style={{ marginTop: 3 }}>{inst?.name} · {x.kind === 'aprovacao' ? 'Aprovação do governo' : `${OFFICE_LABEL[x.office]}${x.uf ? ' · ' + x.uf : ''} · ${x.round}º turno`} · {open ? `fecha em ${fmtDur(x.closes - now)}` : `abre em ${fmtDur(x.opens - now)}`}</p>
                    <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,.1)', marginTop: 8, overflow: 'hidden' }}><div style={{ width: `${Math.min(100, (n / x.target) * 100)}%`, height: '100%', background: '#34d399', transition: 'width .6s' }} /></div><small className="mono" style={{ opacity: 0.7 }}>{n} de {x.target} entrevistas</small></div>
                  {ja(x.id) ? <span className="etiqueta etiqueta--sucesso">✔ Você respondeu</span> : <button type="button" className="botao botao--primario" disabled={!open || !user} onClick={() => setActive(x.id)}>{open ? 'Participar' : 'Aguarde'}</button>}
                </article>); })}
            </section>)}
          {approvals.length > 0 && <section style={{ display: 'grid', gap: 10, margin: '0 0 18px' }} aria-label="Aprovação do governo"><p className="lg-mono">APROVAÇÃO DO GOVERNO</p>{approvals.map((a, i) => <ApprovalCard key={a.id} a={a} previous={approvals[i + 1]} />)}</section>}
          <PollDashboard />
        </>
      )}
    </SiteEleitoral>
  );
}
