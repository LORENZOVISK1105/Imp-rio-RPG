'use client';
import { get, onValue, ref } from 'firebase/database';
import { useEffect, useMemo, useState } from 'react';
import { iniciarNovoCiclo, saveBrandYear, deleteFact, freezePlan, iniciarTemporada, judgeNow, manualVerdict, resetElection, saveCronograma, saveFact, saveOpinion, saveRascunho, startRunoff, type Rascunho } from '@/lib/actions';
import { ImagemApuracao } from '@/components/admin/ImagemApuracao';
import { analyzeFact, buildOpinion, type Fact } from '@/lib/analyzer';
import { useAuth } from '@/lib/auth';
import { fmtDT, fromLocalInput, toLocalInput } from '@/lib/calendarFmt';
import { STATUS_LABEL } from '@/lib/candidacy';
import { parseExtras, stageAt, STAGE_LABEL, validateAgenda, type Agenda, type Extra } from '@/lib/cronograma';
import { useCandidacies, useDirectory, useTurnoutList, useUsers } from '@/lib/data';
import { COUNT_HOURS } from '@/lib/engine/ApurationEngine';
import { ApuracaoConfig } from '@/components/admin/ApuracaoConfig';
import { db, ELECTION_ID } from '@/lib/firebase';
import { OFFICE_LABEL, OFFICES, type CandOffice } from '@/lib/seats';
import { useApuracao, candMap, parseRaces, brandYearOf } from '@/lib/store';
import type { Candidate, Races } from '@/lib/types';
import { UFS, type UF } from '@/lib/states';
import { Aviso, Cabecalho, Campo, Cartao, Vazio } from '@/components/ui2/kit';
import { AnunciosAdmin } from '@/components/admin/Anuncios';
import { BannersAdmin } from '@/components/admin/Banners';
import { AdminPesquisas } from '@/components/pesquisas/AdminPesquisas';
import { EconomiaAdmin } from '@/components/admin/Economia';
import { GovernoAdmin } from '@/components/admin/Governo';
import { DebateAdmin } from '@/components/admin/DebateAdmin';

type Tab = 'cronograma' | 'candidaturas' | 'anuncios' | 'banners' | 'pesquisas' | 'economia' | 'apuracao' | 'eleitores' | 'fatos' | 'acesso' | 'governo' | 'debate';
const H = 3_600_000;
/** PAINEL ADMIN — monta o cronograma, acompanha o motor, testa a urna e a apuração. O admin NÃO cria candidatos nem escolhe o fim da apuração. */
export default function Admin() {
  const { user } = useAuth(), [tab, setTab] = useState<Tab>('cronograma');
  const tabs: [Tab, string][] = [['cronograma', 'Cronograma'], ['candidaturas', 'Candidaturas'], ['anuncios', 'Anúncios'], ['banners', 'Banners ao vivo'], ['pesquisas', 'Pesquisas'], ['economia', 'Economia'], ['governo', 'Governo'], ['debate', 'Debate'], ['apuracao', 'Urna & Apuração'], ['eleitores', 'Eleitores'], ['fatos', 'Fatos'], ['acesso', 'Acesso']];
  return (
    <>
      <Cabecalho titulo="Painel Admin" />
      <div className="abas" role="tablist" style={{ marginBottom: 12 }}>{tabs.map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className="abas__aba" onClick={() => setTab(id)}>{l}</button>)}</div>
      {tab === 'cronograma' && <Cronograma />}
      {tab === 'candidaturas' && <Candidaturas uid={user?.uid} />}
      {tab === 'anuncios' && <AnunciosAdmin />}
      {tab === 'banners' && <BannersAdmin />}
      {tab === 'pesquisas' && <AdminPesquisas />}
      {tab === 'economia' && <EconomiaAdmin />}
      {tab === 'governo' && <GovernoAdmin />}
      {tab === 'debate' && <DebateAdmin />}
      {tab === 'apuracao' && <><Apuracao /><div style={{ marginTop: 12 }}><ImagemApuracao /></div></>}
      {tab === 'eleitores' && <Eleitores />}
      {tab === 'fatos' && <Fatos />}
      {tab === 'acesso' && <Acesso uid={user?.uid ?? ''} />}
    </>
  );
}

