import { forwardRef, type CSSProperties } from 'react';
import { fmtInt, fmtPct, iniciais, TILES, type CardData } from '@/lib/cartaoApuracao';

/** O CARTÃO DA APURAÇÃO (1280 × 720): arte de transmissão para postar no Discord. Estilos 100% inline para o PNG sair idêntico ao que aparece na tela. */
export const W = 1280, HGT = 720;
const FONT = "'Inter','Segoe UI',system-ui,-apple-system,Roboto,sans-serif", MONO = "'IBM Plex Mono',ui-monospace,Menlo,Consolas,monospace";
const num: CSSProperties = { fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' };

function Foto({ nome, cor, foto, size }: { nome: string; cor: string; foto?: string; size: number }) {
  const ext = !!foto && !foto.startsWith('data:');
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', padding: 4, background: `conic-gradient(from 210deg, ${cor}, ${cor}55, ${cor})`, boxShadow: `0 0 0 1px ${cor}66, 0 10px 30px ${cor}44`, flex: 'none' }}>
      <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', background: '#0b1226', display: 'grid', placeItems: 'center', color: '#cbd5e1', fontWeight: 800, fontSize: size * 0.32 }}>
        {iniciais(nome)}
        {foto && /* eslint-disable-next-line @next/next/no-img-element */ <img src={foto} alt="" data-external={ext ? '1' : '0'} crossOrigin={ext ? 'anonymous' : undefined} referrerPolicy="no-referrer" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
      </div>
    </div>
  );
}
function Stat({ rot, val, sub }: { rot: string; val: string; sub?: string }) {
  return (
    <div style={{ padding: '14px 16px', borderRadius: 16, background: 'linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.025))', border: '1px solid rgba(255,255,255,.09)' }}>
      <div style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '.16em', color: '#8ea0c4', textTransform: 'uppercase' }}>{rot}</div>
      <div style={{ ...num, fontSize: 25, fontWeight: 800, color: '#f4f7ff', marginTop: 4 }}>{val}{sub && <span style={{ fontSize: 14, fontWeight: 700, color: '#8ea0c4', marginLeft: 8 }}>{sub}</span>}</div>
    </div>
  );
}

