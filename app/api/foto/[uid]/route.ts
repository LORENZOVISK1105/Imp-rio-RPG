import { DB } from '@/lib/server/auth';

export const runtime = 'nodejs';
/** Foto pública do perfil (o Discord busca a imagem do embed aqui). Só a foto é pública no banco; o resto do perfil continua só para quem está logado. */
export async function GET(_: Request, { params }: { params: { uid: string } }) {
  if (!/^[\w-]{6,64}$/.test(params.uid)) return new Response('Not found', { status: 404 });
  const r = await fetch(`${DB}/profiles/${params.uid}/photo.json`, { cache: 'no-store' }), v = r.ok ? ((await r.json()) as string | null) : null;
  const m = v?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(m[1], 'base64'), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=600' } });
}
