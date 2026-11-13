'use client';
import { useMemo } from 'react';
import { BLOCS, BLOC_COLOR, BLOC_LABEL } from '@/lib/parties';
import { UFS, type UF } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import { fmtPct } from '@/lib/format';
import type { Bloc, Office, PartyCount } from '@/lib/types';
import { Face } from './ElectionResult';
import { BlankNullRows } from './BlankNull';
import { Hemicycle, type Seat } from './Hemicycle';

const STATUS_LABEL = { elected: 'ELEITO(A)', runoff: '2º TURNO', counting: 'APURANDO' } as const;

/** Barra única dividida em blocos: a leitura de "quem manda" em meio segundo. */
function BlocBar({ blocs, label }: { blocs: Record<Bloc, number>; label: string }) {
  const total = BLOCS.reduce((a, b) => a + blocs[b], 0) || 1;
  return (
    <div>
      <div className="mb-1.5 flex justify-between font-mono text-[11px]">
        {BLOCS.map((b) => <span key={b} style={{ color: BLOC_COLOR[b] }}>{BLOC_LABEL[b]} <b className="text-sm text-white">{blocs[b]}</b></span>)}
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={label}>
        {BLOCS.map((b) => <div key={b} className="transition-[width] duration-700" style={{ width: `${(blocs[b] / total) * 100}%`, background: BLOC_COLOR[b] }} />)}
      </div>
    </div>
  );
}

