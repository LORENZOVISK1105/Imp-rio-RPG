import { ImageResponse } from 'next/og';

export const runtime = 'edge';
const clean = (v: string | null, n = 60) => (v ?? '').replace(/[<>]/g, '').slice(0, n);
/**
 * Banner do embed do Discord (1280×540), no estilo do anúncio de referência: fundo escuro com brilho, selo da eleição, título grande com a segunda linha em verde,
 * três "linhas de agenda" e a urna eletrônica desenhada à direita. Público de propósito (o Discord busca a imagem): só recebe textos curtos.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, k = clean(q.get('k')), t1 = clean(q.get('t1'), 40), t2 = clean(q.get('t2'), 40), f = clean(q.get('f'), 50);
  const rows = ['r1', 'r2', 'r3'].map((r) => clean(q.get(r), 40).split('|')).filter((x) => x[0]);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: 'linear-gradient(120deg,#06140f 0%,#0b1a16 45%,#10161d 100%)', color: '#fff', fontFamily: 'sans-serif', padding: '36px 56px', position: 'relative' }}>
        <div style={{ position: 'absolute', right: -120, top: -160, width: 640, height: 640, borderRadius: 640, background: 'radial-gradient(circle, rgba(52,211,153,.28), rgba(52,211,153,0) 65%)', display: 'flex' }} />
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'flex-start', padding: '8px 18px', borderRadius: 999, border: '1px solid rgba(52,211,153,.5)', color: '#34d399', fontSize: 18, letterSpacing: 3, background: 'rgba(52,211,153,.08)' }}><div style={{ display: 'flex', width: 10, height: 10, borderRadius: 10, background: '#34d399', marginRight: 12 }} />{k || 'ELEIÇÃO'}</div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 8 }}>
            <div style={{ fontSize: 60, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5, display: 'flex' }}>{t1}</div>
            <div style={{ fontSize: 60, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5, color: '#34d399', display: 'flex' }}>{t2}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {rows.map(([a, b], i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: 640, padding: '8px 18px', borderRadius: 14, background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.1)' }}>
                <div style={{ fontSize: 22, fontWeight: 700, display: 'flex' }}>{a}</div>
                <div style={{ fontSize: 17, color: '#34d399', letterSpacing: 1, padding: '3px 12px', borderRadius: 8, background: 'rgba(52,211,153,.12)', display: 'flex' }}>{b ?? ''}</div>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', width: 380, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          <div style={{ display: 'flex', width: 330, height: 250, borderRadius: 22, background: 'linear-gradient(160deg,#e8e2d2,#b9b19c)', padding: 18, gap: 16, boxShadow: '0 30px 60px rgba(0,0,0,.5)' }}>
            <div style={{ display: 'flex', flexDirection: 'column', width: 170, height: 214, borderRadius: 10, background: '#10161d', padding: 12, color: '#9fb0a8', fontSize: 15 }}><div style={{ display: 'flex' }}>SEU VOTO PARA</div><div style={{ display: 'flex', fontSize: 26, color: '#fff', marginTop: 6 }}>Presidente</div><div style={{ display: 'flex', gap: 8, marginTop: 18 }}><div style={{ display: 'flex', width: 44, height: 56, border: '2px solid #5b6b64', borderRadius: 6 }} /><div style={{ display: 'flex', width: 44, height: 56, border: '2px solid #5b6b64', borderRadius: 6 }} /></div></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', width: 108, gap: 7, alignContent: 'flex-start' }}>{Array.from({ length: 12 }).map((_, i) => <div key={i} style={{ display: 'flex', width: 30, height: 24, borderRadius: 5, background: i === 11 ? '#34d399' : i === 10 ? '#f59e0b' : '#2a2f36' }} />)}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 22, color: '#9fb0a8', letterSpacing: 2 }}>{f}</div>
        </div>
      </div>
    ),
    { width: 1280, height: 540 },
  );
}
