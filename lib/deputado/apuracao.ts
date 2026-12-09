import { campanhaLogit } from '../engine/eleitor';
import { gaussian, hashSeed, mulberry32 } from '../engine/prng';
import { UFS, type UF } from '../states';
import type { Candidate, Office, Opinion, Snapshot } from '../types';
import { allocateSeats, type DepCandidate, type PartyResult } from './engine';
import { DEP_SEATS } from '../seats';

/**
 * APURAÇÃO DO DEPUTADO FEDERAL — módulo aditivo (não mexe no motor de presidente/governador/senador). Para cada estado:
 *  • votos FINAIS por candidato = 80% simulados (cauda pesada: poucos puxam muitos votos, como puxadores de legenda) + 20% reais da urna (peso de `wPlayers`);
 *  • o andamento (quantos votos já foram contados) acompanha EXATAMENTE a apuração do estado no motor principal (`snap.states[uf].apurado`, `done`);
 *  • quando o estado fecha, `allocateSeats` distribui as cadeiras (QE, QP, barreiras 80%/20%, sobras) e marca "eleito por QP" ou "por média".
 * Determinístico: mesma semente + mesmos votos reais + mesmo instante = mesma tela em qualquer navegador.
 */
export interface DepRow extends DepCandidate { share: number; status: 'qp' | 'media' | null; color: string }
export interface DepState { uf: UF; seats: number; p: number; done: boolean; qe: number; validVotes: number; blank: number; nul: number; turnout: number; ranking: DepRow[]; parties: PartyResult[] }
export interface DepNational { parties: { party: string; color: string; seats: number; votes: number }[]; seatsDecided: number }
export interface DepSnapshot { states: Partial<Record<UF, DepState>>; national: DepNational }

export function deputySnapshot(deps: Partial<Record<UF, Candidate[]>>, snap: Snapshot, finalSnap: Snapshot, seed: string, real: Record<string, number> = {}, wPlayers = 0.2, opinion?: Opinion): DepSnapshot {
  const states: Partial<Record<UF, DepState>> = {}, tot = new Map<string, { party: string; color: string; seats: number; votes: number }>(); let decided = 0;
  for (const uf of UFS) {
    const cands = deps[uf]; const st = snap.states[uf], fin = finalSnap.states[uf]; if (!cands?.length || !st || !fin) continue;
    const rng = mulberry32(hashSeed(`${seed}|dep|${uf}`)), cast = fin.turnout?.turnout ?? 0, valid = Math.round(cast * 0.955), blank = Math.round(cast * 0.018), nul = Math.max(0, cast - valid - blank);
    const raw = cands.map((c) => Math.exp(gaussian(rng) * 0.35 + 0.8 * ((opinion?.momentum[c.id] ?? 0) + (opinion?.byState?.[uf]?.[c.id] ?? 0)) + 1.6 * campanhaLogit(c, { office: 'deputado' as Office, uf, opinion })) * (0.5 + (c.ideology === undefined ? 0.5 : 0.5 + Math.abs(c.ideology) * 0.2))), rs = raw.reduce((a, b) => a + b, 0) || 1;
    const realTotal = cands.reduce((a, c) => a + (real[c.id] ?? 0), 0), w = realTotal ? Math.min(0.5, wPlayers) : 0;
    const finalVotes = cands.map((c, i) => Math.round(valid * ((1 - w) * (raw[i] / rs) + w * ((real[c.id] ?? 0) / (realTotal || 1))))), pace = cands.map(() => 0.9 + rng() * 0.2);
    const p = st.done ? 1 : Math.min(1, Math.max(0, st.apurado)), counted = cands.map((c, i) => (st.done ? finalVotes[i] : Math.floor(finalVotes[i] * Math.pow(p, pace[i]))));
    const seats = DEP_SEATS[uf] ?? 8, res = allocateSeats(cands.map((c, i): DepCandidate => ({ id: c.id, name: c.name, party: c.party, votes: counted[i] })), seats), color = new Map(cands.map((c) => [c.id, c.color]));
    const ranking: DepRow[] = res.ranking.map((r) => ({ ...r, status: st.done ? r.status : null, color: color.get(r.id) ?? '#64748b' }));
    states[uf] = { uf, seats, p, done: st.done, qe: res.qe, validVotes: res.validVotes, blank: st.done ? blank : Math.floor(blank * p), nul: st.done ? nul : Math.floor(nul * p), turnout: cast, ranking, parties: res.parties };
    if (st.done) for (const pr of res.parties) { const col = cands.find((c) => c.party === pr.party)?.color ?? '#64748b', cur = tot.get(pr.party) ?? { party: pr.party, color: col, seats: 0, votes: 0 }; cur.seats += pr.seats; cur.votes += pr.votes; tot.set(pr.party, cur); decided += pr.seats; }
  }
  return { states, national: { parties: [...tot.values()].sort((a, b) => b.seats - a.seats || b.votes - a.votes), seatsDecided: decided } };
}
