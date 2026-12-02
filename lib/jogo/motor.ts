import type { Ind, Shock } from '../eco/types';
import type { Opinion, Races } from '../types';
import { AREA_IDS, estadoGoverno, govShocks, GOV_DEFAULT, movimento, type Area, type EntradaAto, type Estado, type GovCfg, type Mandato, type Mov, type Resposta } from './governo';

/**
 * O MOTOR CENTRAL — junta tudo o que o jogo produz e entrega a MESMA verdade para todas as telas: os governos (mandatos + respostas + atos + movimentos), a aprovação,
 * a economia (choques do governo), a opinião que alimenta pesquisas e votos simulados. É puro: dado o que está no banco e a hora, calcula; ninguém “escreve o que aconteceu”.
 */
export interface RawGov { mandatos?: unknown; gov?: unknown; movs?: unknown; apoios?: unknown; cfg?: unknown }
const arr = <T,>(v: unknown, f?: (x: Record<string, unknown>, k: string) => T | null): T[] => Object.entries((v ?? {}) as Record<string, Record<string, unknown>>).map(([k, x]) => { try { return f ? f(x, k) : (x as unknown as T); } catch { return null; } }).filter((x): x is T => x !== null);
const parse = <T,>(j: unknown): T | null => { try { return typeof j === 'string' ? (JSON.parse(j) as T) : null; } catch { return null; } };
export interface GovParsed { mandatos: Mandato[]; respostas: Record<string, Resposta[]>; atos: Record<string, EntradaAto[]>; movs: Mov[]; cfg: GovCfg }
export function parseGov(raw: RawGov): GovParsed {
  const mandatos = arr<Mandato>(raw.mandatos, (x, k) => (typeof x.since === 'number' ? ({ uid: k, name: String(x.name ?? ''), cargo: x.cargo as Mandato['cargo'], uf: x.uf as Mandato['uf'], candidateId: String(x.candidateId ?? ''), since: x.since as number }) : null));
  const respostas: Record<string, Resposta[]> = {}, atos: Record<string, EntradaAto[]> = {};
  for (const [uid, entries] of Object.entries((raw.gov ?? {}) as Record<string, Record<string, { t?: string; json?: string }>>)) for (const e of Object.values(entries ?? {})) { const j = parse<Record<string, unknown>>(e?.json), at = (e as { at?: number })?.at; if (!j || typeof at !== 'number') continue; if (e.t === 'r') (respostas[uid] ??= []).push({ ...(j as unknown as Resposta), at, uid }); else if (e.t === 'a') (atos[uid] ??= []).push({ ...(j as unknown as EntradaAto), at }); else if (e.t === 'm') { /* resposta oficial a movimento: lida em movs */ } }
  const apoios = (raw.apoios ?? {}) as Record<string, Record<string, unknown>>, rm = new Map<string, number>();
  for (const entries of Object.values((raw.gov ?? {}) as Record<string, Record<string, { t?: string; json?: string }>>)) for (const e of Object.values(entries ?? {})) if (e?.t === 'm') { const j = parse<{ mid: string }>(e.json), at = (e as { at?: number }).at; if (j && typeof at === 'number') rm.set(j.mid, Math.min(rm.get(j.mid) ?? Infinity, at)); }
  const movs = arr<Mov>(raw.movs, (x, k) => { const j = parse<Mov>(x.json); return j && typeof x.at === 'number' ? { ...j, id: k, at: x.at as number, apoios: Object.keys(apoios[k] ?? {}).length + 1, ...(rm.has(k) ? { respondida: rm.get(k) } : {}) } : null; });
  const c = (raw.cfg ?? {}) as Partial<GovCfg>;
  return { mandatos, respostas, atos, movs, cfg: { turnoMs: typeof c.turnoMs === 'number' ? Math.max(600_000, c.turnoMs) : GOV_DEFAULT.turnoMs, prazoTurnos: typeof c.prazoTurnos === 'number' ? Math.max(1, c.prazoTurnos) : GOV_DEFAULT.prazoTurnos, ativo: c.ativo !== false } };
}
export interface GovernoVivo { m: Mandato; e: Estado }
/** todos os governos no instante `now` */
export function governosEm(p: GovParsed, now: number, ind?: Ind, jogadores = 20): GovernoVivo[] {
  if (!p.cfg.ativo) return [];
  return p.mandatos.filter((m) => m.since <= now).map((m) => ({ m, e: estadoGoverno(m, p.respostas[m.uid] ?? [], p.atos[m.uid] ?? [], p.movs, now, p.cfg, ind, jogadores) }));
}
/** os CHOQUES que a gestão de cada governo causa na economia, mês a mês (para somar aos choques do admin ao calcular o mundo) */
export function choquesDoGoverno(p: GovParsed, eco: { startAt: number; monthMs: number }, now: number): Shock[] {
  if (!p.cfg.ativo) return []; const out: Shock[] = [], mesDe = (t: number) => Math.max(0, Math.floor((t - eco.startAt) / eco.monthMs)), mesAgora = mesDe(now);
  for (const m of p.mandatos) { const ini = mesDe(m.since) + 1, snaps: Record<Area, number>[] = [];
    for (let mes = ini; mes <= mesAgora; mes++) { const t = Math.min(now, eco.startAt + mes * eco.monthMs); snaps.push(estadoGoverno(m, p.respostas[m.uid] ?? [], p.atos[m.uid] ?? [], p.movs, t, p.cfg).areas); }
    out.push(...govShocks(m, snaps, ini)); }
  return out;
}
/** a opinião que o governo gera: o partido de quem governa sobe/desce com a aprovação (reeleição/sucessão), e o humor do país acompanha o governo federal */
export function governoOpinion(vivos: GovernoVivo[], races: Races, partyOf: (candidateId: string) => string | undefined): Opinion | undefined {
  if (!vivos.length) return undefined; const mom: Record<string, number> = {}, pres = vivos.find((v) => v.m.cargo === 'presidente'), byState: Opinion['byState'] = {}, mood: NonNullable<Opinion['mood']> = {};
  for (const v of vivos) { const party = partyOf(v.m.candidateId); if (!party) continue; const f = v.e.humor * (v.m.cargo === 'presidente' ? 0.22 : 0.12), cands = v.m.cargo === 'presidente' ? races.presidente : v.m.uf ? (v.m.cargo === 'governador' ? races.governador[v.m.uf] : races.senador[v.m.uf]) ?? [] : [];
    for (const c of cands) { const same = c.party === party, x = same ? f : -f * 0.25; if (v.m.cargo === 'presidente') mom[c.id] = (mom[c.id] ?? 0) + x; else if (v.m.uf) { const b = (byState[v.m.uf] ??= {}); b[c.id] = (b[c.id] ?? 0) + x; } }
    if (v.m.cargo !== 'presidente' && v.m.uf) mood[v.m.uf] = Math.max(-1, Math.min(1, (mood[v.m.uf] ?? 0) + v.e.humor * 0.25)); }
  return { momentum: mom, byState, mood, ...(pres ? { national: Math.max(-1, Math.min(1, pres.e.humor * 0.6)) } : {}) };
}
export const areasLabel = (a: Area) => a; void AREA_IDS; void movimento;
