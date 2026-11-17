/**
 * GABINETE RPG — a lógica pura (sem tela, sem banco): catálogo de medidas e ações, aprovação por segmento da população fictícia,
 * choques na economia, opinião para a urna (motor), ciclo de vida dos projetos de lei, audiências, assinatura.
 *
 * Como isto liga ao MOTOR (tudo determinístico: todo navegador e o servidor chegam aos mesmos números a partir dos mesmos registros):
 *   1) ECONOMIA — cada medida/ação traz `eco` (ex.: Selic −0,75 em 3 meses). `shocksFrom` vira `Shock[]` que entram no `worldAt` (lib/eco/world.ts),
 *      então Selic, inflação, PIB, desemprego, câmbio, bolsa, juros do banco e o humor do dia da eleição mudam de verdade.
 *   2) APROVAÇÃO — `aprovacao` mede 6 segmentos da população fictícia (trabalhadores, empresários…) a partir dos efeitos que ainda “pesam”
 *      (cada um perde metade a cada 4 meses do jogo) + o clima da economia. É o termômetro do governo.
 *   3) VOTO — `govOpinion` entrega ao motor (finalOpinion → votos simulados) o humor do país, o momento de quem governa e o de quem teve leis sancionadas.
 */
import type { Ato } from './gabinete';
import type { Ind, Shock } from './eco/types';
import type { UF } from './states';
import type { Candidate, Opinion } from './types';
import { vigoraEm, type TickCfg } from './tick';

export type CargoRpg = 'presidente' | 'governador' | 'senador' | 'deputado';
export const CARGO_LABEL: Record<CargoRpg, string> = { presidente: 'Presidente da República', governador: 'Governador', senador: 'Senador', deputado: 'Deputado Federal' };
export const CARGO_CURTO: Record<CargoRpg, string> = { presidente: 'Presidente', governador: 'Governador', senador: 'Senador', deputado: 'Deputado' };
export interface Mandato { uid: string; name: string; office: CargoRpg; uf?: UF; candidateId?: string; party?: string; since: number }

/* ───────────── a população fictícia (segmentos) ───────────── */
export const SEGS = [
  { id: 'trabalhadores', nome: 'Trabalhadores', emoji: '👷', peso: 0.3 },
  { id: 'jovens', nome: 'Jovens', emoji: '🎒', peso: 0.2 },
  { id: 'aposentados', nome: 'Aposentados', emoji: '👵', peso: 0.14 },
  { id: 'agro', nome: 'Campo e agro', emoji: '🌾', peso: 0.14 },
  { id: 'empresarios', nome: 'Empresários', emoji: '💼', peso: 0.12 },
  { id: 'servidores', nome: 'Servidores', emoji: '🏛️', peso: 0.1 },
] as const;
export type SegId = (typeof SEGS)[number]['id'];
export type SegMap = Partial<Record<SegId, number>>;
export interface EcoPush { key: Shock['key']; /** variação TOTAL, espalhada igualmente pelos `meses` meses seguintes */ delta: number; meses: number }

