import { UFS, type UF } from './states';
import type { Candidate, Office, RaceState, Snapshot } from './types';

/** HALL DA FAMA — o museu do RPG. Cada ciclo (2026, 2030…) é ARQUIVADO (nunca apagado) com resultados, mapa final, eleitos e posts mais curtidos. */
export interface ArchivedPick { id: string; name: string; party: string; color: string; photo?: string; pct: number; votes: number }
export interface ArchivedRace { office: Office; uf?: UF; status: 'elected' | 'runoff' | 'counting'; winners: string[]; ranking: ArchivedPick[] }
export interface ArchivedRound { round: 1 | 2; seed?: string; president?: ArchivedRace; governors: Partial<Record<UF, ArchivedRace>>; senators: Partial<Record<UF, ArchivedRace>>; turnout: { electorate: number; turnout: number; turnoutPct: number; abstentionPct: number }; sections: number; stateLeaders: Partial<Record<UF, string>> }
export interface ElectionArchive { id: string; title: string; year: number; archivedAt: number; /** false = arquivado no meio da apuração */ complete?: boolean; rounds: ArchivedRound[]; players: number; fakes: number }

const pick = (c: Candidate | undefined, r: { id: string; share: number; votes: number }): ArchivedPick => ({ id: r.id, name: c?.name ?? r.id, party: c?.party ?? '', color: c?.color ?? '#888', photo: c?.photo, pct: Math.round(r.share * 1000) / 10, votes: r.votes });
const race = (office: Office, uf: UF | undefined, rs: RaceState | undefined, cmap: Record<string, Candidate>, top = 5): ArchivedRace | undefined => rs && { office, uf, status: rs.status, winners: rs.winners, ranking: rs.ranking.slice(0, top).map((r) => pick(cmap[r.id], r)) };

/** Resultado final de UM turno, guardado de forma compacta (só o que o museu mostra). */
export function archiveRound(snap: Snapshot, cmap: Record<string, Candidate>, round: 1 | 2): ArchivedRound {
  const governors: ArchivedRound['governors'] = {}, senators: ArchivedRound['senators'] = {}, stateLeaders: ArchivedRound['stateLeaders'] = {};
  for (const uf of UFS) { const st = snap.states[uf], g = race('governador', uf, st.races.governador, cmap), s = race('senador', uf, st.races.senador, cmap, 6); if (g) governors[uf] = g; if (s) senators[uf] = s; if (st.leader) stateLeaders[uf] = st.leader; }
  const t = snap.turnout, pr = snap.ranking.length ? { office: 'presidente' as const, status: snap.outcome?.kind ?? ('counting' as const), winners: snap.outcome?.ids ?? [snap.ranking[0].id], ranking: snap.ranking.slice(0, 6).map((r) => pick(cmap[r.id], r)) } : undefined;
  return { round, president: pr, governors, senators, stateLeaders, turnout: { electorate: t.electorate, turnout: t.turnout, turnoutPct: t.turnoutPct, abstentionPct: t.abstentionPct }, sections: snap.sections };
}
