'use client';
import { get, ref } from 'firebase/database';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { castVote } from '@/lib/actions';
import { useAuth } from '@/lib/auth';
import { useUserState, useVoted } from '@/lib/data';
import { db, ELECTION_ID } from '@/lib/firebase';
import { fmtDur } from '@/lib/format';
import { useProfile } from '@/lib/profile';
import { errorSound, penSound, printSound } from '@/lib/sounds';
import { STATES, type UF } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import { BallotPage } from './urna/BallotPage';
import { Celebration } from './urna/Celebration';
import { Envelope } from './urna/Envelope';
import { Scanner, type ScanResult } from './urna/Scanner';
import { URNA_CSS } from './urna/css';
import { markedOf, type Race, type Stroke, type Strokes } from './urna/types';

type Step = 'caderno' | 'impressao' | 'cabine' | 'revisao' | 'envelope' | 'scanner' | 'fim';
const MAX_SPOILED = 2;

/**
 * URNA DE CÉDULA IMPRESSA (EUA). Caderno de eleitores → impressora → cédula em FOLHAS (um cargo por folha, a folha vira) onde você desenha um X com o mouse →
 * revisão → dobra e envelope de sigilo → scanner que PUXA o papel → urna → animação final. A cédula só tem os cargos em disputa (e que têm candidato no seu estado).
 * TRAVA: uma cédula por conta a cada turno. O comparecimento no Firebase é conferido antes de gravar o voto.
 */
export function UrnaImpressa() {
  const { user } = useAuth();
  const round = useApuracao((s) => s.meta?.round);
  const testing = useApuracao((s) => s.testing);
  return <UrnaDoTurno key={`${user?.uid ?? ''}:${round ?? ''}:${testing ?? ''}`} />;
}

