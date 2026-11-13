'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * CSS ORIGINAL do Legado (copiado de /static/css do site, ficam em public/legado/static/css). É só carregado nas telas do tema "legado":
 * as <link> existem enquanto este componente está na tela e somem quando se sai dele — o Urna, o Blue e o Admin não herdam nada.
 * A ordem é a mesma do <head> do Legado (base → componentes → jogo → página).
 */
const BASE = '/legado/static/css/';
const COMMON = ['base.css', ...['botao', 'abas', 'campo', 'selecao', 'calendario', 'dialogo', 'aviso', 'etiqueta', 'tabela', 'sanfona', 'dica', 'hemiciclo', 'recibo', 'carrossel', 'contagem', 'retrato', 'video', 'voto', 'escolha', 'deslizante', 'mapa-com-zoom', 'documentos', 'mapa-de-cidades'].map((n) => `componentes/${n}.css`), 'paginas/jogo.css', 'componentes/mencoes.css', 'paginas/jogo-novidade.css'];
/** CSS próprio de cada tela (o <link> a mais que o Legado põe só naquela página). */
const PAGE: [RegExp, string[]][] = [
  [/^\/apuracao/, ['paginas/jogo-apuracao.css']],
  [/^\/temporada/, ['paginas/jogo-temporada.css', 'paginas/jogo-resumo.css']],
  [/^\/diario/, ['paginas/jogo-resumo.css', 'paginas/jogo-diario-oficial.css']],
  [/^\/campanha/, ['paginas/jogo-resumo.css', 'paginas/jogo-campanha.css']],
  [/^\/eco/, ['paginas/jogo-resumo.css', 'paginas/jogo-carteira.css', 'paginas/jogo-bancos.css', 'paginas/jogo-bolsa.css', 'paginas/jogo-vida.css', 'paginas/jogo-empresa.css', 'paginas/jogo-rankings.css', 'paginas/jogo-indicadores.css']],
  [/^\/eleicoes\/pesquisas/, ['paginas/jogo-apuracao.css', 'paginas/jogo-site-eleitoral.css', 'paginas/jogo-pesquisas.css']],
  [/^\/eleicoes\/candidatos/, ['paginas/jogo-apuracao.css', 'paginas/jogo-site-eleitoral.css']],
  [/^\/(eleicoes$|gabinete|perfil|candidatura|admin|urna)/, ['paginas/jogo-resumo.css', 'paginas/jogo-perfil.css']],
];
export const pageCss = (path: string) => PAGE.find(([re]) => re.test(path))?.[1] ?? [];

export function LegadoCss({ path, children }: { path: string; children: ReactNode }) {
  const files = [...COMMON, ...pageCss(path)], box = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false);
  // o conteúdo só aparece quando TODO o CSS chegou: sem o "pisca" de tela sem estilo ao entrar vindo de outra área
  useEffect(() => {
    const links = Array.from(box.current?.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]') ?? []);
    let alive = true;
    Promise.all(links.map((l) => (l.sheet ? Promise.resolve() : new Promise<void>((ok) => { l.addEventListener('load', () => ok(), { once: true }); l.addEventListener('error', () => ok(), { once: true }); })))).then(() => alive && setReady(true));
    return () => { alive = false; };
  }, [files.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} data-tela="eleicoes" style={{ visibility: ready ? 'visible' : 'hidden', display: 'flex', flexDirection: 'column', flex: 1, minHeight: '100vh' }} className="legado-raiz corpo-jogo corpo-jogo--sem-faixa">
      {files.map((f) => <link key={f} rel="stylesheet" href={`${BASE}${f}`} />)}
      {children}
    </div>
  );
}
