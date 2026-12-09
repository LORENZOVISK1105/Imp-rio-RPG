'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { buildCalendar, dayNumber } from '@/lib/calendar';
import { deletePoll } from '@/lib/actions';
import { useAuth } from '@/lib/auth';
import { ELECTION_ID } from '@/lib/firebase';
import { fmtDay } from '@/lib/format';
import { GROUPS } from '@/lib/pollPlus';
import { INSTITUTE, INSTITUTES, type Block, type Poll } from '@/lib/polls';
import { bnPct, estimulada, fmtMargin, joinNames, pollDepth, techTie } from '@/lib/pollView';
import { STATES, type UF } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import { pollsDoTurno, usePolls } from '@/lib/data';
import type { Office } from '@/lib/types';
import { CandAvatar, Chip, Dot, Eyebrow, InstLogo, PartyTag, VoteBars } from './elections/parts';
import { PollViewer } from './PollViewer';

const OFFICES: [Office, string][] = [['presidente', 'Presidente'], ['governador', 'Governador'], ['senador', 'Senador']];
const INST_HEX: Record<string, string> = { datafolha: '#38bdf8', quaest: '#a78bfa', ipec: '#34d399', atlasintel: '#fbbf24', parana: '#fb7185', poderdata: '#94a3b8' };
const instName = (id: string) => INSTITUTE[id]?.name ?? id;
const Card = ({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) => <section className={`lg-card fade-up p-5 ${className}`} style={{ animationDelay: `${delay}ms` }}>{children}</section>;
const H = ({ eyebrow, children, right }: { eyebrow?: string; children: ReactNode; right?: ReactNode }) => <div className="mb-3 flex items-start justify-between gap-3"><div>{eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}<h3 className="text-[19px] font-extrabold tracking-tight">{children}</h3></div>{right}</div>;
const Pct = ({ v, className = '' }: { v: number; className?: string }) => <span className={`font-mono font-bold tabular-nums ${className}`}>{Math.round(v)}<span className="text-[0.55em] text-slate-500">%</span></span>;

/** Contador animado (sobe até o valor). */
function CountUp({ to, ms = 900 }: { to: number; ms?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => { let raf = 0; const t0 = performance.now(), tick = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, [to, ms]);
  return <>{v}</>;
}

/** Matriz de calor: coluna = grupo, linha = candidato; a célula é tingida na cor do candidato e o líder de cada coluna ganha moldura. */
function Matrix({ cols, rows, values, bn }: { cols: { id: string; label: string; share: number; margin: number }[]; rows: { id: string; label: string; party?: string; color: string; photo?: string }[]; values: Record<string, number[]>; bn: number[] }) {
  const lead = cols.map((_, ci) => rows.reduce((b, r) => ((values[r.id]?.[ci] ?? 0) > (values[b.id]?.[ci] ?? -1) ? r : b), rows[0]).id);
  return (
    <div className="scroll-x -mx-1 px-1 pb-1">
      <div className="mx-grid" style={{ ['--cols' as string]: cols.length }}>
        <div className="mx-sticky" />
        {cols.map((c) => <div key={c.id} className="px-1 pb-2 text-center"><p className="text-[10.5px] font-bold leading-tight">{c.label}</p><p className="lg-mono mt-1 !text-[8.5px] !tracking-wide">{c.share}% · ±{c.margin.toFixed(1).replace('.', ',')}</p></div>)}
        {rows.map((r, ri) => (
          <div key={r.id} className="contents">
            <div className="mx-sticky flex min-w-0 items-center gap-2 pr-2"><CandAvatar name={r.label} color={r.color} photo={r.photo} size={24} /><span className="min-w-0 truncate text-[12px] font-bold">{r.label}</span>{r.party && <span className="hidden shrink-0 sm:inline-flex"><PartyTag party={r.party} color={r.color} /></span>}</div>
            {cols.map((c, ci) => { const v = values[r.id]?.[ci] ?? 0, top = lead[ci] === r.id; return <div key={c.id} className="fade-up flex h-[34px] items-baseline justify-center gap-[1px] rounded-[7px] pt-[7px] font-mono text-[12.5px] font-bold tabular-nums" style={{ background: `color-mix(in srgb, ${r.color} ${Math.min(60, 10 + v * 1.25)}%, #1c1e21)`, boxShadow: top ? `inset 0 0 0 1.5px ${r.color}` : undefined, animationDelay: `${ri * 40 + ci * 20}ms`, color: top ? '#fff' : '#d4d7db' }}>{v}<span className="text-[8px] text-slate-400">%</span></div>; })}
          </div>
        ))}
        <div className="mx-sticky pl-[34px] text-[12px] text-slate-400">Branco e nulo</div>
        {cols.map((c, ci) => <div key={c.id} className="flex h-[34px] items-baseline justify-center gap-[1px] rounded-[7px] bg-white/[0.05] pt-[7px] font-mono text-[12.5px] font-bold text-slate-300">{bn[ci] ?? 0}<span className="text-[8px] text-slate-500">%</span></div>)}
      </div>
    </div>
  );
}

/** Evolução (Recharts): uma linha por candidato ao longo das pesquisas; marcador do instituto (letra colorida) e dia embaixo; rótulos no fim. */
function Evolution({ polls, anchor }: { polls: Poll[]; anchor: number }) {
  const asc = useMemo(() => [...polls].sort((a, b) => a.createdAt - b.createdAt), [polls]);
  const cands = useMemo(() => { const m = new Map<string, { id: string; label: string; color: string }>(); asc.forEach((p) => estimulada(p)?.items.forEach((i) => m.set(i.id, { id: i.id, label: i.label, color: i.color }))); const last = asc[asc.length - 1]; return [...m.values()].sort((a, b) => (estimulada(last)?.items.find((i) => i.id === b.id)?.pct ?? 0) - (estimulada(last)?.items.find((i) => i.id === a.id)?.pct ?? 0)); }, [asc]);
  const data = asc.map((p, i) => ({ i, inst: p.instituteId, day: dayNumber(anchor, p.createdAt), ...Object.fromEntries(estimulada(p)?.items.map((it) => [it.id, it.pct]) ?? []) }));
  const max = Math.max(40, Math.ceil(Math.max(...data.flatMap((d) => cands.map((c) => ((d as unknown) as Record<string, number>)[c.id] ?? 0))) / 10) * 10);
  const Tick = ({ x, y, payload }: { x?: number; y?: number; payload?: { value: number } }) => { const d = data[payload?.value ?? 0]; if (!d || x === undefined || y === undefined) return null; const c = INST_HEX[d.inst] ?? '#94a3b8'; return <g transform={`translate(${x},${y})`}><circle cy={14} r={7} fill={c} /><text y={14} dy="0.35em" textAnchor="middle" fontSize={8} fontWeight={800} fill="#14161a">{instName(d.inst)[0]}</text><text y={34} textAnchor="middle" fontSize={9} fill="#8c939b" fontFamily="var(--font-mono)" letterSpacing={1}>DIA {d.day}</text></g>; };
  if (data.length < 2) return <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-500">A evolução aparece quando houver 2 ou mais pesquisas.</p>;
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1">{cands.map((c) => <span key={c.id} className="flex items-center gap-1.5 text-[11.5px] text-slate-300"><i className="h-[2px] w-4 rounded" style={{ background: c.color }} />{c.label}</span>)}</div>
      <div className="h-[290px] w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 12, right: 44, left: 0, bottom: 28 }}>
            <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
            <XAxis dataKey="i" tick={<Tick />} axisLine={false} tickLine={false} interval={0} height={50} padding={{ left: 20, right: 10 }} />
            <YAxis domain={[0, max]} ticks={[0, max / 4, max / 2, (3 * max) / 4, max].map(Math.round)} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 9, fill: '#8c939b', fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} width={34} />
            {cands.map((c) => (
              <Line key={c.id} type="monotone" dataKey={c.id} stroke={c.color} strokeWidth={2} dot={{ r: 3, fill: c.color, strokeWidth: 0 }} activeDot={{ r: 5 }} connectNulls isAnimationActive animationDuration={1400} animationEasing="ease-out"
                label={(p: { x?: number; y?: number; index?: number; value?: number }) => (p.index === data.length - 1 && p.x !== undefined ? <text key={`${c.id}${p.index}`} x={p.x + 8} y={(p.y ?? 0) + 3} fontSize={10} fontWeight={800} fill={c.color} fontFamily="var(--font-mono)">{p.value}%</text> : <g key={`${c.id}${p.index}`} />)} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Intenção de voto (visão geral): faixa mín–máx entre os institutos, um ponto colorido por instituto e a coluna de cada instituto à direita. */
function Overview({ latest, anchor }: { latest: Poll[]; anchor: number }) {
  const cands = useMemo(() => { const m = new Map<string, { id: string; label: string; party?: string; color: string; photo?: string; avg: number }>(); latest.forEach((p) => estimulada(p)?.items.forEach((i) => { const e = m.get(i.id); m.set(i.id, { id: i.id, label: i.label, party: i.party, color: i.color, photo: i.photo, avg: (e?.avg ?? 0) + i.pct / latest.length }); })); return [...m.values()].sort((a, b) => b.avg - a.avg); }, [latest]);
  const scale = Math.max(40, Math.ceil(Math.max(...latest.flatMap((p) => estimulada(p)?.items.map((i) => i.pct) ?? [0])) / 10) * 10 + 0), val = (p: Poll, id: string) => estimulada(p)?.items.find((i) => i.id === id)?.pct;
  const ties = latest.filter((p) => techTie(p).length >= 2).map((p) => instName(p.instituteId));
  const vars = { ['--n' as string]: latest.length };
  return (
    <div className="scroll-x -mx-1 px-1">
    <div className="ov-inner" style={vars}>
      <div className="ov-row pb-1">
        <div />
        <div className="ov-track relative"><div className="lg-mono mt-[52px] flex justify-between !text-[9px]"><span>0</span><span>{scale / 2}</span><span>{scale}%</span></div></div>
        {latest.map((p) => <div key={p.id} className="min-w-0 text-center"><span className="mx-auto block w-fit"><InstLogo id={p.instituteId} name={instName(p.instituteId)} size={34} /></span><p className="mt-1 truncate text-[10.5px] font-bold sm:text-[11px]">{instName(p.instituteId)}</p><p className="lg-mono !text-[8.5px]">dia {dayNumber(anchor, p.createdAt)}</p></div>)}
      </div>
      <ul>
        {cands.map((c, ci) => {
          const vs = latest.map((p) => val(p, c.id)).filter((x): x is number => x !== undefined), lo = Math.min(...vs), hi = Math.max(...vs), best = Math.max(...vs);
          return (
            <li key={c.id} className="ov-row border-t border-white/[0.06] py-3">
              <div className="flex min-w-0 items-center gap-2 sm:gap-2.5"><CandAvatar name={c.label} color={c.color} photo={c.photo} size={30} /><span className="min-w-0 flex-1 truncate text-[13px] font-bold">{c.label}</span>{c.party && <span className="hidden shrink-0 sm:inline-flex"><PartyTag party={c.party} color={c.color} /></span>}</div>
              <div className="ov-track relative h-[6px] rounded-full bg-white/[0.07]">
                <i className="bar-grow absolute inset-y-0 rounded-full opacity-60" style={{ left: `${(lo / scale) * 100}%`, width: `${Math.max(1.2, ((hi - lo) / scale) * 100)}%`, background: c.color, animationDelay: `${ci * 80}ms` }} />
                {latest.map((p) => { const v = val(p, c.id); return v === undefined ? null : <i key={p.id} className="fade-in absolute top-1/2 h-[10px] w-[10px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#212427]" style={{ left: `${(v / scale) * 100}%`, background: INST_HEX[p.instituteId] ?? '#94a3b8', animationDelay: `${300 + ci * 80}ms` }} title={`${instName(p.instituteId)}: ${v}%`} />; })}
              </div>
              {latest.map((p) => { const v = val(p, c.id); return <div key={p.id} className="text-center">{v === undefined ? <span className="text-slate-600">—</span> : <><Pct v={v} className="text-[16px] sm:text-[17px]" />{v === best && latest.length > 1 && <i className="mx-auto mt-0.5 block h-[2px] w-5 rounded" style={{ background: INST_HEX[p.instituteId] }} />}</>}</div>; })}
            </li>
          );
        })}
        <li className="ov-row border-t border-white/[0.06] py-3"><div className="truncate pl-[38px] text-[13px] text-slate-400 sm:pl-[40px]">Branco e nulo</div><div className="ov-track"><div className="relative h-[6px] rounded-full bg-white/[0.07]">{latest.map((p) => <i key={p.id} className="absolute top-1/2 h-[10px] w-[10px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#212427]" style={{ left: `${(bnPct(p) / scale) * 100}%`, background: INST_HEX[p.instituteId] ?? '#94a3b8' }} />)}</div></div>{latest.map((p) => <div key={p.id} className="text-center"><Pct v={bnPct(p)} className="text-[15px] text-slate-300" /></div>)}</li>
      </ul>
      {ties.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-3"><Chip tone="amber">Empate técnico</Chip><span className="text-[13px] text-slate-300">{joinNames(ties)}</span></div>}
    </div>
    </div>
  );
}

/** Cartão de pesquisa publicada (lista). */
function PollCard({ p, anchor, onOpen }: { p: Poll; anchor: number; onOpen: () => void }) {
  const it = estimulada(p)?.items.slice(0, 2) ?? [], day = dayNumber(anchor, p.createdAt);
  return (
    <button onClick={onOpen} className="group flex items-center gap-4 rounded-[14px] border border-[#2c3035] bg-[#1d1f22] p-3.5 text-left transition hover:border-emerald-400/40 hover:bg-[#222629]">
      <span className="lg-mono !text-[12px] !tracking-normal text-slate-400">Dia {day}</span>
      <InstLogo id={p.instituteId} name={instName(p.instituteId)} size={30} />
      <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1.5"><b className="text-[14px]">{instName(p.instituteId)}</b><Chip tone={pollDepth(p) === 'PROFUNDA' ? 'mint' : 'grey'}>{pollDepth(p)}</Chip>{day < 5 && <Chip tone="grey">Pré-campanha</Chip>}{p.sources && p.sources.forms > 0 && <Chip tone="amber">{p.sources.npc ? 'Forms + NPCs' : 'Forms'}</Chip>}</div>
        <ul className="mt-1.5 space-y-0.5">{it.map((x) => <li key={x.id} className="flex items-center gap-2 text-[12px] text-slate-300"><Dot color={x.color} size={7} /><span className="min-w-0 flex-1 truncate">{x.label}</span><Pct v={x.pct} className="text-[12px] text-white" /></li>)}</ul></div>
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-none stroke-slate-500 transition group-hover:translate-x-0.5 group-hover:stroke-emerald-300" strokeWidth={2} strokeLinecap="round"><path d="m9 6 6 6-6 6" /></svg>
    </button>
  );
}

/** A BASE REAL da pesquisa: quem foi entrevistado (jogadores reais × cidadãos simulados) e o que a campanha dos jogadores construiu. Nada sorteado. */
function BaseReal({ poll }: { poll: Poll }) {
  const b = poll.basis, src = poll.sources, tot = (src?.forms ?? 0) + (src?.npc ?? 0);
  return (
    <Card delay={100}>
      <H eyebrow="De onde vêm os números">Base real da pesquisa</H>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="lg-card-in p-3"><p className="lg-mono">Jogadores entrevistados</p><p className="mt-1 font-mono text-[26px] font-bold tabular-nums"><CountUp to={src?.forms ?? 0} /></p><p className="text-[11px] text-slate-400">respostas reais ao questionário</p></div>
        <div className="lg-card-in p-3"><p className="lg-mono">Cidadãos simulados</p><p className="mt-1 font-mono text-[26px] font-bold tabular-nums"><CountUp to={src?.npc ?? 0} /></p><p className="text-[11px] text-slate-400">eleitorado fictício, com o humor atual do país</p></div>
        <div className="lg-card-in p-3"><p className="lg-mono">Peso dos jogadores</p><p className="mt-1 font-mono text-[26px] font-bold tabular-nums">{tot && src?.forms ? Math.round((src.weight || 0) * 100) : 0}<span className="text-sm text-slate-500">%</span></p><p className="text-[11px] text-slate-400">fatia das respostas reais no resultado</p></div>
      </div>
      {b ? (
        <>
          <p className="mt-4 text-[12.5px] text-slate-300">Campanha até a pesquisa: <b>{b.acoesTotal}</b> ações registradas por <b>{b.jogadoresAtivos}</b> jogador(es), <b>{b.acoes24h}</b> nas últimas 24 h.{b.governo ? <> Governo avaliado: <b>{b.governo.nome}</b>.</> : null}</p>
          <div className="scroll-x mt-2">
            <table className="w-full min-w-[520px] text-left text-[12.5px]">
              <thead><tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400"><th className="py-2 pr-2">Candidato</th><th className="px-2 text-right">Ações próprias</th><th className="px-2 text-right">Ações que o afetaram</th><th className="px-2 text-right">Conhece</th><th className="px-2 text-right">Aprovação</th><th className="pl-2 text-right">Rejeição</th></tr></thead>
              <tbody>{b.cands.map((c) => <tr key={c.id} className="border-b border-white/[0.06]"><td className="py-2 pr-2"><span className="flex items-center gap-2"><Dot color={c.color} size={8} /><span className="font-semibold">{c.name}</span><Chip tone={c.real ? 'mint' : 'grey'}>{c.real ? 'Jogador' : 'Fictício'}</Chip></span></td><td className="px-2 text-right font-mono tabular-nums">{c.proprias}</td><td className="px-2 text-right font-mono tabular-nums">{c.efeitos}<span className="text-slate-500"> ({c.efeitos24h} em 24 h)</span></td><td className="px-2 text-right font-mono tabular-nums">{c.know}%</td><td className="px-2 text-right font-mono tabular-nums">{c.aprovacao}%</td><td className="pl-2 text-right font-mono tabular-nums">{c.rejeicao}%</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Conhecimento, aprovação e rejeição são o termômetro da campanha, calculado só com as ações feitas pelos jogadores (com memória que se apaga com o tempo). O eleitorado simulado reage a esses mesmos números: não há sorteio de “fatos”.</p>
        </>
      ) : <p className="mt-3 text-[12px] text-slate-500">Esta pesquisa foi gerada antes do registro da base de campanha. As próximas já saem com ele.</p>}
    </Card>
  );
}

/** DEEP DIVE de uma pesquisa (referência: o dashboard do Quaest). */
export function PollDeepDive({ poll, siblings, onBack, onPick, anchor, admin, preview }: { poll: Poll; siblings?: Poll[]; onBack?: () => void; onPick?: (p: Poll) => void; anchor: number; admin?: boolean; preview?: boolean }) {
  const est = estimulada(poll), second = poll.blocks.find((b) => b.key === 'segundo0') as Block | undefined, rej = poll.blocks.find((b) => b.key === 'rejeicao'), plus = poll.plus, tie = techTie(poll), [sheet, setSheet] = useState(false);
  const day = dayNumber(anchor, poll.createdAt), cands = est?.items ?? [], scope = poll.office === 'presidente' ? 'Presidente' : `${poll.office === 'governador' ? 'Governador' : 'Senador'} · ${poll.uf}`;
  const bn = plus ? plus.byGroup['bn'] ?? [] : [], year = new Date(poll.createdAt).getFullYear();
  return (
    <div className="space-y-4">
      <div className="fade-up flex flex-wrap items-center gap-4">
        <InstLogo id={poll.instituteId} name={instName(poll.instituteId)} size={52} />
        <div className="min-w-0 flex-1"><Eyebrow>Pesquisa · {preview ? 'prévia' : `eleições de ${year}`}</Eyebrow><div className="flex flex-wrap items-center gap-3"><h2 className="text-[24px] font-extrabold leading-tight tracking-tight sm:text-[34px]">{instName(poll.instituteId)}</h2><Chip tone={pollDepth(poll) === 'PROFUNDA' ? 'mint' : 'grey'}>{pollDepth(poll)}</Chip>{poll.sources && <Chip tone="amber">{poll.sources.forms ? `${poll.sources.forms} jogadores` : ''}{poll.sources.forms && poll.sources.npc ? ' + ' : ''}{poll.sources.npc ? `${poll.sources.npc.toLocaleString('pt-BR')} NPCs` : ''}</Chip>}</div>
          <p className="lg-mono mt-1 !text-[10.5px]">Dia {day} · {poll.n.toLocaleString('pt-BR')} entrevistas · margem {fmtMargin(poll.margin)} pontos · campo no dia {dayNumber(anchor, poll.fieldEnd)}</p></div>
        <div className="flex flex-wrap gap-2">{admin && !preview && <button className="btn-ghost !rounded-full !py-2 text-xs !text-red-300" onClick={() => { if (confirm('Apagar esta pesquisa?')) { deletePoll(ELECTION_ID, poll.id).then(() => onBack?.()).catch((e: Error) => alert(e.message || 'Não consegui apagar.')); } }}>Apagar</button>}<button className="btn-ghost !rounded-full !py-2 text-xs" onClick={() => setSheet(!sheet)}>{sheet ? 'Ocultar ficha' : 'Ficha técnica'}</button>{onBack && <button className="btn-ghost !rounded-full !py-2 text-sm" onClick={onBack}>‹ Pesquisas</button>}</div>
      </div>
      {siblings && siblings.length > 1 && <nav className="flex flex-wrap gap-1 border-b border-white/[0.07] pb-0.5" aria-label="Disputas desta pesquisa">{siblings.map((s) => { const on = s.id === poll.id; return <button key={s.id} onClick={() => onPick?.(s)} className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-semibold transition ${on ? 'border-emerald-300 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>{s.office === 'presidente' ? 'Presidente' : `${s.office === 'governador' ? 'Governador' : 'Senador'} · ${s.uf}`}</button>; })}</nav>}
      {sheet && <div className="fade-up"><PollViewer poll={poll} trend={[poll]} /></div>}

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Card><H eyebrow={`${scope === 'Presidente' ? 'Presidente da República' : scope}`}>Intenção de voto</H>
          <VoteBars items={cands} margin={poll.margin} extras={[{ label: 'Branco e nulo', pct: bnPct(poll) }]} />
          {tie.length > 0 && <div className="mt-2 flex items-center gap-3 border-t border-white/[0.06] pt-3"><Chip tone="amber">Empate técnico</Chip><span className="text-[13px] text-slate-300">{joinNames(tie)}</span></div>}</Card>
        <div className="space-y-4">
          {second && second.items.length >= 2 && (
            <Card delay={80}><H>Simulação de 2º turno</H>
              <div className="flex items-start justify-between gap-3">{second.items.slice(0, 2).map((c, i) => <div key={c.id} className={`flex min-w-0 flex-col ${i ? 'items-end text-right' : ''}`}><CandAvatar name={c.label} color={c.color} photo={c.photo} size={46} /><p className="mt-1.5 truncate text-[13px] font-bold">{c.label}</p><PartyTag party={c.party ?? ''} color={c.color} /></div>)}</div>
              <div className="mt-3 flex items-end justify-between"><span className="text-[40px] font-extrabold leading-none tabular-nums" style={{ color: second.items[0].color }}><CountUp to={Math.round(second.items[0].pct)} /><span className="text-base text-slate-500">%</span></span><span className="pb-2 text-slate-600">×</span><span className="text-[40px] font-extrabold leading-none tabular-nums" style={{ color: second.items[1].color }}><CountUp to={Math.round(second.items[1].pct)} /><span className="text-base text-slate-500">%</span></span></div>
              <div className="mt-3 flex h-[7px] gap-[2px] overflow-hidden rounded-full">{(() => { const a = second.items[0].pct, b = second.items[1].pct, o = Math.max(0, 100 - a - b); return <><i className="bar-grow" style={{ width: `${a}%`, background: second.items[0].color }} /><i className="bar-grow bg-slate-600" style={{ width: `${o}%` }} /><i className="bar-grow" style={{ width: `${b}%`, background: second.items[1].color, animationDelay: '120ms' }} /></>; })()}</div>
              <p className="lg-mono mt-2 !text-[9px]">Branco e nulo {Math.round(second.extras.filter((e) => /branco|nulo/i.test(e.label)).reduce((a, e) => a + e.pct, 0))}%</p></Card>
          )}
          {plus && (
            <Card delay={140}><H eyebrow="Governo federal">Avaliação do governo</H>
              <div className="flex justify-between text-[11.5px] text-slate-400"><span className="flex items-center gap-1.5"><Dot color="#34d399" size={8} />Aprova</span><span className="flex items-center gap-1.5">Desaprova<Dot color="#f87171" size={8} /></span></div>
              <div className="mt-1 flex items-end justify-between"><span className="text-[40px] font-extrabold leading-none tabular-nums"><CountUp to={plus.govApproval.approve} /><span className="text-base text-slate-500">%</span></span><span className="text-[40px] font-extrabold leading-none tabular-nums"><CountUp to={plus.govApproval.disapprove} /><span className="text-base text-slate-500">%</span></span></div>
              <div className="mt-3 flex h-[7px] overflow-hidden rounded-full"><i className="bar-grow bg-emerald-400" style={{ width: `${plus.govApproval.approve}%` }} /><i className="bar-grow bg-red-400" style={{ width: `${plus.govApproval.disapprove}%` }} /></div></Card>
          )}
        </div>
      </div>

      <BaseReal poll={poll} />

      {plus ? (
        <>
          <Card><H>Por grupo de eleitores</H><Matrix cols={plus.groups.filter((g) => GROUPS.includes(g.id as never))} rows={cands} values={plus.byGroup} bn={bn} /></Card>
          {poll.office === 'presidente' && !poll.uf && <Card><H>Por estado</H><Matrix cols={plus.states} rows={cands} values={plus.byState} bn={plus.byState['bn'] ?? []} /></Card>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><H eyebrow="Não votaria de jeito nenhum">Rejeição</H><VoteBars items={[...(rej?.items ?? [])].sort((a, b) => b.pct - a.pct)} margin={0} max={Math.max(20, ...(rej?.items.map((i) => i.pct) ?? [0]) .map((v) => Math.ceil(v / 5) * 5))} /></Card>
            <Card delay={60}><H eyebrow="Votaria, rejeita ou já tem exposição de campanha">Conhecimento</H><VoteBars items={cands.map((c) => ({ ...c, pct: plus.knowledge[c.id] ?? 0 })).sort((a, b) => b.pct - a.pct)} margin={0} max={Math.max(40, ...Object.values(plus.knowledge).map((v) => Math.ceil(v / 10) * 10))} /></Card>
          </div>
        </>
      ) : <Card><p className="text-sm text-slate-400">Esta pesquisa foi feita só com as respostas dos jogadores (Forms): não há amostra suficiente para cruzar por grupo, estado ou rejeição. Use <b>[Entrevistar Eleitores Fakes]</b> para gerar as matrizes completas.</p></Card>}
    </div>
  );
}

/**
 * DASHBOARD PÚBLICO DE PESQUISAS (lista + deep dive). Todo jogador vê as pesquisas publicadas; o admin ainda pode apagar.
 * Lista: Intenção de voto (visão geral dos institutos) · Evolução (Recharts) · Publicadas. Clique em uma pesquisa: o dashboard massivo.
 */
export function PollDashboard() {
  const { role } = useAuth(), admin = role === 'admin', { meta, races, now } = useApuracao(), allPolls = usePolls(ELECTION_ID), polls = useMemo(() => pollsDoTurno(allPolls, meta?.round), [allPolls, meta?.round]), cal = useMemo(() => buildCalendar(meta, now), [meta, now]), anchor = cal?.anchor ?? Date.now();
  const [office, setOffice] = useState<Office>('presidente'), [uf, setUf] = useState<'BR' | UF>('BR'), [inst, setInst] = useState<'todos' | string>('todos'), [open, setOpen] = useState<string | null>(null);
  const inScope = (p: Poll) => p.office === office && (office === 'presidente' ? (uf === 'BR' ? !p.uf : p.uf === uf) : p.uf === uf);
  const ufsWith = useMemo(() => [...new Set(polls.filter((p) => p.office === office && p.uf).map((p) => p.uf as UF))], [polls, office]);
  useEffect(() => { if (office !== 'presidente' && (uf === 'BR' || !ufsWith.includes(uf as UF))) setUf(ufsWith[0] ?? 'SP'); if (office === 'presidente' && uf !== 'BR' && !ufsWith.includes(uf as UF)) setUf('BR'); }, [office, ufsWith]); // eslint-disable-line react-hooks/exhaustive-deps
  const scoped = useMemo(() => polls.filter(inScope).filter((p) => inst === 'todos' || p.instituteId === inst).sort((a, b) => b.createdAt - a.createdAt), [polls, office, uf, inst]); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useMemo(() => { const m = new Map<string, Poll>(); scoped.forEach((p) => { if (!m.has(p.instituteId)) m.set(p.instituteId, p); }); return [...m.values()]; }, [scoped]);
  const insts = useMemo(() => INSTITUTES.filter((i) => polls.some((p) => p.instituteId === i.id && inScope(p))), [polls, office, uf]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = open ? polls.find((p) => p.id === open) : null;
  if (cur) {
    const day = (t: number) => new Date(t).toDateString(), sib = polls.filter((p) => p.instituteId === cur.instituteId && day(p.createdAt) === day(cur.createdAt)).sort((a, b) => (a.office === 'presidente' ? -1 : b.office === 'presidente' ? 1 : (a.uf ?? '').localeCompare(b.uf ?? '')));
    return <div className="mx-auto w-full min-w-0 max-w-[1180px]"><PollDeepDive poll={cur} siblings={sib} onBack={() => setOpen(null)} onPick={(p) => setOpen(p.id)} anchor={anchor} admin={admin} /></div>;
  }
  const rounds = (meta?.round ?? 1) === 2;
  return (
    <div className="mx-auto w-full min-w-0 max-w-[1180px] space-y-4">
      <div className="fade-up flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="pilulas" role="tablist">{OFFICES.map(([id, l]) => <button key={id} role="tab" aria-selected={office === id} onClick={() => setOffice(id)} className={`rounded-full px-5 py-2 text-[13px] font-bold transition ${office === id ? 'bg-[#33373c] text-white' : 'text-slate-400 hover:text-slate-200'}`}>{l}</button>)}</div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {office !== 'presidente' && <select className="input !py-2" value={uf} onChange={(e) => setUf(e.target.value as UF)} aria-label="Estado">{ufsWith.map((u) => <option key={u} value={u}>{STATES[u].name}</option>)}</select>}
          <div className="pilulas"><button onClick={() => setInst('todos')} className={`rounded-full px-4 py-1.5 text-[13px] font-bold transition ${inst === 'todos' ? 'bg-[#33373c] text-white' : 'text-slate-400'}`}>Todos</button>{insts.map((i) => <button key={i.id} onClick={() => setInst(i.id)} className={`flex items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5 text-[13px] font-bold transition ${inst === i.id ? 'bg-[#33373c] text-white' : 'text-slate-400 hover:text-slate-200'}`}><InstLogo id={i.id} name={i.name} size={20} />{i.name}</button>)}</div>
        </div>
      </div>
      {!scoped.length ? <Card className="grid min-h-[260px] place-items-center text-center"><div><p className="text-lg font-bold">Nenhuma pesquisa publicada {office === 'presidente' ? 'para presidente' : 'nesta disputa'}</p><p className="mt-1 text-sm text-slate-400">Os institutos publicam aqui assim que o administrador liberar uma pesquisa.</p></div></Card> : (
        <>
          <Card><H eyebrow={office === 'presidente' ? 'Presidente da República' : `${office === 'governador' ? 'Governador' : 'Senador'} · ${uf}`} right={rounds ? <Chip tone="amber">2º turno</Chip> : undefined}>Intenção de voto</H><Overview latest={latest} anchor={anchor} /></Card>
          <Card delay={80}><H eyebrow={`${scoped.length} pesquisa${scoped.length === 1 ? '' : 's'}`}>Evolução</H><Evolution polls={scoped} anchor={anchor} /></Card>
          <Card delay={140}><H eyebrow={office === 'presidente' ? 'Presidente' : `${office === 'governador' ? 'Governador' : 'Senador'} · ${uf}`}>Publicadas</H><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{scoped.map((p) => <PollCard key={p.id} p={p} anchor={anchor} onOpen={() => setOpen(p.id)} />)}</div></Card>
        </>
      )}
      <p className="text-center text-[11px] text-slate-600">{races.presidente.length ? `${races.presidente.length} presidenciáveis · ` : ''}Pesquisas fictícias de RPG. Data de publicação: {scoped[0] ? fmtDay(scoped[0].createdAt) : '—'}.</p>
    </div>
  );
}
