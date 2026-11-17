import { NextResponse } from 'next/server';
import { rodarTick } from '@/lib/motor';
import { DB, ELECTION } from '@/lib/server/auth';
import { restDb } from '@/lib/server/motorDb';
import { tickCfg, ultimoTick, proximoTick } from '@/lib/tick';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const secret = () => process.env.FIREBASE_DB_SECRET?.trim() ?? '';
/**
 * O MOTOR DO TICK DIÁRIO (8h de Brasília).
 *  • Vercel Cron (vercel.json) chama esta rota todo dia, às 11:00 UTC = 8h de Brasília (a Vercel chama com GET: por isso o GET também roda o tick quando ele está devido).
 *  • Qualquer visitante pode acionar quando o tick está ATRASADO (nada para fazer = resposta rápida e inofensiva): assim o dia vira mesmo que o cron atrase (no plano Hobby ele pode demorar até 1 h).
 *  • GET devolve o estado (para o Painel Admin): se o segredo está configurado, o último tick e o próximo.
 * Só processa o que foi feito ANTES do último tick e nunca processa duas vezes o mesmo tick.
 */
export async function GET(req: Request) {
  const u = new URL(req.url), auth = req.headers.get('authorization') ?? '', cron = process.env.CRON_SECRET?.trim();
  // o Vercel Cron chama com GET (e com `Authorization: Bearer CRON_SECRET` quando a variável existe): isso roda o tick; sem isso, GET só mostra o estado
  if (u.searchParams.get('rodar') === '1' || req.headers.get('user-agent')?.startsWith('vercel-cron') || (!!cron && auth === `Bearer ${cron}`)) return POST();
  const tem = !!secret(); let cfg = tickCfg(null);
  if (tem) { try { cfg = tickCfg((await restDb(secret()).get(`elections/${ELECTION}/tick`)).v); } catch { return NextResponse.json({ segredo: true, erro: 'Não consegui ler o banco com o segredo (confira FIREBASE_DB_SECRET e o endereço do banco).' }); } }
  const now = Date.now();
  return NextResponse.json({ segredo: tem, cron: !!process.env.CRON_SECRET, ligado: cfg.on, hora: cfg.hora, ultimo: cfg.ultimo ?? null, devido: ultimoTick(now, cfg.hora), proximo: proximoTick(now, cfg.hora), banco: DB ? 'ok' : 'sem-url' });
}
export async function POST() {
  if (!secret()) return NextResponse.json({ ok: false, erro: 'FIREBASE_DB_SECRET não está configurada na Vercel.' }, { status: 503 });
  const r = await rodarTick(restDb(secret()), ELECTION, Date.now());
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
