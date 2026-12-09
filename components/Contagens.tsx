'use client';
import { fmtDT } from '@/lib/calendarFmt';
import { dois, entreMarcos, partes, statusMarco, type Marco } from '@/lib/contagem';

/** Quatro "fichas" (dias · horas · minutos · segundos) com a contagem regressiva até `at`. */
export function Fichas({ ate, agora, grande }: { ate: number; agora: number; grande?: boolean }) {
  const p = partes(ate - agora), itens: [string, number][] = [['dias', p.d], ['horas', p.h], ['min', p.m], ['seg', p.s]];
  return (
    <div className={`fichas${grande ? ' fichas--grande' : ''}`} role="timer" aria-label={`Faltam ${p.d} dias, ${p.h} horas, ${p.m} minutos e ${p.s} segundos`}>
      {itens.map(([r, v]) => <div key={r} className="ficha"><b key={v} className="ficha__n">{dois(v)}</b><small>{r}</small></div>)}
    </div>
  );
}

/** O grande destaque: o próximo marco, a contagem em fichas e a barra de progresso desde o marco anterior. */
export function ContagemHero({ marcos, agora, vazio }: { marcos: Marco[]; agora: number; vazio?: string }) {
  const { prev, next, pct } = entreMarcos(marcos, agora);
  if (!next) return <div className="contagem-hero contagem-hero--vazio"><p>{vazio ?? 'Não há mais marcos à frente.'}</p></div>;
  return (
    <div className="contagem-hero">
      <div className="contagem-hero__brilho" aria-hidden="true" />
      <small className="contagem-hero__rotulo">PRÓXIMO MARCO</small>
      <h3 className="contagem-hero__titulo"><span aria-hidden="true">{next.icone}</span> {next.label}</h3>
      <Fichas ate={next.at} agora={agora} grande />
      <div className="contagem-hero__barra" aria-hidden="true"><i style={{ width: `${(pct * 100).toFixed(1)}%` }} /></div>
      <div className="contagem-hero__pe"><span>{prev ? `desde: ${prev.label}` : 'início do evento'}</span><span className="mono">{fmtDT(next.at)}</span></div>
    </div>
  );
}

/** Linha do tempo com TODOS os marcos: feitos, o próximo (com mini contagem) e os que ainda vêm. */
export function LinhaDoTempo({ marcos, agora }: { marcos: Marco[]; agora: number }) {
  if (!marcos.length) return null;
  return (
    <ol className="linha-tempo">
      {marcos.map((m) => {
        const st = statusMarco(m, marcos, agora), p = partes(m.at - agora);
        return (
          <li key={m.id} className={`linha-tempo__item linha-tempo__item--${st}`}>
            <span className="linha-tempo__ponto" aria-hidden="true">{st === 'feito' ? '✓' : m.icone}</span>
            <div className="linha-tempo__corpo">
              <b>{m.label}</b><small className="mono">{fmtDT(m.at)}</small>
            </div>
            <span className="linha-tempo__quando mono">{st === 'feito' ? 'concluído' : p.d > 0 ? `em ${p.d}d ${dois(p.h)}h` : `em ${dois(p.h)}:${dois(p.m)}:${dois(p.s)}`}</span>
          </li>
        );
      })}
    </ol>
  );
}