/* ───────────── medidas (o que dá para escrever num decreto ou projeto) ───────────── */
export interface Medida { id: string; nome: string; emoji: string; tema: string; desc: string; seg: SegMap; geral?: number; eco?: EcoPush[]; /** vale também para decreto estadual (só mexe no humor do estado) */ estadual?: boolean }
export const MEDIDAS: Medida[] = [
  { id: 'sm_up', nome: 'Reajuste real do salário mínimo', emoji: '💵', tema: 'Economia', desc: 'Mais renda para quem ganha menos; pesa na inflação e no caixa das empresas.', seg: { trabalhadores: 7, aposentados: 5, empresarios: -5 }, eco: [{ key: 'inflacao', delta: 0.35, meses: 3 }, { key: 'desemprego', delta: 0.15, meses: 3 }, { key: 'pib', delta: 0.1, meses: 3 }] },
  { id: 'juros_baixa', nome: 'Plano de queda dos juros', emoji: '📉', tema: 'Economia', desc: 'Crédito mais barato e economia aquecida, com risco de inflação.', seg: { empresarios: 6, jovens: 2, aposentados: -2 }, eco: [{ key: 'selic', delta: -0.75, meses: 3 }, { key: 'pib', delta: 0.35, meses: 4 }, { key: 'inflacao', delta: 0.25, meses: 4 }] },
  { id: 'austeridade', nome: 'Teto de gastos mais rígido', emoji: '🔒', tema: 'Economia', desc: 'Contas em ordem e inflação sob controle, mas o serviço público sente.', seg: { empresarios: 4, servidores: -7, trabalhadores: -3 }, eco: [{ key: 'inflacao', delta: -0.3, meses: 4 }, { key: 'selic', delta: -0.25, meses: 3 }, { key: 'pib', delta: -0.25, meses: 3 }] },
  { id: 'isencao_ir', nome: 'Isenção do IR até 5 mil', emoji: '🧾', tema: 'Economia', desc: 'Sobra mais dinheiro no bolso de quem trabalha; o governo arrecada menos.', seg: { trabalhadores: 6, servidores: 3, empresarios: -3 }, eco: [{ key: 'pib', delta: 0.2, meses: 3 }, { key: 'inflacao', delta: 0.1, meses: 3 }] },
  { id: 'sub_comb', nome: 'Subsídio ao combustível', emoji: '⛽', tema: 'Economia', desc: 'Segura a inflação no curto prazo; cobra a conta nos juros.', seg: { trabalhadores: 4, agro: 5 }, eco: [{ key: 'inflacao', delta: -0.4, meses: 3 }, { key: 'selic', delta: 0.25, meses: 2 }, { key: 'pib', delta: 0.1, meses: 2 }] },
  { id: 'obras', nome: 'Pacote de obras públicas', emoji: '🏗️', tema: 'Infraestrutura', desc: 'Gera empregos e movimenta o PIB; pressiona preços.', seg: { trabalhadores: 5, empresarios: 3, jovens: 2 }, eco: [{ key: 'pib', delta: 0.5, meses: 4 }, { key: 'desemprego', delta: -0.4, meses: 4 }, { key: 'inflacao', delta: 0.2, meses: 3 }], estadual: true },
  { id: 'agro_credito', nome: 'Crédito para a agricultura', emoji: '🌾', tema: 'Agro', desc: 'Safra reforçada e exportação em alta.', seg: { agro: 8, empresarios: 1 }, eco: [{ key: 'pib', delta: 0.25, meses: 3 }, { key: 'cambio', delta: -0.15, meses: 2 }], estadual: true },
  { id: 'reforma_trib', nome: 'Reforma tributária', emoji: '⚖️', tema: 'Economia', desc: 'Simplifica impostos: o setor produtivo comemora, o Estado perde arrecadação própria.', seg: { empresarios: 5, servidores: -3, trabalhadores: 2 }, eco: [{ key: 'pib', delta: 0.4, meses: 6 }, { key: 'inflacao', delta: -0.1, meses: 4 }] },
  { id: 'seguranca', nome: 'Pacote de segurança pública', emoji: '🚓', tema: 'Segurança', desc: 'Mais policiamento e inteligência nas ruas.', seg: { trabalhadores: 2, aposentados: 3, empresarios: 2, servidores: 2 }, geral: 3, eco: [{ key: 'pib', delta: -0.05, meses: 2 }], estadual: true },
  { id: 'saude', nome: 'Mais investimento em saúde', emoji: '🏥', tema: 'Saúde', desc: 'Hospitais e UPAs abastecidos, filas menores.', seg: { aposentados: 5, trabalhadores: 3 }, geral: 2, eco: [{ key: 'inflacao', delta: 0.05, meses: 2 }], estadual: true },
  { id: 'educacao', nome: 'Educação em tempo integral', emoji: '🎓', tema: 'Educação', desc: 'Escola o dia inteiro e professores valorizados.', seg: { jovens: 7, servidores: 3 }, eco: [{ key: 'pib', delta: 0.1, meses: 6 }], estadual: true },
  { id: 'ambiente', nome: 'Proteção ao meio ambiente', emoji: '🌳', tema: 'Meio ambiente', desc: 'Fiscalização mais dura: a juventude aplaude, o campo reclama.', seg: { jovens: 6, agro: -6 }, eco: [{ key: 'cambio', delta: -0.05, meses: 2 }], estadual: true },
  { id: 'privatiza', nome: 'Privatização de estatais', emoji: '🏢', tema: 'Economia', desc: 'Caixa reforçado e eficiência; sindicatos e servidores reagem.', seg: { empresarios: 6, servidores: -6, trabalhadores: -2 }, eco: [{ key: 'pib', delta: 0.2, meses: 4 }, { key: 'selic', delta: -0.1, meses: 3 }] },
  { id: 'previdencia', nome: 'Reforma da previdência', emoji: '👴', tema: 'Economia', desc: 'Ajusta as contas no longo prazo; é impopular entre quem vai se aposentar.', seg: { aposentados: -9, empresarios: 4, servidores: -4 }, eco: [{ key: 'selic', delta: -0.3, meses: 3 }, { key: 'pib', delta: 0.15, meses: 4 }] },
  { id: 'auxilio', nome: 'Ampliação do auxílio social', emoji: '🤲', tema: 'Social', desc: 'Proteção a quem mais precisa; custo fiscal e pressão nos preços.', seg: { trabalhadores: 5, jovens: 3, aposentados: 2, empresarios: -2 }, eco: [{ key: 'inflacao', delta: 0.25, meses: 3 }, { key: 'pib', delta: 0.15, meses: 3 }], estadual: true },
  { id: 'exporta', nome: 'Incentivo às exportações', emoji: '🚢', tema: 'Economia', desc: 'Dólar mais alto ajuda quem vende lá fora e encarece o que se compra.', seg: { agro: 4, empresarios: 2, trabalhadores: -1 }, eco: [{ key: 'cambio', delta: 0.2, meses: 2 }, { key: 'inflacao', delta: 0.1, meses: 3 }] },
  { id: 'digital', nome: 'Internet banda larga para todos', emoji: '📡', tema: 'Infraestrutura', desc: 'Conexão no interior e nas escolas.', seg: { jovens: 5, empresarios: 2 }, eco: [{ key: 'pib', delta: 0.15, meses: 4 }], estadual: true },
  { id: 'energia', nome: 'Redução da conta de luz', emoji: '💡', tema: 'Economia', desc: 'Alivia o orçamento das famílias e das fábricas.', seg: { trabalhadores: 4, empresarios: 2, aposentados: 2 }, eco: [{ key: 'inflacao', delta: -0.25, meses: 3 }, { key: 'cambio', delta: 0.05, meses: 2 }], estadual: true },
  { id: 'feriado', nome: 'Feriado nacional', emoji: '🎉', tema: 'Sociedade', desc: 'Povo descansa; comércio e indústria perdem um dia.', seg: { jovens: 3, trabalhadores: 3, empresarios: -4 }, eco: [{ key: 'pib', delta: -0.05, meses: 1 }], estadual: true },
  { id: 'anticorrupcao', nome: 'Pacote anticorrupção', emoji: '🕵️', tema: 'Justiça', desc: 'Transparência e punição mais rápida a desvios.', seg: { servidores: -2 }, geral: 4 },
];
export const MEDIDA: Record<string, Medida> = Object.fromEntries(MEDIDAS.map((m) => [m.id, m]));
export const MAX_MEDIDAS = 3;

