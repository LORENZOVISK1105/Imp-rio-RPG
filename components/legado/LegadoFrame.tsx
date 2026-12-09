'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Role } from '@/lib/auth';
import { nextMark, STAGE_LABEL, stageAt } from '@/lib/cronograma';
import { fmtDur } from '@/lib/format';
import { useApuracao } from '@/lib/store';
import { RelogioJogo } from '@/components/RelogioJogo';
import { ViradaMes } from '@/components/ViradaMes';
import { LegadoCss } from './LegadoCss';
import { BLUE_CIRCLE, BLUE_PATH, BUSCA, NAV_GROUPS, NAV_RODAPE, NAV_TOP, type NavItem } from './navData';
import { SPRITE_INNER } from './spriteHtml';

/**
 * A CASCA DO LEGADO (templates/jogo/_base.html): barra do sistema no alto + menu lateral + a tela. As classes (sistema__*, lateral__*, jogo__*) são
 * as ORIGINAIS: o visual vem do CSS do próprio Legado (public/legado/static/css), não de uma imitação.
 */
const Ico = ({ id, cls = 'icone' }: { id: string; cls?: string }) => <svg aria-hidden="true" className={cls} focusable="false"><use href={`#${id}`} /></svg>;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// rotas antigas do V17 que mostram a mesma tela do item do menu
const ALIAS: Record<string, string> = {};
// o claro das telas antigas vem das regras `html[data-tema='claro'] .legado-raiz …` em app/globals.css
const CLARO_OK = [/^\/(?!urna)/]; // o claro vale em tudo, menos na urna (o aparelho é escuro de propósito) e no Blue (cartões azul-marinho próprios)
const base = (h: string) => h.split('#')[0];
const hit = (to: string, path: string) => { if (to.includes('#')) return false; /* link com âncora (ex.: Personagens no Blue) nunca marca o item como "atual" */ const t = base(to); return path === t || (t !== '/eleicoes' && path.startsWith(t + '/')); };

