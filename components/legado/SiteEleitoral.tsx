'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { buildCalendar } from '@/lib/calendar';
import { useApuracao } from '@/lib/store';
import { BRAND_LOGO, ORG_NAME } from '@/components/apuracao/ResultsBoard';

/**
 * Moldura do "site eleitoral" do Legado (classe res + sel): faixa do órgão, topo com a marca e o menu da seção, filtros, corpo e rodapé.
 * É a mesma moldura das páginas Candidatos, Pesquisas, Partidos e Calendário; o que muda é o menu e o miolo.
 */
export interface SiteItem { label: string; href: string }
export function SiteEleitoral({ orgao, titulo: tituloProp, direita, menu, atual, filtros, rodape, rodapeDireita, children }: { orgao?: string; titulo?: string; direita?: ReactNode; menu?: SiteItem[]; atual?: string; filtros?: ReactNode; rodape: string; rodapeDireita?: string; children: ReactNode }) {
  const { meta, now } = useApuracao(), cal = buildCalendar(meta, now);
  const ano = meta ? new Date(meta.voteStart).getFullYear() : new Date(now).getFullYear(), titulo = tituloProp ?? cal?.title ?? 'Eleição';
  return (
    <div className="res sel">
      <div className="res__faixa">
        <span className="res__orgao">{orgao ?? ORG_NAME}</span>
        <span className="res__faixa-direita">{direita && <><span className="res__ao-vivo"><span className="res__ponto" aria-hidden="true" /></span><span className="res__divisor" aria-hidden="true">|</span><span>{direita}</span></>}</span>
      </div>
      <header className="res__topo">
        <Link className="res__marca" href="/apuracao" aria-label={`Eleições ${ano}`}>
          {BRAND_LOGO ? <img src={BRAND_LOGO} alt={titulo} style={{ height: 44, width: 'auto' }} /> : <>
            <span className="res__marca-eleicoes" aria-hidden="true">EL<i />IÇÕES</span><span className="res__marca-ano">{ano}</span><span className="res__marca-lema">{process.env.NEXT_PUBLIC_RES_LEMA?.trim() || '#VOTONADEMOCRACIA'}</span></>}
        </Link>
        <p className="res__eleicao">{tituloProp || /^elei/i.test(titulo) ? '' : 'Eleição '}<b>{titulo}</b></p>
        {menu && <nav className="res__menu" aria-label="Páginas desta seção">{menu.map((m) => <Link key={m.href + m.label} className="res__menu-item" href={m.href} aria-current={atual === m.label ? 'page' : undefined}>{m.label}</Link>)}</nav>}
      </header>
      {filtros && <div className="res__filtros">{filtros}</div>}
      <div className="res__corpo"><section className="res__pagina">{children}</section></div>
      <footer className="res__rodape"><span>{rodape}</span><span>{rodapeDireita ?? `Dia ${cal?.today ?? '—'} da temporada`}</span></footer>
    </div>
  );
}
