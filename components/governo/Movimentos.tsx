'use client';
import { useMemo, useState } from 'react';
import { apoiarMovimento, criarMovimento, encerrarMovimento, responderMovimento } from '@/lib/actions';
import { ELECTION_ID } from '@/lib/firebase';
import { avaliarTexto } from '@/lib/jogo/avaliador';
import { AREAS, MOVS, movimento, type Area, type Estado, type Mandato, type Mov, type TipoMov } from '@/lib/jogo/governo';
import { Barra, Btn, JOGO_CSS, TextoLive } from '@/components/jogo/kit';

const CROWD = ['🧍', '🧍‍♀️', '🙋', '🙋‍♂️', '✊', '📣', '🚩', '🪧'];
/** a multidão animada: um boneco por apoiador (até 24), balançando */
export const Multidao = ({ n, vitoria }: { n: number; vitoria: boolean }) => <div aria-label={`${n} apoiadores`} style={{ display: 'flex', flexWrap: 'wrap', gap: 2, minHeight: 28 }}>{Array.from({ length: Math.min(24, n) }, (_, i) => <span key={i} aria-hidden style={{ fontSize: 18, display: 'inline-block', animation: vitoria ? `jg-pulse ${0.7 + (i % 5) * 0.1}s ${(i % 7) * 0.08}s infinite` : undefined }}>{CROWD[(i * 3) % CROWD.length]}</span>)}{n > 24 && <b className="mono" style={{ alignSelf: 'center', fontSize: 12 }}>+{n - 24}</b>}</div>;
const nome = (ms: Mandato[], uid: string) => { const m = ms.find((x) => x.uid === uid); return m ? `${m.name} (${m.cargo}${m.uf ? ` ${m.uf}` : ''})` : 'governante'; };