const FIELDS: [keyof Agenda, string, string][] = [['regStart', 'Registro abre', 'registro'], ['regEnd', 'Registro fecha', 'registro'], ['campStart', 'Campanha começa', 'campanha'], ['campEnd', 'Campanha termina', 'campanha'], ['voteStart', 'Urnas abrem', 'votação'], ['voteEnd', 'Urnas fecham', 'votação'], ['countStart', 'Apuração COMEÇA', 'apuração'], ['posse', 'Posse (opcional)', 'posse'], ['govEnd', 'Fim da governança · próximas eleições (opcional)', 'governança']];
/** Encerra o ciclo atual SEM resetar o RP: governo, gabinete, economia e perfis ficam; datas, cargos, urna e plano da apuração saem para o novo ciclo. */
function NovoCiclo() {
  const { meta, now, engine } = useApuracao(), st = stageAt(meta, now, engine?.config.schedule.countEnd), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), pronto = st === 'governanca' || st === 'novo_ciclo' || st === 'encerrada';
  return (
    <Cartao titulo="Novo ciclo eleitoral" rotulo={pronto ? 'Pronto quando você quiser' : 'Só depois da eleição acabar'}>
      <p style={{ opacity: 0.85 }}>Quando o hiato (governança) acabar, abra o novo ciclo: as datas, os cargos, a urna, a apuração, as candidaturas, as pesquisas e a campanha da eleição anterior saem do ar. <b>Ficam:</b> o governo e o Gabinete, a economia, os perfis e o Diário Oficial. Depois é só marcar as novas datas aqui em cima.</p>
      {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      <button type="button" className="botao botao--perigo" disabled={!pronto} onClick={() => { if (prompt('Digite NOVO CICLO para confirmar') === 'NOVO CICLO') void iniciarNovoCiclo(ELECTION_ID).then(() => setMsg({ t: 'sucesso', s: 'Novo ciclo aberto. Marque as novas datas e inicie a temporada.' })).catch((e: Error) => setMsg({ t: 'erro', s: e.message })); }}>Abrir novo ciclo eleitoral</button>
    </Cartao>
  );
}
function Cronograma() {
  const { meta, offices: locked, now, engine } = useApuracao(), [a, setA] = useState<Partial<Agenda>>({}), [title, setTitle] = useState(''), [extras, setExtras] = useState<Extra[]>([]), [sel, setSel] = useState<CandOffice[]>(['presidente']), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [loaded, setLoaded] = useState(false), [draftDone, setDraftDone] = useState(false);
  const started = !!meta && !!locked;
  useEffect(() => { // temporada já iniciada: carrega do que está publicado
    if (meta && !loaded) { setLoaded(true); setA({ regStart: meta.regStart, regEnd: meta.regEnd, campStart: meta.campStart, campEnd: meta.campEnd, voteStart: meta.voteStart, voteEnd: meta.voteEnd, countStart: meta.countStart, posse: meta.posse, govEnd: meta.govEnd }); setTitle(meta.title ?? ''); setExtras(parseExtras(meta.extrasJson)); }
  }, [meta, loaded]);
  useEffect(() => { // ainda não iniciada: recupera o rascunho
    if (meta || draftDone) return; setDraftDone(true);
    void get(ref(db, `elections/${ELECTION_ID}/draft/json`)).then((s) => { try { const d = JSON.parse(String(s.val() ?? '')) as Rascunho; setA(d.agenda); setTitle(d.title ?? ''); setExtras(d.extras ?? []); setSel(d.offices?.length ? d.offices : ['presidente']); } catch { /* sem rascunho */ } });
  }, [meta, draftDone]);
  const round = meta?.round ?? 1, bad = validateAgenda(a, round), cargos = locked ?? sel, voteLocked = !!meta && now >= (meta.voteStart ?? Infinity);
  const exemplo = () => { const d = new Date(); d.setMinutes(0, 0, 0); const t = d.getTime(); setA({ regStart: t + H, regEnd: t + 25 * H, campStart: t + 25 * H, campEnd: t + 73 * H, voteStart: t + 73 * H + 10 * H, voteEnd: t + 73 * H + 18 * H, countStart: t + 73 * H + 18.5 * H }); setMsg(null); };
  const draft: Rascunho = { title, round: 1, agenda: a as Agenda, extras, offices: sel };
  const run = async (f: () => Promise<unknown>, ok: string) => { setMsg(null); try { await f(); setMsg({ t: 'sucesso', s: ok }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message }); } };
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 860 }}>
      <Cartao titulo="Cargos em disputa nesta temporada" rotulo={started ? 'Travado 🔒' : 'Defina ANTES de iniciar'}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {OFFICES.map((o) => { const on = cargos.includes(o); return <label key={o} className={`botao${on ? ' botao--primario' : ''}`} style={{ cursor: started ? 'not-allowed' : 'pointer', opacity: started && !on ? 0.4 : 1 }}><input type="checkbox" hidden checked={on} disabled={started} onChange={(e) => setSel(e.target.checked ? [...sel, o] : sel.filter((x) => x !== o))} />{on ? '✔ ' : ''}{OFFICE_LABEL[o]}</label>; })}
        </div>
        <p style={{ marginTop: 8, opacity: 0.8 }}>{started ? 'A temporada foi iniciada: os cargos não mudam mais. Só reiniciando o evento (Urna & Apuração → Zona de perigo) você escolhe de novo.' : 'Só os cargos marcados aparecem no registro de candidaturas, na cédula e na apuração. Depois de “Iniciar temporada” isto não pode mais ser alterado.'}</p>
      </Cartao>
      <Cartao titulo="Datas do evento" rotulo={started ? `${round}º turno · ${STAGE_LABEL[stageAt(meta, now, engine?.config.schedule.countEnd)]}` : 'Rascunho — os jogadores ainda não veem nada'} acao={!started && <button className="botao botao--pequeno" type="button" onClick={exemplo}>Preencher exemplo</button>}>
        <div className="formulario" style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}>
          <Campo rotulo="Nome do evento"><input className="campo__entrada" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Eleição 2026" /></Campo>
          {FIELDS.filter(([k]) => round === 1 || (k !== 'regStart' && k !== 'regEnd')).map(([k, l, g]) => <Campo key={k} rotulo={`${l}`} ajuda={g === 'apuração' ? 'Só o início. A duração você define logo abaixo (ou deixa o motor decidir).' : g === 'governança' ? 'O hiato entre eleições: até esta data o RP segue ativo (governo, cidadãos, notícias). Quando acabar, abra o novo ciclo e marque as novas datas.' : undefined}><input type="datetime-local" className="campo__entrada" value={toLocalInput(a[k] as number | undefined)} disabled={voteLocked && k !== 'countStart' && k !== 'posse' && k !== 'govEnd'} onChange={(e) => setA({ ...a, [k]: fromLocalInput(e.target.value) || undefined })} /></Campo>)}
        </div>
        {bad ? <Aviso tipo="alerta">{bad}</Aviso> : <Aviso tipo="sucesso">Datas em ordem.</Aviso>}
        {voteLocked && <Aviso>A urna já abriu: só a apuração, a posse e o fim da governança podem mudar.</Aviso>}
        {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
        {started ? <button type="button" className="botao botao--primario" disabled={!!bad} onClick={() => void run(() => saveCronograma(ELECTION_ID, { title, round, agenda: a as Agenda, extras }), 'Datas salvas.')}>Salvar datas</button> : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="botao" onClick={() => void run(() => saveRascunho(ELECTION_ID, draft), 'Rascunho salvo (só você vê).')}>Salvar rascunho</button>
            <button type="button" className="botao botao--primario" disabled={!!bad || sel.length === 0} onClick={() => { if (confirm(`Iniciar a temporada com ${sel.map((o) => OFFICE_LABEL[o]).join(', ')}? Os cargos NÃO poderão mais ser alterados.`)) void run(() => iniciarTemporada(ELECTION_ID, draft), 'Temporada iniciada! Os jogadores já veem o calendário.'); }}>Iniciar temporada</button>
          </div>
        )}
      </Cartao>
      {started && <NovoCiclo />}
      <SeloAno />
      <ApuracaoConfig />
      <Cartao titulo="Eventos extras no calendário" rotulo="Debate, entrevista, comício…" acao={<button type="button" className="botao botao--pequeno" onClick={() => setExtras([...extras, { id: Math.random().toString(36).slice(2, 8), title: '', at: now + 24 * H }])}>+ Evento</button>}>
        {extras.length === 0 ? <Vazio icone="i-calendario">Nenhum evento extra.</Vazio> : extras.map((e, i) => <div key={e.id} style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr)) auto', alignItems: 'end', marginBottom: 8 }}>
          <Campo rotulo="Título"><input className="campo__entrada" value={e.title} onChange={(ev) => setExtras(extras.map((x, j) => (j === i ? { ...x, title: ev.target.value } : x)))} /></Campo>
          <Campo rotulo="Quando"><input type="datetime-local" className="campo__entrada" value={toLocalInput(e.at)} onChange={(ev) => setExtras(extras.map((x, j) => (j === i ? { ...x, at: fromLocalInput(ev.target.value) } : x)))} /></Campo>
          <Campo rotulo="Descrição"><input className="campo__entrada" value={e.desc ?? ''} onChange={(ev) => setExtras(extras.map((x, j) => (j === i ? { ...x, desc: ev.target.value } : x)))} /></Campo>
          <button type="button" className="botao botao--perigo botao--pequeno" onClick={() => setExtras(extras.filter((_, j) => j !== i))}>Remover</button></div>)}
        <small style={{ opacity: 0.7 }}>{started ? 'Clique em “Salvar datas” para publicar os eventos.' : 'Os eventos entram junto com o rascunho.'}</small>
      </Cartao>
    </div>
  );
}

