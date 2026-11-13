import { ImageResponse } from 'next/og';

export const runtime = 'edge';
const clean = (v: string | null, n: number) => (v ?? '').replace(/[<>]/g, '').slice(0, n);
const hex = (v: string | null, d: string) => (/^#[0-9a-fA-F]{6}$/.test(v ?? '') ? (v as string) : d);
/**
 * BANNER do anúncio (1280×720, para o embed do Discord): etiqueta branca no canto, horário/pílula escura, manchete enorme, subtítulo e a faixa branca de baixo com o
 * rótulo vermelho (“VOTA HOJE”) e os itens. Público de propósito (o Discord busca a imagem): só recebe textos curtos e uma imagem de fundo https opcional.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, tag = clean(q.get('t'), 40), pill = clean(q.get('p'), 40), h = clean(q.get('h'), 40), s = clean(q.get('s'), 110), label = clean(q.get('l'), 24) || 'HOJE';
  const items = clean(q.get('i'), 400).split('|').filter(Boolean).slice(0, 10), credit = clean(q.get('k'), 60), tema = hex(q.get('c'), '#0b1d3a'), bg = /^https:\/\//.test(q.get('bg') ?? '') ? (q.get('bg') as string).slice(0, 400) : '';
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: `linear-gradient(135deg, ${tema} 0%, #05070d 100%)`, color: '#fff', fontFamily: 'sans-serif' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {bg && <img src={bg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', background: 'linear-gradient(90deg, rgba(0,0,0,.82) 0%, rgba(0,0,0,.45) 55%, rgba(0,0,0,.1) 100%)' }} />
        {tag && <div style={{ position: 'absolute', left: 44, top: 40, display: 'flex', background: '#fff', color: '#0a0a0a', padding: '10px 22px', fontSize: 24, fontWeight: 800, letterSpacing: 1 }}>{tag}</div>}
        {pill && <div style={{ position: 'absolute', right: 44, top: 40, display: 'flex', background: 'rgba(15,15,20,.78)', color: '#fff', padding: '10px 22px', fontSize: 24, fontWeight: 700 }}>{pill}</div>}
        <div style={{ position: 'absolute', left: 44, bottom: 130, display: 'flex', flexDirection: 'column', maxWidth: 1100 }}>
          <div style={{ display: 'flex', fontSize: h.length > 18 ? 96 : 130, fontWeight: 800, lineHeight: 1, letterSpacing: -3 }}>{h}</div>
          {s && <div style={{ display: 'flex', fontSize: 34, marginTop: 18, color: 'rgba(255,255,255,.92)' }}>{s}</div>}
        </div>
        {credit && <div style={{ position: 'absolute', right: 30, bottom: 100, display: 'flex', fontSize: 15, color: 'rgba(255,255,255,.7)' }}>{credit}</div>}
        <div style={{ position: 'absolute', left: 44, right: 44, bottom: 32, height: 58, display: 'flex', alignItems: 'center', background: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', height: '100%', background: '#dc2626', color: '#fff', padding: '0 26px', fontSize: 24, fontWeight: 800, letterSpacing: 1 }}>{label}</div>
          <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-around', padding: '0 14px', color: '#171717', fontSize: 22, fontWeight: 700, textTransform: 'uppercase' }}>{items.map((x, i) => <div key={i} style={{ display: 'flex' }}>{x}{i < items.length - 1 ? '' : ''}</div>)}</div>
        </div>
      </div>
    ),
    { width: 1280, height: 720 },
  );
}