/* ───────────── efeitos ───────────── */
export type EfeitoTipo = 'lei' | 'decreto' | 'mp' | 'emergencia' | 'indulto' | 'acao' | 'audiencia' | 'oficio' | 'estadual';
/** um efeito JÁ CALCULADO (números fixos): é isto que o motor soma. `at` = quando entrou em vigor. */
export interface Efeito { id: string; at: number; tipo: EfeitoTipo; titulo: string; autor?: string; ufs?: UF[]; seg: SegMap; geral: number; eco: EcoPush[]; /** multiplicador (resultado de ação: ótimo 1,5 … ruim −1) */ escala: number; /** quando foi feito (com o tick ligado, `at` é quando passa a valer: o próximo tick) */ feito?: number }
export function efeitoDeMedidas(ids: string[], o: { id: string; at: number; tipo: EfeitoTipo; titulo: string; autor?: string; ufs?: UF[]; escala?: number }): Efeito {
  const seg: Record<string, number> = {}; let geral = 0; const eco: EcoPush[] = [];
  for (const id of [...new Set(ids)].slice(0, MAX_MEDIDAS)) {
    const m = MEDIDA[id]; if (!m) continue;
    for (const [k, v] of Object.entries(m.seg)) seg[k] = (seg[k] ?? 0) + (v ?? 0);
    geral += m.geral ?? 0;
    for (const e of m.eco ?? []) { const x = eco.find((y) => y.key === e.key && y.meses === e.meses); if (x) x.delta += e.delta; else eco.push({ ...e }); }
  }
  return { id: o.id, at: o.at, tipo: o.tipo, titulo: o.titulo, ...(o.autor ? { autor: o.autor } : {}), ...(o.ufs?.length ? { ufs: o.ufs } : {}), seg, geral, eco: o.ufs?.length ? [] : eco, escala: o.escala ?? 1 };
}
/** dá para “medir” o texto do ato? Só tipos que governam; pronunciamento, anúncio, nomeação, veto e consulta não mexem em nada por si. */
export const ATO_COM_EFEITO: Ato['kind'][] = ['decreto', 'lei', 'mp', 'emergencia', 'indulto'];
export const decaimento = (age: number, unit: number) => Math.pow(0.5, Math.max(0, age) / (4 * unit));

