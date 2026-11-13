import { defaultCfg, worldAt } from '../lib/eco/world';
import { finalOpinion } from '../lib/freeze';
import { ACOES, MEDIDAS, MEDIDA, PRAZO_H, aprovacao, assinaturaOk, candidateOfUid, cooldownLeft, efeitoDeAcao, efeitoDeAudiencia, efeitoDeMedidas, floreio, govOpinion, novaAssinatura, quorumDerrubar, resolverAcao, reunirEfeitos, shocksFrom, statusDe, validarProjeto, type AcaoLog, type Decisao, type Projeto } from '../lib/rpg';
import type { Ato } from '../lib/gabinete';
import type { Races, Candidate } from '../lib/types';
let ok = true; const t = (m: string, v: boolean, x = '') => { console.log(v ? '✔' : '✘', m, x); if (!v) ok = false; };
const H = 3_600_000, T0 = Date.UTC(2026, 10, 1), cfg = defaultCfg(T0, { seed: 'rpg', monthMs: 24 * H });
const proj = (id: string, medidas: string[], at: number, uid = 'u1'): Projeto => ({ id, tipo: 'pl', at, autor: { uid, name: 'Ana Lima', cargo: 'senador', uf: 'SP' }, titulo: 'Lei X', ementa: '', justificativa: '', artigos: ['Art.'], medidas, assinatura: novaAssinatura('Ana Lima', 'saint', at) });
const dec = (projetoId: string, tipo: Decisao['tipo'], at: number): Decisao => ({ projetoId, at, tipo, assinatura: novaAssinatura('Pres Dente', 'herr', at), by: { uid: 'p', name: 'Pres Dente' } });

