'use client';
import { LayoutGroup, motion } from 'framer-motion';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { MapAnnouncements } from '@/components/Announcements';
import { BlankNullRows } from '@/components/BlankNull';
import { CandidatePortrait } from '@/components/CandidatePortrait';
import { FinalRanking } from '@/components/ElectionResult';
import { FluidCounter } from '@/components/FluidCounter';
import { GovernorPanel, SenatePanel } from '@/components/RacePanels';
import { Scoreboard } from '@/components/Scoreboard';
import { Card, Logo, PHASE_LABEL } from '@/components/ui';
import type { ApurationEngine } from '@/lib/engine/ApurationEngine';
import { ELECTION_ID } from '@/lib/firebase';
import { fmtClock, fmtDur } from '@/lib/format';
import { scopeKey, useHistory as useMunicipal, type HistScope } from '@/lib/apuracaoHistory';
import { STATES, UFS, type UF } from '@/lib/states';
import { officesOf, useApuracao, useBatchSeconds } from '@/lib/store';
import { useAnnouncements } from '@/lib/useAnnouncements';
import { useAutoFreeze } from '@/lib/useAutoFreeze';
import type { Candidate, Office, RankRow, Snapshot } from '@/lib/types';
import { ClimaxBanner } from './ClimaxBanner';
import { EvolutionLineChart } from './EvolutionLineChart';
import { LegadoResults } from './LegadoResults';
import { DeputadoView } from './DeputadoView';