export const CartaoApuracao = forwardRef<HTMLDivElement, { d: CardData; logo?: string }>(function CartaoApuracao({ d, logo }, ref) {
  const lider = d.linhas[0]?.cor ?? '#3b82f6', max = Math.max(1, ...d.linhas.map((l) => l.pct)), live = d.fase === 'apurando';
  const T = 30, gap = 6; // lado do bloco do mapa
  return (
    <div ref={ref} style={{ position: 'relative', width: W, height: HGT, overflow: 'hidden', fontFamily: FONT, color: '#f4f7ff', background: '#050b1c' }}>
      {/* fundo: luzes de estúdio na cor do líder + grade */}
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(900px 520px at 92% -10%, ${lider}55, transparent 62%), radial-gradient(760px 460px at -6% 108%, #1d4ed855, transparent 60%), radial-gradient(600px 340px at 50% 50%, #0b1b44, transparent 70%)` }} />
      <div style={{ position: 'absolute', inset: 0, opacity: 0.5, backgroundImage: 'linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px)', backgroundSize: '44px 44px' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 6, background: `linear-gradient(90deg, ${lider}, #38bdf8, #facc15)` }} />

      {/* cabeçalho */}
      <div style={{ position: 'absolute', left: 48, right: 48, top: 30, display: 'flex', alignItems: 'center', gap: 18 }}>
        {logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logo} alt="" width={54} height={54} style={{ borderRadius: 12, objectFit: 'contain' }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: MONO, fontSize: 13, letterSpacing: '.22em', color: '#8ea0c4' }}>{d.orgao.toUpperCase()} · ELEIÇÕES {d.ano}</div>
          <div style={{ fontSize: 40, fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1.05, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.titulo}</div>
          <div style={{ fontSize: 16, color: '#9fb0d3', marginTop: 2 }}>{d.subtitulo}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 18px', borderRadius: 999, background: live ? 'rgba(239,68,68,.16)' : 'rgba(255,255,255,.08)', border: `1px solid ${live ? 'rgba(239,68,68,.6)' : 'rgba(255,255,255,.18)'}`, fontFamily: MONO, fontSize: 14, fontWeight: 700, letterSpacing: '.14em' }}>
          <span style={{ width: 11, height: 11, borderRadius: '50%', background: live ? '#ef4444' : '#94a3b8', boxShadow: live ? '0 0 14px #ef4444' : 'none' }} />{d.selo}
        </div>
      </div>

      {/* urnas apuradas */}
      <div style={{ position: 'absolute', left: 48, top: 142, width: 700 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: MONO, fontSize: 13, letterSpacing: '.18em', color: '#8ea0c4' }}>URNAS APURADAS</span>
          <span style={{ ...num, fontSize: 44, fontWeight: 900, color: '#facc15' }}>{fmtPct(d.apuradoPct)}</span>
        </div>
        <div style={{ height: 14, borderRadius: 999, background: 'rgba(255,255,255,.09)', overflow: 'hidden', marginTop: 4 }}>
          <div style={{ width: `${Math.min(100, d.apuradoPct)}%`, height: '100%', borderRadius: 999, background: 'linear-gradient(90deg,#f59e0b,#facc15,#fde68a)', boxShadow: '0 0 18px #facc1588' }} />
        </div>
        <div style={{ fontSize: 13, color: '#8ea0c4', marginTop: 6 }}>{fmtInt(d.urnas.apuradas)} de {fmtInt(d.urnas.total)} seções · atualizado às {d.hora}</div>
      </div>

      {/* candidatos */}
      <div style={{ position: 'absolute', left: 48, top: 252, width: 700, display: 'grid', gap: 12 }}>
        {d.linhas.length === 0 && <div style={{ padding: 40, textAlign: 'center', color: '#8ea0c4', fontSize: 20 }}>A contagem ainda não começou.</div>}
        {d.linhas.map((l, i) => (
          <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '12px 20px 12px 14px', borderRadius: 22, background: i === 0 ? `linear-gradient(90deg, ${l.cor}30, rgba(255,255,255,.04))` : 'rgba(255,255,255,.045)', border: `1px solid ${i === 0 ? l.cor + '88' : 'rgba(255,255,255,.08)'}`, boxShadow: i === 0 ? `0 12px 40px ${l.cor}33` : 'none' }}>
            <Foto nome={l.nome} cor={l.cor} foto={l.foto} size={i === 0 ? 92 : 80} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: i === 0 ? 28 : 24, fontWeight: 800, letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.nome}</span>
                {l.tag && <span style={{ flex: 'none', padding: '3px 10px', borderRadius: 999, background: l.cor, color: '#fff', fontFamily: MONO, fontSize: 11, fontWeight: 800, letterSpacing: '.12em' }}>{l.tag}</span>}
              </div>
              <div style={{ fontFamily: MONO, fontSize: 14, color: '#9fb0d3', marginTop: 2 }}>{l.numero} · {l.partido}</div>
              <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,.09)', marginTop: 8, overflow: 'hidden' }}>
                <div style={{ width: `${(l.pct / max) * 100}%`, height: '100%', borderRadius: 999, background: `linear-gradient(90deg, ${l.cor}, ${l.cor}cc)`, boxShadow: `0 0 14px ${l.cor}99` }} />
              </div>
            </div>
            <div style={{ textAlign: 'right', flex: 'none', width: 190 }}>
              <div style={{ ...num, fontSize: i === 0 ? 50 : 42, fontWeight: 900, lineHeight: 1 }}>{fmtPct(l.pct)}</div>
              <div style={{ ...num, fontSize: 15, color: '#9fb0d3', marginTop: 4 }}>{fmtInt(l.votos)} votos</div>
            </div>
          </div>
        ))}
        {d.mais > 0 && <div style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '.14em', color: '#8ea0c4', paddingLeft: 8 }}>+ {d.mais} CANDIDATO{d.mais > 1 ? 'S' : ''} NO SITE</div>}
      </div>

      {/* lado direito: números e mapa */}
      <div style={{ position: 'absolute', right: 48, top: 142, width: 420, display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Stat rot="Eleitorado apurado" val={fmtInt(d.stats.eleitorado)} />
          <Stat rot="Comparecimento" val={fmtInt(d.stats.comparecimento)} sub={fmtPct(d.stats.compPct)} />
          <Stat rot="Abstenção" val={fmtInt(d.stats.abstencao)} sub={fmtPct(d.stats.absPct)} />
          <Stat rot="Votos válidos" val={fmtInt(d.stats.validos)} sub={fmtPct(d.stats.validosPct)} />
        </div>
        <Stat rot="Brancos e nulos" val={fmtInt(d.stats.bn)} sub={fmtPct(d.stats.bnPct)} />
        {d.mapa && (
          <div style={{ padding: 16, borderRadius: 18, background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)' }}>
            <div style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '.16em', color: '#8ea0c4', marginBottom: 10 }}>QUEM LIDERA EM CADA ESTADO</div>
            <div style={{ position: 'relative', width: 7 * (T + gap), height: 8 * (T + gap), margin: '0 auto' }}>
              {d.mapa.map((m) => { const [c, r] = TILES[m.uf]; return <div key={m.uf} style={{ position: 'absolute', left: c * (T + gap), top: r * (T + gap), width: T, height: T, borderRadius: 8, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 800, color: m.cor ? '#fff' : '#64748b', background: m.cor ? `linear-gradient(160deg, ${m.cor}, ${m.cor}aa)` : 'rgba(255,255,255,.07)', border: `1px solid ${m.cor ? '#ffffff55' : 'rgba(255,255,255,.1)'}`, boxShadow: m.done ? `0 0 0 2px ${m.cor ?? '#fff'}` : 'none' }}>{m.uf}</div>; })}
            </div>
          </div>
        )}
      </div>

      {/* rodapé */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 58, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 48px', background: 'linear-gradient(0deg, rgba(0,0,0,.55), transparent)', fontFamily: MONO, fontSize: 13, letterSpacing: '.12em', color: '#8ea0c4' }}>
        <span>{d.decisao ? <b style={{ color: '#facc15', fontSize: 16, letterSpacing: '.06em' }}>★ {d.decisao.toUpperCase()}</b> : 'APURAÇÃO SEM HORA PARA ACABAR: A CONTAGEM TERMINA NA ÚLTIMA URNA'}</span>
        <span>{d.orgao.toUpperCase()}</span>
      </div>
    </div>
  );
});