function PartyChips({ parties }: { parties: PartyCount[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {parties.map((p) => (
        <li key={p.party} className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/20 px-2.5 py-1 font-mono text-[11px]">
          <i className="h-2 w-2 rounded-full" style={{ background: p.color }} />{p.party}
          <b className="text-white">{p.elected}</b>{p.leading > 0 && <span className="text-slate-500">+{p.leading}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Grade de 27 quadradinhos (um por estado) pintados pelo partido de quem lidera/ganhou; mais forte = decidido. Clique = zoom no estado. */
function UfTiles({ office }: { office: Office }) {
  const { snap, cmap, setFocus } = useApuracao();
  return (
    <div className="grid grid-cols-9 gap-1">
      {UFS.map((uf) => {
        const r = snap?.states[uf].races[office], c = r?.winners[0] ? cmap[r.winners[0]] : undefined;
        return (
          <button key={uf} onClick={() => setFocus(uf)} title={c ? `${uf}: ${c.name} (${c.party})` : uf}
            className="grid h-7 place-items-center rounded font-mono text-[10px] font-bold text-slate-900 transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            style={{ background: c ? c.color : '#1b2437', opacity: c ? (r!.decided ? 1 : 0.45) : 1, color: c ? '#0b1020' : '#64748b', outline: r?.status === 'runoff' ? '2px dashed #fcd34d' : undefined, outlineOffset: -2 }}>{uf}</button>
        );
      })}
    </div>
  );
}

/** As disputas mais apertadas agora: diferença entre quem está "dentro" e quem está "fora" (governador: 1º × 2º; senado: última vaga × primeiro fora). */
function Closest({ office }: { office: Office }) {
  const { snap, cmap, setFocus } = useApuracao();
  const rows = useMemo(() => {
    if (!snap) return [];
    return UFS.map((uf) => ({ uf, r: snap.states[uf].races[office] })).filter((x) => x.r && x.r.ranking.length > 1 && x.r.ranking[0].votes > 0)
      .map(({ uf, r }) => { const k = Math.max(1, r!.seats), a = r!.ranking[k - 1], b = r!.ranking[k]; return { uf, r: r!, a, b, margin: a.share - b.share }; })
      .sort((p, q) => p.margin - q.margin).slice(0, 6);
  }, [snap, office]);
  if (!rows.length) return <p className="text-sm text-slate-500">As disputas aparecem assim que as primeiros precincts reportarem.</p>;
  return (
    <ul className="space-y-2">
      {rows.map(({ uf, r, a, b }) => (
        <li key={uf}><button onClick={() => setFocus(uf as UF)} className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-2.5 text-left transition hover:bg-white/5">
          <span className="w-12 text-center"><b className="font-mono text-sm">{uf}</b><span className={`mt-0.5 block rounded px-1 text-[9px] font-extrabold ${r.status === 'counting' ? 'bg-white/10 text-slate-300' : r.status === 'elected' ? 'bg-emerald-400 text-emerald-950' : 'bg-amber-300 text-amber-950'}`}>{STATUS_LABEL[r.status]}</span></span>
          <span className="min-w-0 flex-1 space-y-1">
            {[a, b].map((x, i) => { const c = cmap[x.id]; return c && (
              <span key={x.id} className={`flex items-center gap-2 ${i ? 'opacity-60' : ''}`}><Face c={c} size={22} /><span className="truncate text-sm">{c.name}</span><span className="ml-auto font-mono text-sm">{fmtPct(x.share)}</span></span>
            ); })}
          </span>
        </button></li>
      ))}
    </ul>
  );
}

export function GovernorPanel() {
  const g = useApuracao((s) => s.snap?.governors), bn = useApuracao((s) => s.snap?.totals.governador), tn = useApuracao((s) => s.snap?.turnout);
  if (!g) return <div className="glass p-6 text-slate-400">A apuração dos governadores começa junto com a dos precincts.</div>;
  return (
    <div className="space-y-3">
      <section className="glass space-y-4 p-4">
        <header className="flex items-baseline justify-between"><h3 className="text-sm font-semibold">Governadores</h3><span className="font-mono text-xs text-slate-400">{g.total} disputas</span></header>
        <p className="font-mono text-sm"><b className="text-2xl text-white">{g.elected}</b> eleitos · <b className="text-amber-300">{g.runoff}</b> no 2º turno · {g.open} em apuração</p>
        <BlocBar blocs={g.blocs} label="Governadores por bloco político" />
        <PartyChips parties={g.parties} />
        <UfTiles office="governador" />
        <BlankNullRows data={bn} turnout={tn} />
        <p className="text-[11px] text-slate-500">Número forte = eleito · claro = liderando · contorno tracejado = 2º turno · +n = liderando</p>
      </section>
      <section className="glass space-y-3 p-4"><h3 className="text-sm font-semibold">Disputas mais apertadas</h3><Closest office="governador" /></section>
    </div>
  );
}

export function SenatePanel() {
  const s = useApuracao((st) => st.snap?.senate), bn = useApuracao((st) => st.snap?.totals.senador), tn = useApuracao((st) => st.snap?.turnout);
  const seats = useMemo<Seat[]>(() => {
    if (!s) return [];
    const order = (x: (typeof s.slots)[number]) => (x.candidateId ? BLOCS.indexOf(x.bloc) : 9);
    return [...s.slots].sort((a, b) => order(a) - order(b) || a.party.localeCompare(b.party) || Number(b.decided) - Number(a.decided))
      .map((x): Seat => ({ color: x.color, state: !x.candidateId ? 'open' : x.decided ? 'decided' : 'leading' }));
  }, [s]);
  if (!s) return <div className="glass p-6 text-slate-400">A apuração do Senado começa junto com a dos precincts.</div>;
  const states = s.slots.length ? new Set(s.slots.map((x) => x.uf)).size : 0;
  return (
    <div className="space-y-3">
      <section className="glass space-y-4 p-4">
        <header className="flex items-baseline justify-between"><h3 className="text-sm font-semibold">Senado</h3><span className="font-mono text-xs text-slate-400">{s.seatsTotal} vagas em {states} estados</span></header>
        <BlocBar blocs={s.blocs} label="Cadeiras do Senado por bloco político" />
        <Hemicycle seats={seats} big={String(s.decidedSeats)} caption={`de ${s.seatsTotal} definidas`} />
        <PartyChips parties={s.parties} />
        <UfTiles office="senador" />
        <BlankNullRows data={bn} turnout={tn} />
        <p className="text-[11px] text-slate-500">Cadeira cheia = eleito · clara = liderando · vazia = ainda sem votos</p>
      </section>
      <section className="glass space-y-3 p-4"><h3 className="text-sm font-semibold">A disputa pela última vaga</h3><Closest office="senador" /></section>
    </div>
  );
}
