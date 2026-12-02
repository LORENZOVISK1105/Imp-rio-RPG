import { hashSeed, mulberry32 } from '../engine/prng';
import type { Ind, Shock } from '../eco/types';
import type { UF } from '../states';
import { avaliarTexto, type Objetivo } from './avaliador';

/**
 * MOTOR DE GOVERNO — quem foi eleito PRECISA governar. O governo tem SITUAÇÕES com prazo (crises, decisões, pronunciamentos, orçamento, leis do Congresso) que vão
 * chegando com o relógio. Cada resposta do governante é avaliada pelo motor (sem sorteio) e muda as ÁREAS do governo (economia, saúde, segurança…); as áreas mudam a
 * APROVAÇÃO, a rejeição, as manifestações e a ECONOMIA (PIB, inflação, desemprego — via choques no mundo econômico). Situação sem resposta no prazo vira OMISSÃO e pune.
 * O governo também se desgasta sozinho: quem para de governar vê tudo cair. Mesma entrada ⇒ mesma saída, em qualquer navegador.
 */
export type Cargo = 'presidente' | 'governador' | 'senador';
export type Area = 'economia' | 'saude' | 'seguranca' | 'educacao' | 'ambiente' | 'social' | 'integridade';
export const AREAS: { id: Area; rotulo: string; emoji: string; tema: string; peso: number }[] = [
  { id: 'economia', rotulo: 'Economia', emoji: '💰', tema: 'Economia', peso: 0.26 }, { id: 'saude', rotulo: 'Saúde', emoji: '🩺', tema: 'Saúde', peso: 0.16 }, { id: 'seguranca', rotulo: 'Segurança', emoji: '🛡️', tema: 'Segurança', peso: 0.16 },
  { id: 'educacao', rotulo: 'Educação', emoji: '🎓', tema: 'Educação', peso: 0.12 }, { id: 'ambiente', rotulo: 'Meio ambiente', emoji: '🌳', tema: 'Meio ambiente', peso: 0.06 }, { id: 'social', rotulo: 'Social', emoji: '🤝', tema: 'Social', peso: 0.12 }, { id: 'integridade', rotulo: 'Integridade', emoji: '⚖️', tema: 'Corrupção', peso: 0.12 },
];
export const AREA_IDS = AREAS.map((a) => a.id);
export interface Mandato { uid: string; name: string; cargo: Cargo; uf?: UF; candidateId: string; since: number }
export interface GovCfg { /** duração de um “turno” de governo, em ms (a cada turno chegam situações novas) */ turnoMs: number; /** prazo para responder, em turnos */ prazoTurnos: number; ativo: boolean }
export const GOV_DEFAULT: GovCfg = { turnoMs: 6 * 3_600_000, prazoTurnos: 3, ativo: true };
export const ESCOPO: Record<Cargo, number> = { presidente: 1, governador: 0.6, senador: 0.3 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), r1 = (n: number) => Math.round(n * 10) / 10;
export type Deltas = Partial<Record<Area, number>>;

