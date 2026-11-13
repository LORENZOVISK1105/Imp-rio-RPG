'use client';
import { onValue, ref, set, update } from 'firebase/database';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { BANNER_SOUND, DEFAULT_CFG, pctOf, progressOf, rankingOf, type Banner, type BannerEl, type LiveCfg, type LiveState } from '@/lib/banners';
import { db, ELECTION_ID } from '@/lib/firebase';
import { STATES } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import type { Candidate } from '@/lib/types';
import { OFFICE_LABEL } from '@/lib/seats';

const base = `elections/${ELECTION_ID}`;
const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable); };
const nf = (n: number) => n.toLocaleString('pt-BR');

/** a barra de um candidato (mesma linguagem visual da apuração: foto, nome, partido, barra na cor do partido, % grande — e os votos, quando pedido) */
function CandBar({ c, pct, votes }: { c: Candidate | undefined; pct: number; votes?: number }) {
  const color = c?.color ?? '#64748b';
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '48px 1fr auto', gap: 10, alignItems: 'center', minWidth: 260, flex: '1 1 260px', maxWidth: 440, background: '#1c1f24', border: '1px solid #2c3035', borderLeft: `4px solid ${color}`, borderRadius: 10, padding: '8px 12px' }}>
      <span style={{ width: 48, height: 48, borderRadius: '50%', overflow: 'hidden', background: `${color}33`, border: `2px solid ${color}`, display: 'grid', placeItems: 'center', fontWeight: 800 }}>{c?.photo ? <img src={c.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (c?.name ?? '?')[0]}</span>
      <span style={{ minWidth: 0 }}><b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 15 }}>{c?.name ?? '—'}</b><span className="mono" style={{ fontSize: 11, color }}>{c ? `${c.party} · ${c.number}` : ''}{votes !== undefined ? ` · ${nf(votes)} votos` : ''}</span>
        <span style={{ display: 'block', height: 7, borderRadius: 4, background: 'rgba(255,255,255,.1)', marginTop: 5, overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${Math.min(100, Math.max(0, pct))}%`, background: color, transition: 'width .9s cubic-bezier(.2,.8,.2,1)' }} /></span></span>
      <b className="mono" style={{ fontSize: 26, fontVariantNumeric: 'tabular-nums' }}>{pct.toFixed(1).replace('.', ',')}<small style={{ fontSize: 13, opacity: 0.6 }}>%</small></b>
    </div>
  );
}
/** os elementos do banner, na ordem em que o admin colocou */
export function BannerContent({ banner }: { banner: Banner }) {
  const { snap, cmap } = useApuracao();
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'stretch', alignContent: 'center' }}>
      {banner.elementos.map((e: BannerEl, i) => {
        if (e.k === 'chip') return <span key={i} style={{ alignSelf: 'center', background: e.cor || '#dc2626', color: '#fff', fontWeight: 800, letterSpacing: '.12em', fontSize: 14, padding: '6px 14px', borderRadius: 6, textTransform: 'uppercase' }}>{e.texto}</span>;
        if (e.k === 'texto') return <span key={i} style={{ alignSelf: 'center', fontWeight: e.tam === 'g' ? 800 : 600, fontSize: e.tam === 'g' ? 30 : e.tam === 'm' ? 20 : 15, lineHeight: 1.15, flex: '1 1 220px' }}>{e.emoji ? `${e.emoji} ` : ''}{e.texto}</span>;
        if (e.k === 'candidato') return <CandBar key={i} c={cmap[e.id]} pct={pctOf(snap, e)} />;
        if (e.k === 'apuracao') {
          const pr = progressOf(snap, e.office, e.uf), rows = rankingOf(snap, e.office, e.uf).slice(0, e.top), place = e.uf ? STATES[e.uf].name : 'Brasil';
          return (
            <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flex: '3 1 520px', alignItems: 'stretch' }}>
              <div style={{ flex: '0 1 250px', minWidth: 210, display: 'grid', gap: 5, alignContent: 'center', padding: '4px 6px' }}>
                <span style={{ justifySelf: 'start', background: '#dc2626', color: '#fff', fontWeight: 800, letterSpacing: '.14em', fontSize: 12, padding: '3px 10px', borderRadius: 4 }}>● AO VIVO</span>
                <b style={{ fontSize: 22, lineHeight: 1.05, textTransform: 'uppercase' }}>Apuração · {place}</b>
                <span className="mono" style={{ fontSize: 11, opacity: 0.75, textTransform: 'uppercase', letterSpacing: '.1em' }}>{OFFICE_LABEL[e.office]}</span>
                <span style={{ height: 7, borderRadius: 4, background: 'rgba(255,255,255,.12)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${pr.pct}%`, background: 'linear-gradient(90deg,#facc15,#22c55e)', transition: 'width .9s' }} /></span>
                <span className="mono" style={{ fontSize: 12 }}><b>{pr.pct.toFixed(1).replace('.', ',')}%</b> dos precincts apurados{pr.total ? ` · ${nf(pr.counted)} de ${nf(pr.total)}` : ''}</span>
              </div>
              {rows.length ? rows.map((r) => <CandBar key={r.id} c={cmap[r.id]} pct={r.share * 100} votes={e.votos ? r.votes : undefined} />) : <span style={{ alignSelf: 'center', opacity: 0.7 }}>Aguardando os primeiros precincts…</span>}
            </div>
          );
        }
        const rows = rankingOf(snap, e.office, e.uf).slice(0, e.top);
        return <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flex: '2 1 360px' }}>{rows.map((r) => <CandBar key={r.id} c={cmap[r.id]} pct={r.share * 100} />)}</div>;
      })}
    </div>
  );
}

