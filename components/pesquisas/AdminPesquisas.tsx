'use client';
import { get, ref } from 'firebase/database';
import { useMemo, useState } from 'react';
import { fmtDay } from '@/lib/format';
import { INSTITUTE } from '@/lib/polls';
import { deleteApproval, deletePoll, deleteSurvey, publishApproval, publishPoll, saveSurvey } from '@/lib/actions';
import { campaignOpinion, mergeOpinion } from '@/lib/campaign';
import { fromLocalInput, toLocalInput } from '@/lib/calendarFmt';
import { useGovernos } from '@/lib/govData';
import { useAnswers, useApprovals, useCampanha, useGoverno, useParticipacao, useSurveys, usePolls } from '@/lib/data';
import { db, ELECTION_ID } from '@/lib/firebase';
import { racesFor } from '@/lib/opinion';
import { buildPoll } from '@/lib/pollBuild';
import { buildBasis } from '@/lib/pollBasis';
import { INSTITUTES } from '@/lib/polls';
import { OFFICE_LABEL } from '@/lib/seats';
import { STATES, UFS, type UF } from '@/lib/states';
import { parseTransfer, useApuracao } from '@/lib/store';
import { approvalFrom, govCtx, realFrom, surveyOpen, surveyProblem, type Survey, type SurveyKind } from '@/lib/survey';
import type { Office, Opinion } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { Aviso, Campo, Cartao, Vazio } from '@/components/ui2/kit';