export function LegadoFrame({ children, path, uid, name, photo, role, logout, testing, stopTest, tv, exitTv }: { children: ReactNode; path: string; uid: string; name: string; photo?: string | null; role: Role; logout: () => void; testing?: boolean | string | null; stopTest: () => void; tv?: boolean; exitTv?: () => void }) {
  const cur = ALIAS[path] ?? path, claroOk = CLARO_OK.some((r) => r.test(path));
  const { meta, now: srvNow, snap } = useApuracao(), [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  // ── tema (escuro é o padrão do Legado), saldo escondido, grupos do menu: tudo guardado no navegador, como no site original
  const [tema, setTema] = useState<'escuro' | 'claro'>('escuro'), [oculto, setOculto] = useState(false), [grupos, setGrupos] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try { const t = localStorage.getItem('legado:tema'); if (t === 'claro' || t === 'escuro') setTema(t); setOculto(localStorage.getItem('legado:saldo') === 'oculto'); setGrupos(JSON.parse(localStorage.getItem('legado:grupos') || '{}')); } catch { /* sem armazenamento */ }
  }, []);
  useEffect(() => {
    const r = document.documentElement; r.dataset.tema = claroOk ? tema : 'escuro'; if (oculto) r.dataset.saldo = 'oculto'; else delete r.dataset.saldo;
    return () => { delete r.dataset.tema; delete r.dataset.saldo; };
  }, [tema, oculto, claroOk]);
  const trocarTema = () => { const t = tema === 'escuro' ? 'claro' : 'escuro'; setTema(t); try { localStorage.setItem('legado:tema', t); } catch { /* ok */ } };
  const esconder = () => { const o = !oculto; setOculto(o); try { localStorage.setItem('legado:saldo', o ? 'oculto' : 'visivel'); } catch { /* ok */ } };
  const alternarGrupo = (g: string, aqui: boolean, aberto: boolean) => setGrupos((s) => { const n = { ...s, [g]: !aberto }; try { localStorage.setItem('legado:grupos', JSON.stringify(n)); } catch { /* ok */ } void aqui; return n; });

  // ── relógio do evento: fase atual e contagem até o próximo marco
  const t = srvNow || now, estagio = stageAt(meta, t, snap?.finished ? meta?.countStart : undefined), prox = nextMark(meta, t);
  const data = new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '');

  // ── diálogos (busca Ctrl K, avisos, menu da pessoa)
  const [dlg, setDlg] = useState<null | 'busca' | 'avisos' | 'menu' | 'mais'>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setDlg('busca'); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);

  const [abertosMais, setAbertosMais] = useState<Record<string, boolean>>({});
  const perfil = '/perfil', href = (to: string) => (to === '@perfil' ? perfil : to);
  const isCur = (it: NavItem) => !!it.paginas?.some((p) => hit(p.to, cur)) || hit(it.to, cur);
  const icone = (it: NavItem) => it.img ? <img className="selo__imagem" src={it.img} alt="" width={100} height={100} /> : it.to === '/social' ? <svg aria-hidden="true" className="selo__blue" focusable="false" viewBox="0 0 100 71.36"><path d={BLUE_PATH} /><circle className="marca-blue__olho" cx={BLUE_CIRCLE.cx} cy={BLUE_CIRCLE.cy} r={BLUE_CIRCLE.r} /></svg> : it.use ? <Ico id={it.use} /> : null;
  const item = (it: NavItem, top: boolean) => {
    const on = isCur(it), pagina = on ? it.paginas?.find((p) => base(p.to) === cur) ?? it.paginas?.find((p) => hit(p.to, cur)) : undefined;
    const ico = icone(it);
    const selo = top || it.selo !== undefined;
    return (
      <li key={it.label}>
        <Link className={`lateral__link${it.marca ? ' lateral__link--marca' : ''}`} href={href(it.to)} aria-current={on ? 'true' : undefined}>
          {selo ? <span className={`selo${it.selo ? ` ${it.selo}` : ''} lateral__selo`} aria-hidden="true">{ico}</span> : ico}
          <span>{it.label}</span>{it.badge && <small className="lateral__news mono" aria-hidden="true">{it.badge}</small>}
        </Link>
        {on && it.paginas && (
          <ul className="lateral__paginas" aria-label={`Páginas de ${it.label}`}>
            {it.paginas.map((p) => <li key={p.to + p.label}><Link className="lateral__pagina" href={p.to} aria-current={p === pagina ? 'page' : undefined}>{p.label}</Link></li>)}
          </ul>
        )}
      </li>
    );
  };

  return (
    <LegadoCss path={path}>
      <a className="pular-para-conteudo" href="#conteudo">Pular para o conteúdo</a>
      <svg className="visualmente-oculto" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" dangerouslySetInnerHTML={{ __html: SPRITE_INNER }} />
      <header className="sistema" data-topo="" style={tv ? { display: 'none' } : undefined}>
        <div className="sistema__barra">
          <Link className="marca sistema__marca" href="/eleicoes" aria-label="Início">
            <img className="marca__simbolo" src="/logo.png" alt="" width={36} height={36} />
            <span className="marca__nome">Eleição<span className="marca__rp" aria-hidden="true" /></span>
          </Link>
          <button type="button" className="sistema__busca" aria-label="Ir para uma área do jogo" onClick={() => setDlg('busca')}>
            <Ico id="i-lupa" /><span className="sistema__busca-texto">Ir para… (candidatos, urna, gabinete)</span> <kbd className="sistema__atalho mono">Ctrl K</kbd>
          </button>
          <div className="sistema__relogio" title="Fase atual do evento">
            <span className="sistema__tick mono"><span className="sistema__pulso" aria-hidden="true" />{STAGE_LABEL[estagio]}</span>
            <span className="sistema__data">{data}</span>
            {prox && <span className="sistema__contagem mono" title={prox.label}>{prox.label} em {fmtDur(prox.at - t)}</span>}
            <RelogioJogo now={t} />
          </div>
          <div className="sistema__acoes">
            <button type="button" className="sistema__botao" title="Avisos" aria-label="Avisos" onClick={() => setDlg('avisos')}><Ico id="i-sino" /></button>
            <button type="button" className="chave-tema" aria-label={claroOk ? `Mudar para o tema ${tema === 'escuro' ? 'claro' : 'escuro'}` : 'O tema claro ainda não está disponível nesta tela'} title={claroOk ? undefined : 'O tema claro ainda não está disponível nesta tela'} disabled={!claroOk} style={claroOk ? undefined : { opacity: 0.45, cursor: 'not-allowed' }} onClick={trocarTema}><Ico id="i-sol" cls="icone chave-tema__sol" /><Ico id="i-lua" cls="icone chave-tema__lua" /></button>
            <button type="button" className="sistema__eu" aria-label={`Menu de ${name}`} onClick={() => setDlg('menu')}>
              <span className="retrato retrato--pequeno">{photo ? <img className="retrato__imagem" src={photo} alt={`Foto de ${name}`} width={200} height={200} referrerPolicy="no-referrer" /> : <span className="retrato__iniciais" aria-hidden="true">{(name || '?').trim().slice(0, 2).toUpperCase()}</span>}</span>
              <span className="sistema__eu-texto"><b>{name}</b><small>{role === 'admin' ? 'Administrador' : 'Eleitor'}</small></span>
              <Ico id="i-chevron-baixo" cls="icone sistema__eu-seta" />
            </button>
          </div>
        </div>
      </header>

      {tv && <button type="button" onClick={exitTv} className="botao botao--pequeno" style={{ position: 'fixed', right: 16, top: 16, zIndex: 50, opacity: 0.3 }} title="Sair do modo transmissão (T)">✕ Sair do modo transmissão</button>}
      {testing && !tv && (
        <div className="aviso aviso--atencao" role="status" style={{ margin: '12px', display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <span><b>MODO TESTE</b> · dados aleatórios, nada é gravado no banco.</span><button type="button" className="botao botao--pequeno" onClick={stopTest}>Encerrar teste</button>
        </div>
      )}

      <main id="conteudo" className="conteudo conteudo--jogo" tabIndex={-1}>
        <div className="jogo" style={tv ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}>
          <nav className="lateral" id="menu-do-jogo" aria-label="Áreas do jogo" data-lateral="" style={tv ? { display: 'none' } : undefined}>
            <ul className="lateral__lista lateral__lista--alto">{NAV_TOP.map((i) => item(i, true))}</ul>
            {NAV_GROUPS.map((g) => {
              const aqui = g.items.some(isCur), aberto = aqui || grupos[g.titulo] === true, id = `lateral-grupo-${g.titulo}`;
              return (
                <div key={g.titulo} className="lateral__grupo" data-grupo-da-lateral={g.titulo} data-aqui={aqui ? '' : undefined} data-aberto={aberto ? '' : undefined}>
                  <button type="button" className="lateral__alca" aria-expanded={aberto} aria-controls={id} onClick={() => alternarGrupo(g.titulo, aqui, aberto)}><span className="lateral__titulo rotulo">{g.titulo}</span><Ico id="i-chevron-baixo" cls="icone lateral__seta" /></button>
                  <div className="lateral__gaveta" id={id}><ul className="lateral__lista">{g.items.map((i) => item(i, false))}</ul></div>
                </div>
              );
            })}
            <div className="lateral__rodape">
              {NAV_RODAPE.map((i) => <Link key={i.label} className="lateral__link" href={i.to}>{i.use && <Ico id={i.use} />}<span>{i.label}</span></Link>)}
            </div>
          </nav>
          <div className="jogo__principal" id="principal-do-jogo"><div className="tela">{children}</div><ViradaMes /></div>
        </div>
        <nav className="abas-do-jogo" aria-label="Atalhos do jogo" style={tv ? { display: 'none' } : undefined}>
          {NAV_TOP.filter((i) => i.to !== '/em-breve/indicadores').map((i) => (
            <Link key={i.label} className="abas-do-jogo__aba" href={href(i.to)} aria-current={isCur(i) ? 'page' : undefined}>
              <span className={`selo${i.selo ? ` ${i.selo}` : ''} abas-do-jogo__selo`} aria-hidden="true">{icone(i)}</span><span>{i.label}</span>
            </Link>
          ))}
          <button type="button" className="abas-do-jogo__aba" onClick={() => setDlg('mais')}><span className="selo abas-do-jogo__selo" aria-hidden="true"><Ico id="i-menu" /></span><span>Mais</span></button>
        </nav>
      </main>

      <Dlg aberto={dlg === 'mais'} onClose={() => setDlg(null)} className="dialogo" labelledby="menu-completo-titulo">
        <div className="dialogo__cabecalho"><h2 className="dialogo__titulo" id="menu-completo-titulo">Todas as áreas</h2><button type="button" aria-label="Fechar" className="botao botao--fantasma botao--icone botao--pequeno dialogo__fechar" onClick={() => setDlg(null)}><Ico id="i-fechar" /></button></div>
        <div className="menu-completo" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setDlg(null); }}>
          <div className="menu-completo__itens menu-completo__itens--alto">
            {NAV_TOP.filter((i) => i.to === '/em-breve/indicadores').map((i) => <Link key={i.label} className="menu-completo__item" href={i.to}>{i.use && <Ico id={i.use} />}<span>{i.label}</span></Link>)}
          </div>
          {NAV_GROUPS.map((g) => {
            const aberto = abertosMais[g.titulo] ?? g.items.some(isCur), id = `folha-grupo-${g.titulo}`;
            return (
              <section key={g.titulo} className="menu-completo__grupo" data-aberto={aberto ? '' : undefined}>
                <button type="button" className="menu-completo__alca" aria-expanded={aberto} aria-controls={id} onClick={() => setAbertosMais((a) => ({ ...a, [g.titulo]: !aberto }))}><span className="rotulo">{g.titulo}</span><Ico id="i-chevron-baixo" cls="icone menu-completo__seta" /></button>
                <div className="menu-completo__gaveta" id={id}><div className="menu-completo__itens">{g.items.map((i) => <Link key={i.label} className="menu-completo__item" href={href(i.to)}>{i.use ? <Ico id={i.use} /> : icone(i)}<span>{i.label}</span></Link>)}</div></div>
              </section>
            );
          })}
          <div className="menu-completo__itens menu-completo__itens--rodape">{NAV_RODAPE.map((i) => <Link key={i.label} className="menu-completo__item" href={i.to}>{i.use && <Ico id={i.use} />}<span>{i.label}</span></Link>)}</div>
        </div>
      </Dlg>
      <Dlg aberto={dlg === 'busca'} onClose={() => setDlg(null)} className="dialogo dialogo--busca" labelledby="busca-rapida-titulo"><Busca admin={role === 'admin'} perfil={perfil} fechar={() => setDlg(null)} /></Dlg>
      <Dlg aberto={dlg === 'avisos'} onClose={() => setDlg(null)} className="dialogo dialogo--lateral" labelledby="avisos-titulo">
        <div className="dialogo__cabecalho"><h2 className="dialogo__titulo" id="avisos-titulo">O que espera você</h2><button type="button" aria-label="Fechar" className="botao botao--fantasma botao--icone botao--pequeno dialogo__fechar" onClick={() => setDlg(null)}><Ico id="i-fechar" /></button></div>
        <p className="notificacoes__vazio"><Ico id="i-visto" /><span>Nada espera a sua ação agora.</span></p>
      </Dlg>
      <Dlg aberto={dlg === 'menu'} onClose={() => setDlg(null)} className="dialogo dialogo--menu" labelledby="menu-da-pessoa-titulo">
        <div className="menu-da-pessoa__topo">
          <span className="retrato retrato--grande">{photo ? <img className="retrato__imagem" src={photo} alt={`Foto de ${name}`} width={200} height={200} referrerPolicy="no-referrer" /> : <span className="retrato__iniciais" aria-hidden="true">{(name || '?').trim().slice(0, 2).toUpperCase()}</span>}</span>
          <div><h2 className="menu-da-pessoa__nome" id="menu-da-pessoa-titulo">{name}</h2><p className="menu-da-pessoa__cargo">{role === 'admin' ? 'Administrador · Justiça Eleitoral' : 'Eleitor · Justiça Eleitoral'}</p></div>
          <button type="button" aria-label="Fechar" className="botao botao--fantasma botao--icone botao--pequeno dialogo__fechar" onClick={() => setDlg(null)}><Ico id="i-fechar" /></button>
        </div>
        <ul className="menu-da-pessoa__lista" onClick={() => setDlg(null)}>
          <li><Link href={perfil}><Ico id="i-pessoa" /> Meu perfil</Link></li>
          <li><Link href="/candidatura"><Ico id="i-estrela" /> Minha candidatura</Link></li>
          <li><Link href="/urna"><Ico id="i-urna" /> Urna de votação</Link></li>
          <li><Link href="/gabinete"><Ico id="i-predio" /> Gabinete</Link></li>
          {role === 'admin' && <li><Link href="/admin"><Ico id="i-escudo" /> Painel Admin</Link></li>}
        </ul>
        <div className="menu-da-pessoa__sair"><button type="button" className="botao botao--fantasma botao--largo" onClick={logout}><Ico id="i-sair" /> Sair</button></div>
      </Dlg>
    </LegadoCss>
  );
}

