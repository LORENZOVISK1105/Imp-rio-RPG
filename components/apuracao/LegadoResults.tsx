'use client';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { CandidatePortrait } from '@/components/CandidatePortrait';
import { FluidCounter } from '@/components/FluidCounter';
import { STATES, UFS, type UF } from '@/lib/states';
import { useBatchSeconds } from '@/lib/store';
import type { Candidate, Office, Opinion, RankRow } from '@/lib/types';
import { atribuicao, porQueTexto } from '@/lib/engine/eleitor';
import { stateLean } from '@/lib/opinion';
import { climaxText } from './ClimaxBanner';
import { EvolutionLineChart } from './EvolutionLineChart';
import { BRAND_LOGO, ORG_NAME, type BoardProps } from './ResultsBoard';

/**
 * RESULTADOS no padrão do site do Legado ("Eleições 2018"): faixa do órgão, topo com as 4 páginas, filtros (local · turno · município),
 * cargos, placar, banner de decisão, números, candidatos com estrela/busca/"por quê", "Por estado" ou "Maiores cidades", mapa e curva.
 * As classes (res__*) são as do CSS do Legado; os dados vêm do motor do V17.
 */
type Visao = 'resultados' | 'geral' | 'quociente' | 'perfis';
type RacesLike = { presidente: Candidate[]; governador: Partial<Record<UF, Candidate[]>>; senador: Partial<Record<UF, Candidate[]>> };
export interface LegadoBoardProps extends BoardProps { situacao: 'agendada' | 'apurando' | 'encerrada'; races: RacesLike; depView: ReactNode; extra?: ReactNode; /** opinião congelada no plano (métricas de campanha etc.): alimenta o "por quê" */ opinion?: Opinion }

const pt = (v: number, d = 2) => v.toFixed(d).replace('.', ',');
const hhmmss = (t: number) => new Date(t).toLocaleTimeString('pt-BR');
const hhmm = (t: number) => hhmmss(t).slice(0, 5);
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const OFFICE_NAME: Record<string, string> = { presidente: 'Presidente', governador: 'Governador', senador: 'Senador' };
const Ico = ({ id, cls = 'icone' }: { id: string; cls?: string }) => <svg aria-hidden="true" className={cls} focusable="false"><use href={`#${id}`} /></svg>;
const cor = (c: string) => ({ '--cor': c }) as CSSProperties;
const Retrato = ({ c }: { c: Candidate }) => <span className="res__retrato" style={cor(c.color)}><CandidatePortrait id={c.id} name={c.name} color={c.color} photo={c.photo} className="!aspect-square h-full w-full" /></span>;

/** candidatos que a pessoa marcou com a estrela (fica no navegador, como no Legado) */
function usePerfis() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => { try { setIds(JSON.parse(localStorage.getItem('legado:perfis') || '[]')); } catch { /* sem armazenamento */ } }, []);
  const toggle = (id: string) => setIds((p) => { const n = p.includes(id) ? p.filter((x) => x !== id) : [...p, id]; try { localStorage.setItem('legado:perfis', JSON.stringify(n)); } catch { /* ok */ } return n; });
  return [ids, toggle] as const;
}

/** Linhas da coluna "Por estado" (Brasil). */
function useSideRows(b: BoardProps) {
  return useMemo(() => {
    if (!(b.national && b.office === 'presidente')) return [];
    return UFS.slice().sort((x, y) => STATES[x].name.localeCompare(STATES[y].name, 'pt-BR')).map((u) => { const r = b.snap?.states[u]?.races.presidente?.ranking[0], c = r && r.votes > 0 ? b.cmap[r.id] : undefined; return { key: u, left: u, title: STATES[u].name, uf: u as UF | null, color: c?.color, name: c?.name ?? '—', pct: r && r.votes > 0 ? r.share * 100 : null, ap: b.snap?.states[u]?.apuradoPct ?? 0 }; });
  }, [b.national, b.office, b.snap, b.cmap]);
}

