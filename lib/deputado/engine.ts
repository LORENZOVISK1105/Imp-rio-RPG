/**
 * DEPUTADO FEDERAL — voto proporcional (sistema brasileiro). Calcula, por estado:
 *   quociente eleitoral (QE)   = votos válidos ÷ vagas (arredonda: fração > ½ sobe)
 *   quociente partidário (QP)  = votos do partido (legenda + candidatos) ÷ QE, só a parte inteira
 *   barreiras: o partido precisa de ≥ 80% do QE; o candidato, de ≥ 20% do QE
 *   sobras: vagas que faltam vão para quem tem a maior média (votos ÷ (cadeiras + 1)), entre partidos que passaram nas barreiras;
 *           se ainda sobrar vaga (ninguém apto), ela é distribuída por maiores médias SEM barreiras (vagas remanescentes)
 *   dentro do partido: elegem-se os mais votados que passaram a barreira individual
 * Cada eleito sai marcado "qp" (veio do quociente partidário) ou "media" (veio das sobras) — igual às imagens ("ELEITO POR QP" / "ELEITO POR MÉDIA").
 */
export interface DepCandidate { id: string; name: string; party: string; votes: number }
export interface PartyResult { party: string; votes: number; seatsQP: number; seatsMedia: number; seats: number; passed: boolean; shareOfValid: number }
export interface DepResult { qe: number; seats: number; validVotes: number; parties: PartyResult[]; elected: { id: string; party: string; how: 'qp' | 'media'; votes: number }[]; ranking: (DepCandidate & { share: number; status: 'qp' | 'media' | null })[] }
export const PARTY_BARRIER = 0.8, CAND_BARRIER = 0.2;
const roundHalfUp = (x: number) => Math.floor(x + 0.5 - Number.EPSILON);

/** @param legend votos de legenda por partido (voto no número do partido); somam ao partido mas não a candidatos */
export function allocateSeats(cands: DepCandidate[], seats: number, legend: Record<string, number> = {}): DepResult {
  const byParty = new Map<string, DepCandidate[]>(); for (const c of cands) (byParty.get(c.party) ?? byParty.set(c.party, []).get(c.party)!).push(c);
  const nominal = cands.reduce((a, c) => a + c.votes, 0), validVotes = nominal + Object.values(legend).reduce((a, v) => a + v, 0), qe = Math.max(1, roundHalfUp(validVotes / Math.max(1, seats)));
  const parties: PartyResult[] = [...new Set([...byParty.keys(), ...Object.keys(legend)])].map((party) => { const votes = (byParty.get(party) ?? []).reduce((a, c) => a + c.votes, 0) + (legend[party] ?? 0); return { party, votes, seatsQP: 0, seatsMedia: 0, seats: 0, passed: votes >= qe * PARTY_BARRIER, shareOfValid: validVotes ? votes / validVotes : 0 }; });
  const eligible = (p: PartyResult) => (byParty.get(p.party) ?? []).filter((c) => c.votes >= qe * CAND_BARRIER).length; // quem pode ocupar cadeira
  for (const p of parties) p.seatsQP = Math.min(Math.floor(p.votes / qe), eligible(p)); // QP só vale se houver candidato apto
  let left = seats - parties.reduce((a, p) => a + p.seatsQP, 0);
  const avg = (p: PartyResult) => p.votes / (p.seatsQP + p.seatsMedia + 1), cap = (p: PartyResult) => (byParty.get(p.party) ?? []).length;
  while (left > 0) { // sobras: maior média entre partidos que passaram na barreira e ainda têm candidato apto
    let pool = parties.filter((p) => p.passed && p.seatsQP + p.seatsMedia < eligible(p));
    if (!pool.length) pool = parties.filter((p) => p.votes > 0 && p.seatsQP + p.seatsMedia < cap(p)); // vagas remanescentes: sem barreiras, por maiores médias, até acabarem os candidatos
    if (!pool.length) break;
    const best = pool.sort((a, b) => avg(b) - avg(a) || b.votes - a.votes || a.party.localeCompare(b.party))[0]; best.seatsMedia += 1; left -= 1;
  }
  for (const p of parties) p.seats = p.seatsQP + p.seatsMedia;
  const elected: DepResult['elected'] = [];
  for (const p of parties) { const top = (byParty.get(p.party) ?? []).slice().sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name)).slice(0, p.seats); top.forEach((c, i) => elected.push({ id: c.id, party: p.party, how: i < p.seatsQP ? 'qp' : 'media', votes: c.votes })); } // os de barreira vêm primeiro porque têm mais votos
  const st = new Map(elected.map((e) => [e.id, e.how]));
  const ranking = cands.slice().sort((a, b) => b.votes - a.votes).map((c) => ({ ...c, share: validVotes ? c.votes / validVotes : 0, status: st.get(c.id) ?? null }));
  return { qe, seats, validVotes, parties: parties.sort((a, b) => b.seats - a.seats || b.votes - a.votes), elected: elected.sort((a, b) => b.votes - a.votes), ranking };
}