/** Mostra / esconde a faixa de qualquer lugar do painel (o painel dispara; a faixa decide se transmite). */
export const liveShow = (banner: Banner) => window.dispatchEvent(new CustomEvent('live-banner', { detail: { banner } }));
export const liveHide = () => window.dispatchEvent(new CustomEvent('live-banner', { detail: { hide: true } }));
export const bannerCmd = (d: { banner?: Banner; hide?: boolean }) => (d.hide ? liveHide() : d.banner ? liveShow(d.banner) : undefined);

/**
 * A FAIXA DO RODAPÉ (estilo telejornal). Sobe com a tecla de MOSTRAR e desce com a de ESCONDER (as teclas são as do admin, ignoradas enquanto ele digita).
 * O som (o da urna, ou o .mp3 que o admin escolher) toca UMA vez ao subir e UMA vez ao descer. Com “transmitir” ligado, a faixa aparece igual na tela de todos.
 * Altura: até 25% da tela no computador e até 35% no celular.
 */
export function LiveBanner() {
  const { role } = useAuth(), admin = role === 'admin', [up, setUp] = useState(false), [live, setLive] = useState<LiveState | null>(null), [cfg, setCfg] = useState<LiveCfg>(DEFAULT_CFG), [lib, setLib] = useState<Record<string, Banner>>({}), [shown, setShown] = useState<{ banner: Banner; visible: boolean } | null>(null), [toast, setToast] = useState('');
  const last = useRef(0), lastPlay = useRef(0), cfgRef = useRef(cfg), libRef = useRef(lib), shownRef = useRef(shown), adminRef = useRef(admin);
  cfgRef.current = cfg; libRef.current = lib; shownRef.current = shown; adminRef.current = admin;
  useEffect(() => onValue(ref(db, `${base}/live`), (s) => setLive((s.val() as LiveState | null) ?? null), () => undefined), []);
  useEffect(() => {
    if (!admin) return;
    const a = onValue(ref(db, `${base}/liveCfg`), (s) => setCfg({ ...DEFAULT_CFG, ...((s.val() as Partial<LiveCfg> | null) ?? {}) }), () => undefined);
    const b = onValue(ref(db, `${base}/banners`), (s) => setLib(Object.fromEntries(Object.entries((s.val() ?? {}) as Record<string, { json: string }>).map(([k, v]) => { try { return [k, JSON.parse(v.json) as Banner]; } catch { return [k, null as never]; } }).filter(([, v]) => v))), () => undefined);
    return () => { a(); b(); };
  }, [admin]);
  /** UM toque de som (nunca dois em menos de 0,6 s, mesmo se o navegador reenviar o evento) */
  const play = (url: string) => { const t = Date.now(); if (t - lastPlay.current < 600) return; lastPlay.current = t; try { const a = new Audio(url || BANNER_SOUND); a.volume = 0.9; void a.play().catch(() => undefined); } catch { /* sem áudio */ } };

  const doShow = (b: Banner) => {
    const c = cfgRef.current, seq = Date.now(); last.current = seq; setShown({ banner: b, visible: true }); play(c.soundUrl);
    if (adminRef.current && c.broadcast) void set(ref(db, `${base}/live`), { visible: true, seq, at: Date.now(), soundUrl: c.soundUrl, banner: b } satisfies LiveState);
  };
  const doHide = () => {
    const c = cfgRef.current, seq = Date.now(); last.current = seq; if (shownRef.current?.visible) play(c.soundUrl); setShown((s) => (s ? { ...s, visible: false } : s));
    if (adminRef.current && c.broadcast) void update(ref(db, `${base}/live`), { visible: false, seq, at: Date.now() });
  };
  // estado transmitido pelo admin (tela de todos os eleitores)
  useEffect(() => {
    if (!live || live.seq === last.current) return;
    last.current = live.seq; const fresh = Date.now() - live.at < 20_000;
    if (live.visible && live.banner && Date.now() - live.at < 6 * 3600_000) { setShown({ banner: live.banner, visible: true }); if (fresh) play(live.soundUrl); }
    else { if (fresh && shownRef.current?.visible) play(live.soundUrl); setShown((s) => (s ? { ...s, visible: false } : s)); }
  }, [live]);
  // teclas do admin
  useEffect(() => {
    if (!admin) return;
    const fn = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const c = cfgRef.current, k = e.key.length === 1 ? e.key.toLowerCase() : e.key, sk = c.showKey.toLowerCase(), hk = c.hideKey.toLowerCase();
      if (k !== sk && k !== hk) return;
      e.preventDefault(); if (e.repeat) return; // segurar a tecla não repete o som
      if (k === sk) { const b = libRef.current[c.armedId]; if (!b) { setToast('Nenhum banner armado: escolha um em Admin → Banners ao vivo.'); setTimeout(() => setToast(''), 3500); return; } doShow(b); } else doHide();
    };
    window.addEventListener('keydown', fn); return () => window.removeEventListener('keydown', fn);
  }, [admin]); // eslint-disable-line react-hooks/exhaustive-deps
  // comandos dos botões do painel
  useEffect(() => {
    const fn = (e: Event) => { const d = (e as CustomEvent<{ banner?: Banner; hide?: boolean }>).detail; if (d.hide) doHide(); else if (d.banner) doShow(d.banner); };
    window.addEventListener('live-banner', fn); return () => window.removeEventListener('live-banner', fn);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const vis = shown?.visible, sid = shown?.banner.id;
  useEffect(() => { if (!vis) { setUp(false); return; } setUp(false); let r2 = 0; const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setUp(true)); }); return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); }; }, [vis, sid]);
  return (
    <>
      {toast && <div role="status" style={{ position: 'fixed', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 71, background: '#1c1f24', border: '1px solid #facc15', color: '#fff', padding: '8px 14px', borderRadius: 8, fontSize: 13 }}>{toast}</div>}
      {shown && (
        <div aria-live="polite" role="region" aria-label="Faixa ao vivo" className="live-banner" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 70, transform: shown.visible && up ? 'translateY(0)' : 'translateY(105%)', transition: 'transform .55s cubic-bezier(.2,.8,.2,1)', pointerEvents: shown.visible ? 'auto' : 'none' }} onTransitionEnd={() => { if (!shown.visible) setShown(null); }}>
          <style>{`.live-banner>div{max-height:25vh}@media (max-width:768px){.live-banner>div{max-height:35vh}}`}</style>
          <div style={{ overflowY: 'auto', background: 'linear-gradient(180deg,rgba(18,20,24,.97),rgba(10,12,16,.99))', borderTop: '3px solid #facc15', color: '#fff', padding: '12px 18px', boxShadow: '0 -14px 40px rgba(0,0,0,.55)', backdropFilter: 'blur(8px)' }}>
            <BannerContent banner={shown.banner} />
          </div>
        </div>
      )}
    </>
  );
}