export function LegadoResults(b: LegadoBoardProps) {
  const dur = useBatchSeconds(), [visao, setVisao] = useState<Visao>('resultados'), [q, setQ] = useState(''), [todos, setTodos] = useState(false), [alvo, setAlvo] = useState<string | null>(null);
  const [localAberto, setLocalAberto] = useState(false), [perfis, togglePerfil] = usePerfis(), sideRows = useSideRows(b);
  const mark = (id: string) => (b.decision && b.decision.ids.includes(id) ? b.decision.kind : null);
  const live = b.situacao === 'apurando', fim = b.situacao === 'encerrada', t = b.turnout;
  const stamp = fim ? b.endAt : live ? b.now : 0;
  const officeTitle = `${OFFICE_NAME[b.office] ?? 'Senador'}${b.uf ? ` · ${b.uf}` : ''}`;

  // o alvo do mapa vale só para a disputa em que foi escolhido
  useEffect(() => { setAlvo(null); setTodos(false); setQ(''); }, [b.office, b.uf]);

  // "POR QUÊ": a própria conta do eleitor simulado refeita sem cada força (posição, imagem, rejeição, conhecimento, fatos) — pontos percentuais exatos do modelo
  const porQue = useMemo<Record<string, string>>(() => {
    if (!b.opinion || b.cands.length < 2 || b.round === 2) return {};
    try { return Object.fromEntries(atribuicao(b.cands, b.opinion, stateLean, b.office, b.national ? null : b.uf, b.office === 'senador' ? b.seats : 1).map((a) => [a.id, porQueTexto(a)])); } catch { return {}; }
  }, [b.opinion, b.cands, b.office, b.uf, b.national, b.round, b.seats]);

  const cargos = (['presidente', 'governador', 'senador'] as const).filter((o) => b.offices.includes(o));
  const filtrados = b.list.filter((r) => { const c = b.cmap[r.id]; return !!c && (!q.trim() || fold(`${c.name} ${c.number} ${c.party}`).includes(fold(q.trim()))); });
  const mostrados = todos || q.trim() ? filtrados : filtrados.slice(0, 6);
  const abrirDisputa = (o: Office, uf: UF | null) => { b.setOffice(o); b.setFocus(uf); setVisao('resultados'); };

  // Resumo geral: uma linha por disputa (Brasil, governador e senado de cada estado)
  const resumos = useMemo(() => {
    const out: { key: string; o: Office; uf: UF | null; cargo: string; rotulo: string; rows: RankRow[]; pct: number; done: boolean }[] = [];
    if (b.offices.includes('presidente')) out.push({ key: 'presidente:', o: 'presidente', uf: null, cargo: 'Presidente', rotulo: 'BRASIL', rows: b.snap?.ranking ?? [], pct: b.snap?.apuradoPct ?? 0, done: !!b.snap?.finished });
    for (const o of ['governador', 'senador'] as const) if (b.offices.includes(o)) for (const u of UFS) if (b.races[o][u]?.length) { const st = b.snap?.states[u]; out.push({ key: `${o}:${u}`, o, uf: u, cargo: OFFICE_NAME[o], rotulo: u, rows: st?.races[o]?.ranking ?? [], pct: st?.apuradoPct ?? 0, done: !!st?.done }); }
    return out;
  }, [b.snap, b.offices, b.races]);

  // Perfis salvos: onde cada candidato disputa e como está
  const perfisInfo = useMemo(() => perfis.map((id) => {
    const c = b.cmap[id]; if (!c) return null;
    if (b.races.presidente.some((x) => x.id === id)) { const r = b.snap?.ranking.find((x) => x.id === id); return { c, disputa: 'Presidente · Brasil', row: r }; }
    for (const o of ['governador', 'senador'] as const) for (const u of UFS) if (b.races[o][u]?.some((x) => x.id === id)) return { c, disputa: `${OFFICE_NAME[o]} · ${u}`, row: b.snap?.states[u]?.races[o]?.ranking.find((x) => x.id === id) };
    return { c, disputa: 'Deputado federal', row: undefined };
  }).filter((x): x is { c: Candidate; disputa: string; row: RankRow | undefined } => !!x), [perfis, b.cmap, b.races, b.snap]);

  const Num = ({ v, d = 0, suf = '' }: { v: number; d?: number; suf?: string }) => <FluidCounter value={v} decimals={d} suffix={suf} duration={dur} />;
  const menu: [Visao, string][] = [['resultados', 'Resultados'], ['geral', 'Resumo geral'], ['quociente', 'Quociente eleitoral'], ['perfis', 'Perfis salvos']];

  return (
    <div className="res" data-visao={visao}>
      <div className="res__faixa">
        <span className="res__orgao">{ORG_NAME}</span>
        <span className="res__faixa-direita">
          <span className={`res__ao-vivo${live ? ' res__ao-vivo--no-ar' : ''}`}><span className="res__ponto" aria-hidden="true" /><span>{live ? 'Em apuração' : fim ? 'Encerrada' : 'Agendada'}</span></span>
          {stamp > 0 && <><span className="res__divisor" aria-hidden="true">|</span><span>Atualizado às <b className="res__numero">{hhmmss(stamp)}</b></span></>}
        </span>
      </div>

      <header className="res__topo">
        <a className="res__marca" href="#resultados" aria-label={`Eleições ${b.year}`} onClick={(e) => { e.preventDefault(); setVisao('resultados'); }}>
          {BRAND_LOGO ? <img src={BRAND_LOGO} alt={b.electionTitle} style={{ height: 44, width: 'auto' }} /> : <>
            <span className="res__marca-eleicoes" aria-hidden="true">EL<i />IÇÕES</span><span className="res__marca-ano">{b.year}</span><span className="res__marca-lema">{process.env.NEXT_PUBLIC_RES_LEMA?.trim() || '#VOTONADEMOCRACIA'}</span></>}
        </a>
        <p className="res__eleicao">{/^elei/i.test(b.electionTitle || '') ? '' : 'Eleição '}<b>{b.electionTitle || 'Geral Ordinária'}</b></p>
        <nav className="res__menu" aria-label="Páginas do site de resultados">
          {menu.map(([id, label]) => <a key={id} className="res__menu-item" href={`#${id}`} aria-current={visao === id ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setVisao(id); }}>{label}</a>)}
        </nav>
      </header>

      <div className="res__filtros">
        <div className="res__local">
          <button type="button" className="res__local-botao" aria-haspopup="listbox" aria-expanded={localAberto} onClick={() => setLocalAberto((v) => !v)}>
            <Ico id="i-local" cls="icone res__local-pino" /><span className="res__local-nome">{b.uf ? STATES[b.uf].name : 'Brasil'}</span><Ico id="i-chevron-baixo" cls="icone res__local-seta" />
          </button>
          {localAberto && (
            <ul className="res__local-lista" role="listbox" aria-label="Local">
              {b.office === 'presidente' && <li role="presentation" style={{ gridColumn: '1 / -1' }}><button type="button" role="option" aria-selected={!b.uf} className="res__local-opcao res__local-opcao--larga" onClick={() => { b.setFocus(null); setLocalAberto(false); }}>Brasil</button></li>}
              {UFS.filter((u) => b.office === 'presidente' || b.ufsWithRace.includes(u)).map((u) => <li key={u} role="presentation"><button type="button" role="option" aria-selected={b.uf === u} title={STATES[u].name} className="res__local-opcao" onClick={() => { b.setFocus(u); setLocalAberto(false); }}>{u}</button></li>)}
            </ul>
          )}
        </div>
        <div className="res__turno">
          <span className="res__turno-rotulo">Turno</span>
          <div className="res__turnos" role="group" aria-label="Turno">
            {[1, 2].map((n) => <a key={n} className={`res__turno-item${b.round === n ? '' : ' res__turno-item--fora'}`} aria-current={b.round === n ? 'page' : undefined} href="#turno" onClick={(e) => e.preventDefault()} title={b.round === n ? undefined : 'Turno ainda não disponível'}>{n}º</a>)}
          </div>
        </div>
        {b.extra && <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>{b.extra}</div>}
      </div>

      <div className="res__corpo">
        {/* ───────── RESULTADOS ───────── */}
        {visao === 'resultados' && (
          <section className="res__pagina" data-res-pagina="resultados">
            <nav className="res__cargos" aria-label="Cargo">
              {cargos.map((o) => <a key={o} className="res__cargo" href={`#${o}`} aria-current={b.office === o ? 'page' : undefined} onClick={(e) => { e.preventDefault(); b.setOffice(o); }}>{OFFICE_NAME[o]}</a>)}
              {b.hasDep && <a className="res__cargo" href="#deputado" onClick={(e) => { e.preventDefault(); setVisao('quociente'); }}>Deputado federal</a>}
            </nav>

            <div className="res__placar">
              <div className="res__placar-titulo">
                <h2 className="res__disputa" title={b.title}>{officeTitle}</h2>
                <p className="res__vagas">{b.office === 'senador' ? `${b.seats} ${b.seats === 1 ? 'vaga' : 'vagas'} · ${b.seats} ${b.seats === 1 ? 'voto' : 'votos'} por eleitor` : ''}</p>
              </div>
              <div className="res__totalizadas">
                <p className="res__totalizadas-texto">Urnas apuradas <b className="res__numero"><Num v={b.pct} d={2} suf="%" /></b></p>
                <div className="res__trilho" aria-hidden="true"><span className="res__trilho-cheio" style={{ '--fracao': Math.min(1, b.pct / 100) } as CSSProperties} /></div>
                <p className="res__hora">{stamp > 0 ? <>Última atualização <span className="res__numero">{hhmmss(stamp)}</span></> : 'Aguardando o início da apuração'}<span className="res__fim"> · {fim ? `encerrada às ${hhmm(b.endAt)}` : 'sem hora para acabar: a contagem termina na última urna'}</span></p>
              </div>
            </div>

            {b.decision && b.decision.ids.length > 0 && (
              <div className={`res__decisao${b.decision.kind === 'runoff' ? ' res__decisao--segundo_turno' : ''}`}>
                <span className="res__decisao-rostos">{b.decision.ids.slice(0, 3).map((id) => b.cmap[id]).filter(Boolean).map((c) => <Retrato key={c.id} c={c} />)}</span>
                <span className="res__decisao-texto">{climaxText(b.decision.ids.map((id) => b.cmap[id]?.name).filter(Boolean) as string[], b.decision.kind)}</span>
                {b.decision.at && <span className="res__decisao-hora res__numero">às {new Date(b.decision.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>}
              </div>
            )}

            {t && (
              <section className="res__cartao res__numeros-faixa">
                <dl className="res__numeros">
                  <div><dt>Eleitorado apurado</dt><dd><b className="res__numero"><Num v={t.electorate} /></b></dd></div>
                  <div><dt>Comparecimento</dt><dd><b className="res__numero"><Num v={t.turnout} /></b><small className="res__numero"><Num v={t.turnoutPct * 100} d={2} suf="%" /></small></dd></div>
                  <div><dt>Abstenção</dt><dd><b className="res__numero"><Num v={t.abstention} /></b><small className="res__numero"><Num v={t.abstentionPct * 100} d={2} suf="%" /></small></dd></div>
                  <div><dt>Votos válidos</dt><dd><b className="res__numero"><Num v={b.valid} /></b><small className="res__numero"><Num v={t.turnout ? (b.valid / (t.turnout * (b.office === 'senador' ? Math.max(1, b.seats) : 1))) * 100 : 0} d={2} suf="%" /></small></dd></div>
                  <div><dt>Brancos e nulos</dt><dd><b className="res__numero"><Num v={b.blank + b.nul} /></b><small className="res__numero"><Num v={(b.blankPct + b.nulPct) * 100} d={2} suf="%" /></small></dd></div>
                </dl>
              </section>
            )}

            <div className="res__grade">
              <div className="res__cartao res__lista">
                <div className="res__lista-topo">
                  <h3 className="res__titulo-cartao">Candidatos</h3>
                  <label className="res__busca"><Ico id="i-lupa" cls="icone res__busca-icone" />
                    <input className="res__busca-campo" type="search" placeholder="Pesquisar candidato" aria-label="Pesquisar candidato por nome, número ou partido" autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} /></label>
                </div>
                <ol className={`res__candidatos${todos ? ' res__candidatos--abertos' : ''}`}>
                  {mostrados.map((r) => {
                    const c = b.cmap[r.id]!, m = mark(r.id), salvo = perfis.includes(c.id);
                    return (
                      <li key={r.id} className={`res__candidato${m === 'elected' ? ' res__candidato--eleito' : ''}${alvo === c.id ? ' res__candidato--alvo' : ''}`}>
                        <Retrato c={c} />
                        <span className="res__candidato-alvo"><b>{c.name}</b><small>{c.number} · {c.party}</small></span>
                        <span className="res__candidato-pct res__numero"><Num v={r.share * 100} d={2} suf="%" /></span>
                        <span className="res__candidato-barra" aria-hidden="true" style={cor(c.color)}><span style={{ '--parte': Math.min(1, r.share) } as CSSProperties} /></span>
                        <span className="res__candidato-votos res__numero"><Num v={r.votes} /> votos</span>
                        <span className="res__candidato-fim">
                          {m && <span className={`res__selo ${m === 'elected' ? 'res__selo--eleito' : 'res__selo--segundo_turno'}`}>{m === 'elected' ? 'Eleito' : '2º turno'}</span>}
                          <button type="button" className="res__estrela" aria-pressed={salvo} aria-label={`${salvo ? 'Tirar dos' : 'Salvar nos'} perfis salvos: ${c.name}`} onClick={() => togglePerfil(c.id)}><Ico id="i-estrela" /></button>
                        </span>
                        {porQue[c.id] && <small className="res__candidato-porque">{porQue[c.id]}</small>}
                      </li>
                    );
                  })}
                </ol>
                {filtrados.length === 0 && <p className="res__nada">{b.list.length ? 'Nenhum candidato com esse nome.' : 'Sem candidatos nesta disputa.'}</p>}
                {!q.trim() && filtrados.length > 6 && <button type="button" className="res__mais" onClick={() => setTodos((v) => !v)}>{todos ? 'Ver menos' : `Ver todos (${filtrados.length})`}</button>}
              </div>

              <aside className="res__lado">
                {!b.uf && b.office === 'presidente' && (
                  <section className="res__cartao res__cartao--estica res__estados-cartao">
                    <h3 className="res__titulo-cartao">Por estado</h3>
                    <ol className="res__estados">
                      {sideRows.map((r) => (
                        <li key={r.key}>
                          <button type="button" className="res__estado" title={r.title} onClick={() => { if (r.uf) b.setFocus(r.uf); }}>
                            <span className="res__estado-uf">{r.left}</span><i style={cor(r.color ?? '#475569')} /><span className="res__estado-nome">{r.name}</span>
                            <span className="res__estado-numeros"><b>{r.pct === null ? '—' : `${pt(r.pct, 1)}%`}</b><small>{pt(r.ap, 1)}% apurado</small></span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </aside>

            </div>

            <section className="res__cartao res__curva">
              <header className="res__curva-topo">
                <h3 className="res__titulo-cartao" id="res-curva-titulo">Ao longo da apuração</h3>
                <ul className="res__chaves" aria-hidden="true">{b.cands.map((c) => <li key={c.id} className="res__chave"><i style={cor(c.color)} /><span>{c.name}</span></li>)}</ul>
              </header>
              <div className="res__grafico"><EvolutionLineChart key={b.histKey} cands={b.cands} bare /></div>
            </section>
          </section>
        )}

        {/* ───────── RESUMO GERAL ───────── */}
        {visao === 'geral' && (
          <section className="res__pagina" data-res-pagina="geral">
            <div className="res__pagina-topo"><h2 className="res__disputa">Resumo geral</h2><p className="res__pagina-apoio">{b.round}º turno · todas as disputas</p></div>
            <div className="res__resumos">
              {resumos.map((r) => {
                const top = r.rows.slice(0, 2), venceu = r.done && top[0] ? (r.o === 'senador' || top[0].share > 0.5 ? 'Eleito' : '2º turno') : r.pct > 0 ? 'Em apuração' : 'Aguardando';
                return (
                  <button key={r.key} type="button" className="res__resumo" onClick={() => abrirDisputa(r.o, r.uf)}>
                    <div className="res__resumo-topo"><span className="res__resumo-cargo">{r.cargo}</span><span className="res__resumo-uf">{r.rotulo}</span></div>
                    <div className="res__resumo-fracao"><span className="res__numero">{pt(r.pct, 2)}% das urnas</span><div className="res__trilho"><span className="res__trilho-cheio" style={{ '--fracao': Math.min(1, r.pct / 100) } as CSSProperties} /></div></div>
                    <div className="res__resumo-pessoas">
                      {top.map((x) => { const c = b.cmap[x.id]; if (!c) return null; return <div key={x.id} className="res__resumo-pessoa"><Retrato c={c} /><span><b>{c.name}</b><small>{c.party}</small></span><span className="res__resumo-pct res__numero">{pt(x.share * 100, 1)}%</span></div>; })}
                    </div>
                    <p className="res__resumo-desfecho"><b>{venceu}</b></p>
                  </button>
                );
              })}
              {resumos.length === 0 && <div className="res__vazio"><Ico id="i-urna" /><p>Nenhuma disputa configurada.</p></div>}
            </div>
          </section>
        )}

        {/* ───────── QUOCIENTE ELEITORAL (deputado federal) ───────── */}
        {visao === 'quociente' && (
          <section className="res__pagina" data-res-pagina="quociente">
            <div className="res__pagina-topo"><h2 className="res__disputa">Quociente eleitoral</h2><p className="res__pagina-apoio">Deputado federal · como as cadeiras se repartem</p></div>
            {b.hasDep ? b.depView : <div className="res__quociente"><p className="res__carregando-texto">O quociente vale para deputado federal, que se decide no 1º turno.</p></div>}
          </section>
        )}

        {/* ───────── PERFIS SALVOS ───────── */}
        {visao === 'perfis' && (
          <section className="res__pagina" data-res-pagina="perfis">
            <div className="res__pagina-topo"><h2 className="res__disputa">Perfis salvos</h2><p className="res__pagina-apoio">Os candidatos que você acompanha</p></div>
            <div className="res__perfis">
              {perfisInfo.map(({ c, disputa, row }) => (
                <div key={c.id} className="res__perfil">
                  <Retrato c={c} />
                  <span className="res__perfil-disputa">{disputa}</span>
                  <span className="res__candidato-nome"><b>{c.name}</b><small>{c.number} · {c.party}</small></span>
                  <span className="res__perfil-numeros"><b className="res__numero">{row ? `${pt(row.share * 100, 1)}%` : '—'}</b><small className="res__numero">{row ? `${row.votes.toLocaleString('pt-BR')} votos` : 'sem apuração'}</small></span>
                  <span className="res__perfil-fim"><button type="button" className="res__estrela" aria-pressed="true" aria-label={`Tirar dos perfis salvos: ${c.name}`} onClick={() => togglePerfil(c.id)}><Ico id="i-estrela" /></button></span>
                </div>
              ))}
              {perfisInfo.length === 0 && <div className="res__vazio"><Ico id="i-estrela" /><p>Nenhum perfil salvo. Toque na estrela de um candidato para acompanhar aqui.</p></div>}
            </div>
          </section>
        )}
      </div>
      <p className="res__rodape">Resultados da {b.electionTitle || 'eleição'} · {b.round}º turno{fim ? ` · Apuração encerrada às ${hhmmss(b.endAt)}` : ''}</p>
    </div>
  );
}
