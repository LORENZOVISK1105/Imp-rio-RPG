import { deputySnapshot } from '../deputado/apuracao';
import { UFS } from '../states';
import type { ApurationEngine } from '../engine/ApurationEngine';
import type { Cargo } from './types';
import type { Candidate, Opinion, Races, Snapshot } from '../types';

/** Quem ganhou o quê (para pagar o salário do cargo). Só existe depois que a contagem termina. */
export function cargosFrom(o: { engine: ApurationEngine | null; races: Races; cmap: Record<string, Candidate>; real?: Record<string, number>; wPlayers?: number; opinion?: Opinion }): { uid: string; cargo: Omit<Cargo, 'mes'> }[] {
  const { engine, races, cmap } = o; if (!engine) return [];
  const fin: Snapshot = engine.at(engine.config.schedule.countEnd + 1); if (!fin.finished) return [];
  const out: { uid: string; cargo: Omit<Cargo, 'mes'> }[] = [], add = (id: string | undefined, cargo: Omit<Cargo, 'mes'>) => { const u = id ? cmap[id]?.uid : undefined; if (u) out.push({ uid: u, cargo }); };
  if (fin.outcome?.kind === 'elected') add(fin.outcome.ids[0], { kind: 'presidente' });
  for (const uf of UFS) {
    const g = fin.states[uf]?.races.governador; if (g?.status === 'elected') add(g.winners[0], { kind: 'governador', uf });
    const s = fin.states[uf]?.races.senador; if (s?.status === 'elected') s.winners.forEach((id) => add(id, { kind: 'senador', uf }));
  }
  if (races.deputado && Object.keys(races.deputado).length) {
    try { const d = deputySnapshot(races.deputado, fin, fin, engine.seed, o.real ?? {}, o.wPlayers ?? 0.2, o.opinion); for (const uf of UFS) d.states[uf]?.ranking.filter((r) => r.status).forEach((r) => add(r.id, { kind: 'deputado', uf })); } catch { /* sem deputados */ }
  }
  return out;
}
