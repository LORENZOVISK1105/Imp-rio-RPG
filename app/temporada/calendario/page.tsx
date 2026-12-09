'use client';
import Link from 'next/link';
import { blocksOf, daysOf, parseExtras, stageAt, STAGE_LABEL, type BlockId } from '@/lib/cronograma';
import { fmtDM, fmtDT } from '@/lib/calendarFmt';
import { useApuracao } from '@/lib/store';
import { Cabecalho, Cartao, Ico } from '@/components/ui2/kit';

const COR: Record<BlockId, string> = { registro: 'pre-campanha', campanha: 'campanha', votacao: 'turno', apuracao: 'mandato', posse: 'mandato', governanca: 'mandato', extra: 'campanha' };
const LEG: [BlockId, string][] = [['registro', 'Registro'], ['campanha', 'Campanha'], ['votacao', 'Urnas abertas'], ['apuracao', 'Apuração / posse'], ['governanca', 'Governança']];
/** CALENDÁRIO no padrão do Legado: grade de dias com as fases e a lista "dia a dia". As datas são as que o administrador marcou no Painel. */
export default function Calendario() {
  const { meta, now, engine } = useApuracao(), countEnd = engine?.config.schedule.countEnd, blocks = blocksOf(meta, parseExtras(meta?.extrasJson), countEnd), dias = daysOf(blocks, now);
  if (!meta || !blocks.length) return <><Cabecalho titulo="Calendário" /><Cartao><p>Nenhuma agenda definida ainda. Quando o administrador salvar as datas, o calendário aparece aqui.</p></Cartao></>;
  const faseDe = (b: typeof blocks) => (b.find((x) => x.id === 'apuracao' || x.id === 'posse') ?? b.find((x) => x.id === 'governanca') ?? b.find((x) => x.id === 'votacao') ?? b.find((x) => x.id === 'campanha') ?? b.find((x) => x.id === 'registro') ?? b[0])?.id;
  return (
    <>
      <Cabecalho titulo="Calendário" acoes={<><Link className="botao" href="/eleicoes"><Ico id="i-grade" /> Resumo</Link><Link className="botao" href="/apuracao"><Ico id="i-grafico" /> Resultados</Link></>} />
      <Cartao rotulo={STAGE_LABEL[stageAt(meta, now, countEnd)]} titulo="Os marcos do evento">
        <ul className="temporada__legenda">{LEG.map(([id, nome]) => <li key={id} className={`temporada__legenda-item temporada__legenda-item--${COR[id]}`}><span className="temporada__amostra" aria-hidden="true" />{nome}</li>)}</ul>
        <ol className="temporada__grade">
          {dias.map((d, i) => { const f = faseDe(d.blocks); return (
            <li key={d.t} title={`${fmtDM(d.t)}${d.blocks.length ? ' · ' + d.blocks.map((b) => b.label).join(', ') : ''}`} className={`temporada__dia ${f ? `temporada__dia--${COR[f]}` : ''}${d.past ? ' temporada__dia--passado' : ''}${d.today ? ' temporada__dia--hoje' : ''}${d.blocks.some((b) => b.id === 'votacao' || b.id === 'posse') ? ' temporada__dia--marco' : ''}`}>
              <span className="temporada__dia-numero mono">{i + 1}</span><span className="visualmente-oculto">{fmtDM(d.t)}</span>
            </li>); })}
        </ol>
        <p className="temporada__nota">Dia 1 = {fmtDM(dias[0].t)}. A apuração não tem hora para terminar: a última urna é quem encerra.</p>
      </Cartao>
      <Cartao titulo="Dia a dia">
        <ol className="resumo-lidas">
          {blocks.map((b, i) => { const passado = (b.to ?? b.from) < now, agora = b.from <= now && (b.to ?? b.from) >= now; return (
            <li key={i}><div style={{ display: 'grid', gap: 2, padding: '8px 0', opacity: passado ? 0.65 : 1 }}>
              <b><span className="mono" style={{ marginRight: 10 }}>{fmtDM(b.from)}</span>{b.label}{agora && <span className="etiqueta etiqueta--sucesso" style={{ marginLeft: 8 }}>Agora</span>}</b>
              <small>{b.desc}</small><small className="mono">{fmtDT(b.from)}{b.to ? ` → ${fmtDT(b.to)}` : ''}</small>
            </div></li>); })}
        </ol>
      </Cartao>
    </>
  );
}