/* ═══════════ catálogo de situações ═══════════ */
export interface Opcao { id: string; texto: string; deltas: Deltas; /** dinheiro público gasto (pesa no orçamento) */ custo?: number; etica?: boolean }
export interface Incidente { id: string; texto: string; urgencia: number }
export type Mec = 'decisao' | 'pronunciamento' | 'orcamento' | 'triagem';
export interface SitDef { id: string; cargos: Cargo[]; titulo: string; texto: string; area: Area; gravidade: 1 | 2 | 3; mec: Mec; opcoes?: Opcao[]; objetivo?: Objetivo; exige?: string[]; incidentes?: Incidente[]; /** só aparece se o indicador estiver assim */ quando?: (i: Ind) => boolean }
const D = (id: string, cargos: Cargo[], area: Area, gravidade: 1 | 2 | 3, titulo: string, texto: string, opcoes: Opcao[], quando?: SitDef['quando']): SitDef => ({ id, cargos, titulo, texto, area, gravidade, mec: 'decisao', opcoes, quando });
const P = (id: string, cargos: Cargo[], area: Area, gravidade: 1 | 2 | 3, titulo: string, texto: string, objetivo: Objetivo, exige: string[]): SitDef => ({ id, cargos, titulo, texto, area, gravidade, mec: 'pronunciamento', objetivo, exige });
const ALL: Cargo[] = ['presidente', 'governador', 'senador'], EX: Cargo[] = ['presidente', 'governador'];
export const CATALOGO: SitDef[] = [
  D('greve-caminhoneiros', ['presidente'], 'economia', 3, 'Greve dos caminhoneiros', 'As estradas estão paradas e as prateleiras começam a esvaziar. Os caminhoneiros exigem reduzir o diesel.', [
    { id: 'a', texto: 'Negociar com os líderes e reduzir parte dos impostos do diesel', deltas: { economia: 4, social: 2 }, custo: 3 }, { id: 'b', texto: 'Chamar a Força Nacional para liberar as estradas', deltas: { economia: 1, seguranca: 2, social: -5, integridade: -1 } },
    { id: 'c', texto: 'Esperar a greve perder força', deltas: { economia: -8, social: -3 } }]),
  D('inflacao-alimentos', ['presidente', 'governador'], 'economia', 2, 'Preço dos alimentos disparou', 'A cesta básica subiu forte e as famílias reclamam nas redes.', [
    { id: 'a', texto: 'Zerar imposto da cesta básica e fiscalizar abusos', deltas: { economia: 3, social: 4 }, custo: 2 }, { id: 'b', texto: 'Tabelar preços por decreto', deltas: { economia: -5, social: 2, integridade: -1 } }, { id: 'c', texto: 'Anunciar estoque regulador e importar alimentos', deltas: { economia: 4, social: 2 }, custo: 3 }], (i) => i.inflacao > 5.5),
  D('desemprego-alto', ['presidente', 'governador'], 'economia', 2, 'Desemprego em alta', 'Fábricas anunciam demissões e a fila do seguro-desemprego cresce.', [
    { id: 'a', texto: 'Programa de crédito e qualificação para pequenas empresas', deltas: { economia: 5, social: 3 }, custo: 4 }, { id: 'b', texto: 'Reduzir encargos das contratações do primeiro emprego', deltas: { economia: 4, social: 2 }, custo: 2 }, { id: 'c', texto: 'Nada a fazer: o mercado se ajusta', deltas: { economia: -6, social: -4 } }], (i) => i.desemprego > 9),
  D('dengue', ['presidente', 'governador'], 'saude', 3, 'Epidemia de dengue', 'Os hospitais lotaram e faltam leitos e insumos.', [
    { id: 'a', texto: 'Mutirão nacional, tendas de hidratação e reforço de leitos', deltas: { saude: 7, social: 1 }, custo: 5 }, { id: 'b', texto: 'Campanha publicitária de prevenção apenas', deltas: { saude: 2 }, custo: 1 }, { id: 'c', texto: 'Culpar os municípios e esperar', deltas: { saude: -9, social: -3, integridade: -1 } }]),
  D('falta-remedio', ['presidente', 'governador', 'senador'], 'saude', 2, 'Falta de remédios no posto', 'Pacientes denunciam prateleiras vazias nas farmácias populares.', [
    { id: 'a', texto: 'Compra emergencial com licitação transparente', deltas: { saude: 5, integridade: 2 }, custo: 3, etica: true }, { id: 'b', texto: 'Compra emergencial dispensando licitação', deltas: { saude: 5, integridade: -6 }, custo: 2 }, { id: 'c', texto: 'Aguardar o processo normal', deltas: { saude: -5 } }]),
  D('onda-violencia', ['presidente', 'governador'], 'seguranca', 3, 'Onda de violência', 'Uma facção ordenou ataques e a população está com medo.', [
    { id: 'a', texto: 'Inteligência, integração das polícias e presença nos bairros', deltas: { seguranca: 7, social: 1 }, custo: 4, etica: true }, { id: 'b', texto: 'Operação de força máxima nas comunidades', deltas: { seguranca: 4, social: -5, integridade: -2 }, custo: 3 }, { id: 'c', texto: 'Só discursar contra o crime', deltas: { seguranca: -7 } }]),
  D('rebeliao-presidio', ['governador', 'presidente'], 'seguranca', 2, 'Rebelião em presídio', 'Presos tomaram a ala e fizeram agentes reféns.', [
    { id: 'a', texto: 'Negociador e cerco, sem invasão', deltas: { seguranca: 5, integridade: 1 }, custo: 2, etica: true }, { id: 'b', texto: 'Invadir imediatamente', deltas: { seguranca: 2, social: -4, integridade: -3 } }, { id: 'c', texto: 'Ignorar e aguardar o desgaste', deltas: { seguranca: -6 } }]),
  D('greve-professores', ['governador', 'presidente'], 'educacao', 2, 'Greve de professores', 'A rede pública parou por reajuste e condições de trabalho.', [
    { id: 'a', texto: 'Reajuste escalonado e piso garantido', deltas: { educacao: 6, economia: -1 }, custo: 4 }, { id: 'b', texto: 'Cortar o ponto dos grevistas', deltas: { educacao: -6, social: -3 } }, { id: 'c', texto: 'Mesa de negociação com cronograma', deltas: { educacao: 3 }, custo: 1, etica: true }]),
  D('merenda', ['governador', 'senador'], 'educacao', 1, 'Merenda escolar em falta', 'Pais denunciam crianças sem lanche nas escolas.', [
    { id: 'a', texto: 'Reforçar o repasse e auditar o fornecedor', deltas: { educacao: 4, integridade: 2 }, custo: 2, etica: true }, { id: 'b', texto: 'Ignorar: é problema do município', deltas: { educacao: -4, social: -2 } }]),
  D('queimadas', ['presidente', 'governador'], 'ambiente', 3, 'Queimadas fora de controle', 'A fumaça chegou às capitais e o mundo está de olho.', [
    { id: 'a', texto: 'Brigadas, multas pesadas e fiscalização por satélite', deltas: { ambiente: 7, economia: -1 }, custo: 4, etica: true }, { id: 'b', texto: 'Pedir ajuda internacional e esperar a chuva', deltas: { ambiente: 1, integridade: 1 } }, { id: 'c', texto: 'Negar a gravidade do problema', deltas: { ambiente: -8, integridade: -2, economia: -2 } }]),
  D('fome-familias', ['presidente', 'governador', 'senador'], 'social', 2, 'Famílias passando fome', 'O cadastro único mostra explosão de pedidos de cesta básica.', [
    { id: 'a', texto: 'Ampliar o auxílio e a distribuição de alimentos', deltas: { social: 7, economia: -1 }, custo: 5 }, { id: 'b', texto: 'Parceria com ONGs e cozinhas comunitárias', deltas: { social: 4 }, custo: 2 }, { id: 'c', texto: 'Cortar gastos sociais para fechar as contas', deltas: { social: -7, economia: 2 } }]),
  D('escandalo-ministro', ['presidente', 'governador'], 'integridade', 3, 'Escândalo no primeiro escalão', 'Um auxiliar direto foi flagrado em esquema de superfaturamento.', [
    { id: 'a', texto: 'Demitir na hora e abrir investigação independente', deltas: { integridade: 7, social: 0 }, etica: true }, { id: 'b', texto: 'Defender o auxiliar até haver provas', deltas: { integridade: -4 } }, { id: 'c', texto: 'Abafar o caso', deltas: { integridade: -9, social: -2 } }]),
  D('lei-orcamento', ['presidente', 'governador'], 'economia', 2, 'Congresso aprova gasto bilionário', 'Deputados aprovaram uma emenda que estoura o teto de gastos. Sancionar ou vetar?', [
    { id: 'a', texto: 'Vetar e propor corte equivalente', deltas: { economia: 4, integridade: 2 }, etica: true }, { id: 'b', texto: 'Sancionar para manter a base aliada feliz', deltas: { economia: -5, social: 1 } }, { id: 'c', texto: 'Sancionar parcialmente', deltas: { economia: 1 } }]),
  D('reforma-tributaria', ['presidente'], 'economia', 3, 'Reforma tributária no Congresso', 'O Congresso pede o apoio do governo à reforma.', [
    { id: 'a', texto: 'Liderar a articulação e negociar com governadores', deltas: { economia: 7, integridade: 1 }, custo: 2, etica: true }, { id: 'b', texto: 'Apoiar sem se envolver', deltas: { economia: 2 } }, { id: 'c', texto: 'Trocar apoio por cargos e emendas', deltas: { economia: 3, integridade: -6 } }]),
  D('obra-parada', ['governador', 'presidente'], 'economia', 1, 'Obra importante parada', 'Uma ponte ficou pela metade por falta de repasse.', [
    { id: 'a', texto: 'Liberar a verba e fiscalizar o cronograma', deltas: { economia: 3, integridade: 1 }, custo: 3, etica: true }, { id: 'b', texto: 'Trocar a empreiteira por outra “amiga”', deltas: { economia: 1, integridade: -5 }, custo: 2 }, { id: 'c', texto: 'Deixar para o próximo ano', deltas: { economia: -3 } }]),
  D('enchente', ['governador', 'presidente'], 'social', 3, 'Enchentes e desabrigados', 'Chuvas históricas deixaram milhares de famílias sem casa.', [
    { id: 'a', texto: 'Abrigos, aluguel social e reconstrução com prazo', deltas: { social: 7, ambiente: 1 }, custo: 5, etica: true }, { id: 'b', texto: 'Sobrevoo, fotos e promessas', deltas: { social: -2 } }, { id: 'c', texto: 'Culpar governos anteriores', deltas: { social: -6, integridade: -1 } }]),
  D('indicacao-stf', ['presidente'], 'integridade', 2, 'Vaga no tribunal superior', 'É preciso indicar um novo ministro.', [
    { id: 'a', texto: 'Indicar jurista técnico, aprovado por todos os lados', deltas: { integridade: 5 }, etica: true }, { id: 'b', texto: 'Indicar um amigo pessoal', deltas: { integridade: -6 } }]),
  D('emenda-senador', ['senador'], 'integridade', 2, 'Emendas parlamentares', 'Prefeitos pedem as suas emendas; alguns oferecem contrapartidas.', [
    { id: 'a', texto: 'Destinar para saúde e escola, com transparência', deltas: { saude: 3, educacao: 3, integridade: 3 }, etica: true }, { id: 'b', texto: 'Dar a quem apoia você na eleição', deltas: { integridade: -5, social: -1 } }]),
  D('cpi', ['senador'], 'integridade', 2, 'CPI no Senado', 'Pedem a sua assinatura para investigar um escândalo.', [{ id: 'a', texto: 'Assinar e acompanhar com dados', deltas: { integridade: 6 }, etica: true }, { id: 'b', texto: 'Recusar para proteger aliados', deltas: { integridade: -5 } }]),
  D('seca', ['governador', 'presidente'], 'ambiente', 2, 'Seca e racionamento de água', 'Os reservatórios estão no limite.', [
    { id: 'a', texto: 'Racionamento planejado e obras de transposição', deltas: { ambiente: 5, social: 1 }, custo: 3, etica: true }, { id: 'b', texto: 'Esperar a chuva', deltas: { ambiente: -4, social: -3 } }]),
  P('pronunc-crise', ALL, 'social', 2, 'Pronunciamento à população', 'O país vive um momento difícil e as pessoas esperam uma palavra sua.', 'acalmar', []),
  P('pronunc-economia', ['presidente', 'governador'], 'economia', 2, 'Explique a política econômica', 'A imprensa pede que o governo explique seu plano para inflação e emprego.', 'explicar', []),
  P('pronunc-seguranca', ['presidente', 'governador'], 'seguranca', 2, 'Pronunciamento sobre segurança', 'Depois de uma semana violenta, a população quer saber o que o governo fará.', 'propor', []),
  P('nota-senado', ['senador'], 'integridade', 1, 'Posição sobre votação polêmica', 'Eleitores cobram a sua posição sobre um projeto polêmico.', 'defender', []),
  { id: 'orcamento-mensal', cargos: ALL, titulo: 'Orçamento do período', texto: 'Distribua os recursos entre as áreas. As que estão pior precisam de mais.', area: 'economia', gravidade: 2, mec: 'orcamento' },
  { id: 'triagem-crises', cargos: EX, titulo: 'Sala de crise: o que atender primeiro?', texto: 'Quatro ocorrências chegaram juntas. Coloque em ordem de urgência (da mais para a menos urgente).', area: 'seguranca', gravidade: 2, mec: 'triagem', incidentes: [
    { id: 'i1', texto: 'Barragem com risco de rompimento perto de uma cidade', urgencia: 10 }, { id: 'i2', texto: 'Protesto pacífico por reajuste em frente ao palácio', urgencia: 3 }, { id: 'i3', texto: 'Hospital regional sem energia na UTI', urgencia: 9 }, { id: 'i4', texto: 'Cerimônia de inauguração de uma praça', urgencia: 1 }] },
];
const BY_ID = new Map(CATALOGO.map((s) => [s.id, s]));
export const defDe = (id: string) => BY_ID.get(id);

