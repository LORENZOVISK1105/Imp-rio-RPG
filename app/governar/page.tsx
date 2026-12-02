'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useDirectory } from '@/lib/data';
import { useGovernos } from '@/lib/govData';
import { AREAS, defDe, movimento, situacoes, type Situacao } from '@/lib/jogo/governo';
import { useApuracao } from '@/lib/store';
import { useEco } from '@/lib/useEco';
import { Aviso, Cabecalho, Cartao, Vazio } from '@/components/ui2/kit';
import { Barra, JOGO_CSS, Cronometro } from '@/components/jogo/kit';
import { Resolver } from '@/components/governo/Resolver';
import { CartaoMovimento, NovoMovimento, ResponderMov } from '@/components/governo/Movimentos';

const Gauge = ({ v, label, cor }: { v: number; label: string; cor: string }) => { const r = 54, c = Math.PI * r, f = Math.max(0, Math.min(1, v / 100)); return (
  <div style={{ display: 'grid', placeItems: 'center' }}><svg viewBox="0 0 140 84" width="100%" style={{ maxWidth: 190 }} role="img" aria-label={`${label}: ${v.toFixed(0)}%`}><path d="M16 74 A54 54 0 0 1 124 74" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="12" strokeLinecap="round" /><path d="M16 74 A54 54 0 0 1 124 74" fill="none" stroke={cor} strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - f)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)' }} /><text x="70" y="64" textAnchor="middle" fontSize="26" fontWeight="800" fill="currentColor">{v.toFixed(0)}%</text></svg><small style={{ opacity: 0.75, marginTop: -6 }}>{label}</small></div>); };
type Aba = 'meu' | 'governos' | 'movs';