function Candidaturas({ uid }: { uid?: string }) {
  const { meta, now } = useApuracao(), list = useCandidacies(ELECTION_ID, uid, true), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro' | 'alerta'; s: string } | null>(null), [busy, setBusy] = useState(false);
  const warnings = useMemo(() => { try { return meta?.judgeWarnings ? (JSON.parse(meta.judgeWarnings) as string[]) : []; } catch { return []; } }, [meta?.judgeWarnings]);
  const closed = !!meta && now >= meta.voteStart;
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); setMsg(null); try { await f(); setMsg({ t: 'sucesso', s: ok }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message }); } finally { setBusy(false); } };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Cartao titulo="Motor de confirmação" rotulo={meta?.judgedAt ? `Julgou em ${new Date(meta.judgedAt).toLocaleString('pt-BR')}` : 'Ainda não julgou'} acao={<button type="button" className="botao botao--primario" disabled={busy || closed || !meta} onClick={() => void run(async () => { const r = await judgeNow(ELECTION_ID); setMsg({ t: r.warnings.length ? 'alerta' : 'sucesso', s: `${r.counts.deferida} deferida(s), ${r.counts.indeferida} indeferida(s).` }); }, '')}>Rodar o motor agora</button>}>
        <p>O motor roda sozinho quando o registro termina (com este painel aberto) e monta as listas oficiais. Aqui você pode forçar o julgamento ou decidir um caso à mão. {closed && <b>A urna já abriu: as listas estão travadas.</b>}</p>
        {warnings.map((w) => <Aviso key={w} tipo="alerta">{w}</Aviso>)}
        {msg && msg.s && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      </Cartao>
      <Cartao titulo={`Candidaturas (${list.length})`}>
        {list.length === 0 ? <Vazio icone="i-pessoas">Ninguém se candidatou ainda.</Vazio> : (
          <div style={{ overflowX: 'auto' }}><table className="tabela"><thead><tr><th>Candidato</th><th>Cargo</th><th>Nº</th><th>Partido</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
            {list.sort((x, y) => x.at - y.at).map((c) => <tr key={c.uid}><td><b>{c.name}</b>{!c.thumb && <small style={{ color: '#f87171' }}> sem foto</small>}</td><td>{OFFICE_LABEL[c.office]}{c.uf ? ` · ${c.uf}` : ''}</td><td className="mono">{c.number}</td><td>{c.party}</td>
              <td>{STATUS_LABEL[c.status]}{c.manual ? ' (manual)' : ''}{c.reason && <><br /><small style={{ opacity: 0.75 }}>{c.reason}</small></>}</td>
              <td style={{ whiteSpace: 'nowrap' }}><button type="button" className="botao botao--pequeno" disabled={busy || closed} onClick={() => void run(async () => { await manualVerdict(ELECTION_ID, c.uid, 'deferida'); await judgeNow(ELECTION_ID); }, 'Deferida.')}>Deferir</button> <button type="button" className="botao botao--pequeno botao--perigo" disabled={busy || closed} onClick={() => { const r = prompt('Motivo do indeferimento:', 'Descumpre as regras do edital.'); if (r !== null) void run(async () => { await manualVerdict(ELECTION_ID, c.uid, 'indeferida', r); await judgeNow(ELECTION_ID); }, 'Indeferida.'); }}>Indeferir</button> <button type="button" className="botao botao--pequeno" disabled={busy || closed} onClick={() => void run(async () => { await manualVerdict(ELECTION_ID, c.uid, 'pendente'); await judgeNow(ELECTION_ID); }, 'Devolvida ao motor.')}>Motor decide</button></td></tr>)}
          </tbody></table></div>
        )}
      </Cartao>
    </div>
  );
}

