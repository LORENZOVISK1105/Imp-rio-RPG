import { lookup } from 'node:dns/promises';
import { ImageResponse } from 'next/og';
import { BannerJsx } from '../bannerJsx';
import type { BannerCfg } from '../anuncio';
import { safeUrl } from './auth';

/**
 * IMAGENS DO ANÚNCIO — resolvidas NO SERVIDOR e anexadas à mensagem do Discord.
 * Por que: o embed por link só funciona se o Discord conseguir buscar a URL (link de página em vez de imagem, Drive/Imgur com página no meio,
 * site sem endereço público, hotlink bloqueado…). A prévia do navegador carrega por outro caminho, então “aparecia no site e sumia no Discord”.
 * Aqui o servidor baixa (ou desenha, ou recebe o upload), CONFERE que é mesmo uma imagem e manda o arquivo junto: o Discord hospeda.
 */
export interface Imagem { buf: Buffer; mime: string; name: string }
export const MAX_IMG = 8 * 1024 * 1024; // o Discord aceita até 8 MB por arquivo em webhook (sem boost)

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
/** descobre o tipo pelos primeiros bytes (não confia no Content-Type do outro site) */
export function sniff(b: Buffer): string | null {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 6 && b.subarray(0, 3).toString('latin1') === 'GIF') return 'image/gif';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}
/** IPs que o servidor nunca pode visitar a mando de alguém (SSRF) */
export function privateIp(ip: string): boolean {
  if (ip.includes(':')) { const x = ip.toLowerCase(); return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('::ffff:'); }
  const p = ip.split('.').map(Number); if (p.length !== 4 || p.some((n) => !(n >= 0 && n <= 255))) return true;
  const [a, b] = p; return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
/** links de PÁGINA que o usuário costuma colar → o link direto da imagem */
export function diretoDe(raw: string): string {
  const u = raw.trim();
  const imgur = u.match(/^https:\/\/(?:www\.)?imgur\.com\/(?:gallery\/|a\/)?([A-Za-z0-9]{5,8})\/?$/); if (imgur) return `https://i.imgur.com/${imgur[1]}.png`;
  const drive = u.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)/) ?? u.match(/^https:\/\/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([\w-]+)/); if (drive) return `https://drive.google.com/uc?export=download&id=${drive[1]}`;
  if (/^https:\/\/(?:www\.)?dropbox\.com\//.test(u)) return u.replace(/[?&]dl=0/, '').replace(/^(https:\/\/)(?:www\.)?dropbox\.com/, '$1dl.dropboxusercontent.com');
  return u;
}
export async function baixarImagem(raw: string, hops = 4): Promise<Imagem> {
  let url = diretoDe(raw);
  for (let i = 0; i <= hops; i++) {
    const s = safeUrl(url); if (!s) throw new Error('Link de imagem inválido: use um endereço https público.');
    const ips = await lookup(s.hostname, { all: true }).catch(() => []); if (!ips.length || ips.some((x) => privateIp(x.address))) throw new Error('Esse endereço não é público; o Discord também não conseguiria abrir.');
    const r = await fetch(s, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; EleicaoBot/1.0)', accept: 'image/*,*/*;q=0.5' } }).catch(() => null);
    if (!r) throw new Error('Não consegui abrir o link da imagem (site fora do ar ou lento).');
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location')!, s).toString(); continue; }
    if (!r.ok) throw new Error(`O site da imagem respondeu ${r.status}. Ele pode bloquear downloads: baixe a imagem e use “Enviar arquivo”.`);
    const len = Number(r.headers.get('content-length') ?? 0); if (len > MAX_IMG) throw new Error('A imagem passa de 8 MB.');
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > MAX_IMG) throw new Error('A imagem passa de 8 MB.');
    const mime = sniff(buf); if (!mime) throw new Error('Esse link abre uma página, não uma imagem. Use o link direto (termina em .png/.jpg) ou “Enviar arquivo”.');
    return { buf, mime, name: `banner.${EXT[mime]}` };
  }
  throw new Error('O link da imagem redireciona demais.');
}
/** upload do admin: data URL (o navegador já reduz para ~1280px) */
export function deDataUrl(d: string): Imagem {
  const m = d.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/); if (!m) throw new Error('Arquivo de imagem inválido.');
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > 6 * 1024 * 1024) throw new Error('A imagem enviada é grande demais (máx. 6 MB).');
  const mime = sniff(buf); if (!mime) throw new Error('O arquivo não é uma imagem válida.');
  return { buf, mime, name: `banner.${EXT[mime]}` };
}
export async function desenharBanner(b: BannerCfg): Promise<Imagem> {
  let bg: string | undefined;
  if (b.fundo.trim()) { try { const f = await baixarImagem(b.fundo.trim()); if (f.mime !== 'image/webp') bg = `data:${f.mime};base64,${f.buf.toString('base64')}`; } catch { /* sem fundo: o banner sai igual, só sem a foto */ } }
  const png = Buffer.from(await new ImageResponse(<BannerJsx b={b} bg={bg} />, { width: 1280, height: 720 }).arrayBuffer());
  return { buf: png, mime: 'image/png', name: 'banner.png' };
}
/** a imagem que o anúncio vai levar (ou null se for “sem imagem”) */
export async function imagemDoAnuncio(b: BannerCfg): Promise<Imagem | null> {
  if (b.modo === 'nenhum') return null;
  if (b.modo === 'gerado') return desenharBanner(b);
  if (b.modo === 'upload') { if (!b.url) throw new Error('Envie o arquivo da imagem do banner (ou troque para “Sem imagem”).'); return deDataUrl(b.url); }
  return baixarImagem(b.url);
}