function UrnaDoTurno() {
  const { user } = useAuth(), profile = useProfile(user?.uid), { meta, races, now, phase, testing } = useApuracao();
  const ufDb = useUserState(user?.uid), votedDb = useVoted(ELECTION_ID, user?.uid);
  const [testVoted, setTestVoted] = useState(false), [done, setDone] = useState(false), [party, setParty] = useState(false);
  const voted = testing ? testVoted : votedDb === true || done, uf = (testing ? 'SP' : ufDb) as UF | null | undefined;
  const [step, setStep] = useState<Step>('caderno'), [signed, setSigned] = useState(false), [page, setPage] = useState(0), [flip, setFlip] = useState<{ from: number; to: number } | null>(null);
  const [strokes, setStrokes] = useState<Strokes>({}), [spoiled, setSpoiled] = useState(0), idc = useRef(1), idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = phase === 'voting';

  const list = useMemo<Race[]>(() => {
    if (!uf) return [];
    const out: Race[] = [], sen = races.senador[uf] ?? [], gov = races.governador[uf] ?? [], dep = races.deputado?.[uf] ?? [];
    if (races.presidente.length) out.push({ key: 'presidente', office: 'presidente', title: 'Presidente da República', seats: 1, cands: races.presidente });
    if (gov.length) out.push({ key: 'governador', office: 'governador', title: `Governador · ${STATES[uf].name}`, seats: 1, cands: gov });
    if (sen.length) out.push({ key: 'senador', office: 'senador', title: `Senador · ${STATES[uf].name}`, seats: Math.min(races.senSeats, sen.length), cands: sen });
    if (dep.length) out.push({ key: 'deputado', office: 'deputado', title: `Deputado Federal · ${STATES[uf].name}`, seats: 1, cands: dep });
    return out;
  }, [uf, races]);

  const nextId = useCallback(() => idc.current++, []);
  const marks = useCallback((r: Race) => markedOf(r, strokes[r.key]), [strokes]);
  const over = (r: Race) => marks(r).length > r.seats, blank = (r: Race) => marks(r).length === 0;
  const clean = () => { setStrokes({}); setPage(0); setFlip(null); };
  const cancelIdle = () => { if (idle.current) clearTimeout(idle.current); idle.current = null; };

  /** vira a folha (animação de 3D) */
  const goTo = useCallback((to: number) => { cancelIdle(); if (to < 0 || to >= list.length || flip) return; printSound(); setFlip({ from: page, to }); setTimeout(() => { setPage(to); setFlip(null); }, 720); }, [list.length, page, flip]);
  const onStroke = (r: Race, s: Stroke) => {
    cancelIdle(); setStrokes((m) => ({ ...m, [r.key]: [...(m[r.key] ?? []), s] }));
  };
  // vira sozinha 1,6 s depois de a folha ficar com o número exato de marcas
  useEffect(() => {
    const r = list[page]; if (!r || step !== 'cabine' || flip) return; cancelIdle();
    if (marks(r).length === r.seats && page < list.length - 1) idle.current = setTimeout(() => goTo(page + 1), 1600);
    return cancelIdle;
  }, [strokes, page, step, list, flip]); // eslint-disable-line react-hooks/exhaustive-deps

  const receber = () => { setStep('impressao'); printSound(); setTimeout(() => setStep('cabine'), 1900); };
  const ballot = useCallback((): string => {
    const val = (r: Race | undefined, nth: number) => { if (!r) return ''; const m = marks(r); if (m.length > r.seats) return 'NULO'; return m[nth] ?? 'BRANCO'; };
    const by = (k: string) => list.find((r) => r.key === k);
    return [val(by('presidente'), 0), val(by('governador'), 0), val(by('senador'), 0), val(by('senador'), 1), ...(by('deputado') ? [val(by('deputado'), 0)] : []), uf ?? ''].join('|');
  }, [marks, list, uf]);
  const evaluate = (): ScanResult => { const o = list.filter(over).map((r) => r.title), b = list.filter(blank).map((r) => r.title); return o.length ? { kind: 'over', races: o } : b.length ? { kind: 'under', races: b } : { kind: 'ok', races: [] }; };
  const spoil = () => { if (spoiled >= MAX_SPOILED) return; errorSound(); setSpoiled(spoiled + 1); clean(); receber(); };

  /** depositar: checa de novo (fase, comparecimento no banco) e grava. Depois disso a conta está TRAVADA. */
  const accept = async () => {
    if (!user || !uf || voted) throw new Error('já votou');
    const checkOpen = () => {
      const current = useApuracao.getState();
      if (current.phase !== 'voting' || current.meta?.round !== meta?.round || current.testing !== testing) throw new Error('urna fechada');
    };
    checkOpen();
    if (testing) { setTestVoted(true); } else {
      if ((await get(ref(db, `elections/${ELECTION_ID}/turnout/${user.uid}`))).exists()) { setDone(true); throw new Error('já votou'); }
      checkOpen();
      await castVote(ELECTION_ID, user.uid, ballot());
      setDone(true);
    }
    setParty(true);
  };

  if (uf === undefined || votedDb === undefined && !testing) return <p className="mono" style={{ padding: 16 }}>Verificando a sua situação na urna…</p>;
  if (testing === 'apuracao') return <div className="aviso" style={{ margin: 8 }}>Você está no teste de apuração. Para testar a votação, encerre este teste e use “Abrir urna de teste” no Painel.</div>;
  if (!uf) return <div className="aviso aviso--alerta" style={{ margin: 8 }}>Escolha o seu estado no <Link href="/perfil"><b>perfil</b></Link> para votar.</div>;
  const cur = list[page], total = list.length;

  return (
    <div className="relative mx-auto w-full max-w-4xl text-slate-900">
      <style>{URNA_CSS}</style>
      {party && <Celebration name={profile?.name || user?.displayName || 'eleitor'} onClose={() => setParty(false)} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 font-mono text-xs text-slate-300">
        <span>{meta?.round}º turno · {STATES[uf].name} · cédula de papel</span>
        <span>{phase === 'voting' ? <>Urna fecha em <b className="text-base text-white">{fmtDur((meta?.voteEnd ?? 0) - now)}</b></> : phase === 'scheduled' ? <>Abre em <b className="text-base text-white">{fmtDur((meta?.voteStart ?? 0) - now)}</b></> : 'Urna fechada'}</span>
      </div>

      {voted ? (
        <div className="grid place-items-center rounded-2xl bg-gradient-to-b from-slate-100 to-slate-300 p-10 text-center">
          <div className="grid h-40 w-40 place-items-center rounded-full border-[6px] border-red-600 bg-white font-black uppercase leading-tight text-red-600 shadow-xl" style={{ transform: 'rotate(-8deg)' }}><span>I VOTED<br /><small className="text-xs tracking-widest">eu votei</small></span></div>
          <h2 className="mt-5 text-2xl font-extrabold">Sua cédula já está na urna.</h2>
          <p className="mt-1 max-w-md text-sm text-slate-600">Sua conta já registrou uma cédula neste turno. Cada eleitor pode votar uma vez por turno. O seu voto é secreto e não tem ligação com o seu nome.</p>
          <div className="mt-4 flex gap-2"><Link className="botao botao--primario" href="/apuracao">Acompanhar a apuração</Link>{testing && <button className="botao" onClick={() => { setTestVoted(false); setStep('caderno'); clean(); setSigned(false); }}>Votar de novo (só no teste)</button>}</div>
        </div>
      ) : !open ? (
        <div className="grid min-h-[320px] place-items-center rounded-2xl bg-slate-200 p-8 text-center"><div><div className="text-3xl font-black text-slate-700">{phase === 'scheduled' ? 'URNA FECHADA' : 'VOTAÇÃO ENCERRADA'}</div><p className="mt-2 text-sm text-slate-600">{phase === 'scheduled' ? 'A seção abre no horário marcado no calendário.' : 'O prazo para votar terminou.'}</p></div></div>
      ) : !total ? (
        <div className="grid min-h-[260px] place-items-center rounded-2xl bg-slate-200 p-8 text-center text-slate-700">Não há candidatos deferidos para o seu estado nesta eleição.</div>
      ) : step === 'caderno' ? (
        <div className="rounded-2xl bg-gradient-to-b from-slate-100 to-slate-300 p-6" style={{ animation: 'pp-lift .6s both' }}>
          <p className="font-mono text-xs uppercase tracking-widest text-slate-500">Mesa de votação · caderno de eleitores</p>
          <div className="mt-3 grid gap-4 md:grid-cols-[160px_1fr]">
            <div className="aspect-square overflow-hidden rounded-xl border-2 border-slate-400 bg-slate-200">{profile?.photo ? <img src={profile.photo} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-5xl font-bold text-slate-400">{(profile?.name ?? '?')[0]}</div>}</div>
            <div className="space-y-2"><h2 className="text-xl font-extrabold uppercase">{profile?.name || user?.displayName}</h2><p className="text-sm text-slate-600">Domicílio eleitoral: <b>{STATES[uf].name}</b> · conta verificada ✔</p>
              <p className="text-sm text-slate-600">Confira os seus dados e assine o caderno. A mesária vai imprimir a sua cédula{total > 1 ? ` (${total} folhas)` : ' (1 folha)'}.</p>
              <button type="button" onClick={() => { setSigned(true); penSound(); }} className={`mt-2 block h-14 w-full max-w-sm rounded-lg border-2 border-dashed ${signed ? 'border-emerald-600 bg-emerald-50' : 'border-slate-400 bg-white hover:bg-slate-50'} px-4 text-left`} aria-pressed={signed}>{signed ? <span style={{ fontFamily: 'cursive', fontSize: 24 }} className="text-blue-900">{profile?.name}</span> : <span className="text-sm text-slate-500">✍ Clique para assinar aqui</span>}</button>
              <button type="button" className="botao botao--primario" disabled={!signed} onClick={receber}>Receber a cédula</button></div>
          </div>
        </div>
      ) : step === 'impressao' ? (
        <div className="relative grid min-h-[380px] place-items-center overflow-hidden rounded-2xl bg-gradient-to-b from-slate-700 to-slate-900 p-6">
          <div className="absolute left-1/2 top-4 h-7 w-80 -translate-x-1/2 rounded-full bg-black shadow-inner" aria-hidden />
          <div className="pp-paper h-64 w-52 rounded-sm" style={{ animation: 'pp-print 1.8s steps(20) both', marginTop: 30 }} />
          <p className="absolute bottom-4 font-mono text-xs text-slate-300">Imprimindo a cédula…{spoiled ? ` (cédula nova · anuladas: ${spoiled})` : ''}</p>
        </div>
      ) : step === 'cabine' && cur ? (
        <div className="rounded-2xl bg-slate-300 p-3 md:p-5">
          <div className="relative mx-auto max-w-3xl" style={{ perspective: 1800 }}>
            {/* próxima: a folha atual vira e revela a seguinte · anterior: a folha anterior volta por cima */}
            {flip && (() => { const next = flip.from < flip.to, under = list[next ? flip.to : flip.from], top = list[next ? flip.from : flip.to]; return (
              <>
                <div className="absolute inset-0" style={{ animation: 'pp-under .7s both' }}><BallotPage readOnly race={under} strokes={strokes[under.key] ?? []} nextId={nextId} onStroke={() => undefined} onUndo={() => undefined} onClear={() => undefined} pageLabel={`folha ${list.indexOf(under) + 1} de ${total}`} header={meta?.title?.trim() || 'Eleição'} /></div>
                <div style={{ position: 'relative', zIndex: 3, transformOrigin: 'left center', animation: `${next ? 'pp-flip-next' : 'pp-flip-prev'} .7s ease-in-out both`, backfaceVisibility: 'hidden' }}><BallotPage readOnly race={top} strokes={strokes[top.key] ?? []} nextId={nextId} onStroke={() => undefined} onUndo={() => undefined} onClear={() => undefined} pageLabel={`folha ${list.indexOf(top) + 1} de ${total}`} header={meta?.title?.trim() || 'Eleição'} /></div>
              </>); })()}
            {!flip && <BallotPage race={cur} strokes={strokes[cur.key] ?? []} nextId={nextId} onStroke={(s) => onStroke(cur, s)} onUndo={() => setStrokes((m) => ({ ...m, [cur.key]: (m[cur.key] ?? []).slice(0, -1) }))} onClear={() => setStrokes((m) => ({ ...m, [cur.key]: [] }))} pageLabel={`folha ${page + 1} de ${total}`} header={meta?.title?.trim() || 'Eleição'} />}
          </div>
          <div className="mx-auto mt-3 flex max-w-3xl flex-wrap items-center justify-between gap-2">
            <button type="button" className="botao" disabled={page === 0 || !!flip} onClick={() => goTo(page - 1)}>◂ Folha anterior</button>
            <span className="font-mono text-xs text-slate-600">{Array.from({ length: total }, (_, i) => <i key={i} className="mx-0.5 inline-block h-2 w-2 rounded-full" style={{ background: i === page ? '#0f172a' : '#94a3b8' }} />)}</span>
            {page < total - 1 ? <button type="button" className="botao botao--primario" disabled={!!flip} onClick={() => goTo(page + 1)}>Virar a folha ▸</button> : <button type="button" className="botao botao--primario" disabled={!!flip} onClick={() => { cancelIdle(); setStep('revisao'); }}>Revisar a cédula ▸</button>}
          </div>
        </div>
      ) : step === 'revisao' ? (
        <div className="rounded-2xl bg-slate-300 p-3 md:p-6">
          <div className="pp-paper relative mx-auto max-w-2xl overflow-hidden rounded-sm border border-slate-400 p-5" style={{ animation: 'pp-lift .8s cubic-bezier(.2,.8,.2,1) both' }} aria-label="Revisão da cédula">
            <i className="pointer-events-none absolute inset-x-0 top-0 h-16" style={{ background: 'linear-gradient(transparent,rgba(250,204,21,.45),transparent)', animation: 'pp-sweep 2.2s ease-in-out both' }} aria-hidden />
            <p className="font-mono text-[10px] tracking-[.3em]">REVISÃO DA CÉDULA</p><h3 className="mb-3 text-lg font-black uppercase">Confira antes de lacrar</h3>
            <div className="space-y-2">
              {list.map((r, i) => { const m = marks(r).map((id) => r.cands.find((c) => c.id === id)).filter(Boolean), bad = over(r), empty = blank(r); return (
                <button key={r.key} type="button" onClick={() => { setPage(i); setStep('cabine'); }} className={`flex w-full items-center gap-3 border-2 px-3 py-2 text-left ${bad ? 'border-red-600 bg-red-50' : empty ? 'border-amber-500 bg-amber-50' : 'border-black bg-white'}`} style={{ animation: `pp-row .5s ${0.5 + i * 0.45}s both` }}>
                  <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" aria-hidden><circle cx="12" cy="12" r="10" fill={bad ? '#dc2626' : empty ? '#f59e0b' : '#16a34a'} /><path d={bad || empty ? 'M12 6v7M12 16.5v.5' : 'M7 12.5l3.2 3.2L17 8.8'} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" style={{ animation: `pp-tick .5s ${0.8 + i * 0.45}s both` }} /></svg>
                  <span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase text-slate-600">{r.title}</span><b className="block truncate text-sm">{bad ? 'MARCA DUPLA — o scanner vai recusar' : empty ? 'EM BRANCO (sem marca)' : m.map((c) => `${c!.name} · ${c!.number}`).join('  +  ')}</b></span>
                  <span className="text-[10px] text-slate-500">editar</span></button>); })}
            </div>
          </div>
          <div className="mx-auto mt-4 flex max-w-2xl flex-wrap justify-between gap-2"><button type="button" className="botao" onClick={() => { setPage(total - 1); setStep('cabine'); }}>← Voltar às folhas</button><button type="button" className="botao botao--primario" onClick={() => setStep('envelope')}>Dobrar e pôr no envelope de sigilo ▸</button></div>
        </div>
      ) : step === 'envelope' ? (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-slate-700 to-slate-900 px-6 pb-14 pt-8 text-white">
          <Envelope onSealed={() => setTimeout(() => setStep('scanner'), 1500)} />
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-slate-700 to-slate-900 p-5 text-white">
          <Scanner evaluate={evaluate} onAccept={accept} onFix={() => { setPage(0); setStep('cabine'); }} onSpoil={spoil} spoilLeft={MAX_SPOILED - spoiled} />
        </div>
      )}
    </div>
  );
}
