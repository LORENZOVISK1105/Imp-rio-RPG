'use client';
import { useEffect, useMemo, useState } from 'react';
import { pushAction } from '@/lib/actions';
import { CUSTO_VERBA } from '@/lib/eco/catalog';
import { fmtTick, proximoTick } from '@/lib/tick';
import { ACTION, TEMAS, resolve, type LogEntry, type Metrics, type Outcome } from '@/lib/campaign';
import { ELECTION_ID } from '@/lib/firebase';
import { chime, dropSound, errorSound, penSound } from '@/lib/sounds';
import { STATES, UFS, type UF } from '@/lib/states';
import type { Candidate } from '@/lib/types';
import type { ActionKind } from '@/lib/campaign';

const Delta = ({ v, label, good }: { v: number; label: string; good: boolean }) => (
  <span className="mono" style={{ display: 'grid', placeItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,.06)', minWidth: 84, animation: 'cp-pop .5s both' }}><small style={{ opacity: 0.65, fontSize: 10, letterSpacing: '.12em', textTransform: 'uppercase' }}>{label}</small><b style={{ fontSize: 22, color: v === 0 ? '#94a3b8' : (v > 0) === good ? '#34d399' : '#f87171' }}>{v > 0 ? '+' : ''}{v.toFixed(1).replace('.', ',')}</b></span>
);

/** O fluxo de uma ação: escolher os detalhes → “rolar” a ação (suspense) → resultado com os efeitos. Grava no banco quando a ação é executada. */
export interface EcoBridge { camp: number; pay: (v: number, memo: string) => Promise<{ ok: boolean; error?: string }>; receive: (v: number, memo: string) => Promise<{ ok: boolean; error?: string }> }
export function ActionModal({ tk, kind, uid, actor, self, nth, rivals, all, nameOf, myUf, eco, onClose }: { tk?: { on: boolean; hora: number } | null; eco?: EcoBridge | null; kind: ActionKind; uid: string; actor?: string; self?: Metrics; nth: number; rivals: Candidate[]; all: Candidate[]; nameOf: (id: string) => string; myUf?: UF | ''; onClose: () => void }) {
  const d = ACTION[kind], [uf, setUf] = useState<UF | ''>(myUf ?? ''), [alvo, setAlvo] = useState(''), [tema, setTema] = useState<string>(TEMAS[0]), [stage, setStage] = useState<'cfg' | 'roll' | 'out'>('cfg'), [out, setOut] = useState<Outcome | null>(null), [err, setErr] = useState(''), [tick, setTick] = useState(0);
  const targets = d.alvo === 'rival' ? rivals : all.filter((c) => c.id !== actor), me = useMemo(() => actor ?? '', [actor]);
  useEffect(() => { if (stage !== 'roll') return; const t = setInterval(() => { setTick((n) => n + 1); penSound(); }, 260); return () => clearInterval(t); }, [stage]);
  const need = (d.uf && !uf) ? 'Escolha o estado.' : (d.alvo && !alvo) ? 'Escolha o alvo.' : '';
  const run = async () => {
    if (need) return setErr(need);
    const custo = eco && d.verba > 0 ? d.verba * CUSTO_VERBA : 0; if (custo && eco!.camp < custo) return setErr(`A conta de campanha tem R$ ${eco!.camp.toLocaleString('pt-BR')} e esta ação custa R$ ${custo.toLocaleString('pt-BR')}.`);
    setErr(''); setStage('roll');
    const o = resolve({ uid, actor: me, kind, uf: uf || undefined, alvo: alvo || undefined, tema: d.tema ? tema : undefined, nth, self, nameOf });
    const e: LogEntry = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, uid, at: Date.now(), kind, ...(me ? { actor: me } : {}), ...(uf ? { uf } : {}), ...(alvo ? { alvo } : {}), ...(d.tema ? { tema } : {}), out: o };
    try {
      if (custo) { const pg = await eco!.pay(custo, `Campanha: ${d.label}`); if (!pg.ok) { setStage('cfg'); return setErr(pg.error ?? 'Não foi possível pagar a ação.'); } }
      await Promise.all([pushAction(ELECTION_ID, e), new Promise((r) => setTimeout(r, 2000))]);
      if (eco && o.verba > 0) await eco.receive(o.verba * CUSTO_VERBA, `Campanha: ${d.label}`);
      setOut(o); setStage('out'); if (o.flags.some((f) => f === 'gafe' || f === 'bumerangue' || f === 'crise')) errorSound(); else if (o.flags.includes('viral')) chime(); else dropSound(); }
    catch { setStage('cfg'); setErr('Não foi possível registrar. A campanha pode ter encerrado ou você está sem permissão.'); }
  };
  const mine = out?.effects.filter((e) => e.id === me || (!me && e.id === alvo)).reduce((a, e) => ({ exp: a.exp + e.exp, apr: a.apr + e.apr, rej: a.rej + e.rej }), { exp: 0, apr: 0, rej: 0 }), victim = out?.effects.find((e) => e.id !== me && e.id !== '' && e.id === alvo && d.id === 'ataque');
  const bad = out?.flags.some((f) => f === 'gafe' || f === 'bumerangue' || f === 'crise');
  return (
    <div role="dialog" aria-modal="true" aria-label={d.label} onClick={() => stage !== 'roll' && onClose()} style={{ position: 'fixed', inset: 0, zIndex: 85, background: 'rgba(2,6,15,.82)', display: 'grid', placeItems: 'center', padding: 14, animation: 'cp-fade .25s both' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(520px,100%)', background: '#14171c', border: '1px solid #2c3035', borderRadius: 16, padding: 20, color: '#fff', boxShadow: '0 30px 80px rgba(0,0,0,.6)', animation: 'cp-rise .35s both' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span style={{ fontSize: 40 }}>{d.emoji}</span><div><h3 style={{ fontSize: 22, fontWeight: 800 }}>{d.label}</h3><small style={{ opacity: 0.7 }}>{d.desc}</small></div></div>
        {stage === 'cfg' && (
          <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
            <p className="mono" style={{ fontSize: 12, opacity: 0.8 }}>⚡ {d.energia} de energia{d.verba > 0 ? (eco ? ` · 💰 R$ ${(d.verba * CUSTO_VERBA).toLocaleString('pt-BR')} da conta de campanha` : ` · 💰 ${d.verba} de verba`) : d.verba < 0 ? ` · 💰 traz dinheiro` : ''} · espera de {d.cooldown} min · risco: {d.risco}</p>
            {d.uf && <label className="campo"><span className="campo__rotulo">Estado</span><select className="campo__selecao" value={uf} onChange={(e) => setUf(e.target.value as UF)}><option value="">Escolha…</option>{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select></label>}
            {d.alvo && <label className="campo"><span className="campo__rotulo">{d.alvo === 'rival' ? 'Quem atacar' : 'Candidato'}</span><select className="campo__selecao" value={alvo} onChange={(e) => setAlvo(e.target.value)}><option value="">Escolha…</option>{targets.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.party})</option>)}</select></label>}
            {d.tema && <label className="campo"><span className="campo__rotulo">Tema</span><select className="campo__selecao" value={tema} onChange={(e) => setTema(e.target.value)}>{TEMAS.map((t) => <option key={t}>{t}</option>)}</select></label>}
            {err && <p role="alert" style={{ color: '#f87171', fontWeight: 700 }}>{err}</p>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="botao" onClick={onClose}>Cancelar</button><button className="botao botao--primario" onClick={() => void run()}>Executar</button></div>
          </div>)}
        {stage === 'roll' && (
          <div style={{ display: 'grid', placeItems: 'center', gap: 12, padding: '30px 0' }} aria-live="polite">
            <div style={{ fontSize: 64, animation: 'cp-spin 1.2s linear infinite' }}>🎲</div>
            <b className="mono" style={{ fontSize: 14, opacity: 0.85 }}>{['A plateia está chegando…', 'Os repórteres se aproximam…', 'Ajustando o microfone…', 'As redes estão de olho…', 'Contando os presentes…'][tick % 5]}</b>
          </div>)}
        {stage === 'out' && out && tk?.on && (
          <div style={{ display: 'grid', gap: 10, marginTop: 14, animation: 'cp-rise .4s both' }}>
            <div style={{ borderRadius: 12, padding: 14, background: 'rgba(250,204,21,.12)', border: '1px solid #facc15' }}>
              <b style={{ fontSize: 20 }}>⏳ Ação registrada</b>
              <p style={{ marginTop: 4 }}>O resultado desta ação entra no site no próximo tick: <b>{fmtTick(proximoTick(Date.now(), tk.hora))}</b>. Até lá a sua aprovação e a dos rivais continuam como estão.</p>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="botao botao--primario" onClick={onClose}>Continuar</button></div>
          </div>)}
        {stage === 'out' && out && !tk?.on && (
          <div style={{ display: 'grid', gap: 10, marginTop: 14, animation: 'cp-rise .4s both' }}>
            <div style={{ borderRadius: 12, padding: 14, background: bad ? 'rgba(239,68,68,.14)' : 'rgba(16,185,129,.14)', border: `1px solid ${bad ? '#ef4444' : '#10b981'}` }}>
              <b style={{ fontSize: 20 }}>{out.flags.includes('viral') ? '🚀 ' : bad ? '⚠️ ' : '✅ '}{out.title}</b>
              <p style={{ marginTop: 4 }}>{out.text}</p>{out.crowd ? <p className="mono" style={{ marginTop: 4, opacity: 0.8 }}>Público: {out.crowd.toLocaleString('pt-BR')}</p> : null}
            </div>
            {mine && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Delta v={mine.exp} label="Conhecimento" good /><Delta v={mine.apr} label="Aprovação" good /><Delta v={mine.rej} label="Rejeição" good={false} />{out.verba !== -d.verba && out.verba !== 0 ? <Delta v={out.verba} label="Verba" good /> : null}</div>}
            {victim && <p className="mono" style={{ fontSize: 12, opacity: 0.85 }}>Efeito no alvo: aprovação {victim.apr.toFixed(1)} · rejeição +{victim.rej.toFixed(1)}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="botao botao--primario" onClick={onClose}>Continuar</button></div>
          </div>)}
      </div>
    </div>
  );
}
