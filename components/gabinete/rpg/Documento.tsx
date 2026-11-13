'use client';
import { forwardRef, type ReactNode } from 'react';
import { KIND, numeral, type Ato } from '@/lib/gabinete';
import { CARGO_LABEL, MEDIDA, STATUS_LABEL, type Decisao, type Projeto, type StatusProj } from '@/lib/rpg';
import { Assinatura, Brasao, Carimbo } from './ui';

const ORG = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'República Federativa do Brasil';
const dataLonga = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
/** **negrito** e *itálico* simples dentro do texto do papel */
const rich = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith('*') && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : p));
const Medidas = ({ ids }: { ids?: string[] }) => (ids?.length ? <div className="rpg-papel__medidas" aria-label="Medidas">{ids.map((m) => MEDIDA[m] && <span key={m}>{MEDIDA[m].emoji} {MEDIDA[m].nome}</span>)}</div> : null);

/** Um ato publicado, na forma de papel timbrado, com a assinatura de próprio punho. */
export const PapelAto = forwardRef<HTMLDivElement, { ato: Ato; carimbo?: ReactNode; animar?: boolean }>(function PapelAto({ ato, carimbo, animar = true }, ref) {
  const k = KIND[ato.kind];
  return (
    <article className="rpg-papel" ref={ref} aria-label={numeral(ato)} style={animar ? undefined : { animation: 'none' }}>
      <header className="rpg-papel__cab"><Brasao /><b>{ORG}</b><small>Gabinete · {ato.by.cargo}</small></header>
      <h2>{k.emoji} {ato.title}</h2><div className="rpg-papel__num">{numeral(ato)}</div>
      {ato.ementa && <p className="rpg-papel__ementa">{ato.ementa}</p>}
      {ato.body && ato.body.split(/\n{2,}/).map((p, i) => <p key={i}>{rich(p.replace(/^> ?/, ''))}</p>)}
      {ato.articles.filter((a) => a.trim()).map((a, i) => <p className="rpg-papel__art" key={i}><b>Art. {i + 1}º</b> {a}</p>)}
      {ato.pessoa && <p><b>{ato.pessoa.name}</b> — {ato.pessoa.cargo}</p>}
      {ato.vigencia && <p><i>Vigência: {ato.vigencia}</i></p>}
      <Medidas ids={ato.medidas} />
      <footer className="rpg-papel__rodape">
        <div className="rpg-papel__data">Brasília, {dataLonga(ato.at)}.</div>
        {carimbo}
        {ato.assinatura ? <Assinatura a={ato.assinatura} animar={animar} /> : <span className="rpg-papel__data">{ato.by.name}<br />{ato.by.cargo}</span>}
      </footer>
    </article>
  );
});

/** Um projeto de lei (ou ofício) como papel: o autor assina embaixo; se já houve decisão, o selo e a assinatura de quem decidiu aparecem. */
export const PapelProjeto = forwardRef<HTMLDivElement, { p: Projeto; d?: Decisao; st?: StatusProj; animar?: boolean; children?: ReactNode }>(function PapelProjeto({ p, d, st, animar = true, children }, ref) {
  const ofi = p.tipo === 'oficio', sl = st ? STATUS_LABEL[st] : null;
  return (
    <article className="rpg-papel" ref={ref} aria-label={p.titulo} style={animar ? undefined : { animation: 'none' }}>
      <header className="rpg-papel__cab"><Brasao /><b>{ofi ? `Ofício do Governo de ${p.autor.uf ?? ''}` : 'Congresso Nacional'}</b><small>{ofi ? 'Ao Excelentíssimo Senhor Presidente da República' : `${CARGO_LABEL[p.autor.cargo]}${p.autor.uf ? ` · ${p.autor.uf}` : ''}`}</small></header>
      <h2>{ofi ? '📨' : '📘'} {p.titulo}</h2><div className="rpg-papel__num">{ofi ? 'Ofício' : 'Projeto de Lei'} · {p.autor.name}</div>
      {p.ementa && <p className="rpg-papel__ementa">{p.ementa}</p>}
      {ofi && p.pedido && <p>{p.pedido}</p>}
      {p.artigos.filter((a) => a.trim()).map((a, i) => <p className="rpg-papel__art" key={i}><b>Art. {i + 1}º</b> {a}</p>)}
      {p.justificativa && <><p style={{ marginTop: 12 }}><b>Justificação.</b> {p.justificativa}</p></>}
      <Medidas ids={p.medidas} />
      <footer className="rpg-papel__rodape">
        <div className="rpg-papel__data">Brasília, {dataLonga(p.at)}.</div>
        {st && st !== 'aguardando' && sl && <Carimbo cor={st === 'sancionada' || st === 'sancionada_tacita' || st === 'atendido' ? 'verde' : st === 'derrubada' ? 'azul' : 'verm'}>{sl.t.split(' ').slice(0, 2).join(' ')}</Carimbo>}
        <Assinatura a={p.assinatura} animar={animar} />
      </footer>
      {d && <section style={{ marginTop: 16, paddingTop: 10, borderTop: '1px dashed rgba(28,36,51,.4)' }}>
        <p><b>{d.tipo === 'sancionou' ? 'Sanção' : d.tipo === 'vetou' ? 'Veto' : d.tipo === 'atendeu' ? 'Resposta: pedido atendido' : 'Resposta: pedido negado'}</b> — {d.by.name}</p>
        {d.razoes && <p><i>{d.razoes}</i></p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Assinatura a={d.assinatura} animar={animar} /></div>
      </section>}
      {children}
    </article>
  );
});