export function CartaoMovimento({ mv, ms, areas, now, jogadores, meu, uid, souAlvo, apoiou, onResponder }: { mv: Mov; ms: Mandato[]; areas: Record<Area, number>; now: number; jogadores: number; meu: boolean; uid: string; souAlvo: boolean; apoiou: boolean; onResponder?: () => void }) {
  const st = movimento(mv, areas, now, jogadores), t = MOVS[mv.tipo], a = AREAS.find((x) => x.id === mv.area)!, [busy, setBusy] = useState(false), [feito, setFeito] = useState(apoiou);
  const apoiar = async () => { setBusy(true); try { await apoiarMovimento(ELECTION_ID, mv.id, uid); setFeito(true); } catch { /* já apoiou */ } setBusy(false); };
  return (
    <article className="jg-card" style={{ borderColor: st.vitoria && st.ativo ? '#f97316' : undefined, animation: 'jg-rise .35s both' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}><span style={{ fontSize: 34 }}>{t.emoji}</span><div style={{ flex: 1, minWidth: 0 }}><b>{mv.titulo}</b><div style={{ fontSize: 12, opacity: 0.75 }}>{t.rotulo} contra {nome(ms, mv.alvo)} · {a.emoji} {a.rotulo}</div></div><span className="mono" style={{ fontSize: 11, padding: '3px 8px', borderRadius: 999, background: st.vitoria ? 'rgba(249,115,22,.2)' : 'rgba(255,255,255,.08)' }}>{st.estado}</span></div>
      <p style={{ fontSize: 14, lineHeight: 1.4 }}>{mv.motivo}</p>
      <Multidao n={mv.apoios} vitoria={st.vitoria && st.ativo} />
      <Barra rotulo={`${mv.apoios} de ${st.meta} apoios`} v={Math.min(1, st.forca)} />
      <div style={{ display: 'flex', gap: 10, fontSize: 12, opacity: 0.8, flexWrap: 'wrap' }}><span>Legitimidade: <b>{Math.round(st.legit * 100)}%</b> {st.legit < 0.4 ? '(o governo vai bem nessa área)' : ''}</span>{st.ativo && <span>termina em {Math.max(0, Math.ceil((st.fim - now) / 3_600_000))} h</span>}{st.vitoria && <span style={{ color: '#fb923c' }}>Impacto na aprovação: −{st.dano.toFixed(1)}</span>}{mv.respondida && <span>✔ governo respondeu</span>}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {st.ativo && !meu && !souAlvo && <Btn primario disabled={busy || feito} onClick={() => void apoiar()}>{feito ? '✔ Você apoiou' : `${t.emoji} Apoiar`}</Btn>}
        {souAlvo && st.ativo && !mv.respondida && <Btn onClick={onResponder}>🗣️ Responder oficialmente</Btn>}
        {meu && <Btn onClick={() => { if (confirm('Encerrar este movimento?')) void encerrarMovimento(ELECTION_ID, mv.id); }}>Encerrar</Btn>}
      </div>
    </article>
  );
}
/** cidadão cria um movimento (animado e avaliado pelo motor: motivo bem escrito e coerente com o desempenho real do governo pesa mais) */
export function NovoMovimento({ ms, uid, vivos, onClose }: { ms: Mandato[]; uid: string; vivos: { m: Mandato; e: Estado }[]; onClose: () => void }) {
  const alvos = ms.filter((m) => m.uid !== uid), [alvo, setAlvo] = useState(alvos[0]?.uid ?? ''), [tipo, setTipo] = useState<TipoMov>('abaixo-assinado'), [area, setArea] = useState<Area>('economia'), [titulo, setTitulo] = useState(''), [motivo, setMotivo] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const e = vivos.find((v) => v.m.uid === alvo)?.e, ctx = useMemo(() => ({ tema: AREAS.find((a) => a.id === area)?.tema, objetivo: 'convocar' as const, min: 12, max: 90 }), [area]), a = avaliarTexto(motivo, ctx);
  const ok = !!alvo && titulo.trim().length >= 6 && motivo.trim().length >= 25 && !busy;
  const criar = async () => { setBusy(true); setErr(''); try { await criarMovimento(ELECTION_ID, uid, { alvo, tipo, titulo: titulo.trim().slice(0, 80), motivo: motivo.trim().slice(0, 500), area }); onClose(); } catch { setErr('Não foi possível criar o movimento.'); } setBusy(false); };
  return (
    <div className="jg-box" style={{ width: '100%', maxHeight: 'none' }}>
      <style>{JOGO_CSS}</style><h3 style={{ fontSize: 18, fontWeight: 800 }}>📣 Criar um movimento</h3>
      <label className="campo"><span className="campo__rotulo">Contra quem</span><select className="campo__selecao" value={alvo} onChange={(x) => setAlvo(x.target.value)}>{alvos.map((m) => <option key={m.uid} value={m.uid}>{nome(ms, m.uid)}</option>)}</select></label>
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>{(Object.keys(MOVS) as TipoMov[]).map((k) => <button key={k} className="jg-opt" aria-pressed={tipo === k} onClick={() => setTipo(k)}><b>{MOVS[k].emoji} {MOVS[k].rotulo}</b><div style={{ fontSize: 12, opacity: 0.75 }}>{MOVS[k].desc}</div></button>)}</div>
      <label className="campo"><span className="campo__rotulo">Sobre qual área</span><select className="campo__selecao" value={area} onChange={(x) => setArea(x.target.value as Area)}>{AREAS.map((x) => <option key={x.id} value={x.id}>{x.emoji} {x.rotulo}{e ? ` — situação ${Math.round(e.areas[x.id])}/100` : ''}</option>)}</select></label>
      {e && e.areas[area] > 62 && <p style={{ fontSize: 13, color: '#fbbf24' }}>⚠️ O governo está bem nessa área ({Math.round(e.areas[area])}/100): o movimento terá pouca legitimidade.</p>}
      <label className="campo"><span className="campo__rotulo">Título</span><input className="campo__entrada" value={titulo} maxLength={80} onChange={(x) => setTitulo(x.target.value)} placeholder="Ex.: Mais leitos já!" /></label>
      <TextoLive valor={motivo} onChange={setMotivo} ctx={ctx} rows={4} maxChars={500} compacto placeholder="Explique o motivo com fatos: o que está errado e o que você exige." />
      <small style={{ opacity: 0.7 }}>Nota do motor para o seu motivo: <b>{Math.round(a.nota * 100)}</b>. Motivo claro e coerente com a realidade do governo pesa mais.</small>
      {err && <p role="alert" style={{ color: '#f87171' }}>{err}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="botao" onClick={onClose}>Cancelar</button><Btn primario disabled={!ok} onClick={() => void criar()}>Lançar movimento</Btn></div>
    </div>
  );
}
/** o governante responde oficialmente a um movimento (reduz o estrago, se bem escrita) */
export function ResponderMov({ mv, uid, onClose }: { mv: Mov; uid: string; onClose: () => void }) {
  const [txt, setTxt] = useState(''), ctx = useMemo(() => ({ objetivo: 'acalmar' as const, min: 20, max: 100, tema: AREAS.find((a) => a.id === mv.area)?.tema }), [mv.area]);
  return (<div className="jg-box" style={{ width: '100%', maxHeight: 'none' }}><style>{JOGO_CSS}</style><h3 style={{ fontWeight: 800 }}>🗣️ Resposta oficial a “{mv.titulo}”</h3><TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={5} maxChars={280} compacto placeholder="Ouvimos as reivindicações e vamos…" /><div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="botao" onClick={onClose}>Cancelar</button><Btn primario disabled={txt.trim().length < 20} onClick={() => void responderMovimento(ELECTION_ID, uid, mv.id, txt).then(onClose)}>Publicar resposta</Btn></div></div>);
}
