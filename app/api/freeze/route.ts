import { NextResponse } from 'next/server';
import { finalOpinion, planDoc } from '@/lib/freeze';
import type { Opinion, Races } from '@/lib/types';
import { tickCfg } from '@/lib/tick';
import { DB, ELECTION } from '@/lib/server/auth';

export const runtime = 'nodejs';
/**
 * Congela o plano da apuração NO SERVIDOR (qualquer visitante pode acionar; só funciona depois do horário e uma vez). Precisa de FIREBASE_DB_SECRET
 * (Firebase → Configurações do projeto → Contas de serviço → Segredos do banco). Sem ela, o navegador do admin faz o mesmo (useAutoFreeze).
 */
export async function POST() {
  const secret = process.env.FIREBASE_DB_SECRET; if (!secret) return NextResponse.json({ skipped: true });
  const q = `auth=${encodeURIComponent(secret)}`, E = `${DB}/elections/${ELECTION}`, get = async <T,>(p: string) => (await (await fetch(`${p}.json?${q}`, { cache: 'no-store' })).json()) as T | null;
  const meta = await get<{ countStart?: number; voteStart?: number; racesJson?: string }>(`${E}/meta`);
  if (!meta?.countStart || Date.now() < meta.countStart) return NextResponse.json({ ok: false, reason: 'cedo' });
  const head = await fetch(`${E}/plan.json?${q}`, { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' }), etag = head.headers.get('etag');
  if ((await head.json()) !== null) return NextResponse.json({ ok: true, already: true });
  const races = JSON.parse(meta.racesJson ?? '{}') as Races, ballots = Object.values((await get<Record<string, string>>(`${E}/ballots`)) ?? {}), users = Object.keys((await get<Record<string, unknown>>(`${DB}/users`)) ?? {}).length;
  const op = await get<{ json?: string }>(`${E}/opinion`); let facts: Opinion | undefined; try { facts = op?.json ? (JSON.parse(op.json) as Opinion) : undefined; } catch { /* sem fatos */ }
  const R: Races = { presidente: races.presidente ?? [], governador: races.governador ?? {}, senador: races.senador ?? {}, deputado: races.deputado ?? {}, senSeats: races.senSeats ?? 2 };
  const [campanha, polls, approvals] = await Promise.all([get<unknown>(`${E}/campanha`), get<unknown>(`${E}/polls`), get<unknown>(`${E}/approvals`)]);
  const [ecoCfg, ecoShocks, ecoNews] = await Promise.all([get<unknown>(`${E}/eco/config`), get<unknown>(`${E}/eco/shocks`), get<unknown>(`${E}/eco/news`)]);
  const [gab, mandatos, governo] = await Promise.all([get<unknown>(`${E}/gabinete`), get<unknown>(`${E}/mandatos`), get<unknown>(`${E}/governo`)]);
  const doc = planDoc({ races: R, ballots, opinion: finalOpinion({ facts, campanha, polls, approvals, races: R, at: meta.voteStart ?? Date.now(), eco: { config: ecoCfg, shocks: ecoShocks, news: ecoNews }, gov: { gabinete: gab, mandatos, governo }, tick: tickCfg(await get<unknown>(`${E}/tick`)) }), playersTotal: users, salt: Date.now() });
  const r = await fetch(`${E}/plan.json?${q}`, { method: 'PUT', headers: { 'if-match': etag ?? 'null_etag', 'content-type': 'application/json' }, body: JSON.stringify(doc) });
  return NextResponse.json({ ok: r.ok });
}
