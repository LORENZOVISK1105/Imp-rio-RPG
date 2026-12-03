'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** Pecinhas no padrão do Legado (mesmas classes do CSS original). */
export const Ico = ({ id, cls = 'icone' }: { id: string; cls?: string }) => <svg aria-hidden="true" className={cls} focusable="false"><use href={`#${id}`} /></svg>;
export function Cabecalho({ trilha, titulo, acoes }: { trilha?: { href: string; label: string }; titulo: string; acoes?: ReactNode }) {
  return (
    <header className="tela__cabecalho">
      <div className="tela__cabecalho-texto">{trilha && <p className="tela__trilha"><Link className="tela__voltar" href={trilha.href}><Ico id="i-chevron-esquerda" /><span>{trilha.label}</span></Link></p>}<h1 className="tela__titulo">{titulo}</h1></div>
      {acoes && <div className="tela__acoes">{acoes}</div>}
    </header>
  );
}
export const Cartao = ({ titulo, rotulo, acao, children, destaque, style }: { titulo?: string; rotulo?: string; acao?: ReactNode; children: ReactNode; destaque?: boolean; style?: React.CSSProperties }) => (
  <section className={`cartao-jogo${destaque ? ' cartao-jogo--destaque' : ''}`} style={style}>
    {(titulo || rotulo) && <header className="cartao-jogo__cabecalho"><div>{rotulo && <p className="rotulo">{rotulo}</p>}{titulo && <h2 className="cartao-jogo__titulo">{titulo}</h2>}</div>{acao}</header>}
    <div className="cartao-jogo__corpo">{children}</div>
  </section>
);
export const Campo = ({ rotulo, ajuda, erro, children }: { rotulo: string; ajuda?: string; erro?: string; children: ReactNode }) => (
  <label className={`campo${erro ? ' campo--com-erro' : ''}`}><span className="campo__rotulo">{rotulo}</span><span className="campo__controle">{children}</span>{ajuda && <small className="campo__ajuda">{ajuda}</small>}{erro && <small className="campo__erro">{erro}</small>}</label>
);
export const Aviso = ({ tipo = 'info', children }: { tipo?: 'info' | 'sucesso' | 'alerta' | 'erro'; children: ReactNode }) => <div className={`aviso${tipo === 'info' ? '' : ` aviso--${tipo}`}`} role={tipo === 'erro' ? 'alert' : 'status'} style={{ margin: '8px 0' }}><span className="aviso__texto">{children}</span></div>;
export const Vazio = ({ icone = 'i-info', children }: { icone?: string; children: ReactNode }) => <p className="notificacoes__vazio" style={{ padding: '24px 8px' }}><Ico id={icone} /><span>{children}</span></p>;
export const Retrato = ({ src, nome, tam = 'grande' }: { src?: string; nome: string; tam?: 'pequeno' | 'grande' | 'enorme' }) => (
  <span className={`retrato retrato--${tam}`}>{src ? <img className="retrato__imagem" src={src} alt={`Foto de ${nome}`} width={200} height={200} referrerPolicy="no-referrer" /> : <span className="retrato__iniciais" aria-hidden="true">{(nome || '?').trim().slice(0, 2).toUpperCase()}</span>}</span>
);
export const grade = (min = 260): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))`, gap: 12 });

/** Abas do GABINETE: "Atos e decretos" e "Governar" são duas telas da mesma área (o menu principal só tem o Gabinete). */
export function GabineteAbas({ atual }: { atual: 'atos' | 'governar' }) {
  return (
    <nav className="abas" role="tablist" aria-label="Áreas do Gabinete" style={{ marginBottom: 4, maxWidth: '100%', overflowX: 'auto' }}>
      <Link role="tab" aria-selected={atual === 'atos'} className="abas__aba" href="/gabinete">🏛️ Atos e decretos</Link>
      <Link role="tab" aria-selected={atual === 'governar'} className="abas__aba" href="/governar">⚙️ Governar</Link>
    </nav>
  );
}
