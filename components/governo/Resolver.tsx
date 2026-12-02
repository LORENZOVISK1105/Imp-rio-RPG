'use client';
import { useMemo, useState } from 'react';
import { registrarResposta } from '@/lib/actions';
import { ELECTION_ID } from '@/lib/firebase';
import { AREAS, AREA_IDS, defDe, necessidades, resolverDecisao, resolverOrcamento, resolverPronunciamento, resolverTriagem, type Area, type Estado, type Resposta, type Situacao } from '@/lib/jogo/governo';
import { chime, dropSound, errorSound } from '@/lib/sounds';
import { Barra, Btn, JOGO_CSS, Modal, TextoLive, Cronometro } from '@/components/jogo/kit';

const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')}`;
/** Resolve uma situação de governo: a mecânica depende do tipo (decisão, pronunciamento, orçamento, triagem). O motor avalia e grava. */
export function Resolver({ sit, uid, estado, anteriores, now, onClose }: { sit: Situacao; uid: string; estado: Estado; anteriores: string[]; now: number; onClose: () => void }) {
  const def = defDe(sit.defId)!, [opc, setOpc] = useState(''), [txt, setTxt] = useState(''), need = useMemo(() => necessidades(estado.areas), [estado.areas]);
  const [aloc, setAloc] = useState<Record<string, number>>(() => Object.fromEntries(AREA_IDS.map((a) => [a, Math.round(100 / AREA_IDS.length)]))), [ordem, setOrdem] = useState<string[]>(() => (def.incidentes ?? []).map((x) => x.id).sort((a, b) => (a < b ? 1 : -1)));
  const [stage, setStage] = useState<'jogo' | 'analise' | 'out'>('jogo'), [res, setRes] = useState<Omit<Resposta, 'sid' | 'at' | 'uid'> | null>(null), [err, setErr] = useState('');
  const ctx = useMemo(() => ({ tema: AREAS.find((a) => a.id === def.area)?.tema, objetivo: def.objetivo ?? ('acalmar' as const), min: 25, max: 150, anteriores }), [def, anteriores.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const restante = Math.max(0, (sit.prazo - now) / 1000), total = Math.max(1, (sit.prazo - sit.abre) / 1000), tot = AREA_IDS.reduce((s, a) => s + (aloc[a] ?? 0), 0);
  const mover = (i: number, d: number) => setOrdem((o) => { const j = i + d; if (j < 0 || j >= o.length) return o; const n = [...o]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const pronto = def.mec === 'decisao' ? !!opc : def.mec === 'pronunciamento' ? txt.trim().length >= 20 : def.mec === 'orcamento' ? tot > 0 : true;
  const enviar = async () => {
    const r = def.mec === 'decisao' ? resolverDecisao(def, opc) : def.mec === 'pronunciamento' ? resolverPronunciamento(def, txt, anteriores) : def.mec === 'orcamento' ? resolverOrcamento(aloc, estado.areas) : resolverTriagem(def, ordem);
    setStage('analise'); setErr('');
    try { await Promise.all([registrarResposta(ELECTION_ID, uid, { sid: sit.id, ...r }), new Promise((ok) => setTimeout(ok, 1500))]); setRes(r); setStage('out'); if (r.aprov < 0) errorSound(); else if (r.nota >= 0.8) chime(); else dropSound(); }
    catch { setStage('jogo'); setErr('Não foi possível registrar. O prazo pode ter acabado ou você não é o governante.'); }
  };
  return (
    <>
      <style>{JOGO_CSS}</style>
      <Modal titulo={def.titulo} emoji={AREAS.find((a) => a.id === def.area)?.emoji} sub={`${'🔥'.repeat(def.gravidade)} gravidade · ${AREAS.find((a) => a.id === def.area)?.rotulo}`} onClose={onClose} travado={stage === 'analise'}>
        {stage === 'jogo' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Cronometro total={total} restante={restante} tam={74} rotulo="prazo" /><p style={{ flex: 1, lineHeight: 1.45 }}>{def.texto}</p></div>
            {def.mec === 'decisao' && <div style={{ display: 'grid', gap: 8 }}>{def.opcoes!.map((o) => <button key={o.id} className="jg-opt" aria-pressed={opc === o.id} onClick={() => setOpc(o.id)}>{o.texto}{o.custo ? <small style={{ opacity: 0.65 }}> · custo público {o.custo}</small> : null}</button>)}<small style={{ opacity: 0.65 }}>Cada escolha muda as áreas do governo de um jeito. Pense nas consequências.</small></div>}
            {def.mec === 'pronunciamento' && <TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={6} placeholder="Meus caros compatriotas…" />}
            {def.mec === 'orcamento' && <div style={{ display: 'grid', gap: 8 }}>{AREAS.map((a) => { const n = Math.round(need[a.id] * 100), v = tot ? Math.round(((aloc[a.id] ?? 0) / tot) * 100) : 0; return <div key={a.id} className="jg-card"><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><b>{a.emoji} {a.rotulo}</b><span className="mono">{v}% <small style={{ opacity: 0.6 }}>(situação {Math.round(estado.areas[a.id])}/100)</small></span></div><input type="range" min={0} max={60} value={aloc[a.id] ?? 0} onChange={(e) => setAloc({ ...aloc, [a.id]: Number(e.target.value) })} aria-label={`Verba para ${a.rotulo}`} /><small style={{ opacity: 0.6 }}>{estado.areas[a.id] < 40 ? '⚠️ área em crise: pede mais recursos' : estado.areas[a.id] > 65 ? 'área estável' : ' '} {n >= 0 ? '' : ''}</small></div>; })}</div>}
            {def.mec === 'triagem' && <div style={{ display: 'grid', gap: 6 }}>{ordem.map((id, i) => { const inc = def.incidentes!.find((x) => x.id === id)!; return <div key={id} className="jg-card" style={{ gridTemplateColumns: 'auto 1fr auto', alignItems: 'center' }}><b className="mono" style={{ fontSize: 20 }}>{i + 1}º</b><span>{inc.texto}</span><span style={{ display: 'flex', gap: 4 }}><Btn onClick={() => mover(i, -1)} disabled={i === 0} style={{ minWidth: 40 }}>▲</Btn><Btn onClick={() => mover(i, 1)} disabled={i === ordem.length - 1} style={{ minWidth: 40 }}>▼</Btn></span></div>; })}</div>}
            {err && <p role="alert" style={{ color: '#f87171', fontWeight: 700 }}>{err}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button className="botao" onClick={onClose}>Decidir depois</button><Btn primario disabled={!pronto} onClick={() => void enviar()}>{def.mec === 'decisao' ? 'Confirmar decisão' : def.mec === 'pronunciamento' ? 'Fazer o pronunciamento' : def.mec === 'orcamento' ? 'Aprovar orçamento' : 'Enviar ordem de atendimento'}</Btn></div>
          </div>)}
        {stage === 'analise' && <div style={{ display: 'grid', placeItems: 'center', gap: 12, padding: '28px 0' }} aria-live="polite"><div style={{ fontSize: 56, animation: 'jg-spin 1.4s linear infinite' }}>🧠</div><b className="mono" style={{ opacity: 0.85 }}>O motor está avaliando a sua decisão…</b></div>}
        {stage === 'out' && res && (
          <div style={{ display: 'grid', gap: 10, animation: 'jg-rise .4s both' }}>
            <div style={{ borderRadius: 12, padding: 14, background: res.aprov < 0 ? 'rgba(239,68,68,.14)' : 'rgba(16,185,129,.14)', border: `1px solid ${res.aprov < 0 ? '#ef4444' : '#10b981'}` }}><b style={{ fontSize: 18 }}>{res.aprov < 0 ? '⚠️ Decisão mal recebida' : res.nota >= 0.8 ? '✅ Decisão muito bem recebida' : '✅ Decisão registrada'}</b><p className="mono" style={{ marginTop: 4 }}>Aprovação do governo: {pct(res.aprov)} ponto(s)</p></div>
            <Barra rotulo="Nota do motor" v={res.nota} />
            <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))' }}>{Object.entries(res.deltas).filter(([, v]) => Math.abs(v!) >= 0.1).map(([a, v]) => <div key={a} className="jg-card" style={{ textAlign: 'center', animation: 'jg-pop .4s both' }}><small>{AREAS.find((x) => x.id === a)?.emoji} {AREAS.find((x) => x.id === a)?.rotulo}</small><b style={{ fontSize: 20, color: v! >= 0 ? '#34d399' : '#f87171' }}>{pct(v!)}</b></div>)}</div>
            {res.resumo && <ul style={{ margin: 0, padding: 0, display: 'grid', gap: 2, fontSize: 13 }}>{res.resumo.map((t) => <li key={t} style={{ listStyle: 'none', color: t.startsWith('✔') ? '#86efac' : t.startsWith('✘') ? '#fca5a5' : '#cbd5e1' }}>{t}</li>)}</ul>}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Btn primario onClick={onClose}>Continuar</Btn></div>
          </div>)}
      </Modal>
    </>
  );
}
export type { Area };
