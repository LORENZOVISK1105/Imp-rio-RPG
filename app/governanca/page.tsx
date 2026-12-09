'use client';
import Link from 'next/link';
import { Fichas, LinhaDoTempo } from '@/components/Contagens';
import { Cabecalho, Cartao, grade } from '@/components/ui2/kit';
import { marcosDe } from '@/lib/contagem';
import { useAtos, useGoverno } from '@/lib/data';
import { fmtDM } from '@/lib/calendarFmt';
import { govWindow, parseExtras, stageAt, STAGE_LABEL } from '@/lib/cronograma';
import { ELECTION_ID } from '@/lib/firebase';
import { useApuracao } from '@/lib/store';
import { useRelogio } from '@/lib/useTempo';
import { useNews } from '@/lib/useEco';

const ATIVIDADES: { href: string; icone: string; titulo: string; texto: string; quem: 'governo' | 'todos' }[] = [
  { href: '/gabinete', icone: '🏛️', titulo: 'Atos e decretos', texto: 'O governante publica decretos, leis e nomeações no Diário Oficial.', quem: 'governo' },
  { href: '/governar', icone: '⚙️', titulo: 'Governar', texto: 'Orçamento, crises, movimentos e a aprovação do governo.', quem: 'governo' },
  { href: '/diario', icone: '📜', titulo: 'Diário Oficial', texto: 'Tudo o que o governo publicou, com número e data.', quem: 'todos' },
  { href: '/eco/trabalho', icone: '💼', titulo: 'Trabalho e negócios', texto: 'Turnos, a sua empresa e a Mesa de Operações (alto risco, alto prêmio).', quem: 'todos' },
  { href: '/eco/bolsa', icone: '📈', titulo: 'Bolsa e banco', texto: 'Invista, poupe, financie. Os juros e a inflação mexem no seu bolso.', quem: 'todos' },
  { href: '/eco/bens', icone: '🏠', titulo: 'Bens e moradia', texto: 'Compre casa, carro e negócios; o patrimônio conta no ranking.', quem: 'todos' },
  { href: '/eco/mercado', icone: '🏆', titulo: 'Ranking e mercado', texto: 'Quem está enriquecendo? Veja o ranking de patrimônio.', quem: 'todos' },
  { href: '/eleicoes/pesquisas', icone: '📊', titulo: 'Pesquisas de aprovação', texto: 'Como o povo avalia o governo e o que vem por aí.', quem: 'todos' },
];

/** GOVERNANÇA — o hiato entre eleições: o RP segue ativo (governo, cidadãos, notícias) com a contagem para as próximas eleições. */
export default function Governanca() {
  const { meta, now, engine } = useApuracao(), countEnd = engine?.config.schedule.countEnd, st = stageAt(meta, now, countEnd), jan = govWindow(meta, countEnd), marcos = marcosDe(meta, parseExtras(meta?.extrasJson), countEnd).filter((m) => m.at > (jan?.from ?? 0) - 1 || m.grupo === 'governanca');
  const governo = useGoverno(ELECTION_ID), atos = useAtos(ELECTION_ID), noticias = useNews(8), { r } = useRelogio(now), ativa = st === 'governanca', pct = jan ? Math.min(1, Math.max(0, (now - jan.from) / Math.max(1, jan.to - jan.from))) : 0;
  const diasRest = jan ? Math.max(0, Math.ceil((jan.to - now) / 86_400_000)) : 0;
  return (
    <>
      <Cabecalho titulo="Governança" />
      {!jan && <Cartao titulo="Sem período de governança"><p>O administrador ainda não marcou até quando o RP segue ativo antes da próxima eleição. Ao salvar o campo “Fim da governança” nas datas do evento, esta página ganha vida.</p></Cartao>}
      {jan && (
        <section className={`gov-hero${ativa ? '' : ' gov-hero--off'}`}>
          <div className="gov-hero__brilho" aria-hidden="true" />
          <small className="gov-hero__rotulo">{STAGE_LABEL[st]}</small>
          <h2 className="gov-hero__titulo">{ativa ? 'Próximas eleições em' : st === 'novo_ciclo' ? 'O hiato terminou' : 'A governança ainda não começou'}</h2>
          {ativa ? <Fichas ate={jan.to} agora={now} grande /> : st === 'novo_ciclo' ? <p>O administrador vai marcar as datas do próximo ciclo eleitoral. Fique de olho no Resumo.</p> : <p>Ela começa depois da posse, em {fmtDM(jan.from)}.</p>}
          <div className="gov-hero__barra" aria-hidden="true"><i style={{ width: `${(pct * 100).toFixed(1)}%` }} /></div>
          <div className="gov-hero__pe"><span>{fmtDM(jan.from)} → {fmtDM(jan.to)}</span><span>{ativa ? `faltam ${diasRest} dia${diasRest === 1 ? '' : 's'}` : ''}{r ? ` · ${r.label}` : ''}</span></div>
        </section>
      )}
      <div style={grade(320)}>
        <Cartao titulo="Quem governa" rotulo="Mandato">
          {governo ? <p><b>{governo.name}</b><br /><small>{governo.office} · desde {fmtDM(governo.since)}</small></p> : <p>Ainda não há governante empossado.</p>}
          {atos && atos.length > 0 && <p className="mono" style={{ marginTop: 8, opacity: 0.75, fontSize: 12 }}>{atos.length} ato{atos.length === 1 ? '' : 's'} publicado{atos.length === 1 ? '' : 's'} · o último: {atos[0].title}</p>}
        </Cartao>
        <Cartao titulo="Notícias do RP" rotulo="Agora">
          {noticias.length ? <ul className="gov-noticias">{noticias.slice(0, 6).map((n) => <li key={n.k}>{n.text}</li>)}</ul> : <p>Nenhuma notícia ainda. Quando alguém fechar um negócio, comprar um bem ou fizer barulho, aparece aqui.</p>}
        </Cartao>
      </div>
      <Cartao titulo="O que fazer agora" rotulo="Governantes e cidadãos">
        <div className="gov-atividades">
          {ATIVIDADES.map((a) => <Link key={a.href} href={a.href} className="gov-ativ"><span className="gov-ativ__ico" aria-hidden="true">{a.icone}</span><b>{a.titulo}</b>{a.quem === 'governo' && <em>governo</em>}<small>{a.texto}</small></Link>)}
        </div>
      </Cartao>
      {jan && <Cartao titulo="Linha do tempo" rotulo="Do mandato às próximas eleições"><LinhaDoTempo marcos={marcos} agora={now} /></Cartao>}
    </>
  );
}
