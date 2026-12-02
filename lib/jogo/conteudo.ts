import { hashSeed, mulberry32 } from '../engine/prng';
import { STATES, type UF } from '../states';
import type { LogEntry } from '../campaign';
import { avaliarTexto, temFonte, type Avaliacao } from './avaliador';
import type { Desempenho } from './acoes';

/**
 * CONTEÚDO E PONTUAÇÃO DAS INTERAÇÕES DE CAMPANHA. O que o eleitor quer ouvir muda de estado para estado e com a economia (inflação alta → Economia pesa).
 * Cada interação transforma as ESCOLHAS do jogador em um Desempenho. O sorteio existe só para montar o cenário (quais eleitores aparecem na rua, quais perguntas vêm);
 * o RESULTADO depende somente do que o jogador responde.
 */
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const r2 = (n: number) => Math.round(n * 100) / 100;
export const TEMAS_LISTA = ['Economia', 'Saúde', 'Segurança', 'Educação', 'Emprego', 'Meio ambiente', 'Corrupção'] as const;
export type Tema = (typeof TEMAS_LISTA)[number];
const pickN = <T,>(list: T[], n: number, seed: string): T[] => { const r = mulberry32(hashSeed(seed)), a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

/** o que o eleitor de cada estado quer ouvir (0..1): base fixa do estado + inclinação da economia */
export function temasQuentes(uf?: UF, ind?: { inflacao: number; desemprego: number; pib: number }): Record<Tema, number> {
  const r = mulberry32(hashSeed(`quente|${uf ?? 'BR'}`)), out = {} as Record<Tema, number>;
  TEMAS_LISTA.forEach((t) => (out[t] = 0.25 + 0.5 * r()));
  if (ind) { out.Economia += clamp((ind.inflacao - 4.5) / 6) * 0.35; out.Emprego += clamp((ind.desemprego - 8) / 6) * 0.4; out.Economia += clamp((2 - ind.pib) / 4) * 0.2; }
  const m = Math.max(...Object.values(out)); TEMAS_LISTA.forEach((t) => (out[t] = r2(clamp(out[t] / m))));
  return out;
}
export const temaQuente = (tema: string, uf?: UF, ind?: Parameters<typeof temasQuentes>[1]) => temasQuentes(uf, ind)[tema as Tema] ?? 0.5;
export const rankTemas = (uf?: UF, ind?: Parameters<typeof temasQuentes>[1]) => Object.entries(temasQuentes(uf, ind)).sort((a, b) => b[1] - a[1]).map(([t, v]) => ({ tema: t as Tema, peso: v }));

/** nota do texto → Desempenho (usado em discurso, post, proposta, nota…) */
export const desempenhoDeTexto = (a: Avaliacao, extra: Partial<Desempenho> = {}): Desempenho => ({ nota: a.nota, risco: a.risco, hostilidade: a.hostilidade, originalidade: a.originalidade, concretude: a.concretude, empatia: a.empatia, resumo: [...a.positivos.map((x) => `✔ ${x}`), ...a.negativos.map((x) => `✘ ${x}`)], ...extra });
const media = (ds: Desempenho[], extra: Partial<Desempenho> = {}): Desempenho => { const m = (k: 'nota' | 'risco' | 'hostilidade' | 'originalidade' | 'concretude' | 'empatia') => r2(ds.reduce((s, d) => s + d[k], 0) / Math.max(1, ds.length)); return { nota: m('nota'), risco: m('risco'), hostilidade: m('hostilidade'), originalidade: m('originalidade'), concretude: m('concretude'), empatia: m('empatia'), resumo: ds.flatMap((d) => d.resumo ?? []).slice(0, 6), ...extra }; };

/* ─────────── conversas de rua (corpo a corpo) ─────────── */
export type TagResp = 'empatia' | 'concreto' | 'promessa' | 'ataque' | 'evasiva' | 'dados';
export interface Persona { id: string; nome: string; idade: number; perfil: string; emoji: string; tema: Tema; fala: string; gosta: TagResp[]; odeia: TagResp[] }
export const PERSONAS: Persona[] = [
  { id: 'dona-rosa', nome: 'Dona Rosa', idade: 62, perfil: 'aposentada, fila do posto de saúde', emoji: '👵', tema: 'Saúde', fala: 'Faz quatro meses que espero uma consulta com o cardiologista. O que o senhor vai fazer?', gosta: ['concreto', 'empatia'], odeia: ['promessa', 'evasiva'] },
  { id: 'seu-ze', nome: 'Seu Zé', idade: 48, perfil: 'motorista de ônibus', emoji: '🚌', tema: 'Economia', fala: 'O diesel subiu de novo e o salário não. Como é que a gente fecha o mês?', gosta: ['dados', 'concreto'], odeia: ['ataque', 'evasiva'] },
  { id: 'ana-prof', nome: 'Ana', idade: 34, perfil: 'professora da rede pública', emoji: '👩‍🏫', tema: 'Educação', fala: 'A escola cai aos pedaços e falta merenda. Cadê o investimento?', gosta: ['dados', 'empatia'], odeia: ['promessa'] },
  { id: 'thiago', nome: 'Thiago', idade: 23, perfil: 'recém-formado, sem emprego', emoji: '🎓', tema: 'Emprego', fala: 'Mandei 200 currículos. Alguém vai olhar para quem está começando?', gosta: ['concreto', 'empatia'], odeia: ['evasiva', 'ataque'] },
  { id: 'cabo-souza', nome: 'Cabo Souza', idade: 51, perfil: 'policial militar', emoji: '👮', tema: 'Segurança', fala: 'Viatura sem combustível e colete vencido. Como vamos garantir a segurança?', gosta: ['dados', 'concreto'], odeia: ['evasiva', 'empatia'] },
  { id: 'luiza', nome: 'Luiza', idade: 29, perfil: 'ativista ambiental', emoji: '🌳', tema: 'Meio ambiente', fala: 'O rio da cidade virou esgoto. Qual é a sua meta de verdade?', gosta: ['dados', 'concreto'], odeia: ['promessa', 'evasiva'] },
  { id: 'carlos-comerciante', nome: 'Carlos', idade: 57, perfil: 'dono de mercadinho', emoji: '🛒', tema: 'Economia', fala: 'Imposto, taxa, fiscal. Quem vai olhar para o pequeno?', gosta: ['concreto', 'promessa'], odeia: ['ataque'] },
  { id: 'marta', nome: 'Marta', idade: 41, perfil: 'mãe solo, diarista', emoji: '👩‍👧', tema: 'Emprego', fala: 'Não tenho com quem deixar meu filho para trabalhar. Creche tem vaga?', gosta: ['empatia', 'concreto'], odeia: ['promessa', 'ataque'] },
  { id: 'jorge', nome: 'Jorge', idade: 66, perfil: 'ex-servidor público', emoji: '🧓', tema: 'Corrupção', fala: 'Todo político promete honestidade e depois some. Por que o senhor seria diferente?', gosta: ['dados', 'empatia'], odeia: ['promessa', 'ataque'] },
  { id: 'bia', nome: 'Bia', idade: 19, perfil: 'estudante universitária', emoji: '🎒', tema: 'Educação', fala: 'Cortaram a bolsa e eu posso largar o curso. O que vai mudar?', gosta: ['concreto', 'dados'], odeia: ['evasiva'] },
  { id: 'pastor-davi', nome: 'Pastor Davi', idade: 53, perfil: 'líder comunitário', emoji: '⛪', tema: 'Segurança', fala: 'Os jovens aqui perdem o rumo para o crime. Existe projeto para eles?', gosta: ['empatia', 'concreto'], odeia: ['ataque', 'evasiva'] },
  { id: 'dr-paulo', nome: 'Dr. Paulo', idade: 45, perfil: 'médico do posto de saúde', emoji: '🩺', tema: 'Saúde', fala: 'Falta insumo básico no posto. Quanto o senhor pretende colocar no orçamento?', gosta: ['dados', 'concreto'], odeia: ['promessa', 'empatia'] },
];
export interface OpcaoResp { id: string; texto: string; tags: TagResp[] }
export const RESPOSTAS: (p: Persona) => OpcaoResp[] = (p) => [
  { id: 'e', texto: `Entendo a sua situação. Vou te ouvir primeiro: me conta o que mais pesa no dia a dia em ${p.tema.toLowerCase()}.`, tags: ['empatia'] },
  { id: 'c', texto: `Meu plano para ${p.tema.toLowerCase()} tem meta e prazo: vamos priorizar o que já está aprovado e cobrar resultado a cada três meses.`, tags: ['concreto'] },
  { id: 'd', texto: `Os dados mostram que o problema de ${p.tema.toLowerCase()} aqui é de gestão, e dá para corrigir com o orçamento que já existe.`, tags: ['dados', 'concreto'] },
  { id: 'p', texto: 'Pode confiar: com o meu governo isso acaba de vez, eu garanto que resolvo tudo.', tags: ['promessa'] },
  { id: 'a', texto: 'Isso é culpa dos adversários, que arruinaram tudo. Vote em mim e eles vão pagar.', tags: ['ataque'] },
  { id: 'v', texto: 'Esse é um tema complexo, tem muitos lados. Vamos conversar em outro momento.', tags: ['evasiva'] },
];
/** 0..1: o quanto a resposta agrada a ESTA pessoa (depende de quem ela é e do que ela valoriza) */
export function pontuarConversa(p: Persona, o: OpcaoResp): number {
  let s = 0.45; for (const t of o.tags) { if (p.gosta.includes(t)) s += 0.3; if (p.odeia.includes(t)) s -= 0.4; if (t === 'ataque' || t === 'promessa') s -= 0.1; if (t === 'dados' || t === 'concreto') s += 0.05; }
  return r2(clamp(s));
}
export const eleitoresDaRua = (uf: string, n: number, seed: string) => pickN(PERSONAS, 4, `rua|${uf}|${seed}|${n}`);
export function desempenhoConversas(pares: { p: Persona; o: OpcaoResp }[]): Desempenho {
  const sc = pares.map(({ p, o }) => pontuarConversa(p, o)), tags = pares.flatMap((x) => x.o.tags);
  const has = (t: TagResp) => tags.filter((x) => x === t).length / Math.max(1, pares.length);
  return { nota: r2(sc.reduce((a, b) => a + b, 0) / Math.max(1, sc.length)), risco: clamp(0.08 + 0.5 * has('ataque') + 0.3 * has('promessa') + 0.15 * has('evasiva')), hostilidade: clamp(has('ataque') * 0.8), originalidade: 1, concretude: clamp(has('concreto') + has('dados')), empatia: clamp(has('empatia') * 1.5), quente: 0.6,
    resumo: pares.map(({ p, o }, i) => `${sc[i] >= 0.6 ? '✔' : '✘'} ${p.nome}: ${sc[i] >= 0.6 ? 'gostou da resposta' : p.odeia.some((t) => o.tags.includes(t)) ? 'se irritou com a resposta' : 'não se convenceu'}.`) };
}

/* ─────────── entrevista ─────────── */
export interface Pergunta { id: string; tema: Tema; texto: string; armadilha: 'hostil' | 'neutra' | 'amigavel'; exige: string[] }
export const PERGUNTAS: Pergunta[] = [
  { id: 'q1', tema: 'Economia', texto: 'O senhor promete mais gasto social, mas a conta fecha? De onde vem o dinheiro?', armadilha: 'hostil', exige: [] }, { id: 'q2', tema: 'Corrupção', texto: 'Há uma denúncia circulando sobre o seu entorno. O que o senhor tem a dizer ao eleitor?', armadilha: 'hostil', exige: [] },
  { id: 'q3', tema: 'Segurança', texto: 'Quais são as três primeiras medidas contra a violência no seu governo?', armadilha: 'neutra', exige: [] }, { id: 'q4', tema: 'Saúde', texto: 'Como reduzir a fila do SUS em um ano?', armadilha: 'neutra', exige: [] },
  { id: 'q5', tema: 'Educação', texto: 'Qual a sua meta para alfabetização e para o ensino técnico?', armadilha: 'amigavel', exige: [] }, { id: 'q6', tema: 'Emprego', texto: 'O que o senhor diz ao jovem que não consegue o primeiro emprego?', armadilha: 'amigavel', exige: [] },
  { id: 'q7', tema: 'Meio ambiente', texto: 'Produção e preservação: dá para ter as duas coisas? Como?', armadilha: 'neutra', exige: [] }, { id: 'q8', tema: 'Economia', texto: 'A inflação está comendo o salário. O que fazer já no primeiro mês?', armadilha: 'hostil', exige: [] },
  { id: 'q9', tema: 'Corrupção', texto: 'Que mecanismos concretos de transparência o senhor vai adotar?', armadilha: 'amigavel', exige: [] },
];
export const perguntasEntrevista = (seed: string) => pickN(PERGUNTAS, 3, `entrevista|${seed}`);
export const TONS = [{ id: 'calmo', rotulo: '😌 Calmo' }, { id: 'firme', rotulo: '💪 Firme' }, { id: 'proximo', rotulo: '🤝 Próximo' }, { id: 'combativo', rotulo: '🔥 Combativo' }] as const;
export type Tom = (typeof TONS)[number]['id'];
const TOM_CERTO: Record<Pergunta['armadilha'], Tom[]> = { hostil: ['calmo', 'firme'], neutra: ['firme', 'proximo', 'calmo'], amigavel: ['proximo', 'firme'] };
export function desempenhoEntrevista(rs: { q: Pergunta; texto: string; tom: Tom }[], anteriores: string[] = []): Desempenho {
  const ds = rs.map(({ q, texto, tom }) => { const a = avaliarTexto(texto, { tema: q.tema, objetivo: q.armadilha === 'hostil' ? 'defender' : 'explicar', min: 14, max: 90, anteriores }); const tomOk = TOM_CERTO[q.armadilha].includes(tom) ? 1 : tom === 'combativo' ? 0.2 : 0.55; const d = desempenhoDeTexto(a); d.nota = r2(clamp(a.nota * (0.65 + 0.35 * tomOk))); d.risco = r2(clamp(d.risco + (tom === 'combativo' && q.armadilha === 'hostil' ? 0.25 : 0))); if (tomOk < 0.5) d.resumo = [...(d.resumo ?? []), `✘ O tom “${tom}” não combina com essa pergunta.`]; return d; });
  return media(ds, { quente: rs.length ? rs.reduce((a, r) => a + 0.3 + 0.7 * (avaliarTexto(r.texto, { tema: r.q.tema }).relevancia), 0) / rs.length : 0.5 });
}

/* ─────────── programa de TV ─────────── */
export const BLOCOS_TV = [{ id: 'proposta', rotulo: '🧾 Propostas', desc: 'Mostra o plano' }, { id: 'depoimento', rotulo: '🗣️ Depoimentos', desc: 'Gente comum fala de você' }, { id: 'jingle', rotulo: '🎵 Jingle', desc: 'Fixa o nome e o número' }, { id: 'bio', rotulo: '📖 Biografia', desc: 'Quem é você' }, { id: 'ataque', rotulo: '⚔️ Contraste', desc: 'Compara com o rival' }] as const;
export type BlocoTv = (typeof BLOCOS_TV)[number]['id'];
export const TV_SEGUNDOS = 60;
/** a mistura IDEAL depende do seu momento: pouco conhecido → jingle/bio; rejeição alta → depoimentos; atrás do líder → contraste (sem exagero) */
export function idealTv(self: { know: number; approval: number; rejection: number }, atras: boolean): Record<BlocoTv, number> {
  const k = clamp(self.know / 100), rj = clamp((self.rejection - 15) / 45), ap = clamp((self.approval - 40) / 50);
  const raw: Record<BlocoTv, number> = { proposta: 0.8 + 1.0 * ap, depoimento: 0.5 + 1.8 * rj, jingle: 0.5 + 1.8 * (1 - k), bio: 0.4 + 1.6 * (1 - k) * (1 - ap * 0.5), ataque: atras ? 0.9 : 0.15 };
  const s = Object.values(raw).reduce((a, b) => a + b, 0); return Object.fromEntries(Object.entries(raw).map(([b, v]) => [b, Math.round((v / s) * TV_SEGUNDOS)])) as Record<BlocoTv, number>;
}
export function desempenhoTv(aloc: Record<BlocoTv, number>, self: { know: number; approval: number; rejection: number }, atras: boolean): Desempenho {
  const ideal = idealTv(self, atras), tot = Object.values(aloc).reduce((a, b) => a + b, 0) || 1, norm = Object.fromEntries(Object.entries(aloc).map(([k, v]) => [k, (v / tot) * TV_SEGUNDOS])) as Record<BlocoTv, number>;
  const dist = BLOCOS_TV.reduce((a, b) => a + Math.abs(norm[b.id] - ideal[b.id]), 0) / (2 * TV_SEGUNDOS), neg = norm.ataque / TV_SEGUNDOS, falta = tot < TV_SEGUNDOS - 1 ? 0.15 : 0;
  const maior = BLOCOS_TV.reduce((a, b) => (norm[b.id] - ideal[b.id] > norm[a.id] - ideal[a.id] ? b : a)), menor = BLOCOS_TV.reduce((a, b) => (norm[b.id] - ideal[b.id] < norm[a.id] - ideal[a.id] ? b : a));
  return { nota: r2(clamp(1 - 1.4 * dist - falta)), risco: r2(clamp(neg > 0.4 ? 0.3 + neg * 0.6 : 0.08)), hostilidade: r2(clamp(neg * 0.9)), originalidade: 1, concretude: r2(clamp(norm.proposta / 20)), empatia: r2(clamp(norm.depoimento / 15)), quente: 0.6,
    resumo: [`Mistura ideal para o seu momento: ${BLOCOS_TV.map((b) => `${b.rotulo.split(' ')[1]} ${ideal[b.id]}s`).join(' · ')}.`, norm[maior.id] - ideal[maior.id] > 6 ? `✘ Exagerou em ${maior.rotulo.slice(2)}.` : '✔ Nenhum bloco exagerado.', ideal[menor.id] - norm[menor.id] > 6 ? `✘ Faltou ${menor.rotulo.slice(2)}.` : '✔ Boa cobertura dos blocos.', neg > 0.4 ? '✘ Programa negativo demais: o eleitor rejeita.' : '✔ Tom equilibrado.'] };
}

/* ─────────── jantar de arrecadação ─────────── */
export interface Doador { id: string; nome: string; emoji: string; perfil: string; doacao: number; duvidoso: boolean; nota: string }
export const DOADORES: Doador[] = [
  { id: 'ind', nome: 'Industrial Haroldo', emoji: '🏭', perfil: 'indústria local', doacao: 22, duvidoso: false, nota: 'Doação legal, com recibo.' }, { id: 'sind', nome: 'Sindicato dos Metalúrgicos', emoji: '⚒️', perfil: 'sindicato', doacao: 14, duvidoso: false, nota: 'Contribuição declarada.' },
  { id: 'agro', nome: 'Cooperativa Agro Vale', emoji: '🌾', perfil: 'agronegócio', doacao: 20, duvidoso: false, nota: 'Doação legal, com recibo.' }, { id: 'prof', nome: 'Associação de Médicos', emoji: '🩺', perfil: 'classe profissional', doacao: 12, duvidoso: false, nota: 'Contribuição declarada.' },
  { id: 'emp', nome: 'Empreiteira Veloz', emoji: '🏗️', perfil: 'obras públicas', doacao: 40, duvidoso: true, nota: 'Quer contratos em troca. Doação “por fora”.' }, { id: 'bicho', nome: 'Banqueiro do jogo', emoji: '🎲', perfil: 'origem obscura', doacao: 55, duvidoso: true, nota: 'Dinheiro vivo, sem recibo.' },
  { id: 'cons', nome: 'Rede de Supermercados', emoji: '🛒', perfil: 'varejo', doacao: 16, duvidoso: false, nota: 'Doação legal, com recibo.' }, { id: 'lobista', nome: 'Lobista de Brasília', emoji: '🕴️', perfil: 'lobby', doacao: 35, duvidoso: true, nota: 'Pede favores futuros.' },
];
export const MESAS = 5;
export function desempenhoJantar(ids: string[]): Desempenho {
  const ch = ids.slice(0, MESAS).map((i) => DOADORES.find((d) => d.id === i)).filter((d): d is Doador => !!d), arr = ch.reduce((a, d) => a + d.doacao, 0), duv = ch.filter((d) => d.duvidoso).length;
  return { nota: r2(clamp(arr / 90)), risco: r2(clamp(0.05 + duv * 0.3)), hostilidade: 0, originalidade: 1, concretude: 0.5, empatia: 0.5, arrecadado: arr, duvidosos: duv, quente: 0.5,
    resumo: [`Arrecadação: ${arr} de verba com ${ch.length} convidado(s).`, duv ? `✘ ${duv} doador(es) duvidoso(s): ${duv >= 2 ? 'isso vira escândalo de caixa 2.' : 'risco de denúncia.'}` : '✔ Só doações legais, com recibo.'] };
}

/* ─────────── aliança ─────────── */
export interface Concessao { id: string; texto: string; custo: number; agrada: string[] }
export const CONCESSOES: Concessao[] = [
  { id: 'cargos', texto: 'Oferecer cargos de peso no futuro governo', custo: 0.2, agrada: ['poder', 'pragmatico'] }, { id: 'obra', texto: 'Prometer obra prioritária na região', custo: 0.1, agrada: ['local', 'pragmatico'] },
  { id: 'pauta', texto: 'Incluir a pauta do aliado no seu programa', custo: 0.15, agrada: ['ideologico'] }, { id: 'verba', texto: 'Repassar parte da verba de campanha', custo: 0.25, agrada: ['poder', 'local'] },
  { id: 'palanque', texto: 'Dar espaço igual no palanque e na TV', custo: 0.05, agrada: ['ideologico', 'poder'] }, { id: 'nada', texto: 'Não ceder nada: pedir o apoio “pelo bem do país”', custo: 0, agrada: [] },
];
export const PERFIS_ALIADO = ['poder', 'local', 'ideologico', 'pragmatico'] as const;
export const aliadoDe = (uf: string) => { const r = mulberry32(hashSeed(`aliado|${uf}`)); return { nome: ['Prefeito', 'Deputado', 'Ex-governador', 'Presidente do partido'][Math.floor(r() * 4)], perfil: PERFIS_ALIADO[Math.floor(r() * 4)], exigencia: 0.35 + 0.3 * r() }; };
export function desempenhoAlianca(uf: string, escolhas: string[], proximidade: number): Desempenho {
  const a = aliadoDe(uf), ch = CONCESSOES.filter((c) => escolhas.includes(c.id)).slice(0, 2), agrada = ch.filter((c) => c.agrada.includes(a.perfil)).length, custo = ch.reduce((s, c) => s + c.custo, 0);
  const nota = clamp(0.2 + 0.28 * agrada + 0.3 * clamp(proximidade) + 0.5 * custo - (ch.length === 1 && ch[0].id === 'nada' ? 0.1 : 0));
  return { nota: r2(nota), risco: r2(clamp(0.08 + (custo > 0.4 ? 0.2 : 0))), hostilidade: 0, originalidade: 1, concretude: 0.5, empatia: 0.5, quente: 0.5, resumo: [`${a.nome} é do perfil “${a.perfil}” e ${agrada ? 'gostou do que você ofereceu' : 'não viu vantagem na sua oferta'}.`, proximidade >= 0.6 ? '✔ Vocês pensam parecido.' : '✘ A distância ideológica pesa na negociação.'] };
}

/* ─────────── provas para ataque/denúncia ─────────── */
export interface Prova { id: string; titulo: string; forca: number; fonte: string }
const BOATOS: Prova[] = [{ id: 'boato1', titulo: '“Todo mundo sabe que ele é desonesto”', forca: 0.04, fonte: 'boato' }, { id: 'boato2', titulo: 'Print sem origem circulando no grupo', forca: 0.08, fonte: 'boato' }];
/** provas REAIS: o histórico do alvo (gafes, crises, ataques que pegaram, escândalos da economia) vira munição, com força proporcional ao estrago registrado */
export function provasContra(alvo: string, log: LogEntry[], now: number, escandalos: { quem: string; texto: string; forca: number; at: number }[] = []): Prova[] {
  const out: Prova[] = [];
  for (const l of log) { if (l.actor !== alvo || now - l.at > 7 * 24 * 3_600_000) continue; const e = l.out.effects.find((x) => x.id === alvo); const ruim = l.out.flags.some((f) => f === 'gafe' || f === 'crise' || f === 'bumerangue'); if (!ruim || !e) continue; out.push({ id: `l-${l.id}`, titulo: l.out.title, forca: r2(clamp(0.25 + (Math.max(0, -e.apr) + Math.max(0, e.rej)) / 18, 0, 0.95)), fonte: 'campanha' }); }
  for (const s of escandalos) if (s.quem === alvo && now - s.at < 7 * 24 * 3_600_000) out.push({ id: `s-${s.at}`, titulo: s.texto, forca: r2(clamp(0.45 + s.forca * 0.5, 0, 0.98)), fonte: 'imprensa' });
  return [...out.sort((a, b) => b.forca - a.forca).slice(0, 5), ...BOATOS];
}
export function desempenhoAtaque(texto: string, provas: Prova[], alvoNome: string, tema: string, tipo: 'ataque' | 'denunciar', anteriores: string[] = []): Desempenho {
  const a = avaliarTexto(texto, { tema, objetivo: 'atacar', exige: [alvoNome], min: tipo === 'ataque' ? 18 : 8, max: 120, anteriores }), fs = provas.map((p) => p.forca).sort((x, y) => y - x);
  const prova = fs.length ? clamp(1 - fs.reduce((acc, f, i) => acc * (1 - f * (i === 0 ? 1 : 0.6)), 1)) : 0;
  return desempenhoDeTexto(a, { prova: r2(prova), resumo: [`${prova >= 0.6 ? '✔' : '✘'} Força das provas anexadas: ${Math.round(prova * 100)}%.`, ...(desempenhoDeTexto(a).resumo ?? [])] });
}

/* ─────────── santinho (panfleto) ─────────── */
export const SLOGANS = [
  { id: 's1', texto: 'Mais emprego em 2 anos, com qualificação.', tag: 'concreto' }, { id: 's2', texto: 'Com você, por cada família.', tag: 'empatia' },
  { id: 's3', texto: 'Trabalho, saúde e respeito.', tag: 'vago' }, { id: 's4', texto: 'Chega de corrupção! Eles têm de pagar!', tag: 'ataque' },
] as const;
const SLOGAN_NOTA: Record<string, number> = { concreto: 0.9, empatia: 0.8, vago: 0.5, ataque: 0.4 };
export function desempenhoSantinho(slogan: string, pilares: string[], uf?: UF, ind?: Parameters<typeof temasQuentes>[1]): Desempenho {
  const sl = SLOGANS.find((s) => s.id === slogan), q = temasQuentes(uf, ind), p = pilares.slice(0, 3), quente = p.length ? p.reduce((a, t) => a + (q[t as Tema] ?? 0.4), 0) / p.length : 0;
  const foco = p.length === 3 ? 1 : p.length === 2 ? 0.7 : 0.4, nota = r2(clamp(0.45 * quente + 0.25 * (SLOGAN_NOTA[sl?.tag ?? 'vago'] ?? 0.5) + 0.3 * foco));
  return { nota, risco: r2(sl?.tag === 'ataque' ? 0.35 : 0.06), hostilidade: sl?.tag === 'ataque' ? 0.5 : 0, originalidade: 1, concretude: sl?.tag === 'concreto' ? 0.9 : 0.4, empatia: sl?.tag === 'empatia' ? 0.9 : 0.4, quente: r2(quente),
    resumo: [`${quente >= 0.65 ? '✔' : '✘'} Os pilares escolhidos ${quente >= 0.65 ? 'batem com o que o estado quer ouvir' : 'não são a prioridade do estado agora'} (${Math.round(quente * 100)}%).`, foco < 1 ? '✘ Escolha 3 pilares: o santinho precisa de foco.' : '✔ Três pilares: foco certo.', sl?.tag === 'ataque' ? '✘ Slogan agressivo assusta parte do eleitorado.' : sl?.tag === 'vago' ? '✘ Slogan vago: não diz o que muda.' : '✔ Slogan que comunica.'] };
}
/* ─────────── post ─────────── */
export const FORMATOS = [{ id: 'texto', rotulo: '📝 Texto' }, { id: 'arte', rotulo: '🎨 Arte' }, { id: 'video', rotulo: '🎬 Vídeo' }, { id: 'meme', rotulo: '😂 Meme' }] as const;
export function desempenhoPost(a: Avaliacao, formato: string): Desempenho {
  const d = desempenhoDeTexto(a), mod = formato === 'video' ? 1.06 + 0.1 * a.empatia : formato === 'arte' ? 1 + 0.08 * a.concretude : formato === 'meme' ? 0.96 : 1;
  d.nota = r2(clamp(a.nota * mod)); if (formato === 'meme') { d.risco = r2(clamp(d.risco + 0.15)); d.resumo = [...(d.resumo ?? []), '✘ Meme dá alcance, mas arrisca a polêmica.']; } if (formato === 'video' && a.empatia > 0.5) d.resumo = [...(d.resumo ?? []), '✔ Vídeo humaniza a mensagem.'];
  return d;
}
/* ─────────── proposta (custo × orçamento) ─────────── */
export function desempenhoProposta(a: Avaliacao, texto: string, custoBi: number, ind?: { pib: number }): Desempenho {
  const d = desempenhoDeTexto(a), teto = 8 + 3 * Math.max(0, ind?.pib ?? 2), fonte = temFonte(texto), exagero = custoBi > teto * 0.6 && !fonte;
  if (exagero) { d.nota = r2(d.nota * 0.6); d.risco = r2(clamp(d.risco + 0.25)); d.resumo = [...(d.resumo ?? []), `✘ Custa R$ ${custoBi} bi e o texto não diz de onde vem o dinheiro: a conta não fecha.`]; } else if (custoBi <= teto * 0.6 || fonte) d.resumo = [...(d.resumo ?? []), '✔ A conta fecha com o orçamento disponível.'];
  if (custoBi > teto * 1.4) { d.nota = r2(d.nota * 0.75); d.resumo = [...(d.resumo ?? []), '✘ Custo fora da realidade do orçamento.']; }
  return d;
}
/* ─────────── resposta a uma crise de imagem ─────────── */
export interface Crise { id: string; titulo: string; pontos: number; at: number }
/** crises abertas: resultados RUINS recentes do próprio autor; os pontos são o estrago que ainda pode ser reparado (esfriam com o tempo) */
export function crisesAbertas(actor: string, log: LogEntry[], now: number): Crise[] {
  return log.filter((l) => l.actor === actor && l.out.flags.some((f) => f === 'gafe' || f === 'crise' || f === 'bumerangue') && now - l.at < 72 * 3_600_000)
    .map((l) => { const e = l.out.effects.filter((x) => x.id === actor).reduce((s, x) => s + Math.max(0, -x.apr) + Math.max(0, x.rej), 0), dec = Math.pow(0.5, (now - l.at) / 3_600_000 / 24); return { id: l.id, titulo: l.out.title, pontos: r2(e * dec), at: l.at }; })
    .filter((c) => c.pontos >= 0.5 && !log.some((r) => r.kind === 'resposta' && r.actor === actor && r.at > c.at && (r as LogEntry & { crise?: string }).crise === c.id)).sort((a, b) => b.pontos - a.pontos).slice(0, 4);
}
export function desempenhoResposta(a: Avaliacao, crise?: Crise): Desempenho { const d = desempenhoDeTexto(a, { crise: crise?.pontos ?? 0 }); d.resumo = [crise ? `Crise respondida: “${crise.titulo}” (estrago reparável: ${crise.pontos.toFixed(1)} pontos).` : 'Não há crise aberta.', ...(d.resumo ?? [])]; return d; }
/* ─────────── debate-treino ─────────── */
export const AFIRMACOES: { tema: Tema; texto: string }[] = [
  { tema: 'Economia', texto: 'O seu plano vai quebrar o país: não existe dinheiro para tudo isso.' }, { tema: 'Segurança', texto: 'Enquanto o senhor discursa, a violência só cresce nas nossas ruas.' }, { tema: 'Saúde', texto: 'Onde estavam os seus hospitais quando o povo esperava na fila?' },
  { tema: 'Educação', texto: 'As escolas estão em ruínas e o seu partido não fez nada por elas.' }, { tema: 'Corrupção', texto: 'Há gente do seu entorno enrolada em denúncias. Vai continuar fingindo que não vê?' }, { tema: 'Emprego', texto: 'Quem promete emprego e cobra imposto está mentindo para o trabalhador.' },
];
export const afirmacoesDebate = (seed: string) => pickN(AFIRMACOES, 3, `debate|${seed}`);
