import { clamp } from './engine/math';
import { hashSeed, mulberry32 } from './engine/prng';
import { UFS, type UF } from './states';
import type { Candidate, Endorse, Races, Snapshot, Transfer } from './types';

/**
 * 2º TURNO — a Aura decide os apoios. Na vida real quem fica para trás costuma pedir voto para o finalista mais próximo
 * ideologicamente (às vezes fica neutro, e raramente apoia o adversário). Aqui: afinidade ideológica + um sorteio com a
 * semente da eleição (reprodutível) + força proporcional ao tamanho do eleitor que o candidato levava. O admin pode complementar
 * ("Aura, o candidato X apoia Y") — as ordens dele sobrescrevem a decisão automática.
 */
export function decideEndorsement(e: Candidate, finalists: Candidate[], share: number, seed: string): Endorse {
  const rng = mulberry32(hashSeed(`endorse|${seed}|${e.id}`)), d = finalists.map((f) => Math.abs((e.ideology ?? 0) - (f.ideology ?? 0))), best = d.indexOf(Math.min(...d));
  const p = d[best] < 0.7 ? 0.72 : d[best] < 1.1 ? 0.42 : 0.15;
  if (rng() < p) return { to: finalists[best].id, strength: Math.round(clamp(0.3 + share * 1.6 + rng() * 0.3, 0.25, 0.9) * 100) / 100, why: d[best] < 0.7 ? 'afinidade política' : 'conveniência eleitoral' };
  return { to: null, strength: 0.5, why: 'optou por ficar neutro' };
}

/** Monta a transferência a partir do resultado do 1º turno e dos finalistas (ids iguais aos do 1º turno). */
export function buildTransfer(snap: Snapshot, prev: Races, next: Races, seed: string, keep?: Record<string, Endorse>): Transfer {
  const r1: Transfer['r1'] = {}, elimMap = new Map<string, Candidate>(), fin = new Set<string>([...next.presidente.map((c) => c.id), ...Object.values(next.governador).flat().filter(Boolean).map((c) => (c as Candidate).id)]);
  for (const uf of UFS) {
    const pr = snap.states[uf].races.presidente, gv = snap.states[uf].races.governador;
    if (pr && next.presidente.length) r1[`presidente|${uf}`] = Object.fromEntries(pr.ranking.map((r) => [r.id, r.share]));
    if (gv && next.governador[uf]?.length) r1[`governador|${uf}`] = Object.fromEntries(gv.ranking.map((r) => [r.id, r.share]));
  }
  prev.presidente.filter((c) => next.presidente.length && !fin.has(c.id)).forEach((c) => elimMap.set(c.id, c));
  for (const uf of UFS) (prev.governador[uf] ?? []).filter((c) => next.governador[uf]?.length && !fin.has(c.id)).forEach((c) => elimMap.set(c.id, c));
  const elim = [...elimMap.values()], endorsements: Record<string, Endorse> = {};
  for (const e of elim) {
    if (keep?.[e.id]) { endorsements[e.id] = keep[e.id]; continue; }
    const isPres = prev.presidente.some((c) => c.id === e.id), uf = UFS.find((u) => (prev.governador[u] ?? []).some((c) => c.id === e.id)), finalists = isPres ? next.presidente : next.governador[uf!] ?? [];
    const share = isPres ? (snap.ranking.find((r) => r.id === e.id)?.share ?? 0) : (snap.states[uf!].races.governador?.ranking.find((r) => r.id === e.id)?.share ?? 0);
    endorsements[e.id] = decideEndorsement(e, finalists, share, seed);
  }
  return { r1, elim: elim.map((c) => ({ id: c.id, name: c.name, number: c.number, party: c.party, color: c.color, photo: c.photo, ideology: c.ideology })), endorsements };
}

/** Em que disputa o eliminado estava e quem são os finalistas dela (presidente ou o governo de UM estado). */
export function raceOfElim(t: Transfer, e: Candidate, races: Races): { office: 'presidente' | 'governador'; uf?: UF; finalists: Candidate[] } {
  if (Object.keys(t.r1).some((k) => k.startsWith('presidente|') && e.id in t.r1[k])) return { office: 'presidente', finalists: races.presidente };
  const uf = UFS.find((u) => e.id in (t.r1[`governador|${u}`] ?? {}));
  return { office: 'governador', uf, finalists: uf ? races.governador[uf] ?? [] : [] };
}
/** Ordem do admin (ou da Aura no chat) sobrescreve a decisão automática. to = null deixa o candidato neutro. */
export function withEndorsement(t: Transfer, id: string, to: string | null, strength: number, why: string): Transfer {
  if (!t.elim.some((c) => c.id === id)) throw new Error('Esse candidato não foi eliminado.');
  return { ...t, endorsements: { ...t.endorsements, [id]: { to, strength: Math.round(clamp(strength, 0.1, 1) * 100) / 100, why } } };
}