function Apuracao() {
  const { meta, planData, phase, snap, races, cmap, engine, testing, startTest, stopTest, now } = useApuracao(), turnout = useTurnoutList(ELECTION_ID, true), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false);
  const [ag, setAg] = useState({ camp: '', voteS: '', voteE: '', count: '' });
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); setMsg(null); try { await f(); setMsg({ t: 'sucesso', s: ok }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message }); } finally { setBusy(false); } };
  const runoffIds = snap?.outcome?.kind === 'runoff' ? snap.outcome.ids : null;
  const next2: Races | null = useMemo(() => {
    if (!snap || !runoffIds) return null;
    const pick = (list: Candidate[] | undefined, ids: string[]) => (list ?? []).filter((c) => ids.includes(c.id)), gov: Races['governador'] = {};
    UFS.forEach((u) => { const r = snap.states[u]?.races.governador; if (r?.status === 'runoff') gov[u] = pick(races.governador[u], r.winners); });
    return { presidente: pick(races.presidente, runoffIds), governador: gov, senador: {}, senSeats: races.senSeats };
  }, [snap, runoffIds, races]);
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 860 }}>
      <Cartao titulo="Situação" rotulo={`Fase: ${phase}`}>
        <ul style={{ display: 'grid', gap: 4 }}>
          <li>Cédulas depositadas (comparecimento): <b>{turnout.length}</b></li>
          <li>Plano da apuração: <b>{planData ? 'congelado' : 'ainda não'}</b>{engine && <> · a contagem termina às <b>{fmtDT(engine.config.schedule.countEnd)}</b> (sorteada pela semente, ninguém escolhe)</>}</li>
          {snap && <li>Urnas apuradas: <b>{snap.apuradoPct.toFixed(1)}%</b> · {snap.sectionsCounted.toLocaleString('pt-BR')} de {snap.sections.toLocaleString('pt-BR')}</li>}
        </ul>
        {!planData && (phase === 'counting' || phase === 'finished') && <button type="button" className="botao botao--primario" disabled={busy} onClick={() => void run(() => freezePlan(ELECTION_ID), 'Plano congelado.')}>Congelar a contagem agora</button>}
      </Cartao>
      <Cartao titulo="Testes" rotulo="Só na memória do seu navegador — não mexem no evento">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="botao" onClick={() => startTest('voto')}>Abrir urna de teste</button>
          <button type="button" className="botao" onClick={() => startTest('apuracao', 6)}>Testar apuração (6 min)</button>
          {testing && <button type="button" className="botao botao--perigo" onClick={stopTest}>Sair do teste</button>}
        </div>
        <small style={{ opacity: 0.7 }}>Teste de urna: vá em “Votar”. Teste de apuração: vá em “Resultados”.</small>
      </Cartao>
      {runoffIds && next2 && phase === 'finished' && (
        <Cartao titulo="Preparar o 2º turno" rotulo="Houve disputa sem vencedor no 1º turno">
          <div className="formulario" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <Campo rotulo="Campanha começa"><input type="datetime-local" className="campo__entrada" value={ag.camp} onChange={(e) => setAg({ ...ag, camp: e.target.value })} /></Campo>
            <Campo rotulo="Urnas abrem"><input type="datetime-local" className="campo__entrada" value={ag.voteS} onChange={(e) => setAg({ ...ag, voteS: e.target.value })} /></Campo>
            <Campo rotulo="Urnas fecham"><input type="datetime-local" className="campo__entrada" value={ag.voteE} onChange={(e) => setAg({ ...ag, voteE: e.target.value })} /></Campo>
            <Campo rotulo="Apuração começa"><input type="datetime-local" className="campo__entrada" value={ag.count} onChange={(e) => setAg({ ...ag, count: e.target.value })} /></Campo>
          </div>
          <p>Finalistas: {next2.presidente.map((c) => c.name).join(' × ') || '—'}</p>
          <button type="button" className="botao botao--primario" disabled={busy || !snap} onClick={() => void run(async () => { const agenda = { campStart: fromLocalInput(ag.camp), campEnd: fromLocalInput(ag.voteS), voteStart: fromLocalInput(ag.voteS), voteEnd: fromLocalInput(ag.voteE), countStart: fromLocalInput(ag.count) } as Agenda; await startRunoff(ELECTION_ID, { title: `${meta?.title ?? 'Eleição'} · 2º turno`, prev: races, races: next2, agenda, snap: snap!, cmap }); }, '2º turno preparado.')}>Preparar o 2º turno</button>
        </Cartao>
      )}
      <Cartao titulo="Zona de perigo" rotulo="Reiniciar">
        <p>Apaga o evento inteiro: cronograma, candidaturas, cédulas, resultado e Gabinete. Os perfis dos jogadores ficam.</p>
        <button type="button" className="botao botao--perigo" disabled={busy} onClick={() => { if (prompt('Digite REINICIAR para confirmar') === 'REINICIAR') void run(() => resetElection(ELECTION_ID), 'Evento reiniciado.'); }}>Reiniciar tudo</button>
        {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      </Cartao>
    </div>
  );
}

