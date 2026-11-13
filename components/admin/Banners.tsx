'use client';
import { onValue, ref } from 'firebase/database';
import { useEffect, useMemo, useState } from 'react';
import { deleteBanner, saveBanner, saveLiveCfg } from '@/lib/actions';
import { DEFAULT_CFG, MAX_EL, bannerProblem, keyLabel, newId, type Banner, type BannerEl, type LiveCfg } from '@/lib/banners';
import { db, ELECTION_ID } from '@/lib/firebase';
import { OFFICE_LABEL } from '@/lib/seats';
import { STATES, UFS, type UF } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import type { Office } from '@/lib/types';
import { BannerContent, liveHide, liveShow } from '@/components/LiveBanner';
import { Aviso, Campo, Cartao, Vazio } from '@/components/ui2/kit';

const OFFS: Office[] = ['presidente', 'governador', 'senador'];
const novoEl = (k: BannerEl['k']): BannerEl => k === 'texto' ? { k, texto: '', emoji: '', tam: 'm' } : k === 'chip' ? { k, texto: 'AO VIVO', cor: '#dc2626' } : k === 'candidato' ? { k, office: 'presidente', uf: '', id: '', modo: 'vivo', pct: 0 } : k === 'apuracao' ? { k, office: 'presidente', uf: 'SP', top: 3, votos: true } : { k, office: 'presidente', uf: '', top: 3 };