/* ───────────── ações de governo (as “jogadas épicas”) ───────────── */
export type Resultado = 'otimo' | 'bom' | 'neutro' | 'ruim';
export const RESULTADO: Record<Resultado, { rotulo: string; mult: number; emoji: string; cor: string }> = {
  otimo: { rotulo: 'Sucesso absoluto', mult: 1.6, emoji: '🌟', cor: '#facc15' }, bom: { rotulo: 'Deu certo', mult: 1, emoji: '👍', cor: '#34d399' },
  neutro: { rotulo: 'Sem grande efeito', mult: 0.25, emoji: '😐', cor: '#94a3b8' }, ruim: { rotulo: 'Saiu pela culatra', mult: -1, emoji: '💥', cor: '#f87171' },
};
export interface Escolha { id: string; nome: string; desc: string; emoji: string; seg: SegMap; geral?: number; eco?: EcoPush[]; /** chance de sucesso mexe com o momento (ex.: “inflação alta”) */ dica?: string }
export interface AcaoDef { id: string; nome: string; emoji: string; desc: string; cooldownH: number; /** precisa escolher um estado? */ uf?: boolean; escolhas: Escolha[]; manchete: (e: Escolha, r: Resultado, uf?: UF) => string; cena: string }
export const ACOES: AcaoDef[] = [
  { id: 'cadeia', nome: 'Cadeia nacional de rádio e TV', emoji: '🎙️', desc: 'Fale ao país no horário nobre. O tom que você escolhe decide como o povo recebe.', cooldownH: 12, cena: 'tv',
    escolhas: [{ id: 'otimista', nome: 'Tom otimista', emoji: '☀️', desc: 'Promete dias melhores.', seg: { jovens: 3, trabalhadores: 2 }, geral: 1, dica: 'Funciona melhor com a economia boa.' }, { id: 'firme', nome: 'Tom firme', emoji: '🛡️', desc: 'Mostra pulso e autoridade.', seg: { empresarios: 3, aposentados: 2 }, geral: 1.5, dica: 'Funciona melhor em tempo de crise.' }, { id: 'conciliador', nome: 'Tom conciliador', emoji: '🤝', desc: 'Chama todos ao diálogo.', seg: { servidores: 3, trabalhadores: 1 }, geral: 2, dica: 'Ajuda quando a aprovação está baixa.' }],
    manchete: (e, r) => (r === 'otimo' ? `Pronunciamento em tom ${e.nome.toLowerCase().replace('tom ', '')} empolga o país` : r === 'bom' ? 'Presidente fala à nação e é bem recebido' : r === 'neutro' ? 'Pronunciamento passa sem grandes reações' : 'Panelaço marca o pronunciamento do presidente') },
  { id: 'inaugurar', nome: 'Inaugurar uma obra', emoji: '✂️', desc: 'Corte a fita de uma grande entrega em um estado. Câmeras, banda e discurso.', cooldownH: 8, uf: true, cena: 'fita',
    escolhas: [{ id: 'hospital', nome: 'Hospital regional', emoji: '🏥', desc: 'Atendimento perto de casa.', seg: { aposentados: 5, trabalhadores: 3 }, geral: 1 }, { id: 'escola', nome: 'Escola técnica', emoji: '🏫', desc: 'Formação e emprego.', seg: { jovens: 6, servidores: 2 }, eco: [{ key: 'pib', delta: 0.05, meses: 4 }] }, { id: 'ponte', nome: 'Ponte e rodovia', emoji: '🌉', desc: 'Escoa a safra e liga cidades.', seg: { agro: 5, empresarios: 3 }, eco: [{ key: 'pib', delta: 0.1, meses: 3 }, { key: 'desemprego', delta: -0.1, meses: 3 }] }, { id: 'usina', nome: 'Usina de energia', emoji: '⚡', desc: 'Energia barata para todos.', seg: { empresarios: 4, trabalhadores: 2 }, eco: [{ key: 'inflacao', delta: -0.1, meses: 3 }] }],
    manchete: (e, r, uf) => (r === 'otimo' ? `Inauguração de ${e.nome.toLowerCase()} em ${uf} reúne multidão` : r === 'bom' ? `Presidente inaugura ${e.nome.toLowerCase()} em ${uf}` : r === 'neutro' ? `Obra é inaugurada em ${uf} sob chuva fina` : `Inauguração em ${uf} termina em vaias e protesto`) },
  { id: 'reuniao', nome: 'Reunião ministerial', emoji: '🗂️', desc: 'Ouça três conselheiros, que discordam, e escolha o rumo do mês.', cooldownH: 24, cena: 'mesa',
    escolhas: [{ id: 'fazenda', nome: 'Fazenda: “segure os gastos”', emoji: '🧮', desc: 'Sinaliza austeridade.', seg: { empresarios: 3, servidores: -2 }, eco: [{ key: 'inflacao', delta: -0.15, meses: 3 }], dica: 'Acerta quando a inflação passa de 5,5%.' }, { id: 'casacivil', nome: 'Casa Civil: “acelere as obras”', emoji: '🏗️', desc: 'Sinaliza investimento.', seg: { trabalhadores: 3, empresarios: 2 }, eco: [{ key: 'desemprego', delta: -0.2, meses: 3 }, { key: 'pib', delta: 0.15, meses: 3 }], dica: 'Acerta quando o desemprego passa de 8,5%.' }, { id: 'social', nome: 'Desenvolvimento Social: “proteja os pobres”', emoji: '🤲', desc: 'Sinaliza proteção social.', seg: { trabalhadores: 3, jovens: 2, aposentados: 2 }, geral: 1, dica: 'Acerta quando a aprovação dos trabalhadores está baixa.' }],
    manchete: (e, r) => (r === 'otimo' ? 'Reunião ministerial define rumo e mercado aprova' : r === 'bom' ? 'Governo fecha prioridades em reunião ministerial' : r === 'neutro' ? 'Reunião ministerial termina sem decisões claras' : 'Reunião ministerial vaza e expõe racha no governo') },
  { id: 'viagem', nome: 'Viagem internacional', emoji: '✈️', desc: 'Leve o Brasil ao mundo e traga acordos. Cada destino abre portas diferentes.', cooldownH: 36, cena: 'mapa',
    escolhas: [{ id: 'eua', nome: 'Estados Unidos', emoji: '🇺🇸', desc: 'Investimento e tecnologia.', seg: { empresarios: 4, jovens: 1 }, eco: [{ key: 'cambio', delta: -0.1, meses: 2 }, { key: 'pib', delta: 0.1, meses: 3 }] }, { id: 'china', nome: 'China', emoji: '🇨🇳', desc: 'Compra de grãos e minério.', seg: { agro: 6, empresarios: 2 }, eco: [{ key: 'pib', delta: 0.15, meses: 3 }, { key: 'cambio', delta: -0.1, meses: 2 }] }, { id: 'ue', nome: 'União Europeia', emoji: '🇪🇺', desc: 'Acordo comercial e clima.', seg: { jovens: 3, empresarios: 3, agro: -2 }, eco: [{ key: 'pib', delta: 0.1, meses: 3 }] }, { id: 'mercosul', nome: 'Mercosul', emoji: '🌎', desc: 'Vizinhança e comércio regional.', seg: { trabalhadores: 2, empresarios: 2 }, eco: [{ key: 'pib', delta: 0.05, meses: 2 }] }],
    manchete: (e, r) => (r === 'otimo' ? `Viagem a ${e.nome} rende acordos bilionários` : r === 'bom' ? `Presidente fecha acordos em ${e.nome}` : r === 'neutro' ? `Viagem a ${e.nome} tem agenda protocolar` : `Viagem a ${e.nome} é criticada por gastos e sem resultados`) },
  { id: 'bc', nome: 'Conversa com o Banco Central', emoji: '🏦', desc: 'A Selic é decisão do BC, mas conversar não é crime. Ou é?', cooldownH: 24, cena: 'mesa',
    escolhas: [{ id: 'pedir_queda', nome: 'Pedir queda dos juros', emoji: '📉', desc: 'Pressão política por crédito mais barato.', seg: { empresarios: 2, jovens: 1 }, eco: [{ key: 'selic', delta: -0.25, meses: 2 }], dica: 'Arriscado se a inflação estiver alta.' }, { id: 'autonomia', nome: 'Respeitar a autonomia', emoji: '🧑‍⚖️', desc: 'Passa confiança ao mercado.', seg: { empresarios: 3 }, geral: 1 }, { id: 'pedir_aperto', nome: 'Apoiar um aperto', emoji: '📈', desc: 'Combate a inflação com juro alto.', seg: { aposentados: 3, empresarios: -1, jovens: -2 }, eco: [{ key: 'selic', delta: 0.25, meses: 2 }, { key: 'inflacao', delta: -0.15, meses: 3 }] }],
    manchete: (e, r) => (r === 'otimo' ? 'Mercado elogia postura do presidente com o Banco Central' : r === 'bom' ? 'Presidente se reúne com o presidente do Banco Central' : r === 'neutro' ? 'Encontro com o Banco Central não muda o cenário' : 'Pressão sobre o Banco Central assusta o mercado') },
  { id: 'crise', nome: 'Gabinete de crise', emoji: '🚨', desc: 'Vá até um estado em dificuldade. Presença conta mais do que nota oficial.', cooldownH: 12, uf: true, cena: 'mapa',
    escolhas: [{ id: 'visitar', nome: 'Ir pessoalmente', emoji: '🥾', desc: 'Presença forte, risco de improviso.', seg: { trabalhadores: 3, aposentados: 3 }, geral: 2 }, { id: 'ministro', nome: 'Enviar um ministro', emoji: '🧑‍💼', desc: 'Resposta técnica e rápida.', seg: { servidores: 2, empresarios: 1 }, geral: 1 }, { id: 'verba', nome: 'Liberar verba emergencial', emoji: '💰', desc: 'Dinheiro na ponta.', seg: { trabalhadores: 4, empresarios: 1 }, eco: [{ key: 'inflacao', delta: 0.05, meses: 2 }] }],
    manchete: (e, r, uf) => (r === 'otimo' ? `Governo age rápido e é elogiado em ${uf}` : r === 'bom' ? `Governo federal reforça atendimento em ${uf}` : r === 'neutro' ? `Auxílio chega a ${uf} sem alarde` : `Governo demora e população de ${uf} reclama`) },
  { id: 'entrevista', nome: 'Entrevista coletiva', emoji: '📺', desc: 'Perguntas difíceis ao vivo. Responder bem rende; escorregar vira meme.', cooldownH: 10, cena: 'tv',
    escolhas: [{ id: 'direto', nome: 'Responder direto', emoji: '🎯', desc: 'Franqueza.', seg: { aposentados: 2, empresarios: 2 }, geral: 1.5 }, { id: 'evasivo', nome: 'Desviar das perguntas', emoji: '🌀', desc: 'Menos risco, menos ganho.', seg: {}, geral: 0.5 }, { id: 'humor', nome: 'Descontrair com humor', emoji: '😄', desc: 'Arrisca a piada.', seg: { jovens: 3, trabalhadores: 1 }, geral: 1 }],
    manchete: (e, r) => (r === 'otimo' ? 'Presidente brilha em coletiva e vira assunto nas redes' : r === 'bom' ? 'Presidente responde a jornalistas em coletiva' : r === 'neutro' ? 'Coletiva do presidente não traz novidades' : 'Resposta do presidente em coletiva vira meme') },
  { id: 'condecora', nome: 'Condecoração oficial', emoji: '🎖️', desc: 'Homenageie quem serviu ao país. Cerimônia sóbria, ganho pequeno e seguro.', cooldownH: 6, cena: 'fita',
    escolhas: [{ id: 'medalha', nome: 'Ordem do Mérito', emoji: '🥇', desc: 'Honraria civil.', seg: { servidores: 2 }, geral: 0.5 }, { id: 'heroi', nome: 'Medalha ao herói civil', emoji: '🦸', desc: 'Reconhece a coragem.', seg: { trabalhadores: 2, jovens: 1 }, geral: 0.5 }],
    manchete: (e, r) => (r === 'ruim' ? 'Condecoração gera polêmica' : `Presidente entrega a ${e.nome} em cerimônia no Planalto`) },
];
export const ACAO: Record<string, AcaoDef> = Object.fromEntries(ACOES.map((a) => [a.id, a]));
export interface AcaoLog { id: string; at: number; acao: string; escolha: string; res: Resultado; uf?: UF; manchete: string; by: string; extra?: string }
export const cooldownLeft = (logs: AcaoLog[], acao: string, now: number) => { const d = ACAO[acao], last = Math.max(0, ...logs.filter((l) => l.acao === acao).map((l) => l.at)); return d ? Math.max(0, last + d.cooldownH * 3_600_000 - now) : 0; };
export const efeitoDeAcao = (l: AcaoLog): Efeito | null => {
  const d = ACAO[l.acao], e = d?.escolhas.find((x) => x.id === l.escolha); if (!d || !e) return null;
  return { id: l.id, at: l.at, tipo: 'acao', titulo: l.manchete, autor: l.by, ...(l.uf ? { ufs: [l.uf] } : {}), seg: e.seg, geral: e.geral ?? 0, eco: l.uf ? [] : e.eco ?? [], escala: RESULTADO[l.res].mult };
};
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
/** O RESULTADO DA JOGADA: sorteio DETERMINÍSTICO (id + escolha) deslocado pelo momento do país (inflação, desemprego, aprovação). Não dá para re-rolar. */
export function resolverAcao(def: AcaoDef, escolhaId: string, o: { id: string; ind?: Ind; aprov?: Aprov }): Resultado {
  const e = def.escolhas.find((x) => x.id === escolhaId); if (!e) return 'neutro';
  const ap = o.aprov?.geral ?? 50, ind = o.ind; let bonus = 0;
  if (def.id === 'cadeia') bonus = escolhaId === 'otimista' ? ((ind ? (ind.pib - 2) * 0.1 - (ind.desemprego - 8) * 0.06 : 0) + (ap - 50) * 0.004) : escolhaId === 'firme' ? (ap < 45 ? 0.05 : -0.02) : (ap < 50 ? 0.18 : 0.03);
  else if (def.id === 'reuniao') bonus = escolhaId === 'fazenda' ? (ind && ind.inflacao > 5.5 ? 0.25 : -0.05) : escolhaId === 'casacivil' ? (ind && ind.desemprego > 8.5 ? 0.25 : -0.05) : (o.aprov && o.aprov.segs.trabalhadores < 50 ? 0.25 : 0);
  else if (def.id === 'bc') bonus = escolhaId === 'pedir_queda' ? (ind && ind.inflacao > 5.5 ? -0.3 : 0.05) : escolhaId === 'pedir_aperto' ? (ind && ind.inflacao > 5.5 ? 0.15 : -0.1) : 0.12;
  else if (def.id === 'entrevista') bonus = escolhaId === 'direto' ? (ap > 50 ? 0.12 : -0.05) : escolhaId === 'evasivo' ? -0.06 : (ap > 55 ? 0.08 : -0.1);
  else bonus = (ap - 50) * 0.003;
  const x = hash(`${o.id}|${escolhaId}`) + bonus; // 0..1 deslocado
  return x > 0.82 ? 'otimo' : x > 0.3 ? 'bom' : x > 0.14 ? 'neutro' : 'ruim';
}