function Eleitores() {
  const users = useUsers(true), turnout = useTurnoutList(ELECTION_ID, true), dir = useDirectory(true), [q, setQ] = useState('');
  const voted = new Set(turnout), rows = Object.entries(users).map(([uid, u]) => ({ uid, name: dir.find((d) => d.uid === uid)?.name || u.name || u.email, email: u.email, uf: dir.find((d) => d.uid === uid)?.uf ?? '', v: voted.has(uid) })).filter((r) => !q || `${r.name} ${r.email}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => Number(b.v) - Number(a.v) || a.name.localeCompare(b.name));
  return (
    <Cartao titulo={`Eleitores (${rows.length}) · votaram ${rows.filter((r) => r.v).length}`} rotulo="Só mostra quem votou, nunca em quem">
      <input className="campo__entrada" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 8 }} />
      <div style={{ overflowX: 'auto' }}><table className="tabela"><thead><tr><th>Nome</th><th>E-mail</th><th>UF</th><th>Voto</th></tr></thead><tbody>{rows.map((r) => <tr key={r.uid}><td>{r.name}</td><td>{r.email}</td><td>{r.uf}</td><td>{r.v ? <span className="etiqueta etiqueta--sucesso">VOTOU</span> : <span className="etiqueta">NÃO VOTOU</span>}</td></tr>)}</tbody></table></div>
    </Cartao>
  );
}

function Fatos() {
  const { races } = useApuracao(), [facts, setFacts] = useState<Fact[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => onValue(ref(db, `elections/${ELECTION_ID}/facts`), (s) => setFacts(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => JSON.parse(v.json) as Fact).sort((a, b) => b.at - a.at)), () => undefined), []);
  const all = useMemo(() => [...races.presidente, ...Object.values(races.governador).flat(), ...Object.values(races.senador).flat()].filter(Boolean) as Candidate[], [races]);
  const rebuild = (list: Fact[]) => { const op = buildOpinion(list, Date.now()); return saveOpinion(ELECTION_ID, op, list.filter((f) => !f.ignored).length); };
  const add = async () => { if (!text.trim()) return; setBusy(true); try { const f: Fact = { id: Date.now().toString(36), text: text.trim(), at: Date.now(), analysis: analyzeFact(text, all) }; await saveFact(ELECTION_ID, f); await rebuild([f, ...facts]); setText(''); } finally { setBusy(false); } };
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 860 }}>
      <Cartao titulo="Registrar um fato da campanha" rotulo="Muda o humor do eleitorado simulado">
        <p>Escreva o que aconteceu no grupo (“Fulano foi acusado de corrupção”, “Beltrano anunciou obra”). O motor lê o texto, acha os candidatos e ajusta o “momento” deles na hora de simular os 80%.</p>
        <textarea className="campo__entrada" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
        <button type="button" className="botao botao--primario" style={{ marginTop: 8 }} disabled={busy || !text.trim()} onClick={() => void add()}>Analisar e registrar</button>
        {all.length === 0 && <Aviso>Só funciona depois que o motor publicar a lista de candidatos.</Aviso>}
      </Cartao>
      <Cartao titulo={`Fatos (${facts.length})`}>{facts.length === 0 ? <Vazio>Nenhum fato registrado.</Vazio> : facts.map((f) => <div key={f.id} style={{ padding: '6px 0', borderBottom: '1px solid rgba(128,128,128,.25)', opacity: f.ignored ? 0.5 : 1 }}><b>{f.text}</b><br /><small>{f.analysis.summary}</small><br /><button type="button" className="botao botao--pequeno" onClick={() => void saveFact(ELECTION_ID, { ...f, ignored: !f.ignored }).then(() => rebuild(facts.map((x) => (x.id === f.id ? { ...x, ignored: !x.ignored } : x))))}>{f.ignored ? 'Reativar' : 'Ignorar'}</button> <button type="button" className="botao botao--pequeno botao--perigo" onClick={() => void deleteFact(ELECTION_ID, f.id).then(() => rebuild(facts.filter((x) => x.id !== f.id)))}>Apagar</button></div>)}</Cartao>
    </div>
  );
}

function Acesso({ uid }: { uid: string }) {
  return (
    <Cartao titulo="Como virar administrador" rotulo="Configuração">
      <ol style={{ paddingLeft: 18, display: 'grid', gap: 6 }}>
        <li>No Firebase → Realtime Database → crie o nó <code>admins/&lt;UID&gt;</code> com o valor <code>true</code>.</li>
        <li>O seu UID: <code className="mono">{uid}</code> <button type="button" className="botao botao--pequeno" onClick={() => void navigator.clipboard.writeText(uid)}>Copiar</button></li>
        <li>Para o servidor congelar a contagem sem o seu navegador aberto, defina <code>FIREBASE_DB_SECRET</code> no ambiente do site.</li>
      </ol>
    </Cartao>
  );
}

/** Selo "ELEIÇÕES ____": é sempre a MESMA arte; o admin só escreve o ano (2027, 2028…). Vale no site eleitoral, nas pesquisas e na apuração. */
function SeloAno() {
  const { meta, now } = useApuracao(), [v, setV] = useState(''), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { setV(meta?.brandYear ?? ''); }, [meta?.brandYear]);
  const atual = brandYearOf(meta, now), previa = v.trim() || atual;
  const salvar = async (valor: string) => { setBusy(true); setMsg(null); try { await saveBrandYear(ELECTION_ID, valor); setMsg({ t: 'sucesso', s: valor.trim() ? `Selo atualizado: ELEIÇÕES ${valor.trim()}.` : 'Selo voltou ao ano da votação.' }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message }); } finally { setBusy(false); } };
  if (!meta) return <Cartao titulo="Selo das eleições (ano)" rotulo="Disponível depois de iniciar a temporada"><p style={{ opacity: 0.8 }}>Inicie a temporada para trocar o ano do selo.</p></Cartao>;
  return (
    <Cartao titulo="Selo das eleições (ano)" rotulo={`Hoje: ELEIÇÕES ${atual}`}>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div aria-label={`Prévia do selo: eleições ${previa}`} style={{ background: '#1e2128', borderRadius: 12, padding: '12px 18px', lineHeight: 1, minWidth: 150 }}>
          <div style={{ fontWeight: 900, letterSpacing: '.04em', fontSize: 20, color: '#fff' }}>EL<span style={{ display: 'inline-block', width: 16, height: 14, margin: '0 1px', background: 'linear-gradient(#2f9e44 0 33%, #f5b301 33% 66%, #2f9e44 66%)', verticalAlign: 'middle' }} />IÇÕES</div>
          <div style={{ fontWeight: 900, fontSize: 46, letterSpacing: '-.02em', background: 'linear-gradient(#f5b301, #f59e0b)', WebkitBackgroundClip: 'text', color: 'transparent' }}>{previa}</div>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#cbd5e1', letterSpacing: '.04em' }}>#VOTONADEMOCRACIA</div>
        </div>
        <div style={{ display: 'grid', gap: 8, flex: 1, minWidth: 220 }}>
          <Campo rotulo="Ano do selo" ajuda="Escreva o ano (ex.: 2027). A arte é a mesma, só o número muda."><input className="campo__entrada" value={v} maxLength={6} inputMode="numeric" placeholder={String(new Date(meta.voteStart).getFullYear())} onChange={(e) => setV(e.target.value.replace(/[^0-9A-Za-z]/g, ''))} /></Campo>
          {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="botao botao--primario" disabled={busy || v.trim().length < 2} onClick={() => void salvar(v)}>Salvar ano</button>
            <button type="button" className="botao" disabled={busy || !meta.brandYear} onClick={() => { setV(''); void salvar(''); }}>Voltar ao ano da votação</button>
          </div>
        </div>
      </div>
    </Cartao>
  );
}