const H = 3_600_000, newSid = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
/** PESQUISAS — o admin abre o questionário, acompanha a participação e, quando fecha, gera o resultado (real, com ou sem o eleitorado fictício) e publica. */
export function AdminPesquisas() {
  const { user } = useAuth(), { races, meta, now } = useApuracao(), surveys = useSurveys(ELECTION_ID), part = useParticipacao(ELECTION_ID, user?.uid), polls = usePolls(ELECTION_ID), approvals = useApprovals(ELECTION_ID), log = useCampanha(ELECTION_ID), gov = useGoverno(ELECTION_ID), govs = useGovernos(Date.now());
  const [f, setF] = useState<{ kind: SurveyKind; title: string; instituteId: string; contractor: string; office: Office; uf: UF | ''; round: 1 | 2; opens: number; closes: number; target: number }>({ kind: 'intencao', title: 'Intenção de voto para presidente', instituteId: INSTITUTES[0].id, contractor: 'Jornal Nacional', office: 'presidente', uf: '', round: 1, opens: now, closes: now + 24 * H, target: 100 });
  const [sel, setSel] = useState<string | null>(null), [npcN, setNpcN] = useState(1500), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false);
  const answers = useAnswers(ELECTION_ID, sel), cur = surveys.find((s) => s.id === sel);
  const cands = useMemo(() => (f.kind === 'intencao' ? racesFor(races, f.office, f.uf || undefined) : []), [races, f.kind, f.office, f.uf]);
  const nova = (): Survey => ({ id: newSid(), kind: f.kind, title: f.title, instituteId: f.instituteId, contractor: f.contractor, office: f.office, ...(f.uf ? { uf: f.uf } : {}), round: meta?.round ?? f.round, opens: f.opens, closes: f.closes, target: f.target, createdAt: Date.now(), cands: cands.map((c) => c.id) });
  const bad = surveyProblem(nova());
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); setMsg(null); try { await fn(); setMsg({ t: 'sucesso', s: ok }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message || 'Falhou.' }); } finally { setBusy(false); } };
  const gerar = (s: Survey) => run(async () => {
    if (!answers.length && s.kind !== 'intencao') throw new Error('Ainda não há respostas.');
    if (s.kind === 'aprovacao') { await publishApproval(ELECTION_ID, approvalFrom(s, answers, Date.now())); return; }
    const fo = (await get(ref(db, `elections/${ELECTION_ID}/opinion/json`))).val() as string | null; let op: Opinion | undefined; try { op = fo ? (JSON.parse(fo) as Opinion) : undefined; } catch { /* sem fatos */ }
    const opinion = mergeOpinion(op, campaignOpinion(log, races, Date.now()));
    const agora = Date.now(), gctx = s.office === 'presidente' && !s.uf ? govCtx(gov, races, opinion, govs.vivos.find((v) => v.m.cargo === 'presidente')?.e.humor) : undefined;
    const { poll } = buildPoll({ instituteId: s.instituteId, office: s.office, uf: s.uf, n: npcN, contractor: s.contractor }, { races, opinion, basis: buildBasis(log, races, s.office, s.uf, agora, gctx ? { nome: gctx.nome, humor: gctx.mood } : undefined), round: s.round, now: Date.now(), previous: polls.filter((p) => p.office === s.office && p.uf === s.uf), contractor: s.contractor, transfer: meta ? parseTransfer(meta) : undefined, ...(s.office === 'presidente' && !s.uf ? { governo: govCtx(gov, races, opinion, govs.vivos.find((v) => v.m.cargo === 'presidente')?.e.humor) } : {}) }, { real: answers.length ? realFrom(answers) : null, npcN });
    await publishPoll(ELECTION_ID, poll);
  }, 'Resultado publicado na aba Pesquisas.');
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 900 }}>
      <Cartao titulo="Nova pesquisa" rotulo="Questionário para os eleitores">
        <div className="formulario" style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <Campo rotulo="Tipo"><select className="campo__selecao" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as SurveyKind, title: e.target.value === 'aprovacao' ? 'Avaliação do governo' : 'Intenção de voto para presidente' })}><option value="intencao">Intenção de voto (voto único, rejeição, 2º turno, governo)</option><option value="aprovacao">Aprovação / desaprovação do governo</option></select></Campo>
          <Campo rotulo="Título"><input className="campo__entrada" maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Campo>
          <Campo rotulo="Instituto"><select className="campo__selecao" value={f.instituteId} onChange={(e) => setF({ ...f, instituteId: e.target.value })}>{INSTITUTES.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Campo>
          <Campo rotulo="Contratante"><input className="campo__entrada" maxLength={60} value={f.contractor} onChange={(e) => setF({ ...f, contractor: e.target.value })} /></Campo>
          {f.kind === 'intencao' && <><Campo rotulo="Disputa"><select className="campo__selecao" value={f.office} onChange={(e) => setF({ ...f, office: e.target.value as Office })}>{(['presidente', 'governador', 'senador'] as Office[]).map((o) => <option key={o} value={o}>{OFFICE_LABEL[o]}</option>)}</select></Campo>
            {f.office !== 'presidente' && <Campo rotulo="Estado"><select className="campo__selecao" value={f.uf} onChange={(e) => setF({ ...f, uf: e.target.value as UF })}><option value="">Escolha…</option>{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select></Campo>}
            <Campo rotulo="Turno"><select className="campo__selecao" value={meta?.round ?? f.round} disabled={!!meta} onChange={(e) => setF({ ...f, round: Number(e.target.value) as 1 | 2 })}><option value={1}>1º turno</option><option value={2}>2º turno</option></select></Campo></>}
          <Campo rotulo="Abre"><input type="datetime-local" className="campo__entrada" value={toLocalInput(f.opens)} onChange={(e) => setF({ ...f, opens: fromLocalInput(e.target.value) })} /></Campo>
          <Campo rotulo="Fecha"><input type="datetime-local" className="campo__entrada" value={toLocalInput(f.closes)} onChange={(e) => setF({ ...f, closes: fromLocalInput(e.target.value) })} /></Campo>
          <Campo rotulo="Meta de entrevistas"><input type="number" min={10} className="campo__entrada" value={f.target} onChange={(e) => setF({ ...f, target: Number(e.target.value) || 10 })} /></Campo>
        </div>
        {f.kind === 'intencao' && <p className="mono" style={{ fontSize: 12, opacity: 0.8, marginTop: 6 }}>Na lista: {cands.length ? cands.map((c) => c.name).join(' · ') : 'nenhum candidato oficial para esta disputa ainda'}</p>}
        {bad && <Aviso tipo="alerta">{bad}</Aviso>}{msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
        <button type="button" className="botao botao--primario" disabled={!!bad || busy} onClick={() => void run(() => saveSurvey(ELECTION_ID, nova()), 'Pesquisa criada. Ela abre no horário marcado.')}>Criar pesquisa</button>
      </Cartao>

      <PublicadasAdmin polls={polls} approvals={approvals} turnoAtual={meta?.round} />
      <Cartao titulo={`Pesquisas (${surveys.length})`}>
        {surveys.length === 0 ? <Vazio icone="i-grafico">Nenhuma pesquisa criada.</Vazio> : surveys.map((s) => { const n = Object.keys(part[s.id] ?? {}).length, st = now < s.opens ? 'aguardando' : surveyOpen(s, now) ? 'ABERTA' : 'encerrada'; return (
          <div key={s.id} style={{ padding: '10px 0', borderBottom: '1px solid rgba(128,128,128,.25)', display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><b style={{ flex: 1 }}>{s.title}</b><span className={`etiqueta${st === 'ABERTA' ? ' etiqueta--sucesso' : ''}`}>{st}</span></div>
            <div style={{ height: 8, borderRadius: 4, background: 'rgba(128,128,128,.25)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, (n / s.target) * 100)}%`, height: '100%', background: '#34d399', transition: 'width .6s' }} /></div>
            <small className="mono" style={{ opacity: 0.75 }}>{n} de {s.target} entrevistas · {s.kind === 'aprovacao' ? 'aprovação do governo' : `${OFFICE_LABEL[s.office]}${s.uf ? ' · ' + s.uf : ''} · ${s.round}º turno`}</small>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button type="button" className="botao botao--pequeno" onClick={() => setSel(sel === s.id ? null : s.id)}>{sel === s.id ? 'Fechar' : 'Gerar resultado…'}</button><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => { if (confirm('Apagar a pesquisa e as respostas?')) void deleteSurvey(ELECTION_ID, s.id).then(() => setMsg({ t: 'sucesso', s: 'Pesquisa apagada.' })).catch((e: Error) => setMsg({ t: 'erro', s: e.message || 'Não consegui apagar.' })); }}>Apagar</button></div>
            {sel === s.id && cur && (
              <div style={{ border: '1px solid rgba(128,128,128,.35)', borderRadius: 10, padding: 10, display: 'grid', gap: 8 }}>
                <p>{answers.length} resposta(s) reais{!surveyOpen(s, now) ? '' : ' (a pesquisa ainda está aberta)'}.</p>
                {s.kind === 'intencao' && <><p style={{ fontSize: 13, opacity: 0.85 }}>O eleitorado fictício <b>sempre</b> entra: o motor entrevista cidadãos simulados com o humor atual do país (campanha, economia, governo) e soma as respostas reais dos jogadores.</p><Campo rotulo="Amostra do eleitorado fictício"><input type="number" min={200} max={5000} step={100} className="campo__entrada" value={npcN} onChange={(e) => setNpcN(Math.min(5000, Math.max(200, Number(e.target.value) || 1500)))} /></Campo></>}
                <button type="button" className="botao botao--primario" disabled={busy} onClick={() => void gerar(cur)}>Gerar e publicar o resultado</button>
              </div>)}
          </div>); })}
      </Cartao>
    </div>
  );
}

/** Pesquisas JÁ PUBLICADAS (o que os jogadores veem na aba Pesquisas): o admin escolhe quais apagar, ou limpa por turno. */
function PublicadasAdmin({ polls, approvals, turnoAtual }: { polls: import('@/lib/polls').Poll[]; approvals: import('@/lib/survey').Approval[]; turnoAtual?: 1 | 2 }) {
  const [sel, setSel] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null);
  type Linha = { key: string; id: string; kind: 'poll' | 'apv'; titulo: string; sub: string; round?: 1 | 2; at: number };
  const linhas: Linha[] = useMemo(() => [
    ...polls.map((p): Linha => ({ key: `p:${p.id}`, id: p.id, kind: 'poll', titulo: `${INSTITUTE[p.instituteId]?.name ?? p.instituteId} · ${p.office === 'presidente' ? 'Presidente' : `${p.office === 'governador' ? 'Governador' : 'Senador'} ${p.uf ?? ''}`}`, sub: `${p.round}º turno · ${p.n.toLocaleString('pt-BR')} entrevistas · ${fmtDay(p.createdAt)}`, round: p.round, at: p.createdAt })),
    ...approvals.map((a): Linha => ({ key: `a:${a.id}`, id: a.id, kind: 'apv', titulo: `${INSTITUTE[a.instituteId]?.name ?? a.instituteId} · Aprovação do governo`, sub: `${a.n.toLocaleString('pt-BR')} entrevistas · ${fmtDay(a.createdAt)}`, at: a.createdAt })),
  ].sort((x, y) => y.at - x.at), [polls, approvals]);
  const toggle = (k: string) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const apagar = async (alvo: Linha[], rotulo: string) => {
    if (!alvo.length) { setMsg({ t: 'erro', s: 'Nada para apagar.' }); return; }
    if (!confirm(`Apagar ${alvo.length} pesquisa(s) (${rotulo})? Isso não pode ser desfeito.`)) return;
    setBusy(true); setMsg(null);
    try { await Promise.all(alvo.map((l) => (l.kind === 'poll' ? deletePoll(ELECTION_ID, l.id) : deleteApproval(ELECTION_ID, l.id)))); setSel(new Set()); setMsg({ t: 'sucesso', s: `${alvo.length} pesquisa(s) apagada(s).` }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message || 'Falhou.' }); } finally { setBusy(false); }
  };
  const escolhidas = linhas.filter((l) => sel.has(l.key)), antigas = linhas.filter((l) => l.kind === 'poll' && turnoAtual && l.round !== turnoAtual);
  return (
    <Cartao titulo={`Pesquisas publicadas (${linhas.length})`} rotulo="O que os jogadores veem na aba Pesquisas">
      <p style={{ fontSize: 13, opacity: 0.85 }}>Os jogadores só veem as pesquisas <b>do turno em andamento</b>{turnoAtual ? ` (${turnoAtual}º turno)` : ''}. Aqui você escolhe quais apagar de vez. Marque uma ou mais e use “Apagar selecionadas”, ou limpe tudo de uma vez.</p>
      {linhas.length === 0 ? <Vazio icone="i-grafico">Nenhuma pesquisa publicada.</Vazio> : (
        <div style={{ display: 'grid', gap: 4, maxHeight: 360, overflowY: 'auto' }}>
          {linhas.map((l) => (
            <label key={l.key} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 6px', borderRadius: 8, cursor: 'pointer', background: sel.has(l.key) ? 'rgba(239,68,68,.12)' : 'transparent' }}>
              <input type="checkbox" checked={sel.has(l.key)} onChange={() => toggle(l.key)} style={{ width: 18, height: 18, flex: '0 0 auto' }} />
              <span style={{ minWidth: 0, flex: 1 }}><b style={{ display: 'block', overflowWrap: 'anywhere' }}>{l.titulo}</b><small style={{ opacity: 0.7 }}>{l.sub}</small></span>
              {l.round && turnoAtual && l.round !== turnoAtual && <span className="etiqueta">turno anterior</span>}
            </label>
          ))}
        </div>
      )}
      {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="botao botao--pequeno" disabled={busy || !linhas.length} onClick={() => setSel(sel.size === linhas.length ? new Set() : new Set(linhas.map((l) => l.key)))}>{sel.size === linhas.length && linhas.length ? 'Desmarcar tudo' : 'Marcar tudo'}</button>
        <button type="button" className="botao botao--perigo botao--pequeno" disabled={busy || !escolhidas.length} onClick={() => void apagar(escolhidas, 'selecionadas')}>Apagar selecionadas ({escolhidas.length})</button>
        {turnoAtual === 2 && <button type="button" className="botao botao--perigo botao--pequeno" disabled={busy || !antigas.length} onClick={() => void apagar(antigas, 'de turnos anteriores')}>Apagar as do 1º turno ({antigas.length})</button>}
        <button type="button" className="botao botao--perigo botao--pequeno" disabled={busy || !linhas.length} onClick={() => void apagar(linhas, 'todas')}>Apagar todas</button>
      </div>
    </Cartao>
  );
}
