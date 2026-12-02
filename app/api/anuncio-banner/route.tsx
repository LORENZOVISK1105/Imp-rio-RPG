import { ImageResponse } from 'next/og';
import { BannerJsx } from '@/lib/bannerJsx';

export const runtime = 'edge';
const clean = (v: string | null, n: number) => (v ?? '').replace(/[<>]/g, '').slice(0, n);
/**
 * Banner do anúncio por LINK (1280×720). Mantido para quem ainda usa o endereço direto; o envio ao Discord agora ANEXA o PNG (ver lib/server/imagem.tsx).
 * Público de propósito: só recebe textos curtos e uma imagem de fundo https opcional (que, se falhar, é ignorada em vez de derrubar a imagem).
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const b = { tag: clean(q.get('t'), 40), pill: clean(q.get('p'), 40), manchete: clean(q.get('h'), 40), subtitulo: clean(q.get('s'), 110), faixa: clean(q.get('l'), 24), faixaItens: clean(q.get('i'), 400).split('|').filter(Boolean).slice(0, 10), credito: clean(q.get('k'), 60), tema: q.get('c') ?? '' };
  let bg: string | undefined; const raw = q.get('bg') ?? '';
  if (/^https:\/\//.test(raw)) { try { const r = await fetch(raw.slice(0, 400), { signal: AbortSignal.timeout(6000) }); const t = r.headers.get('content-type') ?? ''; if (r.ok && /^image\/(png|jpe?g|gif)/.test(t)) { const buf = new Uint8Array(await r.arrayBuffer()); if (buf.length < 4_000_000) { let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); bg = `data:${t.split(';')[0]};base64,${btoa(s)}`; } } } catch { /* sem fundo */ } }
  return new ImageResponse(<BannerJsx b={b} bg={bg} />, { width: 1280, height: 720 });
}
