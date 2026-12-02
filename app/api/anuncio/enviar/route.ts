import { NextResponse } from 'next/server';
import { DISCORD_RE } from '@/lib/gabinete';
import { anuncioPayload, anuncioProblem, type Anuncio } from '@/lib/anuncio';
import { dbGet, siteUrl, uidOf } from '@/lib/server/auth';
import { imagemDoAnuncio, type Imagem } from '@/lib/server/imagem';

export const runtime = 'nodejs';
export const maxDuration = 30;
/**
 * Envia um ANÚNCIO GERAL para um webhook do Discord. Só administrador.
 * A imagem do banner NÃO vai como link: o servidor baixa/desenha/valida e ANEXA o arquivo à mensagem (`attachment://…`), então o Discord a hospeda
 * e ela aparece sempre — mesmo com o site em localhost, sem NEXT_PUBLIC_SITE_URL ou com a imagem num link de página/Drive/Imgur.
 */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', uid = await uidOf(token);
  if (!uid || (await dbGet<boolean>(`admins/${uid}`, token)) !== true) return NextResponse.json({ error: 'Só o administrador envia anúncios gerais.' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { anuncio?: Anuncio; url?: string } | null;
  if (!b?.anuncio || !b.url || !DISCORD_RE.test(b.url.trim())) return NextResponse.json({ error: 'Pedido inválido (confira o webhook do Discord).' }, { status: 400 });
  const bad = anuncioProblem(b.anuncio); if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const site = siteUrl(), org = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Justiça Eleitoral';
  const A = b.anuncio, S = { url: site, orgName: org, brasao: site ? `${site}/logo.png` : undefined };
  let img: Imagem | null = null;
  try { img = await imagemDoAnuncio(A.banner); } catch (e) { return NextResponse.json({ error: `Imagem do banner: ${(e as Error).message}` }, { status: 422 }); }
  const post = (reais: boolean) => {
    const payload = anuncioPayload(A, S, { reais, anexo: img?.name }), url = `${b.url!.trim()}?wait=false${reais ? '&with_components=true' : ''}`;
    if (!img) return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(12_000) });
    const f = new FormData(); f.append('payload_json', JSON.stringify({ ...payload, attachments: [{ id: 0, filename: img.name }] }));
    f.append('files[0]', new Blob([new Uint8Array(img.buf)], { type: img.mime }), img.name);
    return fetch(url, { method: 'POST', body: f, signal: AbortSignal.timeout(20_000) });
  };
  try {
    let r = await post(A.botoesModo === 'reais');
    if (!r.ok && A.botoesModo === 'reais' && r.status === 400) r = await post(false); // webhook comum não aceita botões: reenvia com links no texto
    if (r.ok) return NextResponse.json({ ok: true, comImagem: !!img });
    const det = ((await r.text().catch(() => '')) || '').slice(0, 160);
    return NextResponse.json({ error: `O Discord respondeu ${r.status}${r.status === 404 ? ' (webhook apagado?)' : r.status === 413 ? ' (arquivo grande demais)' : ''}. ${det}`.trim() }, { status: 502 });
  } catch { return NextResponse.json({ error: 'Não consegui falar com o Discord.' }, { status: 502 }); }
}