/* ───────────── aprovação (6 segmentos + clima da economia) ───────────── */
export interface Aprov { geral: number; segs: Record<SegId, number>; /** variação aproximada nas últimas 24 h do jogo */ tendencia: number; ecoMood: number }
const ecoTerm = (s: SegId, i: Ind): number => {
  const d = { pib: i.pib - 2, inf: i.inflacao - 4.5, des: i.desemprego - 8, sel: i.selic - 10.5, cam: i.cambio - 5.4 };
  const v: Record<SegId, number> = { trabalhadores: -d.des * 1 - d.inf * 0.8 + d.pib * 0.6, empresarios: d.pib * 1.2 - d.sel * 0.8 - d.inf * 0.3, servidores: -d.inf * 0.6 + d.pib * 0.3, aposentados: -d.inf * 1.2, jovens: -d.des * 1.2 + d.pib * 0.4, agro: d.cam * 1.5 - d.sel * 0.4 };
  return Math.max(-12, Math.min(12, v[s]));
};
export function aprovacao(efeitos: Efeito[], now: number, o: { unit: number; ind?: Ind }): Aprov {
  const at = (t: number) => {
    const raw: Record<SegId, number> = { trabalhadores: 0, jovens: 0, aposentados: 0, agro: 0, empresarios: 0, servidores: 0 };
    for (const e of efeitos) { if (e.at > t || (e.ufs?.length ?? 0) > 0) continue; const w = decaimento(t - e.at, o.unit) * e.escala; for (const s of SEGS) raw[s.id] += ((e.seg[s.id] ?? 0) + e.geral) * w; }
    return raw;
  };
  const build = (t: number): { geral: number; segs: Record<SegId, number> } => {
    const raw = at(t), segs = {} as Record<SegId, number>; let geral = 0;
    for (const s of SEGS) { segs[s.id] = Math.round(Math.max(3, Math.min(97, 50 + 45 * Math.tanh((raw[s.id] + (o.ind ? ecoTerm(s.id, o.ind) : 0)) / 35))) * 10) / 10; geral += segs[s.id] * s.peso; }
    return { geral: Math.round(geral * 10) / 10, segs };
  };
  const cur = build(now), prev = build(now - o.unit);
  return { geral: cur.geral, segs: cur.segs, tendencia: Math.round((cur.geral - prev.geral) * 10) / 10, ecoMood: o.ind ? Math.round(SEGS.reduce((a, s) => a + ecoTerm(s.id, o.ind!) * s.peso, 0) * 10) / 10 : 0 };
}
export const aprovSerie = (efeitos: Efeito[], now: number, o: { unit: number; ind?: Ind }, n = 24, passo = o.unit / 4): { t: number; v: number }[] => Array.from({ length: n }, (_, i) => { const t = now - (n - 1 - i) * passo; return { t, v: aprovacao(efeitos, t, o).geral }; });
export const climaAprov = (v: number) => (v >= 70 ? { rotulo: 'Popularidade nas alturas', cor: '#34d399', emoji: '🤩' } : v >= 55 ? { rotulo: 'Governo bem avaliado', cor: '#86efac', emoji: '🙂' } : v >= 45 ? { rotulo: 'Opinião dividida', cor: '#facc15', emoji: '😐' } : v >= 30 ? { rotulo: 'Governo impopular', cor: '#fb923c', emoji: '😟' } : { rotulo: 'Crise de popularidade', cor: '#f87171', emoji: '😡' });

