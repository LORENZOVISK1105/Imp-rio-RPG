import { allCandidates } from './engine/ApurationEngine';
import { campaignOpinion, logEfetivo, mergeOpinion, type LogEntry } from './campaign';
import type { Poll } from './polls';
import { pollsOpinion, type Approval } from './survey';
import { economyOpinion } from './eco/mood';
import { worldAt } from './eco/world';
import { candidateOfUid, fonteFromDb, govOpinion, reunirEfeitos, shocksFrom, unitOf } from './rpg';
import type { EcoCfg, News, Shock } from './eco/types';
import type { Opinion, Races } from './types';

/**
 * CONTAGEM DAS CÉDULAS (pura, usada pelo navegador do admin e pelo servidor).
 * Cédula = "presidente|governador|senador1|senador2|[deputado|]UF" — a UF é sempre o último campo. BRANCO = cédula sem marca; NULO = marca dupla ou anulada.
 * Só voto de candidato válido conta; o que não bate com nenhuma lista é descartado (igual ao motor original). Cédulas de contas fictícias começam com "F|" (o motor não as usa mais, mas elas seguem aceitas).
 */
export function tallyBallots(races: Races, ballots: unknown[]): { realVotes: Record<string, number>; fakeVotes: Record<string, number>; playersVoted: number; fakesVoted: number } {
  const valid = new Set(allCandidates({ presidente: races.presidente ?? [], governador: races.governador ?? {}, senador: races.senador ?? {}, senSeats: 2 }).map((c) => c.id));
  Object.values(races.deputado ?? {}).flat().forEach((c) => c && valid.add(c.id));
  const realVotes: Record<string, number> = {}, fakeVotes: Record<string, number> = {};
  let playersVoted = 0, fakesVoted = 0;
  for (const b of ballots) {
    const t = String(b).split('|'), fk = t[0] === 'F', tally = fk ? fakeVotes : realVotes, tok = t.slice(fk ? 1 : 0), uf = tok[tok.length - 1] ?? '', keys = ['presidente', `governador-${uf}`, `senador-${uf}`, `senador-${uf}`, `deputado-${uf}`];
    if (fk) fakesVoted++; else playersVoted++;
    tok.slice(0, -1).forEach((v, i) => { const k = v === 'BRANCO' ? `~b:${keys[i]}` : v === 'NULO' ? `~n:${keys[i]}` : valid.has(v) ? v : ''; if (k) tally[k] = (tally[k] ?? 0) + 1; });
  }
  return { realVotes, fakeVotes, playersVoted, fakesVoted };
}
/** O documento `plan` que a apuração lê. Pesos do projeto: 20% jogadores reais · o resto é o eleitorado simulado pela máquina. */
export function planDoc(o: { races: Races; ballots: unknown[]; opinion?: Opinion; playersTotal: number; salt: unknown }) {
  const t = tallyBallots(o.races, o.ballots);
  return {
    realVotes: t.realVotes, fakeVotes: t.fakeVotes, ...(o.opinion ? { opinionJson: JSON.stringify(o.opinion) } : {}), weights: { players: 0.2, fakes: 0 },
    stats: { playersTotal: Math.max(o.playersTotal, t.playersVoted), playersVoted: t.playersVoted, fakesTotal: 0, fakesVoted: 0 }, salt: o.salt,
  };
}

const fromDb = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, { json?: string }>).map((x) => { try { return x?.json ? (JSON.parse(x.json) as T) : null; } catch { return null; } }).filter(Boolean) as T[];
/**
 * A OPINIÃO FINAL que o motor usa nos 80% simulados = fatos do admin + o que os jogadores FIZERAM na campanha + o que as pesquisas publicadas mostraram
 * (e a aprovação do governo). Tudo medido no começo do dia da votação, com a memória de cada fonte já apagada pelo tempo.
 */
export function finalOpinion(o: { facts?: Opinion; campanha: unknown; polls: unknown; approvals: unknown; races: Races; at: number; eco?: { config: unknown; shocks: unknown; news: unknown }; /** Gabinete RPG: leis, decretos, ações, audiências (nó `gabinete`), mandatos e quem governa */ gov?: { gabinete: unknown; mandatos: unknown; governo: unknown }; /** tick diário: efeitos do governo só valem a partir do próximo tick */ tick?: { on: boolean; hora: number } }): Opinion | undefined {
  const camp = campaignOpinion(logEfetivo(fromDb<LogEntry>(o.campanha), o.at, o.tick), o.races, o.at), pol = pollsOpinion(fromDb<Poll>(o.polls), fromDb<Approval>(o.approvals), o.races, o.at);
  let eco: Opinion | undefined;
  if (o.eco) {
    const cands = [...o.races.presidente, ...Object.values(o.races.governador).flat(), ...Object.values(o.races.senador).flat(), ...Object.values(o.races.deputado ?? {}).flat()], byUid = new Map<string, string>();
    cands.forEach((c) => { if (c?.uid && !byUid.has(c.uid)) byUid.set(c.uid, c.id); });
    const cfg = (o.eco.config as EcoCfg | null) ?? null, adminShocks = Object.values((o.eco.shocks ?? {}) as Record<string, Shock>);
    // o governo mexe na economia (choques) e no humor/momento (aprovação): entra aqui, igual para o navegador e para o servidor
    let govShocks: Shock[] = [];
    if (o.gov) { const ef = reunirEfeitos(fonteFromDb(o.gov.gabinete, o.gov.mandatos), o.at, o.tick).efeitos; govShocks = shocksFrom(ef, cfg); }
    eco = economyOpinion(cfg, [...adminShocks, ...govShocks], Object.values((o.eco.news ?? {}) as Record<string, News>), (u) => byUid.get(u), o.at);
  }
  let gov: Opinion | undefined;
  if (o.gov) {
    const cands = [...o.races.presidente, ...Object.values(o.races.governador).flat(), ...Object.values(o.races.senador).flat(), ...Object.values(o.races.deputado ?? {}).flat()], of = candidateOfUid(cands);
    const f = fonteFromDb(o.gov.gabinete, o.gov.mandatos), cfg = o.eco ? ((o.eco.config as EcoCfg | null) ?? null) : null, { efeitos, sancionadas } = reunirEfeitos(f, o.at, o.tick);
    const sh = [...Object.values(((o.eco?.shocks) ?? {}) as Record<string, Shock>), ...shocksFrom(efeitos, cfg)], ind = cfg ? worldAt(cfg, sh, o.at).ind : undefined;
    gov = govOpinion(efeitos, o.at, { unit: unitOf(cfg), ind, candidateOf: of, governoUid: ((o.gov.governo ?? {}) as { uid?: string }).uid, sancionadas });
  }
  const base = mergeOpinion(mergeOpinion(mergeOpinion(o.facts, camp), pol), eco), all = mergeOpinion(base, gov);
  if (!all || !gov) return all;
  // humor do país e dos estados: o do governo SOMA com o que já havia (a economia, os fatos), em vez de “quem chegou primeiro vence”
  const cl = (v: number) => Math.max(-1, Math.min(1, v)), mood: NonNullable<Opinion['mood']> = { ...(base?.mood ?? {}) };
  Object.entries(gov.mood ?? {}).forEach(([u, v]) => (mood[u as keyof typeof mood] = cl((mood[u as keyof typeof mood] ?? 0) + (v ?? 0))));
  return { ...all, national: cl((base?.national ?? 0) + (gov.national ?? 0)), ...(Object.keys(mood).length ? { mood } : {}) };
}