/** GOVERNAR — situações com prazo, decisões, orçamento, pronunciamentos e movimentos dos cidadãos. Tudo é avaliado pelo motor e muda aprovação, economia e manifestações. */
export default function Governar() {
  const { user } = useAuth(), { now } = useApuracao(), eco = useEco(), dir = useDirectory(true), ind = eco.ctx?.w.ind, jogadores = Math.max(10, dir.length), { parsed, vivos, loaded } = useGovernos(now || Date.now(), ind, jogadores);
  const meu = vivos.find((v) => v.m.uid === user?.uid), [aba, setAba] = useState<Aba>('meu'), [sit, setSit] = useState<Situacao | null>(null), [novo, setNovo] = useState(false), [resp, setResp] = useState<string | null>(null);
  const t = now || Date.now(), mine = parsed.respostas[user?.uid ?? ''] ?? [], anteriores = mine.map((r) => r.txt).filter((x): x is string => !!x).slice(-6);
  const movs = useMemo(() => parsed.movs.map((m) => ({ m, v: vivos.find((x) => x.m.uid === m.alvo) })).sort((a, b) => b.m.at - a.m.at), [parsed.movs, vivos]);
  const atual = aba === 'meu' && !meu ? 'governos' : aba;
  const hist = useMemo(() => { if (!meu) return []; const done = new Set(mine.map((r) => r.sid)); return situacoes(meu.m, t, parsed.cfg).filter((s) => s.abre <= t && (done.has(s.id) || s.prazo <= t)).map((s) => ({ s, r: mine.find((r) => r.sid === s.id) })).reverse().slice(0, 12); }, [meu, mine, t, parsed.cfg]);
  const contraMim = movs.filter((x) => x.m.alvo === user?.uid);
  return (
    <>
      <style>{JOGO_CSS}</style>
      <Cabecalho titulo="Governar" acoes={<Link className="botao" href="/gabinete">Gabinete (atos)</Link>} />
      <div role="tablist" aria-label="Seções" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0 12px' }}>{([['meu', '🏛️ Meu governo'], ['governos', '📊 Governos'], ['movs', `📣 Movimentos${movs.filter((x) => movimento(x.m, x.v?.e.areas ?? ({} as never), t, jogadores).ativo).length ? ` (${movs.length})` : ''}`]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={atual === k} className="jg-chip" aria-pressed={atual === k} onClick={() => setAba(k)} disabled={k === 'meu' && !meu}>{l}</button>)}</div>
      {!loaded && <Vazio>Carregando os governos…</Vazio>}
      {loaded && !vivos.length && <Aviso tipo="info">Ainda não há governo em exercício. Quando a apuração terminar, os eleitos (presidente, governadores e senadores) tomam posse aqui e precisam governar de verdade: situações chegam com prazo, e quem não responde é punido.</Aviso>}
      {atual === 'meu' && meu && (
        <div style={{ display: 'grid', gap: 14 }}>
          <Cartao titulo={`${meu.m.name} · ${meu.m.cargo}${meu.m.uf ? ` ${meu.m.uf}` : ''}`} rotulo="Seu governo agora">
            <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', alignItems: 'center' }}>
              <Gauge v={meu.e.aprovacao} label="Aprovação" cor={meu.e.aprovacao >= 50 ? '#22c55e' : meu.e.aprovacao >= 35 ? '#eab308' : '#ef4444'} /><Gauge v={meu.e.rejeicao} label="Rejeição" cor="#f87171" />
              <div style={{ display: 'grid', gap: 4, fontSize: 14 }}><span>Respondidas: <b>{meu.e.respondidas}</b></span><span style={{ color: meu.e.omissoes ? '#f87171' : undefined }}>Omissões: <b>{meu.e.omissoes}</b></span><span>Pendentes: <b>{meu.e.pendentes.length}</b></span>{meu.e.protesto > 0 && <span style={{ color: '#fb923c' }}>📣 Protestos: −{meu.e.protesto.toFixed(1)}</span>}</div>
            </div>
            {meu.e.omissoes > 0 && <Aviso tipo="alerta">Você deixou {meu.e.omissoes} situação(ões) sem resposta no prazo. Cada omissão derruba a área e a aprovação. Governar é responder.</Aviso>}
          </Cartao>
          <Cartao titulo="Áreas do governo" rotulo="Situação de 0 a 100">
            <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' }}>{AREAS.map((a) => <Barra key={a.id} rotulo={`${a.emoji} ${a.rotulo}`} v={meu.e.areas[a.id] / 100} />)}</div>
            {ind && <small style={{ opacity: 0.7 }}>Economia do país agora: inflação {ind.inflacao.toFixed(1)}% · desemprego {ind.desemprego.toFixed(1)}% · PIB {ind.pib.toFixed(1)}%. A sua gestão muda esses números mês a mês.</small>}
          </Cartao>
          <Cartao titulo={`Situações pendentes (${meu.e.pendentes.length})`} rotulo="Responda antes do prazo">
            {!meu.e.pendentes.length ? <Vazio>Nada pendente agora. Novas situações chegam a cada {Math.round(parsed.cfg.turnoMs / 3_600_000)} h.</Vazio> : <div style={{ display: 'grid', gap: 8 }}>{meu.e.pendentes.map((s) => { const d = defDe(s.defId)!, rest = Math.max(0, (s.prazo - t) / 1000); return (
              <button key={s.id} className="jg-opt" onClick={() => setSit(s)} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 12, alignItems: 'center', borderColor: rest < 3600 ? '#ef4444' : undefined }}><span style={{ fontSize: 30 }}>{AREAS.find((a) => a.id === d.area)?.emoji}</span><span><b>{d.titulo}</b><div style={{ fontSize: 12, opacity: 0.75 }}>{'🔥'.repeat(d.gravidade)} {d.mec === 'decisao' ? 'Decisão' : d.mec === 'pronunciamento' ? 'Pronunciamento' : d.mec === 'orcamento' ? 'Orçamento' : 'Sala de crise'}</div></span><Cronometro total={(s.prazo - s.abre) / 1000} restante={rest} tam={58} /></button>); })}</div>}
          </Cartao>
          {contraMim.length > 0 && <Cartao titulo="Movimentos contra o seu governo" rotulo="Responda ou o desgaste cresce"><div style={{ display: 'grid', gap: 10 }}>{contraMim.map(({ m }) => <CartaoMovimento key={m.id} mv={m} ms={parsed.mandatos} areas={meu.e.areas} now={t} jogadores={jogadores} meu={false} uid={user!.uid} souAlvo apoiou onResponder={() => setResp(m.id)} />)}</div></Cartao>}
          <Cartao titulo="Histórico" rotulo="Últimas situações">{!hist.length ? <Vazio>Sem histórico ainda.</Vazio> : <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>{hist.map(({ s, r }) => <li key={s.id} className="jg-card" style={{ gridTemplateColumns: '1fr auto', alignItems: 'center' }}><span><b>{defDe(s.defId)!.titulo}</b><div style={{ fontSize: 12, opacity: 0.75 }}>{r ? `Nota do motor ${Math.round(r.nota * 100)} · aprovação ${r.aprov >= 0 ? '+' : ''}${r.aprov.toFixed(1)}` : 'Omissão: sem resposta no prazo'}</div></span><span style={{ fontSize: 22 }}>{r ? (r.aprov >= 0 ? '✅' : '⚠️') : '⛔'}</span></li>)}</ul>}</Cartao>
        </div>)}
      {atual === 'governos' && (
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>{vivos.sort((a, b) => b.e.aprovacao - a.e.aprovacao).map(({ m, e }) => <Cartao key={m.uid} titulo={m.name} rotulo={`${m.cargo}${m.uf ? ` · ${m.uf}` : ''}`}><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}><Gauge v={e.aprovacao} label="Aprovação" cor={e.aprovacao >= 50 ? '#22c55e' : '#ef4444'} /><Gauge v={e.rejeicao} label="Rejeição" cor="#f87171" /></div><small style={{ opacity: 0.75 }}>{e.respondidas} respondidas · {e.omissoes} omissões · {e.pendentes.length} pendentes</small></Cartao>)}{!vivos.length && <Vazio>Nenhum governo em exercício.</Vazio>}</div>)}
      {atual === 'movs' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><p style={{ opacity: 0.8, maxWidth: 560 }}>Cidadãos podem se organizar contra decisões e governantes. Com apoio suficiente e motivo legítimo, o movimento derruba a aprovação do governo.</p><button className="botao botao--primario" style={{ minHeight: 44 }} disabled={!user || !parsed.mandatos.length} onClick={() => setNovo(true)}>📣 Criar movimento</button></div>
          {novo && user && <NovoMovimento ms={parsed.mandatos} uid={user.uid} vivos={vivos} onClose={() => setNovo(false)} />}
          {!movs.length && <Vazio>Nenhum movimento ainda.</Vazio>}
          {movs.map(({ m, v }) => <CartaoMovimento key={m.id} mv={m} ms={parsed.mandatos} areas={v?.e.areas ?? meu?.e.areas ?? ({ economia: 50, saude: 50, seguranca: 50, educacao: 50, ambiente: 50, social: 50, integridade: 50 })} now={t} jogadores={jogadores} meu={m.uid === user?.uid} uid={user?.uid ?? ''} souAlvo={m.alvo === user?.uid} apoiou={false} onResponder={() => setResp(m.id)} />)}
        </div>)}
      {sit && meu && user && <Resolver sit={sit} uid={user.uid} estado={meu.e} anteriores={anteriores} now={t} onClose={() => setSit(null)} />}
      {resp && user && (() => { const mv = parsed.movs.find((x) => x.id === resp); return mv ? <div className="jg-modal" onClick={() => setResp(null)}><div onClick={(e) => e.stopPropagation()} style={{ width: 'min(560px,100%)' }}><ResponderMov mv={mv} uid={user.uid} onClose={() => setResp(null)} /></div></div> : null; })()}
    </>
  );
}