/* ───────────── ligação com a ECONOMIA (choques) e com a URNA (opinião) ───────────── */
/** Turns efeitos em choques. Mês do jogo = floor((at − início)/duração do mês); o choque entra a partir do mês SEGUINTE (o passado nunca é reescrito). */
export function shocksFrom(efeitos: Efeito[], cfg: { startAt: number; monthMs: number } | null | undefined): Shock[] {
  if (!cfg) return [];
  const out: Shock[] = [];
  for (const e of efeitos) {
    if (!e.eco.length || e.escala === 0) continue; const m0 = Math.floor(Math.max(0, e.at - cfg.startAt) / cfg.monthMs) + 1;
    e.eco.forEach((p, i) => { const n = Math.max(1, p.meses); for (let k = 0; k < n; k++) out.push({ id: `gov-${e.id}-${i}-${k}`, month: m0 + k, key: p.key, delta: Math.round(((p.delta * e.escala) / n) * 1000) / 1000, note: e.titulo }); });
  }
  return out;
}
/**
 * A opinião que o MOTOR usa nos votos simulados (merge com fatos, campanha, pesquisas e economia):
 *  • humor do país = aprovação geral (acima de 50 anima, abaixo derruba); humor de cada estado onde houve efeito local;
 *  • momento de quem governa (candidato do mesmo uid na disputa) acompanha a aprovação; autores de leis sancionadas ganham um empurrão.
 */
export function govOpinion(efeitos: Efeito[], now: number, o: { unit: number; ind?: Ind; candidateOf: (uid: string) => string | undefined; governoUid?: string; sancionadas?: Record<string, number> }): Opinion | undefined {
  if (!efeitos.length) return undefined;
  const ap = aprovacao(efeitos, now, { unit: o.unit, ind: o.ind }), momentum: Record<string, number> = {}, mood: Partial<Record<UF, number>> = {};
  const gid = o.governoUid ? o.candidateOf(o.governoUid) : undefined; if (gid) momentum[gid] = Math.round(0.35 * Math.tanh((ap.geral - 50) / 25) * 1000) / 1000;
  for (const [uid, n] of Object.entries(o.sancionadas ?? {})) { const id = o.candidateOf(uid); if (id && id !== gid) momentum[id] = (momentum[id] ?? 0) + Math.min(0.2, 0.05 * n); }
  const loc: Partial<Record<UF, number>> = {};
  for (const e of efeitos) { if (!e.ufs?.length) continue; const w = decaimento(now - e.at, o.unit) * e.escala, v = (SEGS.reduce((a, s) => a + (e.seg[s.id] ?? 0) * s.peso, 0) + e.geral) * w; e.ufs.forEach((u) => (loc[u] = (loc[u] ?? 0) + v)); }
  for (const [u, v] of Object.entries(loc)) mood[u as UF] = Math.round(Math.tanh((v ?? 0) / 8) * 0.5 * 1000) / 1000;
  return { momentum, national: Math.round(Math.tanh((ap.geral - 50) / 30) * 0.6 * 1000) / 1000, ...(Object.keys(mood).length ? { mood } : {}) };
}