/** BANNERS AO VIVO — monta a faixa (elementos na ordem), define as teclas de mostrar/esconder e o áudio. */
export function BannersAdmin() {
  const { races, cmap } = useApuracao(), [lib, setLib] = useState<Banner[]>([]), [cfg, setCfg] = useState<LiveCfg>(DEFAULT_CFG), [b, setB] = useState<Banner>(() => ({ id: newId(), nome: 'Apuração SP', at: Date.now(), elementos: [{ k: 'apuracao', office: 'presidente', uf: 'SP', top: 3, votos: true }] })), [cap, setCap] = useState<'show' | 'hide' | null>(null), [qo, setQo] = useState<Office>('presidente'), [qu, setQu] = useState<UF | ''>('SP'), [qt, setQt] = useState(3), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null);
  useEffect(() => onValue(ref(db, `elections/${ELECTION_ID}/banners`), (s) => setLib(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => { try { return JSON.parse(v.json) as Banner; } catch { return null as never; } }).filter(Boolean).sort((x, y) => y.at - x.at)), () => undefined), []);
  useEffect(() => onValue(ref(db, `elections/${ELECTION_ID}/liveCfg`), (s) => setCfg({ ...DEFAULT_CFG, ...((s.val() as Partial<LiveCfg> | null) ?? {}) }), () => undefined), []);
  useEffect(() => { // captura de tecla
    if (!cap) return; const fn = (e: KeyboardEvent) => { e.preventDefault(); if (e.key === 'Escape') return setCap(null); const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; const n = { ...cfg, ...(cap === 'show' ? { showKey: k } : { hideKey: k }) }; setCfg(n); setCap(null); void saveLiveCfg(ELECTION_ID, n); };
    window.addEventListener('keydown', fn, true); return () => window.removeEventListener('keydown', fn, true);
  }, [cap, cfg]);
  const cands = useMemo(() => (o: Office, uf: UF | '') => (o === 'presidente' ? races.presidente : races[o][(uf || 'SP') as UF] ?? []), [races]);
  const upd = (i: number, e: BannerEl) => setB({ ...b, elementos: b.elementos.map((x, j) => (j === i ? e : x)) }), move = (i: number, d: number) => { const l = b.elementos.slice(), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setB({ ...b, elementos: l }); };
  const bad = bannerProblem(b), saveCfg = (n: LiveCfg) => { setCfg(n); void saveLiveCfg(ELECTION_ID, n); };
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', alignItems: 'start' }}>
      <div style={{ display: 'grid', gap: 12 }}>
        <Cartao titulo="Teclas e transmissão" rotulo="Como acionar">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className={`botao${cap === 'show' ? ' botao--primario' : ''}`} onClick={() => setCap('show')}>{cap === 'show' ? 'Aperte uma tecla… (Esc cancela)' : <>Tecla de SUBIR: <b className="mono">{keyLabel(cfg.showKey)}</b></>}</button>
            <button type="button" className={`botao${cap === 'hide' ? ' botao--primario' : ''}`} onClick={() => setCap('hide')}>{cap === 'hide' ? 'Aperte uma tecla… (Esc cancela)' : <>Tecla de DESCER: <b className="mono">{keyLabel(cfg.hideKey)}</b></>}</button>
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0' }}><input type="checkbox" checked={cfg.broadcast} onChange={(e) => saveCfg({ ...cfg, broadcast: e.target.checked })} /> Transmitir para a tela de todos os eleitores</label>
          <Campo rotulo="Banner armado (o que sobe quando você aperta a tecla)"><select className="campo__selecao" value={cfg.armedId} onChange={(e) => saveCfg({ ...cfg, armedId: e.target.value })}><option value="">Escolha…</option>{lib.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></Campo>
          <Campo rotulo="Áudio da faixa (link de um .mp3 · vazio = o som da urna). Toca 1 vez ao subir e 1 vez ao descer"><input className="campo__entrada" value={cfg.soundUrl} onChange={(e) => setCfg({ ...cfg, soundUrl: e.target.value })} onBlur={() => saveCfg(cfg)} placeholder="https://…/som.mp3" /></Campo>
          <p style={{ opacity: 0.75, fontSize: 13 }}>As teclas funcionam em qualquer página enquanto você está logado como admin (e não digita num campo). No computador a faixa ocupa até 25% da altura; no celular, até 35%. O navegador só toca áudio depois de um clique/tecla na página.</p>
          <div style={{ display: 'flex', gap: 6 }}><button type="button" className="botao botao--pequeno" onClick={() => liveShow(b)}>▲ Subir este banner{cfg.broadcast ? ' (para todos)' : ''}</button><button type="button" className="botao botao--pequeno" onClick={() => liveHide()}>▼ Descer</button></div>
        </Cartao>
        <Cartao titulo="Disparo rápido da apuração" rotulo="“Vamos ver como está São Paulo…”">
          <p style={{ opacity: 0.8, marginBottom: 8 }}>Escolha o cargo e o estado e suba a faixa na hora: ela mostra os precincts apurados e os primeiros colocados, ao vivo, com foto, votos e %. Sem precisar montar banner.</p>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 120px), 1fr))' }}>
            <select className="campo__selecao" aria-label="Cargo" value={qo} onChange={(e) => setQo(e.target.value as Office)}>{OFFS.map((o) => <option key={o} value={o}>{OFFICE_LABEL[o]}</option>)}</select>
            <select className="campo__selecao" aria-label="Estado" value={qu} onChange={(e) => setQu(e.target.value as UF)}>{qo === 'presidente' && <option value="">Brasil (nacional)</option>}{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select>
            <select className="campo__selecao" aria-label="Quantos candidatos" value={qt} onChange={(e) => setQt(Number(e.target.value))}>{[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} primeiros</option>)}</select>
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}><button type="button" className="botao botao--primario" disabled={qo !== 'presidente' && !qu} onClick={() => liveShow({ id: 'rapido', nome: 'Disparo rápido', at: Date.now(), elementos: [{ k: 'apuracao', office: qo, uf: qo === 'presidente' ? qu : qu || 'SP', top: qt, votos: true }] })}>▲ Subir faixa{cfg.broadcast ? ' (para todos)' : ''}</button><button type="button" className="botao" onClick={() => liveHide()}>▼ Descer</button></div>
        </Cartao>
        <Cartao titulo={`Meus banners (${lib.length})`}>{lib.length === 0 ? <Vazio>Nenhum banner salvo.</Vazio> : lib.map((x) => <div key={x.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '4px 0' }}><b style={{ flex: 1 }}>{x.nome}{cfg.armedId === x.id ? ' ✔ armado' : ''}</b><button type="button" className="botao botao--pequeno" onClick={() => setB(x)}>Editar</button><button type="button" className="botao botao--pequeno" onClick={() => saveCfg({ ...cfg, armedId: x.id })}>Armar</button><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => void deleteBanner(ELECTION_ID, x.id)}>×</button></div>)}<button type="button" className="botao botao--pequeno" style={{ marginTop: 8 }} onClick={() => setB({ id: newId(), nome: 'Novo banner', at: Date.now(), elementos: [] })}>+ Novo banner</button></Cartao>
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        <Cartao titulo="Montar o banner" rotulo="Os elementos aparecem na ordem da lista">
          <Campo rotulo="Nome (só para você)"><input className="campo__entrada" value={b.nome} maxLength={50} onChange={(e) => setB({ ...b, nome: e.target.value })} /></Campo>
          {b.elementos.map((e, i) => (
            <div key={i} style={{ border: '1px solid rgba(128,128,128,.35)', borderRadius: 8, padding: 8, margin: '8px 0', display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><b style={{ flex: 1 }}>{i + 1}. {e.k === 'texto' ? 'Texto' : e.k === 'chip' ? 'Etiqueta' : e.k === 'candidato' ? 'Candidato + %' : e.k === 'apuracao' ? 'Apuração ao vivo (estado)' : 'Placar da disputa'}</b><button type="button" className="botao botao--pequeno" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir elemento">↑</button><button type="button" className="botao botao--pequeno" disabled={i === b.elementos.length - 1} onClick={() => move(i, 1)} aria-label="Descer elemento">↓</button><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => setB({ ...b, elementos: b.elementos.filter((_, j) => j !== i) })}>×</button></div>
              {e.k === 'chip' && <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px', gap: 6 }}><input className="campo__entrada" value={e.texto} maxLength={24} onChange={(ev) => upd(i, { ...e, texto: ev.target.value })} /><input type="color" value={e.cor} onChange={(ev) => upd(i, { ...e, cor: ev.target.value })} style={{ height: 38, width: '100%' }} /></div>}
              {e.k === 'texto' && <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr 90px', gap: 6 }}><input className="campo__entrada" aria-label="Emoji" maxLength={4} value={e.emoji} onChange={(ev) => upd(i, { ...e, emoji: ev.target.value })} /><input className="campo__entrada" aria-label="Mensagem" maxLength={160} value={e.texto} onChange={(ev) => upd(i, { ...e, texto: ev.target.value })} placeholder="Mensagem do admin" /><select className="campo__selecao" aria-label="Tamanho" value={e.tam} onChange={(ev) => upd(i, { ...e, tam: ev.target.value as 'p' | 'm' | 'g' })}><option value="p">Pequeno</option><option value="m">Médio</option><option value="g">Grande</option></select></div>}
              {(e.k === 'candidato' || e.k === 'placar' || e.k === 'apuracao') && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 120px), 1fr))', gap: 6 }}>
                <select className="campo__selecao" aria-label="Cargo" value={e.office} onChange={(ev) => upd(i, { ...e, office: ev.target.value as Office, ...(e.k === 'candidato' ? { id: '' } : {}) })}>{OFFS.map((o) => <option key={o} value={o}>{OFFICE_LABEL[o]}</option>)}</select>
                {e.office !== 'presidente' && <select className="campo__selecao" aria-label="Estado" value={e.uf} onChange={(ev) => upd(i, { ...e, uf: ev.target.value as UF, ...(e.k === 'candidato' ? { id: '' } : {}) })}><option value="">Estado…</option>{UFS.map((u) => <option key={u} value={u}>{u}</option>)}</select>}
                {e.k === 'candidato' && <><select className="campo__selecao" aria-label="Candidato" value={e.id} onChange={(ev) => upd(i, { ...e, id: ev.target.value })}><option value="">Candidato…</option>{cands(e.office, e.uf).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.party})</option>)}</select>
                  <select className="campo__selecao" aria-label="Origem da porcentagem" value={e.modo} onChange={(ev) => upd(i, { ...e, modo: ev.target.value as 'manual' | 'vivo' })}><option value="vivo">% ao vivo (da apuração)</option><option value="manual">% digitada</option></select>
                  {e.modo === 'manual' && <input type="number" min={0} max={100} step={0.1} className="campo__entrada" aria-label="Porcentagem" value={e.pct} onChange={(ev) => upd(i, { ...e, pct: Math.max(0, Math.min(100, Number(ev.target.value) || 0)) })} />}</>}
                {(e.k === 'placar' || e.k === 'apuracao') && <input type="number" min={1} max={6} className="campo__entrada" aria-label="Quantos" value={e.top} onChange={(ev) => upd(i, { ...e, top: Math.max(1, Math.min(6, Number(ev.target.value) || 1)) })} />}
                {e.k === 'apuracao' && <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={e.votos} onChange={(ev) => upd(i, { ...e, votos: ev.target.checked })} /> mostrar votos</label>}
              </div>}
            </div>))}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{(['apuracao', 'texto', 'chip', 'candidato', 'placar'] as const).map((k) => <button key={k} type="button" className="botao botao--pequeno" disabled={b.elementos.length >= MAX_EL} onClick={() => setB({ ...b, elementos: [...b.elementos, novoEl(k)] })}>+ {k === 'apuracao' ? 'Apuração ao vivo' : k === 'texto' ? 'Texto' : k === 'chip' ? 'Etiqueta' : k === 'candidato' ? 'Candidato' : 'Placar'}</button>)}</div>
          {bad && <Aviso tipo="alerta">{bad}</Aviso>}{msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
          <button type="button" className="botao botao--primario" style={{ marginTop: 8 }} disabled={!!bad} onClick={() => void saveBanner(ELECTION_ID, { ...b, at: Date.now() }).then(() => setMsg({ t: 'sucesso', s: 'Banner salvo.' })).catch(() => setMsg({ t: 'erro', s: 'Não foi possível salvar.' }))}>Salvar banner</button>
        </Cartao>
        <Cartao titulo="Prévia" rotulo="Como fica na faixa">
          <div style={{ background: 'linear-gradient(180deg,#121418,#0a0c10)', borderTop: '3px solid #facc15', color: '#fff', padding: 12, borderRadius: 8, maxHeight: 260, overflow: 'auto' }}>{b.elementos.length ? <BannerContent banner={b} /> : <span style={{ opacity: 0.6 }}>Adicione elementos.</span>}</div>
        </Cartao>
      </div>
    </div>
  );
}
