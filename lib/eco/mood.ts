import type { Opinion } from '../types';
import { mergeOpinion } from '../campaign';
import { defaultCfg, worldAt } from './world';
import type { EcoCfg, News, Shock } from './types';

/**
 * A ECONOMIA ENTRA NO VOTO. O humor do país no dia da eleição sai dos indicadores (PIB sobe → bom; inflação e desemprego acima do normal → ruim) e
 * os ESCÂNDALOS dos candidatos (operações, prisões) derrubam o momento deles, com peso que cai à metade a cada 5 dias do jogo.
 */
export function economyOpinion(cfg: EcoCfg | null, shocks: Shock[], news: News[], candidateOf: (uid: string) => string | undefined, at: number): Opinion | undefined {
  let mood = 0, any = false; const mom: Record<string, number> = {};
  if (cfg) { const i = worldAt(cfg, shocks, at).ind; mood = Math.tanh((i.pib - 2) * 0.25 - (i.inflacao - 4.5) * 0.15 - (i.desemprego - 8) * 0.1) * 0.5; any = true; }
  for (const n of news) { if (!n.scandal) continue; const id = candidateOf(n.uid); if (!id) continue; const w = Math.pow(0.5, Math.max(0, at - n.at) / (5 * (cfg?.monthMs ?? 86_400_000))); mom[id] = (mom[id] ?? 0) - 0.35 * n.scandal * w; any = true; }
  return any ? { momentum: Object.fromEntries(Object.entries(mom).map(([k, v]) => [k, Math.max(-0.5, Math.round(v * 1000) / 1000)])), national: Math.round(mood * 1000) / 1000 } : undefined;
}
export { mergeOpinion, defaultCfg };