/* ═══════════ tempo: turnos e situações ═══════════ */
export interface Situacao { id: string; defId: string; turno: number; abre: number; prazo: number }
export const turnoAtual = (m: Mandato, now: number, cfg: GovCfg) => Math.max(0, Math.floor((now - m.since) / cfg.turnoMs));
/** situações abertas até `now`: 1 por turno + o orçamento a cada 6 turnos. Escolha determinística (semente = mandato + turno) e INDEPENDENTE da economia (a economia depende das respostas, não o contrário). */
export function situacoes(m: Mandato, now: number, cfg: GovCfg = GOV_DEFAULT, _ind?: Ind): Situacao[] {
  const out: Situacao[] = [], T = turnoAtual(m, now, cfg), pool = CATALOGO.filter((s) => s.cargos.includes(m.cargo) && s.mec !== 'orcamento');
  for (let k = 0; k <= T; k++) {
    const abre = m.since + k * cfg.turnoMs, r = mulberry32(hashSeed(`gov|${m.uid}|${k}`));
    const n = 1, usados = new Set<string>();
    for (let i = 0; i < n; i++) {
      const ok = pool.filter((s) => !usados.has(s.id) && !out.slice(-6).some((x) => x.defId === s.id)); const list = ok.length ? ok : pool;
      const s = list[Math.floor(r() * list.length)]; usados.add(s.id); out.push({ id: `${m.uid.slice(0, 6)}-${k}-${i}`, defId: s.id, turno: k, abre, prazo: abre + cfg.prazoTurnos * cfg.turnoMs });
    }
    if (k > 0 && k % 6 === 0) out.push({ id: `${m.uid.slice(0, 6)}-${k}-orc`, defId: 'orcamento-mensal', turno: k, abre, prazo: abre + cfg.prazoTurnos * 2 * cfg.turnoMs });
  }
  return out;
}

