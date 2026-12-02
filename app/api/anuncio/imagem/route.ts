import { NextResponse } from 'next/server';
import { anuncioProblem, type Anuncio } from '@/lib/anuncio';
import { dbGet, uidOf } from '@/lib/server/auth';
import { imagemDoAnuncio } from '@/lib/server/imagem';

export const runtime = 'nodejs';
export const maxDuration = 30;
/** “Verificar imagem”: o servidor faz o MESMO caminho do envio e devolve exatamente o arquivo que o Discord vai receber (ou o motivo de não dar). Só administrador. */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', uid = await uidOf(token);
  if (!uid || (await dbGet<boolean>(`admins/${uid}`, token)) !== true) return NextResponse.json({ error: 'Só o administrador.' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { banner?: Anuncio['banner'] } | null; if (!b?.banner) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  const bad = anuncioProblem({ titulo: 'x', corpo: '', blocos: [], botoes: [], cor: '#000000', mention: '', banner: b.banner } as unknown as Anuncio); if (bad && /imagem|banner|Escolha/.test(bad)) return NextResponse.json({ error: bad }, { status: 400 });
  try {
    const img = await imagemDoAnuncio(b.banner); if (!img) return NextResponse.json({ ok: true, sem: true });
    return NextResponse.json({ ok: true, mime: img.mime, bytes: img.buf.length, preview: img.buf.length <= 2_500_000 ? `data:${img.mime};base64,${img.buf.toString('base64')}` : null });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 422 }); }
}