// ── catálogo
t('toda medida tem efeito (segmento, geral ou economia)', MEDIDAS.every((m) => Object.keys(m.seg).length || m.geral || m.eco?.length));
t('ids de medida únicos', new Set(MEDIDAS.map((m) => m.id)).size === MEDIDAS.length);
t('toda ação tem pelo menos 2 escolhas e cooldown', ACOES.every((a) => a.escolhas.length >= 2 && a.cooldownH > 0));
// ── assinatura
t('assina com nome completo', assinaturaOk('Helena Prado', 'Helena Prado'));
t('aceita acentos e caixa', assinaturaOk('  helena   PRADO ', 'Hélena Prado'));
t('aceita primeiro + último nome', assinaturaOk('Helena Prado', 'Helena Maria da Silva Prado'));
t('NÃO aceita só o primeiro nome', !assinaturaOk('Helena', 'Helena Prado'));
t('NÃO aceita outro nome', !assinaturaOk('Pedro Prado', 'Helena Prado'));
t('assinatura é determinística e floreio desenha caminho', novaAssinatura('A B', 'saint', 1).seed === novaAssinatura('A B', 'saint', 2).seed && floreio(123).startsWith('M'));
// ── projeto: validação e prazo
t('projeto vazio é recusado', validarProjeto({ ...proj('a', [], 0), titulo: '' }) !== null && validarProjeto({ ...proj('a', [], 0), artigos: [] }) !== null);
t('mais de 3 medidas é recusado', validarProjeto(proj('a', ['obras', 'saude', 'educacao', 'ambiente'], 0)) !== null && validarProjeto(proj('a', ['obras'], 0)) === null);
const p1 = proj('p1', ['juros_baixa'], T0 + 10 * H);
t('projeto novo aguarda o presidente', statusDe(p1, undefined, T0 + 11 * H) === 'aguardando');
t(`sem resposta em ${PRAZO_H} h vira lei por decurso de prazo`, statusDe(p1, undefined, p1.at + (PRAZO_H + 1) * H) === 'sancionada_tacita');
t('sancionada / vetada', statusDe(p1, dec('p1', 'sancionou', p1.at + H), p1.at + 2 * H) === 'sancionada' && statusDe(p1, dec('p1', 'vetou', p1.at + H), p1.at + 2 * H) === 'vetada');
t('veto só cai com maioria', statusDe(p1, dec('p1', 'vetou', p1.at + H), p1.at + 3 * H, { votosDerrubada: 1, legisladores: 4 }) === 'vetada' && statusDe(p1, dec('p1', 'vetou', p1.at + H), p1.at + 3 * H, { votosDerrubada: 2, legisladores: 4 }) === 'derrubada' && quorumDerrubar(3) === 2);
// ── efeitos reunidos
const fonte = (over: Partial<Parameters<typeof reunirEfeitos>[0]> = {}) => ({ atos: [], projetos: [], decisoes: {}, derrubadas: {}, legisladores: 3, acoes: [], audiencias: [], propostas: [], vereditos: [], ...over });
const now = T0 + 12 * H;
t('vetada não gera efeito; sancionada gera', reunirEfeitos(fonte({ projetos: [p1], decisoes: { p1: dec('p1', 'vetou', p1.at + H) } }), now).efeitos.length === 0 && reunirEfeitos(fonte({ projetos: [p1], decisoes: { p1: dec('p1', 'sancionou', p1.at + H) } }), now).efeitos.length === 1);
t('decurso de prazo também gera efeito', reunirEfeitos(fonte({ projetos: [p1] }), p1.at + 80 * H).efeitos.length === 1);
const lei: Ato = { id: 'l1', kind: 'lei', at: now, year: 2026, title: 'Lei', ementa: '', body: '', articles: ['a'], by: { uid: 'p', name: 'P', cargo: 'Presidente' }, medidas: ['obras'], projetoId: 'p1' };
t('ato de sanção (com projetoId) não conta em dobro', reunirEfeitos(fonte({ atos: [lei], projetos: [p1], decisoes: { p1: dec('p1', 'sancionou', p1.at + H) } }), now).efeitos.length === 1);
t('decreto do presidente com medidas gera efeito; anúncio sem efeito não', reunirEfeitos(fonte({ atos: [{ ...lei, projetoId: undefined, kind: 'decreto' }, { ...lei, id: 'x', projetoId: undefined, kind: 'anuncio' }] }), now).efeitos.length === 1);
// ── aprovação
const unit = 24 * H, neutro = aprovacao([], now, { unit });
t(`sem nada feito a aprovação é 50 (${neutro.geral})`, neutro.geral === 50);
const bom = reunirEfeitos(fonte({ atos: [{ ...lei, projetoId: undefined, kind: 'decreto', medidas: ['isencao_ir', 'saude'] }] }), now).efeitos, ruim = reunirEfeitos(fonte({ atos: [{ ...lei, projetoId: undefined, kind: 'decreto', medidas: ['previdencia', 'austeridade'] }] }), now).efeitos;
const ab = aprovacao(bom, now + H, { unit }), ar = aprovacao(ruim, now + H, { unit });
t(`medida popular sobe (${ab.geral}) e impopular desce (${ar.geral})`, ab.geral > 52 && ar.geral < 49);
t('cada grupo reage diferente (aposentados odeiam reforma da previdência)', ar.segs.aposentados < ar.segs.empresarios);
const dep = aprovacao(bom, now + 8 * unit, { unit }).geral; t(`o efeito se dilui com o tempo (${ab.geral} → ${dep})`, Math.abs(dep - 50) < Math.abs(ab.geral - 50) * 0.4);
t('estadual (com UF) não mexe na aprovação nacional', aprovacao([efeitoDeMedidas(['obras'], { id: 'e', at: now, tipo: 'estadual', titulo: 'x', ufs: ['SP'] })], now + H, { unit }).geral === 50);
const ind0 = worldAt(cfg, [], now).ind; t('economia ruim derruba a aprovação', aprovacao([], now, { unit, ind: { ...ind0, inflacao: 12, desemprego: 14, pib: -2 } }).geral < 42);
// ── choques na economia
const ef = efeitoDeMedidas(['juros_baixa'], { id: 'j', at: T0 + 2 * H, tipo: 'decreto', titulo: 'Juros' }), sh = shocksFrom([ef], cfg);
t('juros_baixa gera choques de selic, pib e inflação a partir do mês seguinte', sh.some((s) => s.key === 'selic') && sh.some((s) => s.key === 'pib') && sh.every((s) => s.month >= 1) && Math.abs(sh.filter((s) => s.key === 'selic').reduce((a, s) => a + s.delta, 0) + 0.75) < 0.01);
const m5 = 5, antes = worldAt(cfg, [], T0 + m5 * unit).ind, depois = worldAt(cfg, sh, T0 + m5 * unit).ind;
t(`a Selic de verdade cai com o decreto (${antes.selic} → ${depois.selic}) e o PIB sobe (${antes.pib} → ${depois.pib})`, depois.selic < antes.selic - 0.3 && depois.pib > antes.pib);
t('o passado não é reescrito (mês 0 igual)', worldAt(cfg, sh, T0 + H).ind.selic === worldAt(cfg, [], T0 + H).ind.selic);
t('sem economia ligada não há choques', shocksFrom([ef], null).length === 0);
t('deterministico', JSON.stringify(shocksFrom([ef], cfg)) === JSON.stringify(sh));
// ── ações
const ac: AcaoLog = { id: 'a1', at: now, acao: 'cadeia', escolha: 'conciliador', res: 'bom', manchete: 'x', by: 'p' };
t('resultado da ação é determinístico (não dá para rerrolar)', resolverAcao(ACOES[0], 'firme', { id: 'k1' }) === resolverAcao(ACOES[0], 'firme', { id: 'k1' }));
const dist: Record<string, number> = {}; for (let i = 0; i < 400; i++) { const r = resolverAcao(ACOES[1], 'hospital', { id: 'z' + i }); dist[r] = (dist[r] ?? 0) + 1; }
t('sorteio tem os quatro desfechos', ['otimo', 'bom', 'neutro', 'ruim'].every((k) => (dist[k] ?? 0) > 0), JSON.stringify(dist));
t('ação ruim gera efeito negativo e ótima positivo', aprovacao([efeitoDeAcao({ ...ac, res: 'ruim' })!], now, { unit }).geral < 50 && aprovacao([efeitoDeAcao({ ...ac, res: 'otimo' })!], now, { unit }).geral > 50);
t('cooldown trava a mesma ação e libera depois', cooldownLeft([ac], 'cadeia', now + H) > 0 && cooldownLeft([ac], 'cadeia', now + 13 * H) === 0 && cooldownLeft([ac], 'viagem', now) === 0);
// ── audiências
const aud = { id: 'au', at: now, ate: now + 10 * H, tema: 'Saúde', pergunta: 'Como?', por: { uid: 'p', name: 'P' } }, props = ['a', 'b', 'c'].map((u) => ({ id: u + '_1', aud: 'au', uid: u, name: u, at: now, titulo: 't', texto: 'x', tema: 'Saúde' }));
t('audiência aberta não gera efeito ainda', efeitoDeAudiencia(aud, props, [], now + H) === null);
const ouvido = efeitoDeAudiencia(aud, props, props.map((p) => ({ propostaId: p.id, audId: 'au', aceita: true, at: now })), now + 11 * H)!, surdo = efeitoDeAudiencia(aud, props, [], now + 11 * H)!;
t(`governo que ouve (${ouvido.geral}) ganha; que ignora (${surdo.geral}) perde`, ouvido.geral > 0 && surdo.geral < 0);
// ── ligação com a URNA
const c = (id: string, uid?: string): Candidate => ({ id, name: id, number: '10', party: 'X', color: '#123456', ideology: 0, ...(uid ? { uid } : {}) });
const races: Races = { presidente: [c('inc', 'p'), c('rival', 'r')], governador: {}, senador: {}, senSeats: 2 };
const gab = { projetos: Object.fromEntries([['p1', { uid: 'u1', at: p1.at, json: JSON.stringify(p1) }]]), decisoes: { p1: { json: JSON.stringify(dec('p1', 'sancionou', p1.at + H)) } }, atos: { d1: { json: JSON.stringify({ ...lei, id: 'd1', projetoId: undefined, kind: 'decreto', medidas: ['isencao_ir', 'saude', 'seguranca'] }) } } };
const op = finalOpinion({ campanha: null, polls: null, approvals: null, races, at: now + 2 * H, eco: { config: cfg, shocks: null, news: null }, gov: { gabinete: gab, mandatos: { u1: { office: 'senador' } }, governo: { uid: 'p' } } })!;
t(`governo popular dá humor positivo ao país (${op.national}) e momento a quem governa (${op.momentum.inc})`, (op.national ?? 0) > 0 && (op.momentum.inc ?? 0) > 0);
const op2 = finalOpinion({ campanha: null, polls: null, approvals: null, races, at: now + 2 * H, eco: { config: cfg, shocks: null, news: null } });
t('sem nada do governo, a opinião não tem esse efeito', !op2 || (op2.momentum.inc ?? 0) === 0);
const go = govOpinion(bom, now, { unit, candidateOf: candidateOfUid(races.presidente), governoUid: 'p', sancionadas: { r: 2 } })!;
t('autor de leis sancionadas ganha empurrão', (go.momentum.rival ?? 0) > 0 && (go.momentum.rival ?? 0) <= 0.2);
t('catálogo: MEDIDA indexa tudo', MEDIDA.obras.estadual === true);
console.log(ok ? 'OK' : 'FALHOU'); process.exit(ok ? 0 : 1);
