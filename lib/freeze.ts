import { allCandidates } from './engine/ApurationEngine';
import { campaignOpinion, mergeOpinion, type LogEntry } from './campaign';
import type { Poll } from './polls';
import { pollsOpinion, type Approval } from './survey';
import { economyOpinion } from './eco/mood';
import type { EcoCfg, News, Shock } from './eco/types';
import type { Opinion, Races } from './types';
import { choquesDoGoverno, governoOpinion, governosEm, parseGov, type RawGov } from './jogo/motor';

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
export function planDoc(o: { races: Races; ballots: unknown[]; opinion?: Opinion; playersTotal: number; salt: unknown; countMs?: number }) {
  const t = tallyBallots(o.races, o.ballots);
  return {
    realVotes: t.realVotes, fakeVotes: t.fakeVotes, ...(o.opinion ? { opinionJson: JSON.stringify(o.opinion) } : {}), weights: { players: 0.2, fakes: 0 },
    stats: { playersTotal: Math.max(o.playersTotal, t.playersVoted), playersVoted: t.playersVoted, fakesTotal: 0, fakesVoted: 0 }, salt: o.salt, ...(o.countMs ? { countMs: o.countMs } : {}),
  };
}

const fromDb = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, { json?: string }>).map((x) => { try { return x?.json ? (JSON.parse(x.json) as T) : null; } catch { return null; } }).filter(Boolean) as T[];
/**
 * A OPINIÃO FINAL que o motor usa nos 80% simulados = fatos do admin + o que os jogadores FIZERAM na campanha + o que as pesquisas publicadas mostraram
 * (e a aprovação do governo). Tudo medido no começo do dia da votação, com a memória de cada fonte já apagada pelo tempo.
 */
export function finalOpinion(o: { facts?: Opinion; campanha: unknown; polls: unknown; approvals: unknown; races: Races; at: number; eco?: { config: unknown; shocks: unknown; news: unknown }; gov?: RawGov; /** duração da campanha (ms): a memória do eleitor escala com ela */ campaignMs?: number }): Opinion | undefined {
  const camp = campaignOpinion(fromDb<LogEntry>(o.campanha), o.races, o.at, o.campaignMs), pol = pollsOpinion(fromDb<Poll>(o.polls), fromDb<Approval>(o.approvals), o.races, o.at);
  let eco: Opinion | undefined;
  if (o.eco) {
    const cands = [...o.races.presidente, ...Object.values(o.races.governador).flat(), ...Object.values(o.races.senador).flat(), ...Object.values(o.races.deputado ?? {}).flat()], byUid = new Map<string, string>();
    cands.forEach((c) => { if (c?.uid && !byUid.has(c.uid)) byUid.set(c.uid, c.id); });
    const cfg0 = (o.eco.config as EcoCfg | null) ?? null, adminShocks = Object.values((o.eco.shocks ?? {}) as Record<string, Shock>), govSh = cfg0 && o.gov ? choquesDoGoverno(parseGov(o.gov), cfg0, o.at) : [];
    eco = economyOpinion(cfg0, [...adminShocks, ...govSh], Object.values((o.eco.news ?? {}) as Record<string, News>), (u) => byUid.get(u), o.at);
  }
  let govOp: Opinion | undefined;
  if (o.gov) { const all = [...o.races.presidente, ...Object.values(o.races.governador).flat(), ...Object.values(o.races.senador).flat()], party = (id: string) => all.find((c) => c.id === id)?.party; govOp = governoOpinion(governosEm(parseGov(o.gov), o.at), o.races, party); }
  return mergeOpinion(mergeOpinion(mergeOpinion(mergeOpinion(o.facts, camp), pol), eco), govOp);
}