/* ═══════════ respostas ═══════════ */
export interface Resposta { sid: string; at: number; uid: string; omissao?: boolean; opcao?: string; txt?: string; aloc?: Record<string, number>; ordem?: string[]; nota: number; deltas: Deltas; aprov: number; resumo?: string[]; etico?: boolean }
const ind0 = (v: number) => (Number.isFinite(v) ? v : 0);
const pesoEco = (i: Ind | undefined) => (i ? clamp((i.inflacao - 4.5) / 6, -0.3, 1) * 0.5 + clamp((i.desemprego - 8) / 6, -0.3, 1) * 0.5 : 0);
export function resolverDecisao(def: SitDef, opcaoId: string, ind?: Ind): Omit<Resposta, 'sid' | 'at' | 'uid'> {
  const o = def.opcoes?.find((x) => x.id === opcaoId); if (!o) return { nota: 0, deltas: {}, aprov: 0, resumo: ['Opção inválida.'] };
  const ctx = def.area === 'economia' || def.area === 'social' ? 1 + pesoEco(ind) * 0.25 : 1, deltas: Deltas = {};
  for (const [a, v] of Object.entries(o.deltas)) deltas[a as Area] = r1(ind0(v!) * (v! > 0 ? ctx : 1));
  const melhor = Math.max(...def.opcoes!.map((x) => Object.values(x.deltas).reduce((s, v) => s + v!, 0))), pior = Math.min(...def.opcoes!.map((x) => Object.values(x.deltas).reduce((s, v) => s + v!, 0))), soma = Object.values(o.deltas).reduce((s, v) => s + v!, 0);
  const nota = melhor === pior ? 0.5 : clamp((soma - pior) / (melhor - pior), 0, 1);
  return { opcao: opcaoId, nota: Math.round(nota * 100) / 100, deltas, aprov: r1(soma * 0.45), etico: !!o.etica, resumo: [`Você escolheu: ${o.texto}.`, o.etica ? '✔ Decisão transparente.' : (o.custo ? `Custo público: ${o.custo}.` : '')].filter(Boolean) };
}
export function resolverPronunciamento(def: SitDef, txt: string, anteriores: string[] = []): Omit<Resposta, 'sid' | 'at' | 'uid'> {
  const a = avaliarTexto(txt, { tema: AREAS.find((x) => x.id === def.area)?.tema, objetivo: def.objetivo ?? 'acalmar', min: 25, max: 150, anteriores }), g = def.gravidade, q = a.nota * (1 - 0.5 * a.risco);
  const f = -0.4 + 1.5 * q, deltas: Deltas = { [def.area]: r1(g * 2.2 * f), social: r1(g * 0.8 * f) }; if (a.hostilidade > 0.4) deltas.integridade = -2;
  return { txt: txt.slice(0, 280), nota: a.nota, deltas, aprov: r1(g * 2 * f), resumo: [...a.positivos.map((x) => `✔ ${x}`), ...a.negativos.map((x) => `✘ ${x}`)] };
}
/** o que cada área precisa agora (0..1): quem está pior precisa de mais recursos */
export const necessidades = (areas: Record<Area, number>) => { const raw = AREA_IDS.map((a) => 0.4 + (100 - areas[a]) / 100 + AREAS.find((x) => x.id === a)!.peso), s = raw.reduce((x, y) => x + y, 0); return Object.fromEntries(AREA_IDS.map((a, i) => [a, raw[i] / s])) as Record<Area, number>; };
export function resolverOrcamento(aloc: Record<string, number>, areas: Record<Area, number>): Omit<Resposta, 'sid' | 'at' | 'uid'> {
  const tot = AREA_IDS.reduce((s, a) => s + Math.max(0, aloc[a] ?? 0), 0) || 1, need = necessidades(areas), dist = AREA_IDS.reduce((s, a) => s + Math.abs(Math.max(0, aloc[a] ?? 0) / tot - need[a]), 0) / 2, nota = clamp(1 - dist * 1.6, 0, 1), deltas: Deltas = {};
  for (const a of AREA_IDS) { const dif = Math.max(0, aloc[a] ?? 0) / tot - need[a]; deltas[a] = r1(dif * 30); }
  return { aloc, nota: Math.round(nota * 100) / 100, deltas, aprov: r1((nota - 0.5) * 6), resumo: AREA_IDS.map((a) => { const d = (aloc[a] ?? 0) / tot - need[a]; return `${Math.abs(d) < 0.04 ? '✔' : '✘'} ${AREAS.find((x) => x.id === a)!.rotulo}: ${Math.round(((aloc[a] ?? 0) / tot) * 100)}% (ideal ${Math.round(need[a] * 100)}%)`; }) };
}
export function resolverTriagem(def: SitDef, ordem: string[]): Omit<Resposta, 'sid' | 'at' | 'uid'> {
  const inc = def.incidentes ?? [], real = [...inc].sort((a, b) => b.urgencia - a.urgencia).map((x) => x.id); let acertos = 0, pares = 0;
  for (let i = 0; i < ordem.length; i++) for (let j = i + 1; j < ordem.length; j++) { pares++; if (real.indexOf(ordem[i]) < real.indexOf(ordem[j])) acertos++; }
  const nota = pares ? acertos / pares : 0, top = ordem[0] === real[0];
  return { ordem, nota: Math.round(nota * 100) / 100, deltas: { [def.area]: r1((nota - 0.4) * 9), social: r1((nota - 0.4) * 2) }, aprov: r1((nota - 0.45) * 5), resumo: [top ? '✔ Atendeu primeiro o mais urgente.' : '✘ Priorizou a ocorrência errada primeiro.', `${Math.round(nota * 100)}% de acerto na ordem de urgência.`] };
}
export function omissao(s: Situacao): Resposta {
  const d = defDe(s.defId)!, g = d.gravidade; return { sid: s.id, at: s.prazo, uid: '', omissao: true, nota: 0, deltas: { [d.area]: -g * 3.2, social: -g * 0.8 }, aprov: -g * 1.8, resumo: [`Omissão: “${d.titulo}” ficou sem resposta no prazo.`] };
}

