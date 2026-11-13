'use client';
import { INSTITUTE } from '@/lib/polls';
import { AVALIACAO, type Approval } from '@/lib/survey';
import { InstLogo } from '@/components/elections/parts';

const COR: Record<string, string> = { otimo: '#16a34a', bom: '#4ade80', regular: '#facc15', ruim: '#fb923c', pessimo: '#ef4444' };
const pc = (v: number) => v.toFixed(1).replace('.', ',') + '%';
/** Resultado de uma pesquisa de APROVAÇÃO DO GOVERNO no mesmo cartão das pesquisas (barra empilhada ótimo→péssimo, aprova × desaprova, maior preocupação). */
export function ApprovalCard({ a, previous }: { a: Approval; previous?: Approval }) {
  const inst = INSTITUTE[a.instituteId], d = previous ? a.aprova - previous.aprova : 0;
  return (
    <article className="lg-card" style={{ padding: 16, display: 'grid', gap: 12 }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{inst && <InstLogo id={inst.id} name={inst.name} size={34} />}<div style={{ flex: 1 }}><b>{a.title}</b><p className="lg-mono" style={{ marginTop: 2 }}>{inst?.name} · {a.n.toLocaleString('pt-BR')} entrevistas · margem ±{a.margin.toFixed(1).replace('.', ',')} p.p. · {new Date(a.createdAt).toLocaleDateString('pt-BR')}</p></div></header>
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div><p className="lg-mono">APROVA</p><b style={{ fontSize: 40, color: '#4ade80' }} className="mono">{pc(a.aprova)}</b>{previous && <small style={{ marginLeft: 6, color: d >= 0 ? '#4ade80' : '#f87171' }}>{d >= 0 ? '▲' : '▼'} {Math.abs(d).toFixed(1).replace('.', ',')}</small>}</div>
        <div><p className="lg-mono">DESAPROVA</p><b style={{ fontSize: 40, color: '#f87171' }} className="mono">{pc(a.desaprova)}</b></div>
        <div><p className="lg-mono">NÃO SABE</p><b style={{ fontSize: 40, opacity: 0.6 }} className="mono">{pc(a.ns)}</b></div>
      </div>
      <div><p className="lg-mono" style={{ marginBottom: 4 }}>AVALIAÇÃO DO GOVERNO</p>
        <div style={{ display: 'flex', height: 26, borderRadius: 6, overflow: 'hidden' }} role="img" aria-label="Distribuição da avaliação">{AVALIACAO.map(([k, l]) => <span key={k} title={`${l}: ${pc(a.aval[k])}`} style={{ width: `${a.aval[k]}%`, background: COR[k], transition: 'width 1s' }} />)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6, fontSize: 12 }}>{AVALIACAO.map(([k, l, e]) => <span key={k}><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: COR[k], marginRight: 4 }} />{e} {l} <b className="mono">{pc(a.aval[k])}</b></span>)}</div></div>
      {a.temas.length > 0 && <div><p className="lg-mono" style={{ marginBottom: 4 }}>O QUE MAIS PREOCUPA</p>{a.temas.map((t) => <div key={t.tema} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 50px', gap: 8, alignItems: 'center', fontSize: 12 }}><span>{t.tema}</span><span style={{ height: 6, background: 'rgba(255,255,255,.1)', borderRadius: 3, overflow: 'hidden' }}><span style={{ display: 'block', width: `${t.pct}%`, height: '100%', background: '#60a5fa' }} /></span><b className="mono">{pc(t.pct)}</b></div>)}</div>}
    </article>
  );
}