const TABS: { id: Office; label: string; long: string }[] = [{ id: 'presidente', label: 'Presidente', long: 'Presidente' }, { id: 'governador', label: 'Governador', long: 'Governador' }, { id: 'senador', label: 'Senado', long: 'Senado' }];
/** Rodapé do site. Configurável: NEXT_PUBLIC_FOOTER_TEXT (ex.: "© 2026 Sua Empresa LTDA. Todos os direitos reservados."). */
export const FOOTER_TEXT = process.env.NEXT_PUBLIC_FOOTER_TEXT?.trim() || 'Simulação de RPG — candidatos, votos e resultados fictícios.';
const hhmm = (t: number) => (t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--');
/** % apurada com 2 casas, como no site de referência — e SEMPRE abaixo de 100 até a última urna (regra do projeto: 99,9 antes do fim). */
export const pctSections = (apurado: number, done: boolean) => (done ? 100 : Math.min(99.9, Math.floor(apurado * 10000) / 100));
const fmtPct2 = (v: number) => v.toFixed(2).replace('.', ',');

/** Decisão de um estado (governador/senador/presidente no estado) e o instante exato em que ela aconteceu (busca binária no motor determinístico). */
function useStateDecision(engine: ApurationEngine | null, snap: Snapshot | null, office: Office, uf: UF | null, from: number): { kind: 'runoff' | 'elected'; ids: string[]; at: number | null } | null {
  const race = uf ? snap?.states[uf]?.races[office] : undefined, dec = race && race.decided && race.status !== 'counting' ? { kind: race.status as 'runoff' | 'elected', ids: race.winners } : null;
  const key = dec && uf ? `${office}|${uf}|${dec.kind}|${dec.ids.join()}` : '', [found, setFound] = useState<{ key: string; at: number } | null>(null);
  useEffect(() => {
    if (!dec || !engine || !uf || found?.key === key) return;
    let lo = from, hi = Math.max(from, useApuracao.getState().now || Date.now());
    for (let k = 0; k < 24 && hi - lo > 1000; k++) { const mid = (lo + hi) / 2; if (engine.at(mid).states[uf]?.races[office]?.decided) hi = mid; else lo = mid; }
    setFound({ key, at: hi });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return dec ? { ...dec, at: found?.key === key ? found.at : null } : null;
}

/** Quadro por estado (no lugar do mapa): um cartão por UF com o líder, a % e quanto já foi apurado. Clicar abre o estado. */
function StateBoard({ cmap, snap, office, focus, setFocus, races, children }: { cmap: Record<string, Candidate>; snap: Snapshot | null; office: Office; focus: UF | null; setFocus: (u: UF | null) => void; races: import('@/lib/types').Races; children?: React.ReactNode }) {
  const ufs = UFS.filter((u) => office === 'presidente' || races[office][u]?.length);
  return (
    <div className="relative min-h-[420px] p-3">
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
        {ufs.map((u) => {
          const st = snap?.states[u], row = (office === 'presidente' ? st?.races.presidente : st?.races[office])?.ranking[0], c = row && row.votes > 0 ? cmap[row.id] : undefined;
          return (
            <button key={u} onClick={() => setFocus(focus === u ? null : u)} aria-pressed={focus === u} title={STATES[u].name} className={`rounded-lg border px-2 py-1.5 text-left transition ${focus === u ? 'border-white/70' : 'border-white/10 hover:border-white/30'}`} style={{ background: c ? `${c.color}26` : '#202225', borderLeft: `3px solid ${c?.color ?? '#3a3f45'}` }}>
              <span className="flex items-baseline justify-between font-mono text-[11px]"><b className="text-white">{u}</b><span className="text-slate-400">{st ? st.apuradoPct.toFixed(1).replace('.', ',') : '0,0'}%</span></span>
              <span className="block truncate text-[11px] text-slate-200">{c?.name.split(' ').slice(-1)[0] ?? '—'}</span>
              <span className="font-mono text-[11px] font-bold" style={{ color: c?.color ?? '#8c939b' }}>{row && row.votes > 0 ? `${(row.share * 100).toFixed(1).replace('.', ',')}%` : '—'}</span>
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}
function Clock() { const now = useApuracao((s) => s.now); return <span className="font-mono tabular-nums">{fmtClock(now)}</span>; }
function Countdown() {
  const now = useApuracao((s) => s.now), meta = useApuracao((s) => s.meta), phase = useApuracao((s) => s.phase);
  const next = meta && ({ scheduled: ['A votação começa em', meta.voteStart], voting: ['A votação termina em', meta.voteEnd], between: ['A apuração começa em', meta.countStart] } as Record<string, [string, number]>)[phase];
  return next ? <span className="font-mono text-[11px] text-sky-300">{next[0]} {fmtDur(next[1] - now)}</span> : null;
}

/** Uma linha-cartão do placar: foto com borda na cor do candidato, nome, sigla colorida, votos, barra (marca de 50%) e % grande. Travado → borda dourada + "2º TURNO". */
function CandRow({ c, row, mark, dur }: { c: Candidate; row: RankRow; mark: 'runoff' | 'elected' | null; dur: number }) {
  const gold = mark === 'runoff', green = mark === 'elected';
  return (
    <motion.li layout="position" transition={{ type: 'spring', stiffness: 380, damping: 36 }} className={`rounded-xl border p-2.5 ${gold ? 'gold-glow border-amber-300/55 bg-amber-300/[0.06]' : green ? 'border-emerald-400/50 bg-emerald-400/[0.06]' : 'border-transparent bg-[#292b2f]'}`}>
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2" style={{ borderColor: c.color }}><CandidatePortrait id={c.id} name={c.name} color={c.color} photo={c.photo} className="!aspect-square h-full w-full" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2"><b className="truncate text-[14px] font-bold text-white">{c.name}</b>{c.party && <span className="shrink-0 font-mono text-[10.5px] font-bold uppercase tracking-wide" style={{ color: c.color }}>{c.party}</span>}</div>
          <div className="font-mono text-[11.5px] text-slate-400"><FluidCounter value={row.votes} duration={dur} /> votos</div>
          <div className="relative mt-1.5 h-1 rounded-full bg-white/10"><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, row.share * 100)}%`, background: c.color, transition: `width ${dur}s linear` }} /><i className="absolute -top-[2px] left-1/2 h-2 w-px bg-white/45" aria-hidden /></div>
        </div>
        <div className="shrink-0 text-right">
          <b className="block text-[21px] font-extrabold leading-none tracking-tight text-white"><FluidCounter value={row.share * 100} decimals={2} suffix="%" duration={dur} /></b>
          {mark && <span className={`mt-1 block font-mono text-[10px] font-bold tracking-[0.14em] ${gold ? 'text-amber-300' : 'text-emerald-300'}`}>{gold ? '2º TURNO' : 'ELEITO(A)'}</span>}
        </div>
      </div>
    </motion.li>
  );
}

/**
 * ApurationBroadcastLayout — a tela de apuração "definitiva": UM cartão arredondado com cabeçalho (AO VIVO, cargo/turno, % das seções, relógio),
 * mapa municipal (esquerda) + placar lateral (direita) + gráfico "Ao longo da apuração" (embaixo). Acima: abas de cargo e chips de estado; abaixo: rodapé
 * e os painéis nacionais (governadores, Senado, resultado final). Quem alimenta as duas stores é este componente (motor → store municipal).
 */
export function ApurationBroadcastLayout() {
  const meta = useApuracao((s) => s.meta), planData = useApuracao((s) => s.planData), snap = useApuracao((s) => s.snap), engine = useApuracao((s) => s.engine), phase = useApuracao((s) => s.phase), races = useApuracao((s) => s.races), cmap = useApuracao((s) => s.cmap);
  const office = useApuracao((s) => s.office), focus = useApuracao((s) => s.focus), setOffice = useApuracao((s) => s.setOffice), setFocus = useApuracao((s) => s.setFocus), tv = useApuracao((s) => s.tv), setTv = useApuracao((s) => s.setTv), auto = useApuracao((s) => s.auto), setAuto = useApuracao((s) => s.setAuto), testing = useApuracao((s) => s.testing);
  const isLocked = useMunicipal((s) => s.isSecondRoundDefined), lockedAt = useMunicipal((s) => s.lockedAt), lockIds = useMunicipal((s) => s.lockIds), lockKind = useMunicipal((s) => s.lockKind);
  const [dep, setDep] = useState(false), planData2 = useApuracao((s) => s.planData), setOfficeRaw = setOffice;
  const depOpinion = useMemo(() => { if (planData2?.opinion) return planData2.opinion; try { return planData2?.opinionJson ? (JSON.parse(planData2.opinionJson) as import('@/lib/types').Opinion) : undefined; } catch { return undefined; } }, [planData2?.opinion, planData2?.opinionJson]);
  const hasDep = Object.values(races.deputado ?? {}).some((l) => l?.length), pickOffice = (o: Office) => { setDep(false); setOfficeRaw(o); };
  const countEnd = engine?.config.schedule.countEnd ?? 0, dur = useBatchSeconds(), offices = officesOf(races), nowForBanner = useApuracao((s) => s.now);
  useAutoFreeze(ELECTION_ID);
  useAnnouncements();

  // ── contexto: quais candidatos, qual recorte (Brasil ou um estado) ──
  const national = office === 'presidente' && !focus, uf = focus, st = uf ? snap?.states[uf] : undefined;
  const cands = useMemo<Candidate[]>(() => (office === 'presidente' ? races.presidente : uf ? races[office][uf] ?? [] : []), [office, uf, races]);
  const eKey = `${testing ?? 'live'}|${meta?.countStart ?? 0}|${meta?.round ?? 0}|${planData?.salt ?? 0}`;
  const finalSnap = useMemo(() => (engine && meta && countEnd ? engine.at(countEnd + 1) : null), [engine, countEnd]); // eslint-disable-line react-hooks/exhaustive-deps
  const ufsWithRace = useMemo(() => (office === 'presidente' ? [] : UFS.filter((u) => races[office][u]?.length)), [office, races]);
  const scope = useMemo<HistScope>(() => ({ office, uf: national ? null : uf }), [office, uf, national]), histKey = `${eKey}|${scopeKey(scope)}|${cands.map((c) => c.id).join()}`;

  // Governador/Senado sempre mostram UM estado (como no site de referência): ao entrar na aba, escolhe o maior colégio eleitoral com disputa
  useEffect(() => { if (office !== 'presidente' && !focus && ufsWithRace.length) setFocus([...ufsWithRace].sort((a, b) => STATES[b].electorate - STATES[a].electorate)[0]); }, [office, focus, ufsWithRace, setFocus]);
  // rodízio automático entre cargos (pausa só quando alguém deu zoom num estado no mapa nacional)
  const cycle = offices.join();
  useEffect(() => {
    if (!auto.on || offices.length < 2 || (focus && office === 'presidente')) return;
    const t = setTimeout(() => setOffice(offices[(offices.indexOf(office) + 1) % offices.length]), auto.sec * 1000);
    return () => clearTimeout(t);
  }, [auto.on, auto.sec, cycle, office, focus]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // atalho T = modo transmissão (ignora quando você está digitando)
    const h = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest('input,textarea,select')) return; if (e.key.toLowerCase() === 't' && !e.ctrlKey && !e.metaKey) setTv(!useApuracao.getState().tv); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [setTv]);

  // ── motor → store municipal ──
  useEffect(() => { useMunicipal.getState().reset(); }, [eKey]); // outra eleição (ou modo teste): zera histórico e trava do desfecho
  useEffect(() => { // histórico do gráfico: reconstrói o passado ao entrar (o motor é determinístico) e depois acrescenta uma fotografia a cada 1%
    if (!engine || !snap || !meta || !cands.length || (phase !== 'counting' && phase !== 'finished')) return;
    const m = useMunicipal.getState(), to = Math.min(useApuracao.getState().now || Date.now(), countEnd);
    if (m.histKey !== histKey) m.backfillHistory(engine, meta.countStart, to, cands, histKey, scope); else m.pushSnapshot(snap, cands, to, scope);
  }, [snap, histKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // trava do 2º turno nacional (presidente): descobre o instante exato do desfecho
    if (!engine || !snap?.outcome || !meta || office !== 'presidente') return;
    useMunicipal.getState().checkSecondRoundLock(snap, engine, meta.countStart, Math.min(useApuracao.getState().now || Date.now(), countEnd));
  }, [snap?.outcome, engine, meta, office]); // eslint-disable-line react-hooks/exhaustive-deps
  const stateDec = useStateDecision(engine, snap, office, office === 'presidente' && national ? null : uf, meta?.countStart ?? 0);
  const decision = office === 'presidente' && national ? (isLocked && lockKind ? { kind: lockKind, ids: lockIds, at: lockedAt } : null) : stateDec;

  // ── dados do recorte atual ──
  const race = st?.races[office], rows: RankRow[] = (national ? snap?.ranking : race?.ranking) ?? [];
  const zero: RankRow[] = cands.map((c) => ({ id: c.id, votes: 0, share: 0, gap: 0 }));
  const list = rows.length ? rows : zero, byId = (id: string) => cands.find((c) => c.id === id) ?? cmap[id];
  const bn = national ? snap?.totals.presidente : race, valid = list.reduce((a, r) => a + r.votes, 0), blankNull = bn ? bn.blank + bn.nul : 0;
  const pct = pctSections(national ? snap?.apurado ?? 0 : st?.apurado ?? 0, national ? !!snap?.finished && snap.apuradoPct >= 100 : !!st?.done);
  const live = phase === 'counting', title = `${TABS.find((t) => t.id === office)!.long}${uf ? ` · ${uf}` : ''}`, scopeLabel = uf ? STATES[uf].name.toUpperCase() : 'BRASIL';
  const labels = undefined;
  const ctx = `${uf ?? 'br'}|${office}`, fin = phase === 'finished' && !!meta;
  const legadoMode = !!meta && !tv; // fora do modo transmissão a tela é a do Legado (Resultados) em TODAS as fases
  const controls = (
    <>
      {offices.length > 1 && <button type="button" className="botao botao--pequeno" aria-pressed={auto.on} onClick={() => setAuto({ on: !auto.on })} title="Alterna sozinho entre presidente, governador e senado">{auto.on ? '● Alternando' : 'Alternar automático'}</button>}
      {offices.length > 1 && auto.on && <select value={auto.sec} onChange={(e) => setAuto({ sec: Number(e.target.value) })} className="campo__selecao" aria-label="Tempo de cada tela">{[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n}s</option>)}</select>}
      <button type="button" className="botao botao--pequeno" onClick={() => setTv(true)} title="Esconde menu e topo para transmitir (atalho: T)">Modo transmissão</button>
    </>
  );

  return (
    <div className="relative isolate space-y-3.5">
      <div aria-hidden className="bc-grid bc-glow pointer-events-none absolute -inset-y-3 inset-x-0 -z-10 rounded-3xl" />
      {tv && (
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-3"><Logo size={44} /><div><p className="eyebrow">Justiça Eleitoral · RP</p><p className="text-lg font-extrabold leading-tight">{meta?.title?.trim() || 'Apuração'}</p></div></div>
        </div>
      )}

      {/* abas de cargo (acima do cartão) */}
      <div className={`flex flex-wrap items-center justify-between gap-3 ${legadoMode ? 'hidden' : ''}`}>
        <div className="flex flex-wrap items-center gap-3">
          {!tv && <Link href="/eleicoes" className="text-[13px] text-slate-400 transition hover:text-white"><span aria-hidden>←</span> Eleições <span className="text-slate-600">/</span> <b className="font-semibold text-slate-100">Apuração</b></Link>}
          <nav className="flex gap-1 rounded-full border border-white/10 bg-[#202225] p-1" aria-label="Cargo">
            {TABS.map((t) => {
              const on = offices.includes(t.id);
              return <button key={t.id} disabled={!on} onClick={() => pickOffice(t.id)} aria-pressed={!dep && office === t.id} title={on ? undefined : 'Sem candidatos nesta eleição'} className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition ${!dep && office === t.id ? 'bg-white text-slate-900 shadow' : on ? 'text-slate-300 hover:bg-white/10' : 'cursor-not-allowed text-slate-600'}`}>{t.label}</button>;
            })}
            <button disabled={!hasDep} onClick={() => setDep(true)} aria-pressed={dep} title={hasDep ? undefined : 'Sem candidatos a Deputado Federal'} className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition ${dep ? 'bg-white text-slate-900 shadow' : hasDep ? 'text-slate-300 hover:bg-white/10' : 'cursor-not-allowed text-slate-600'}`}>Deputado Federal</button>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {offices.length > 1 && (
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#202225] px-2 py-1">
              <button onClick={() => setAuto({ on: !auto.on })} aria-pressed={auto.on} className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${auto.on ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`} title="Alterna sozinho entre presidente, governador e senado">{auto.on ? '● Alternando' : 'Alternar automático'}</button>
              <select value={auto.sec} onChange={(e) => setAuto({ sec: Number(e.target.value) })} className="rounded-md bg-black/30 px-1.5 py-1 font-mono text-[11px] text-slate-200 outline-none" aria-label="Tempo de cada tela">{[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n}s</option>)}</select>
              {auto.on && !focus && <span className="hidden h-1 w-14 overflow-hidden rounded-full bg-white/10 sm:block"><i key={office} className="auto-bar" style={{ animationDuration: `${auto.sec}s` }} /></span>}
            </div>
          )}
          <button onClick={() => setTv(!tv)} className="btn-ghost !px-3 !py-1.5 text-xs" title="Esconde menu e topo para transmitir (atalho: T)">{tv ? 'Sair do modo transmissão' : 'Modo transmissão'}</button>
        </div>
      </div>
      {office !== 'presidente' && ufsWithRace.length > 0 && !fin && !legadoMode && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estado">
          {[...ufsWithRace].sort().map((u) => <button key={u} onClick={() => setFocus(u)} aria-pressed={focus === u} title={STATES[u].name} className={`rounded-full border px-3 py-1 font-mono text-[12px] font-semibold transition ${focus === u ? 'border-white bg-white text-slate-900' : 'border-white/10 bg-[#202225] text-slate-300 hover:bg-white/10'}`}>{u}</button>)}
        </div>
      )}

      {dep && !legadoMode && snap && finalSnap && engine ? <DeputadoView opinion={depOpinion} deps={races.deputado ?? {}} snap={snap} finalSnap={finalSnap} seed={engine.seed} real={planData2?.realVotes ?? {}} wPlayers={planData2?.weights?.players ?? 0.2} finished={phase === 'finished'} year={new Date(meta?.voteStart ?? Date.now()).getFullYear()} /> : offices.length === 0 ? <Card className="grid min-h-[360px] place-items-center text-center text-slate-400">Nenhuma eleição configurada. Use o Painel de Controle.</Card> : legadoMode && meta ? (
        <LegadoResults situacao={phase === 'finished' ? 'encerrada' : phase === 'counting' ? 'apurando' : 'agendada'} races={races} extra={controls} depView={snap && finalSnap && engine ? <DeputadoView opinion={depOpinion} deps={races.deputado ?? {}} snap={snap} finalSnap={finalSnap} seed={engine.seed} real={planData2?.realVotes ?? {}} wPlayers={planData2?.weights?.players ?? 0.2} finished={phase === 'finished'} year={new Date(meta?.voteStart ?? Date.now()).getFullYear()} /> : null} office={office} uf={uf} national={national} title={title} round={meta.round ?? 1} electionTitle={meta.title?.trim() || 'Eleição Geral Ordinária'} endAt={countEnd} year={new Date(meta.voteStart).getFullYear()} offices={offices} ufsWithRace={ufsWithRace} seats={races.senSeats ?? 2}
          cands={cands} cmap={cmap} list={list} decision={decision} snap={snap} st={st} turnout={national ? snap?.turnout : st?.turnout} blank={bn?.blank ?? 0} nul={bn?.nul ?? 0} blankPct={bn?.blankPct ?? 0} nulPct={bn?.nulPct ?? 0} valid={valid} pct={pct} labels={labels} histKey={histKey} now={nowForBanner} setOffice={pickOffice} onDeputado={() => setDep(true)} hasDep={hasDep} setFocus={setFocus} />
      ) : (
        <article className="bc-card overflow-hidden" aria-label={`Apuração · ${title}`}>
          {/* cabeçalho */}
          <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[#2f3337] px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10.5px] font-bold tracking-[0.16em] ${live ? 'border-red-500/40 bg-red-500/15 text-red-300' : 'border-white/12 bg-white/5 text-slate-300'}`}>{live && <i className="live-dot h-1.5 w-1.5 rounded-full bg-red-400" />}{live ? 'AO VIVO' : PHASE_LABEL[phase] ?? ''}</span>
              <h1 className="text-[22px] font-extrabold leading-none tracking-tight text-white">{title}<span className="ml-2 text-[15px] font-medium text-slate-400">· {meta?.round ?? 1}º turno</span></h1>
            </div>
            <div className="flex flex-1 items-center justify-end gap-5">
              <div className="flex min-w-[250px] max-w-[420px] flex-1 flex-col gap-1.5">
                <div className="flex items-baseline justify-end gap-1.5 text-[12.5px] text-slate-400"><b className="text-[15px] font-extrabold text-white"><FluidCounter key={ctx} value={pct} decimals={2} suffix="%" duration={dur} /></b> dos precincts apurados</div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Precincts apurados"><motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" initial={false} animate={{ width: `${pct}%` }} transition={{ duration: dur, ease: 'linear' }} /></div>
              </div>
              <div className="shrink-0 text-right text-[12.5px] leading-tight text-slate-300"><div><Clock /><span className="text-slate-500"> · sem hora para acabar</span></div>{!live && <Countdown />}{snap?.stalled && <div className="mt-0.5 flex items-center justify-end gap-1.5 font-mono text-[11px] text-amber-300"><i className="live-dot h-1.5 w-1.5 rounded-full bg-amber-300" />aguardando precincts · conferência das cédulas…</div>}</div>
            </div>
          </header>

          {/* corpo: mapa + placar */}
          <div className="grid md:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
            <div className="relative min-w-0">
<StateBoard cmap={cmap} snap={snap} office={office} focus={focus} setFocus={setFocus} races={races}>
                <ClimaxBanner show={!!decision} kind={decision?.kind ?? null} ids={decision?.ids ?? []} at={decision?.at ?? null} cmap={cmap} now={nowForBanner} />
                <MapAnnouncements bigClassName="bottom-24 right-3" smallClassName="right-3 top-16" />
              </StateBoard>
            </div>
            <aside className="flex min-w-0 flex-col border-t border-[#2f3337] bg-white/[0.015] md:border-l md:border-t-0" aria-label={`Placar · ${scopeLabel}`}>
              <div className="flex items-center justify-between px-4 pb-2 pt-4"><span className="lg-mono !text-[11px] !tracking-[0.2em]">{scopeLabel}</span>{office !== 'presidente' && <span className="lg-mono">{title.split(' · ')[0]}</span>}</div>
              <ul key={ctx} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3 md:max-h-[640px]">
                <LayoutGroup>{list.map((r) => { const c = byId(r.id); if (!c) return null; const mark = decision && decision.ids.includes(r.id) ? decision.kind : null; return <CandRow key={r.id} c={c} row={r} mark={mark} dur={dur} />; })}</LayoutGroup>
                {list.length === 0 && <li className="grid min-h-[160px] place-items-center text-center text-sm text-slate-500">Sem candidatos nesta disputa.</li>}
              </ul>
              <dl className="grid grid-cols-2 gap-4 border-t border-[#2f3337] px-4 py-3.5 font-mono">
                <div><dt className="lg-mono">Válidos</dt><dd className="mt-1 text-[14px] text-slate-100"><FluidCounter key={ctx} value={valid} duration={dur} /></dd></div>
                <div><dt className="lg-mono">Brancos e nulos</dt><dd className="mt-1 text-[14px] text-slate-100"><FluidCounter key={ctx} value={blankNull} duration={dur} /></dd></div>
              </dl>
            </aside>
          </div>

          {/* gráfico */}
          <div className="border-t border-[#2f3337]"><EvolutionLineChart key={histKey} cands={cands} /></div>
        </article>
      )}

      {!tv && !fin && !legadoMode && offices.length > 0 && (
        <section aria-label="Painéis nacionais" className="space-y-3 pt-1">
          <p className="eyebrow px-1">Painéis nacionais</p>
          {office === 'governador' ? <GovernorPanel /> : office === 'senador' ? <SenatePanel /> : (
            <Card title="Resultado nacional" subtitle="Votos válidos">
              {snap?.outcome ? <FinalRanking ranking={snap.ranking} candidates={races.presidente} outcome={snap.outcome} seed={snap.seed} /> : <Scoreboard ranking={snap?.ranking?.length ? snap.ranking : zero} />}
              <div className="mt-4"><BlankNullRows data={snap?.totals.presidente} turnout={snap?.turnout} /></div>
              {!snap?.outcome && <p className="mt-3 font-mono text-[11px] text-slate-500">{snap?.seed ? <>Semente: <b className="text-slate-300">{snap.seed}</b></> : 'A semente da apuração é revelada no fim.'}</p>}
            </Card>
          )}
        </section>
      )}

      {!tv && !legadoMode && (
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-white/[0.07] px-1 pt-4 text-[12px] text-slate-500">
          <span>{FOOTER_TEXT}</span>
          <span className="flex items-center gap-4"><span>Termos de uso</span><span>Privacidade</span><Link href="/imprensa" className="transition hover:text-slate-200">Mídia</Link><span>Contato</span></span>
        </footer>
      )}
    </div>
  );
}