/* ═══════════ movimentos dos cidadãos ═══════════ */
export type TipoMov = 'abaixo-assinado' | 'protesto' | 'greve' | 'boicote' | 'panelaco' | 'impeachment';
export const MOVS: Record<TipoMov, { rotulo: string; emoji: string; forca: number; duracaoH: number; apoiosMin: number; desc: string }> = {
  'abaixo-assinado': { rotulo: 'Abaixo-assinado', emoji: '✍️', forca: 0.5, duracaoH: 24, apoiosMin: 3, desc: 'Reúna assinaturas e entregue ao governante.' }, protesto: { rotulo: 'Manifestação', emoji: '📣', forca: 1, duracaoH: 12, apoiosMin: 5, desc: 'Marcha nas ruas: pressão forte e visível.' },
  greve: { rotulo: 'Greve geral', emoji: '✊', forca: 1.4, duracaoH: 24, apoiosMin: 8, desc: 'Parar para pressionar: afeta a economia.' }, boicote: { rotulo: 'Boicote', emoji: '🚫', forca: 0.8, duracaoH: 24, apoiosMin: 5, desc: 'Boicote a produtos e eventos do governo.' },
  panelaco: { rotulo: 'Panelaço', emoji: '🥁', forca: 0.4, duracaoH: 6, apoiosMin: 3, desc: 'Barulho nas janelas: desgaste leve e rápido.' }, impeachment: { rotulo: 'Fora, governante!', emoji: '⚖️', forca: 2, duracaoH: 72, apoiosMin: 12, desc: 'Campanha pelo afastamento: só pega com muita gente e motivos reais.' },
};
export interface Mov { id: string; uid: string; alvo: string; tipo: TipoMov; titulo: string; motivo: string; area: Area; at: number; apoios: number; respondida?: number }
/** estado de um movimento: força 0..1 (apoios ÷ meta), legitimidade (motivo coerente com o desempenho real) e o estrago na aprovação do alvo */
export function movimento(mv: Mov, areas: Record<Area, number>, now: number, jogadores = 20) {
  const t = MOVS[mv.tipo], fim = mv.at + t.duracaoH * 3_600_000, meta = Math.max(t.apoiosMin, Math.round(jogadores * 0.18 * t.forca)), forca = clamp(mv.apoios / meta, 0, 1.5);
  const legit = clamp((55 - areas[mv.area]) / 45, 0.15, 1), q = avaliarTexto(mv.motivo, { tema: AREAS.find((a) => a.id === mv.area)?.tema, objetivo: 'convocar', min: 12, max: 90 }).nota, ativo = now < fim, vitoria = forca >= 1;
  const mit = mv.respondida ? 0.45 : 1, dano = vitoria ? r1((2 + 7 * Math.min(1, forca)) * t.forca * (0.4 + 0.6 * legit) * (0.5 + 0.5 * q) * mit) : r1(forca * 1.5 * t.forca * legit * mit);
  return { fim, meta, forca, legit: Math.round(legit * 100) / 100, ativo, vitoria, dano, estado: vitoria ? (ativo ? 'em curso' : 'vitoriosa') : ativo ? 'coletando apoios' : 'fracassada' } as const;
}