/** <dialog> nativo, como o do Legado: fundo escurecido, Esc fecha e clicar fora fecha. */
function Dlg({ aberto, onClose, className, labelledby, children }: { aberto: boolean; onClose: () => void; className: string; labelledby: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (aberto && !d.open) d.showModal(); if (!aberto && d.open) d.close(); }, [aberto]);
  return <dialog ref={ref} className={className} aria-labelledby={labelledby} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>{aberto ? children : null}</dialog>;
}

function Busca({ admin, perfil, fechar }: { admin: boolean; perfil: string; fechar: () => void }) {
  const [q, setQ] = useState(''), router = useRouter(), dest = (to: string) => (to === '@perfil' ? perfil : to);
  const todos = useMemo(() => [...BUSCA, ...(admin ? [{ to: '/admin', use: 'i-escudo', label: 'Painel Admin', hint: 'Admin', busca: 'Painel Admin controle' }] : [])], [admin]);
  const lista = todos.filter((i) => !q.trim() || plain(`${i.label} ${i.hint} ${i.busca}`).includes(plain(q.trim())));
  const go = lista[0];
  return (
    <>
      <div className="dialogo__cabecalho">
        <h2 className="visualmente-oculto" id="busca-rapida-titulo">Ir para uma área</h2>
        <label className="busca-rapida__campo"><Ico id="i-lupa" /><span className="visualmente-oculto">Para onde?</span>
          <input className="campo__entrada busca-rapida__entrada" type="search" autoComplete="off" autoFocus placeholder="Ir para… (Candidatos, Urna, Gabinete)" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && go) { router.push(dest(go.to)); fechar(); } }} /></label>
        <button type="button" aria-label="Fechar" className="botao botao--fantasma botao--icone botao--pequeno dialogo__fechar" onClick={fechar}><Ico id="i-fechar" /></button>
      </div>
      <ul className="busca-rapida__lista">
        {lista.map((i) => <li key={i.to + i.label}><Link className="busca-rapida__item" href={dest(i.to)} onClick={fechar}>{i.use && <Ico id={i.use} />}<span>{i.label}</span><small className="rotulo">{i.hint}</small></Link></li>)}
        {lista.length === 0 && <li className="busca-rapida__nada">Nada por aqui.</li>}
      </ul>
    </>
  );
}
