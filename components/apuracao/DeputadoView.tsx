'use client';
import { useMemo, useState } from 'react';
import { CandidatePortrait } from '@/components/CandidatePortrait';
import { FluidCounter } from '@/components/FluidCounter';
import { deputySnapshot } from '@/lib/deputado/apuracao';
import { DEP_SEATS } from '@/lib/seats';
import { STATES, UFS, type UF } from '@/lib/states';
import { useBatchSeconds } from '@/lib/store';
import type { Candidate, Opinion, Snapshot } from '@/lib/types';

const pt = (v: number, d = 2) => v.toFixed(d).replace('.', ',');
const HOW = { qp: 'ELEITO POR QP', media: 'ELEITO POR MÉDIA' } as const;

/** Deputado Federal: candidatos por estado com "eleito por QP / por média", partidos com cadeiras e o quociente eleitoral; "Brasil" soma a bancada dos estados já fechados. */
export function DeputadoView({ deps, snap, finalSnap, seed, real, wPlayers, finished, year, opinion }: { opinion?: Opinion; deps: Partial<Record<UF, Candidate[]>>; snap: Snapshot; finalSnap: Snapshot; seed: string; real: Record<string, number>; wPlayers: number; finished: boolean; year: number }) {
  const dur = useBatchSeconds(), ufs = UFS.filter((u) => deps[u]?.length), [uf, setUf] = useState<UF | ''>(() => (ufs.slice().sort((a, b) => DEP_SEATS[b] - DEP_SEATS[a])[0] ?? '') as UF | ''), [all, setAll] = useState(false);
  const d = useMemo(() => deputySnapshot(deps, snap, finalSnap, seed, real, wPlayers, opinion), [deps, snap, finalSnap, seed, real, wPlayers, opinion]), st = uf ? d.states[uf] : undefined;
  const cmap = useMemo(() => new Map(Object.values(deps).flat().filter(Boolean).map((c) => [c!.id, c!])), [deps]);
  if (!ufs.length) return <section className="rounded-2xl border border-[#2f3337] bg-[#1c1e21] p-10 text-center text-slate-400">Não há candidatos a Deputado Federal nesta eleição. Eles aparecem aqui quando as candidaturas forem deferidas em <b className="text-slate-200">Partidos</b>.</section>;
  const rows = st ? (all ? st.ranking : st.ranking.slice(0, 10)) : [], elected = st?.ranking.filter((r) => r.status).length ?? 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="text-[28px] font-extrabold tracking-tight text-white">Deputado federal{uf ? ` · ${uf}` : ' · Brasil'} {st && <small className="ml-2 text-[14px] font-medium text-slate-400">{st.seats} vagas</small>}</h2><p className="text-[12px] text-slate-500">Eleição {year} · voto proporcional (quociente eleitoral, quociente partidário e sobras)</p></div>
        <label className="block"><span className="sr-only">Estado</span><select value={uf} onChange={(e) => { setUf(e.target.value as UF | ''); setAll(false); }} className="h-10 w-52 rounded-xl border border-[#2f3337] bg-[#1c1e21] px-3 text-[13px] text-slate-100 outline-none"><option value="">Brasil (bancada)</option>{ufs.map((u) => <option key={u} value={u}>{STATES[u].name}</option>)}</select></label>
      </div>

      {st ? (
        <>
          <div className="flex flex-wrap gap-y-3 rounded-2xl border border-[#2f3337] bg-[#1c1e21] px-5 py-4">
            {[['Precincts apurados', `${pt(st.done ? 100 : Math.min(99.9, Math.floor(st.p * 10000) / 100))}%`], ['Comparecimento', st.turnout.toLocaleString('pt-BR')], ['Votos válidos', st.validVotes.toLocaleString('pt-BR')], ['Brancos e nulos', (st.blank + st.nul).toLocaleString('pt-BR')], ['Quociente eleitoral', st.qe.toLocaleString('pt-BR')]].map(([k, v]) => <div key={k} className="min-w-0 flex-1 border-l border-[#2f3337] px-4 first:border-l-0 first:pl-0"><p className="text-[12px] text-slate-400">{k}</p><p className="mt-0.5 text-[18px] font-extrabold tabular-nums text-white">{v}</p></div>)}
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="rounded-2xl border border-[#2f3337] bg-[#1c1e21] p-5"><h3 className="mb-3 text-[15px] font-bold text-white">Candidatos {finished || st.done ? `· ${elected} eleitos` : ''}</h3>
              <ul className="divide-y divide-[#2a2d30]">{rows.map((r) => { const c = cmap.get(r.id); return (
                <li key={r.id} className="flex items-start gap-3 py-3.5 first:pt-1"><div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border-2" style={{ borderColor: r.color }}><CandidatePortrait id={r.id} name={r.name} color={r.color} photo={c?.photo} className="!aspect-square h-full w-full" /></div>
                  <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><b className="block truncate text-[14px] text-white">{r.name}</b><span className="text-[12px] text-slate-400">{c?.number} · {r.party}</span></div><b className="shrink-0 text-[22px] font-extrabold tabular-nums" style={{ color: r.status ? '#3fb950' : '#fff' }}><FluidCounter value={r.share * 100} decimals={2} suffix="%" duration={dur} /></b></div>
                    <div className="mt-1.5 h-[3px] rounded-full bg-white/10"><i className="block h-full rounded-full" style={{ width: `${Math.min(100, (r.share / (st.ranking[0]?.share || 1)) * 100)}%`, background: r.color }} /></div>
                    <div className="mt-1.5 flex items-center justify-between text-[12px] text-slate-400"><span>{r.votes.toLocaleString('pt-BR')} votos</span>{r.status && <span className="rounded-full bg-[#2ea043] px-2.5 py-0.5 text-[10.5px] font-extrabold tracking-wide text-white">{HOW[r.status]}</span>}</div></div></li>); })}</ul>
              {st.ranking.length > 10 && <button onClick={() => setAll((a) => !a)} className="mt-3 w-full rounded-xl border border-dashed border-[#3a3f44] py-2 text-[12.5px] font-semibold text-slate-300 transition hover:bg-white/5">{all ? 'Mostrar menos' : `Ver todos (${st.ranking.length})`}</button>}
            </section>
            <aside className="rounded-2xl border border-[#2f3337] bg-[#1c1e21] p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-[15px] font-bold text-white">Partidos</h3><span className="font-mono text-[10.5px] text-slate-500">QE {st.qe.toLocaleString('pt-BR')}</span></div>
              <ul className="space-y-2.5">{st.parties.map((p) => { const col = [...cmap.values()].find((c) => c.party === p.party)?.color ?? '#64748b'; return <li key={p.party}><div className="flex items-baseline justify-between text-[13px]"><span className="flex items-center gap-2 font-semibold text-slate-100"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: col }} />{p.party}</span><span className="tabular-nums text-slate-300">{pt(p.shareOfValid * 100)}% · <b className="text-white">{st.done ? p.seats : '—'}</b> <small className="text-slate-500">cadeira{p.seats === 1 ? '' : 's'}</small></span></div><div className="mt-1 h-[3px] rounded-full bg-white/10"><i className="block h-full rounded-full" style={{ width: `${Math.min(100, p.shareOfValid * 100 * 2.4)}%`, background: col }} /></div></li>; })}</ul>
              {!st.done && <p className="mt-3 text-[11px] text-slate-500">As cadeiras são definidas quando o estado termina de apurar.</p>}
            </aside>
          </div>
        </>
      ) : (
        <section className="rounded-2xl border border-[#2f3337] bg-[#1c1e21] p-5"><h3 className="mb-3 text-[15px] font-bold text-white">Bancada na Câmara · {d.national.seatsDecided} de {ufs.reduce((a, u) => a + DEP_SEATS[u], 0)} cadeiras definidas</h3>
          {d.national.parties.length ? <ul className="grid gap-2 sm:grid-cols-2">{d.national.parties.map((p) => <li key={p.party} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-4 py-3"><i className="h-3 w-3 rounded-sm" style={{ background: p.color }} /><b className="flex-1 text-slate-100">{p.party}</b><span className="font-mono text-[13px] text-slate-400">{p.votes.toLocaleString('pt-BR')} votos</span><b className="w-20 text-right text-[18px] text-white">{p.seats}</b></li>)}</ul> : <p className="text-sm text-slate-500">Nenhum estado terminou de apurar ainda.</p>}</section>
      )}
    </div>
  );
}