/* ═══════════ o estado do governo ═══════════ */
export interface Estado { areas: Record<Area, number>; aprovacao: number; rejeicao: number; protesto: number; pendentes: Situacao[]; omissoes: number; respondidas: number; historico: Resposta[]; humor: number; nota: number }
export interface EntradaAto { at: number; area: Area; nota: number; hostil?: boolean }
export function estadoGoverno(m: Mandato, respostas: Resposta[], atos: EntradaAto[], movs: Mov[], now: number, cfg: GovCfg = GOV_DEFAULT, ind?: Ind, jogadores = 20): Estado {
  const sits = situacoes(m, now, cfg), done = new Map(respostas.filter((r) => !r.omissao).map((r) => [r.sid, r])), esc = ESCOPO[m.cargo], areas = Object.fromEntries(AREA_IDS.map((a) => [a, 50])) as Record<Area, number>;
  const evs: { at: number; ap: number; d: Deltas; omis?: boolean }[] = [];
  const pend: Situacao[] = []; let omiss = 0, resp = 0;
  for (const s of sits) { const r = done.get(s.id); if (r && r.at <= now) { evs.push({ at: r.at, ap: r.aprov, d: r.deltas }); resp++; } else if (s.prazo <= now) { const o = omissao(s); evs.push({ at: s.prazo, ap: o.aprov, d: o.deltas, omis: true }); omiss++; } else pend.push(s); }
  for (const a of atos) if (a.at <= now) evs.push({ at: a.at, ap: a.nota * (a.hostil ? -1 : 1) * 1.5, d: { [a.area]: a.hostil ? -2 : a.nota * 2.5 } });
  evs.sort((x, y) => x.at - y.at); let last = m.since, ap = 0;
  const desgaste = (de: number, ate: number) => { const turnos = Math.max(0, (ate - de) / cfg.turnoMs); for (const a of AREA_IDS) areas[a] = clamp(50 + (areas[a] - 50) * Math.pow(0.975, turnos) - 0.35 * turnos * (areas[a] > 35 ? 1 : 0.3), 0, 100); };
  for (const e of evs) { desgaste(last, e.at); last = e.at; for (const [a, v] of Object.entries(e.d)) areas[a as Area] = clamp(areas[a as Area] + v! * 1.0, 0, 100); ap += e.ap; }
  desgaste(last, now);
  const mvAtivos = movs.filter((x) => x.alvo === m.uid).map((x) => movimento(x, areas, now, jogadores)), protesto = r1(mvAtivos.reduce((s, x) => s + (x.ativo ? x.dano : x.dano * 0.4), 0));
  const base = AREAS.reduce((s, a) => s + a.peso * (areas[a.id] - 50), 0), eco = ind ? -2.2 * (ind.inflacao - 4.5) - 1.6 * (ind.desemprego - 8) + 1.2 * (ind.pib - 2) : 0;
  const aprovacao = clamp(Math.round((50 + base * 0.9 + eco * 0.6 * esc + clamp(ap, -25, 25) * 0.25 - protesto * 0.9) * 10) / 10, 3, 97), rejeicao = clamp(Math.round((100 - aprovacao - 6 + protesto * 0.3) * 10) / 10, 2, 95);
  return { areas, aprovacao, rejeicao, protesto, pendentes: pend, omissoes: omiss, respondidas: resp, historico: respostas, humor: clamp((aprovacao - 50) / 50, -1, 1), nota: Math.round(clamp(base / 25 + 0.5, 0, 1) * 100) / 100 };
}
/** consequências na ECONOMIA: a cada mês de mandato, as áreas do governo viram choques no mundo (o PIB reage à gestão econômica, o desemprego ao social…) */
export function govShocks(m: Mandato, areasPorMes: Record<Area, number>[], mesInicio: number): Shock[] {
  const out: Shock[] = [], esc = ESCOPO[m.cargo];
  areasPorMes.forEach((a, i) => {
    const mes = mesInicio + i, e = (a.economia - 50) / 50, s = (a.social - 50) / 50, ig = (a.integridade - 50) / 50, sg = (a.seguranca - 50) / 50;
    const mk = (key: Shock['key'], delta: number, note: string) => { if (Math.abs(delta) >= 0.01) out.push({ id: `gov-${m.uid.slice(0, 6)}-${mes}-${key}`, month: mes, key, delta: Math.round(delta * 100) / 100, note }); };
    mk('pib', (0.45 * e + 0.12 * ig + 0.08 * sg) * esc, 'Efeito da gestão do governo'); mk('inflacao', -0.3 * e * esc, 'Efeito da gestão econômica'); mk('desemprego', -(0.3 * e + 0.15 * s) * esc, 'Efeito da gestão econômica e social');
  });
  return out;
}
/** efeito de um ATO do Gabinete (decreto, lei, MP…) avaliado pelo motor: o texto precisa atacar um problema real; ato vazio ou hostil não ajuda */
export function efeitoAto(texto: string, areas: Record<Area, number>, recentes: number): EntradaAto & { porque: string[] } {
  const ranked = AREAS.map((a) => ({ a, hits: avaliarTexto(texto, { tema: a.tema }).relevancia })).sort((x, y) => y.hits - x.hits), alvo = ranked[0].a.id, av = avaliarTexto(texto, { tema: AREAS.find((x) => x.id === alvo)!.tema, objetivo: 'propor', min: 20, max: 200 });
  const need = clamp((100 - areas[alvo]) / 100 + 0.2, 0.2, 1), nota = clamp(av.nota * (0.4 + 0.6 * need) * Math.max(0.4, Math.pow(0.85, recentes)), 0, 1);
  return { at: 0, area: alvo, nota: Math.round(nota * 100) / 100, hostil: av.hostilidade > 0.5, porque: [`Área atingida: ${AREAS.find((x) => x.id === alvo)!.rotulo}.`, need > 0.6 ? '✔ Atacou um problema real da área.' : '✘ A área já ia bem: pouco efeito.', ...av.negativos.slice(0, 2).map((x) => `✘ ${x}`)] };
}
