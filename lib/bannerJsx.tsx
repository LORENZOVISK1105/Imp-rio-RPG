import type { BannerCfg } from './anuncio';

const clean = (v: string, n: number) => (v ?? '').replace(/[<>]/g, '').slice(0, n);

/**
 * O banner (1280×720) do anúncio, como elemento do Satori/`next/og`. É o MESMO desenho para a rota pública (`/api/anuncio-banner`)
 * e para o envio ao Discord, que agora anexa o PNG pronto na própria mensagem (não depende do Discord conseguir buscar um link).
 * `bg` precisa ser uma imagem já baixada (data URL): o Satori não carrega imagens remotas com falha sem derrubar o desenho todo.
 */
export function BannerJsx({ b, bg }: { b: Pick<BannerCfg, 'tag' | 'pill' | 'manchete' | 'subtitulo' | 'faixa' | 'faixaItens' | 'credito' | 'tema'>; bg?: string }) {
  const tag = clean(b.tag, 40), pill = clean(b.pill, 40), h = clean(b.manchete, 40), s = clean(b.subtitulo, 110), label = clean(b.faixa, 24) || 'HOJE';
  const items = b.faixaItens.map((x) => clean(x, 28)).filter(Boolean).slice(0, 10), credit = clean(b.credito, 60), tema = /^#[0-9a-fA-F]{6}$/.test(b.tema) ? b.tema : '#0b1d3a';
  return (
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
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-around', padding: '0 14px', color: '#171717', fontSize: 22, fontWeight: 700, textTransform: 'uppercase' }}>{items.map((x, i) => <div key={i} style={{ display: 'flex' }}>{x}</div>)}</div>
      </div>
    </div>
  );
}
