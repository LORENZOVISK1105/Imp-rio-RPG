import { NextResponse } from 'next/server';
import { DISCORD_RE } from '@/lib/gabinete';
import { embedDe, type Evento } from '@/lib/jogo/eventos';
import { dbGet, ELECTION, siteUrl, uidOf } from '@/lib/server/auth';

export const runtime = 'nodejs';
/** O motor anuncia um evento do jogo no Discord. Só admin; o webhook fica guardado no banco (admin-only) e nunca vai para o navegador. */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', uid = await uidOf(token);
  if (!uid || (await dbGet<boolean>(`admins/${uid}`, token)) !== true) return NextResponse.json({ error: 'Só o administrador.' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { evento?: Evento; teste?: boolean } | null, cfg = await dbGet<{ url?: string; ativo?: boolean }>(`elections/${ELECTION}/motorDiscord`, token);
  if (!cfg?.url || !DISCORD_RE.test(cfg.url.trim())) return NextResponse.json({ error: 'Configure o webhook do Discord do motor (Admin → Discord do motor).' }, { status: 400 });
  if (!b?.teste && cfg.ativo === false) return NextResponse.json({ skipped: true });
  const e: Evento = b?.teste ? { key: 'teste', at: Date.now(), emoji: '🧠', cor: 0x22c55e, titulo: 'O motor está conectado', texto: 'Quando algo importante acontecer no jogo (crise, omissão, movimento, resultado de debate), o motor avisa aqui sozinho.' } : (b?.evento as Evento);
  if (!e?.titulo || !e.texto) return NextResponse.json({ error: 'Evento inválido.' }, { status: 400 });
  try { const r = await fetch(`${cfg.url.trim()}?wait=false`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(embedDe(e, process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Motor da eleição', siteUrl() || undefined)), signal: AbortSignal.timeout(12_000) }); return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: `O Discord respondeu ${r.status}.` }, { status: 502 }); }
  catch { return NextResponse.json({ error: 'Não consegui falar com o Discord.' }, { status: 502 }); }
}