/* ───────────── projetos de lei, ofícios e decisões ───────────── */
export type EstiloAss = 'saint' | 'herr' | 'dafoe';
export const ESTILOS: { id: EstiloAss; nome: string; css: string }[] = [{ id: 'saint', nome: 'Clássica', css: "'Mrs Saint Delafield', cursive" }, { id: 'herr', nome: 'Fluida', css: "'Herr Von Muellerhoff', cursive" }, { id: 'dafoe', nome: 'Firme', css: "'Mr Dafoe', cursive" }];
export interface Assin { nome: string; estilo: EstiloAss; seed: number; at: number }
export type ProjTipo = 'pl' | 'oficio';
export interface Projeto {
  id: string; tipo: ProjTipo; at: number; autor: { uid: string; name: string; cargo: CargoRpg; uf?: UF; party?: string }; titulo: string; ementa: string; justificativa: string; artigos: string[]; medidas: string[]; assinatura: Assin;
  /** ofício de governador: o que pede (aparece no texto) */ pedido?: string;
}
export interface Decisao { projetoId: string; at: number; tipo: 'sancionou' | 'vetou' | 'atendeu' | 'negou'; razoes?: string; assinatura: Assin; by: { uid: string; name: string }; atoId?: string }
export type StatusProj = 'aguardando' | 'sancionada' | 'sancionada_tacita' | 'vetada' | 'derrubada' | 'atendido' | 'negado';
export const PRAZO_H = 72;
export const STATUS_LABEL: Record<StatusProj, { t: string; emoji: string; cor: string }> = {
  aguardando: { t: 'Aguardando o presidente', emoji: '⏳', cor: '#facc15' }, sancionada: { t: 'Sancionada', emoji: '✅', cor: '#34d399' }, sancionada_tacita: { t: 'Sancionada por decurso de prazo', emoji: '⌛', cor: '#38bdf8' },
  vetada: { t: 'Vetada', emoji: '🛑', cor: '#f87171' }, derrubada: { t: 'Veto derrubado pelo Congresso', emoji: '⚔️', cor: '#a78bfa' }, atendido: { t: 'Pedido atendido', emoji: '✅', cor: '#34d399' }, negado: { t: 'Pedido negado', emoji: '🚫', cor: '#f87171' },
};
export const quorumDerrubar = (legisladores: number) => Math.max(1, Math.ceil(legisladores / 2));
export function statusDe(p: Projeto, d: Decisao | undefined, now: number, o: { votosDerrubada?: number; legisladores?: number } = {}): StatusProj {
  if (d?.tipo === 'sancionou') return 'sancionada'; if (d?.tipo === 'atendeu') return 'atendido'; if (d?.tipo === 'negou') return 'negado';
  if (d?.tipo === 'vetou') return p.tipo === 'pl' && (o.votosDerrubada ?? 0) >= quorumDerrubar(o.legisladores ?? 1) ? 'derrubada' : 'vetada';
  return p.tipo === 'pl' && now >= p.at + PRAZO_H * 3_600_000 ? 'sancionada_tacita' : 'aguardando';
}
export const prazoRestante = (p: Projeto, now: number) => Math.max(0, p.at + PRAZO_H * 3_600_000 - now);
export const EM_VIGOR: StatusProj[] = ['sancionada', 'sancionada_tacita', 'derrubada', 'atendido'];
export const MAX_PROJ = { titulo: 90, ementa: 200, justificativa: 600, artigo: 360, artigos: 12, pedido: 300 } as const;
export function validarProjeto(p: Projeto): string | null {
  if (!p.titulo.trim()) return 'Dê um título ao projeto.'; if (p.titulo.length > MAX_PROJ.titulo) return `O título tem no máximo ${MAX_PROJ.titulo} caracteres.`;
  if (p.ementa.length > MAX_PROJ.ementa || p.justificativa.length > MAX_PROJ.justificativa) return 'Ementa ou justificativa grandes demais.';
  if (p.tipo === 'pl' && !p.artigos.some((a) => a.trim())) return 'Escreva pelo menos um artigo.';
  if (p.artigos.length > MAX_PROJ.artigos || p.artigos.some((a) => a.length > MAX_PROJ.artigo)) return `Até ${MAX_PROJ.artigos} artigos de ${MAX_PROJ.artigo} caracteres.`;
  if (p.tipo === 'oficio' && !(p.pedido ?? '').trim()) return 'Escreva o que você pede ao presidente.';
  if (p.medidas.length > MAX_MEDIDAS || p.medidas.some((m) => !MEDIDA[m])) return `Escolha até ${MAX_MEDIDAS} medidas da lista.`;
  return null;
}
/** o efeito de um projeto em vigor (sancionado, tácito, derrubado) ou de um ofício atendido */
export function efeitoDeProjeto(p: Projeto, d: Decisao | undefined, st: StatusProj): Efeito | null {
  if (!EM_VIGOR.includes(st) || !p.medidas.length) return null;
  const at = st === 'sancionada_tacita' ? p.at + PRAZO_H * 3_600_000 : d?.at ?? p.at;
  return efeitoDeMedidas(p.medidas, { id: `pl-${p.id}`, at, tipo: p.tipo === 'oficio' ? 'oficio' : 'lei', titulo: p.titulo, autor: p.autor.uid, ...(p.tipo === 'oficio' && p.autor.uf ? { ufs: [p.autor.uf] } : {}) });
}

/* ───────────── audiências populares ───────────── */
export const TEMAS_AUD = ['Saúde', 'Educação', 'Segurança', 'Economia', 'Meio ambiente', 'Transporte', 'Cultura', 'Outro'] as const;
export interface Audiencia { id: string; at: number; ate: number; tema: string; pergunta: string; por: { uid: string; name: string } }
export interface Proposta { id: string; aud: string; uid: string; name: string; uf?: string; at: number; titulo: string; texto: string; tema: string }
export interface Veredito { propostaId: string; audId: string; aceita: boolean; nota?: string; at: number }
export const MAX_PROPOSTA = { titulo: 80, texto: 420, nota: 200 } as const;
const TEMA_SEG: Record<string, SegMap> = { 'Saúde': { aposentados: 1.5, trabalhadores: 1 }, 'Educação': { jovens: 2, servidores: 0.5 }, 'Segurança': { empresarios: 1, trabalhadores: 0.5, aposentados: 1 }, 'Economia': { trabalhadores: 1, empresarios: 1 }, 'Meio ambiente': { jovens: 1.5 }, 'Transporte': { trabalhadores: 1.5 }, 'Cultura': { jovens: 1 }, 'Outro': { trabalhadores: 0.5 } };
/** audiência encerrada com vereditos → efeito: quem acata propostas sobe, quem ignora todas ou rejeita tudo perde pontos (governo “surdo”) */
export function efeitoDeAudiencia(a: Audiencia, props: Proposta[], vers: Veredito[], now: number): Efeito | null {
  if (now < a.ate || !props.length) return null;
  const vd = vers.filter((v) => v.audId === a.id), ok = vd.filter((v) => v.aceita), seg: Record<string, number> = {};
  for (const v of ok) { const p = props.find((x) => x.id === v.propostaId); for (const [k, x] of Object.entries(TEMA_SEG[p?.tema ?? 'Outro'] ?? {})) seg[k] = (seg[k] ?? 0) + (x ?? 0); }
  const respondidas = vd.length / props.length, surdo = respondidas < 0.5 ? -(0.5 - respondidas) * 4 : 0, rej = vd.length ? (vd.length - ok.length) / vd.length : 0;
  return { id: `aud-${a.id}`, at: a.ate, tipo: 'audiencia', titulo: `Audiência: ${a.pergunta}`, autor: a.por.uid, seg, geral: Math.round((Math.min(4, ok.length * 0.8) + surdo - (rej > 0.8 ? 1.5 : 0)) * 100) / 100, eco: [], escala: 1 };
}

