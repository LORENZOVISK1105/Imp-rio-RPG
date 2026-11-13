import { NextResponse } from 'next/server';
import { DISCORD_RE } from '@/lib/gabinete';
import { anuncioPayload, anuncioProblem, type Anuncio } from '@/lib/anuncio';
import { dbGet, siteUrl, uidOf } from '@/lib/server/auth';

export const runtime = 'nodejs';
/** Envia um ANÚNCIO GERAL para um webhook do Discord. Só administrador. */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '', uid = await uidOf(token);
  if (!uid || (await dbGet<boolean>(`admins/${uid}`, token)) !== true) return NextResponse.json({ error: 'Só o administrador envia anúncios gerais.' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { anuncio?: Anuncio; url?: string } | null;
  if (!b?.anuncio || !b.url || !DISCORD_RE.test(b.url.trim())) return NextResponse.json({ error: 'Pedido inválido (confira o webhook do Discord).' }, { status: 400 });
  const bad = anuncioProblem(b.anuncio); if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const site = siteUrl(), org = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Justiça Eleitoral';
  if (b.anuncio.banner.modo === 'gerado' && !site) return NextResponse.json({ error: 'O banner gerado precisa do endereço público do site (NEXT_PUBLIC_SITE_URL). Use “link de imagem” ou defina a variável.' }, { status: 400 });
  const A = b.anuncio, S = { url: site, orgName: org, brasao: site ? `${site}/logo.png` : undefined }, post = (reais: boolean) => fetch(`${b.url!.trim()}?wait=false${reais ? '&with_components=true' : ''}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(anuncioPayload(A, S, { reais })), signal: AbortSignal.timeout(9000) });
  try {
    let r = await post(A.botoesModo === 'reais');
    if (!r.ok && A.botoesModo === 'reais' && r.status === 400) r = await post(false); // webhook comum não aceita botões: reenvia com links no texto
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: `O Discord respondeu ${r.status}. Confira o link do webhook.` }, { status: 502 });
  } catch { return NextResponse.json({ error: 'Não consegui falar com o Discord.' }, { status: 502 }); }
}
