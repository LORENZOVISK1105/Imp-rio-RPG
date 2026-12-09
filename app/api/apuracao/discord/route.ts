import { NextResponse } from 'next/server';
import { DISCORD_RE } from '@/lib/gabinete';
import { dbGet, uidOf } from '@/lib/server/auth';

export const runtime = 'nodejs';
export const maxDuration = 30;
/** Envia a imagem da apuração (PNG) para um webhook do Discord. Só administrador. */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', uid = await uidOf(token);
  if (!uid || (await dbGet<boolean>(`admins/${uid}`, token)) !== true) return NextResponse.json({ error: 'Só o administrador envia a imagem.' }, { status: 403 });
  const f = await req.formData().catch(() => null), url = String(f?.get('url') ?? '').trim(), file = f?.get('file'), texto = String(f?.get('texto') ?? '').slice(0, 300);
  if (!f || !DISCORD_RE.test(url) || !(file instanceof Blob)) return NextResponse.json({ error: 'Pedido inválido (confira o webhook do Discord).' }, { status: 400 });
  if (file.size > 8_000_000) return NextResponse.json({ error: 'Imagem grande demais para o Discord.' }, { status: 413 });
  const out = new FormData(); out.append('payload_json', JSON.stringify({ content: texto, attachments: [{ id: 0, filename: 'apuracao.png' }] })); out.append('files[0]', file, 'apuracao.png');
  try {
    const r = await fetch(`${url}?wait=false`, { method: 'POST', body: out, signal: AbortSignal.timeout(20_000) });
    if (r.ok) return NextResponse.json({ ok: true });
    return NextResponse.json({ error: `O Discord respondeu ${r.status}${r.status === 404 ? ' (webhook apagado?)' : ''}.` }, { status: 502 });
  } catch { return NextResponse.json({ error: 'Não consegui falar com o Discord.' }, { status: 502 }); }
}
