import { NextResponse } from 'next/server';
import { DISCORD_RE, discordPayload, KIND, validateAto, waBody, whatsappText, type Ato, type Canal } from '@/lib/gabinete';
import { canPublish, safeUrl, siteUrl } from '@/lib/server/auth';

export const runtime = 'nodejs';
const ORG = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Governo Federal';
/** Envia UM ato a UM canal (webhook do Discord ou do WhatsApp). Só o governante eleito e o admin. */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const who = await canPublish(token); if (!who) return NextResponse.json({ error: 'Só o governante eleito e o administrador enviam pelo Gabinete.' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { ato?: Ato; canal?: Canal; teste?: boolean; /** foto do documento assinado (PNG em data URL) — vai anexada à mensagem do Discord */ imagem?: string } | null;
  if (!b?.canal) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 });
  const c = b.canal, site = { url: siteUrl(), orgName: ORG, brasao: siteUrl() ? `${siteUrl()}/logo.png` : undefined };
  let ato = b.ato;
  if (b.teste) ato = { id: 'teste', kind: 'anuncio', at: Date.now(), year: new Date().getFullYear(), title: 'Teste de conexão', ementa: 'O Gabinete está falando com este canal.', body: 'Se você está lendo isto, o webhook funciona. Pode apagar a mensagem.', articles: [], by: { uid: who.uid, name: 'Gabinete', cargo: 'Teste' } };
  if (!ato || (!b.teste && validateAto(ato))) return NextResponse.json({ error: (ato && validateAto(ato)) || 'Ato inválido.' }, { status: 400 });
  if (!KIND[ato.kind]) return NextResponse.json({ error: 'Tipo de ato inválido.' }, { status: 400 });
  if (site.url && ato.pessoa?.uid) ato = { ...ato, pessoa: { ...ato.pessoa, photo: `${site.url}/api/foto/${encodeURIComponent(ato.pessoa.uid)}` } }; else if (ato.pessoa) ato = { ...ato, pessoa: { ...ato.pessoa, photo: undefined } };
  try {
    if (c.kind === 'discord') {
      if (!DISCORD_RE.test(c.url.trim())) return NextResponse.json({ error: 'Webhook do Discord inválido.' }, { status: 400 });
      const payload = discordPayload(ato, site, { mention: c.mention }), m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(b.imagem ?? '');
      if (b.imagem && (!m || m[1].length > 7_000_000)) return NextResponse.json({ error: 'A imagem do documento é inválida ou grande demais.' }, { status: 400 });
      let r: Response;
      if (m) { // o documento assinado vai como imagem anexada, aparecendo dentro do embed
        payload.embeds[0].image = { url: 'attachment://documento.png' };
        const fd = new FormData(); fd.append('payload_json', JSON.stringify(payload)); fd.append('files[0]', new Blob([Buffer.from(m[1], 'base64')], { type: 'image/png' }), 'documento.png');
        r = await fetch(`${c.url.trim()}?wait=false`, { method: 'POST', body: fd, signal: AbortSignal.timeout(15000) });
      } else r = await fetch(`${c.url.trim()}?wait=false`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(9000) });
      return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: `O Discord respondeu ${r.status}. Confira o link do webhook.` }, { status: 502 });
    }
    const u = safeUrl(c.url.trim()); if (!u) return NextResponse.json({ error: 'Webhook do WhatsApp inválido (use um link https público).' }, { status: 400 });
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (c.token) { headers.authorization = /^(Bearer|Basic) /i.test(c.token) ? c.token : `Bearer ${c.token}`; headers.apikey = c.token.replace(/^Bearer /i, ''); }
    const r = await fetch(u, { method: 'POST', headers, body: JSON.stringify(waBody(c, whatsappText(ato, site))), signal: AbortSignal.timeout(12000), redirect: 'error' });
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: `O webhook do WhatsApp respondeu ${r.status}.` }, { status: 502 });
  } catch { return NextResponse.json({ error: 'Não consegui falar com o canal.' }, { status: 502 }); }
}