/* ───────────── reunir tudo numa lista de efeitos ───────────── */
export interface FonteEfeitos { atos: Ato[]; projetos: Projeto[]; decisoes: Record<string, Decisao>; derrubadas: Record<string, number>; legisladores: number; acoes: AcaoLog[]; audiencias: Audiencia[]; propostas: Proposta[]; vereditos: Veredito[] }
export function reunirEfeitos(f: FonteEfeitos, now: number, tk?: Pick<TickCfg, 'on' | 'hora'> | null): { efeitos: Efeito[]; sancionadas: Record<string, number> } {
  const out: Efeito[] = [], sancionadas: Record<string, number> = {};
  for (const a of f.atos) { if (a.projetoId || !a.medidas?.length || !ATO_COM_EFEITO.includes(a.kind)) continue; out.push(efeitoDeMedidas(a.medidas, { id: `ato-${a.id}`, at: a.at, tipo: a.escopo === 'estadual' ? 'estadual' : (a.kind as EfeitoTipo), titulo: a.title, autor: a.by.uid, ufs: a.escopo === 'estadual' ? a.ufs : undefined })); }
  for (const p of f.projetos) { const d = f.decisoes[p.id], st = statusDe(p, d, now, { votosDerrubada: f.derrubadas[p.id] ?? 0, legisladores: f.legisladores }), e = efeitoDeProjeto(p, d, st); if (e) { out.push(e); if (p.tipo === 'pl') sancionadas[p.autor.uid] = (sancionadas[p.autor.uid] ?? 0) + 1; } }
  for (const l of f.acoes) { const e = efeitoDeAcao(l); if (e) out.push(e); }
  for (const a of f.audiencias) { const e = efeitoDeAudiencia(a, f.propostas.filter((p) => p.aud === a.id), f.vereditos, now); if (e) out.push(e); }
  // TICK: a lei é publicada na hora (Diário, Discord, WhatsApp), mas os EFEITOS (aprovação, economia, voto) só valem a partir do próximo tick
  const vig = tk?.on ? out.map((e) => ({ ...e, at: vigoraEm(e.at, tk), feito: e.at })) : out;
  return { efeitos: vig.sort((a, b) => a.at - b.at), sancionadas };
}
/** onde está o candidato de um uid (para o motor ligar leis e governo ao voto) */
export const candidateOfUid = (cands: (Candidate | undefined)[]) => { const m = new Map<string, string>(); cands.forEach((c) => { if (c?.uid && !m.has(c.uid)) m.set(c.uid, c.id); }); return (u: string) => m.get(u); };

/* ───────────── assinatura (o “canetaço”) ───────────── */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
/** o que o jogador escreveu bate com o nome dele? Aceita nome completo, ou primeiro + último nome; nunca só um nome quando o dele tem mais de um. */
export function assinaturaOk(typed: string, fullName: string): boolean {
  const t = fold(typed).split(' ').filter(Boolean), n = fold(fullName).split(' ').filter(Boolean); if (!t.length || !n.length) return false;
  if (n.length === 1) return t.length === 1 && t[0] === n[0];
  return t.length >= 2 && t[0] === n[0] && t[t.length - 1] === n[n.length - 1];
}
export const seedOf = (s: string) => Math.floor(hash(fold(s)) * 1e9);
export const novaAssinatura = (nome: string, estilo: EstiloAss, at = Date.now()): Assin => ({ nome: nome.trim().replace(/\s+/g, ' ').slice(0, 60), estilo, seed: seedOf(nome + estilo), at });
/** o rabisco (floreio) da assinatura: determinístico a partir do nome, desenhado como um caminho SVG suave */
export function floreio(seed: number, w = 320): string {
  const r = (i: number) => hash(`${seed}|${i}`), y0 = 54, pts: [number, number][] = [[10 + r(0) * 20, y0 + r(1) * 8]];
  const n = 5 + Math.floor(r(2) * 3); for (let i = 1; i <= n; i++) pts.push([10 + ((w - 20) * i) / n + (r(i * 3) - 0.5) * 14, y0 + (r(i * 3 + 1) - 0.5) * 22 + (i % 2 ? -7 : 6)]);
  pts.push([w - 8, y0 + 4 + r(40) * 8]);
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) { const [px, py] = pts[i - 1], [x, y] = pts[i], cx = (px + x) / 2; d += ` Q${cx.toFixed(1)} ${(py + (r(60 + i) - 0.5) * 30).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }
  return d;
}
export const fmtPrazo = (ms: number) => { const m = Math.floor(ms / 60_000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}min` : `${m}min`; };

/** lê o nó `gabinete` cru do banco (cada documento guarda o JSON num campo `json`) — usado pelo servidor e pelo congelamento do plano */
type Raw = Record<string, { json?: string } & Record<string, unknown>>;
const pj = <T,>(x: { json?: string } | undefined): T | null => { try { return x?.json ? (JSON.parse(x.json) as T) : null; } catch { return null; } };
const vals = <T,>(o: unknown) => Object.values((o ?? {}) as Raw).map((x) => pj<T>(x)).filter(Boolean) as T[];
export function fonteFromDb(g: unknown, mandatos: unknown): FonteEfeitos {
  const r = (g ?? {}) as Record<string, unknown>;
  const decisoes = Object.fromEntries(vals<Decisao>(r.decisoes).map((d) => [d.projetoId, d]));
  const derr = Object.fromEntries(Object.entries((r.derrubadas ?? {}) as Record<string, Record<string, unknown>>).map(([k, m]) => [k, Object.keys(m ?? {}).length]));
  const flat = <T,>(o: unknown) => Object.values((o ?? {}) as Record<string, Raw>).flatMap((x) => vals<T>(x));
  const legisladores = Object.values((mandatos ?? {}) as Record<string, { office?: string }>).filter((m) => m.office === 'senador' || m.office === 'deputado').length;
  return { atos: vals<Ato>(r.atos), projetos: vals<Projeto>(r.projetos), decisoes, derrubadas: derr, legisladores, acoes: vals<AcaoLog>(r.acoes), audiencias: vals<Audiencia>(r.audiencias), propostas: flat<Proposta>(r.propostas), vereditos: flat<Veredito>(r.vereditos) };
}

/** a “duração de um mês” do jogo (a economia manda; sem economia, 24 h) */
export const unitOf = (cfg: { monthMs: number } | null | undefined) => cfg?.monthMs ?? 86_400_000;
