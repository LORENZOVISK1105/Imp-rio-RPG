import { STATES, type UF } from '../states';

/**
 * RESOLUÇÃO DAS AÇÕES DE CAMPANHA — SEM DADO. Antes, cada ação “rolava” um sorteio para dizer se foi bem ou mal. Agora o resultado é uma FUNÇÃO do que o jogador FEZ:
 * a interação (discurso escrito, conversa de rua, montagem do programa de TV, escolha de provas para um ataque, jantar de arrecadação…) produz um DESEMPENHO medido
 * pelo motor (nota, risco, hostilidade, provas…), e daqui sai o efeito sobre conhecimento, aprovação e rejeição. Mesmo desempenho ⇒ mesmo resultado, sempre.
 * Repetir a mesma ação cansa o eleitor (fadiga); falar do que o estado quer ouvir rende mais (tema quente).
 */
export type Kind = 'comicio' | 'corpo' | 'panfleto' | 'post' | 'entrevista' | 'tv' | 'debate' | 'ataque' | 'resposta' | 'plano' | 'jantar' | 'alianca' | 'pesquisa' | 'apoiar' | 'rua' | 'denunciar';
export interface Desempenho {
  /** qualidade geral 0..1 */ nota: number; /** 0..1: chance de a ação virar gafe/polêmica pelo CONTEÚDO */ risco: number; hostilidade: number; originalidade: number; concretude: number; empatia: number;
  /** 0..1 força das provas (ataque/denúncia) */ prova?: number; /** 0..1 o quanto fala do que o público quer ouvir */ quente?: number; /** jantar: nº de doadores duvidosos aceitos */ duvidosos?: number; /** jantar: verba arrecadada */ arrecadado?: number;
  /** resposta: pontos de imagem a recuperar */ crise?: number; /** feedback explicado ao jogador */ resumo?: string[];
}
export interface Effect { id: string; exp: number; apr: number; rej: number; uf?: UF }
export interface Outcome { effects: Effect[]; verba: number; title: string; text: string; flags: ('viral' | 'gafe' | 'bumerangue' | 'sucesso' | 'crise')[]; crowd?: number; /** nota do desempenho (0..1) e o porquê */ nota?: number; porque?: string[] }
export interface CtxR { actor?: string; kind: Kind; uf?: UF; alvo?: string; tema?: string; /** quantas vezes fez a MESMA ação nas últimas 12 h */ recentes: number; self?: { know: number; approval: number; rejection: number }; nameOf: (id: string) => string; d: Desempenho; custoVerba: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fold = (n: number) => Math.round(n * 10) / 10;
const BASE: Record<Kind, { exp: number; apr: number; rej: number }> = {
  comicio: { exp: 13, apr: 7, rej: -1.5 }, corpo: { exp: 8, apr: 6, rej: -1 }, panfleto: { exp: 6, apr: 2, rej: 0 }, post: { exp: 7, apr: 3, rej: -0.5 }, entrevista: { exp: 11, apr: 8, rej: -2 },
  tv: { exp: 17, apr: 3, rej: 0.5 }, debate: { exp: 10, apr: 11, rej: -3 }, plano: { exp: 5, apr: 9, rej: -2 }, jantar: { exp: 1, apr: 0, rej: 0 }, alianca: { exp: 8, apr: 6, rej: -1 },
  pesquisa: { exp: 0, apr: 2, rej: 0 }, apoiar: { exp: 3, apr: 2, rej: 0 }, rua: { exp: 6, apr: 3, rej: 0 }, ataque: { exp: 3, apr: 0, rej: 0 }, resposta: { exp: 1, apr: 0, rej: 0 }, denunciar: { exp: 0, apr: 0, rej: 0 },
};
type Band = 0 | 1 | 2;
const T: Record<Kind, [string, string][]> = {
  comicio: [['Comício murcho', 'A praça esvaziou no meio da fala e o improviso não ajudou.'], ['Comício correto', 'Boa presença, mas a mensagem não empolgou.'], ['Praça cheia', 'O discurso arrancou aplausos e as câmeras registraram.']],
  corpo: [['Aperto de mão azedou', 'As respostas soaram vagas e um eleitor cobrou o que você não soube responder.'], ['Rua tranquila', 'Muitas conversas, poucos convencidos.'], ['Rua conquistada', 'Você ouviu cada pessoa e respondeu o que importava.']],
  panfleto: [['Santinho fraco', 'Material genérico, que não fala do que o bairro quer.'], ['Santinhos distribuídos', 'O nome começa a circular.'], ['Material certeiro', 'O santinho falou direto dos problemas locais.']],
  post: [['Post foi mal', 'A publicação pareceu agressiva ou vazia e rendeu crítica.'], ['Post publicado', 'Boa repercussão entre seguidores.'], ['Post que pegou', 'Claro, humano e compartilhável.']],
  entrevista: [['Entrevista difícil', 'As respostas foram evasivas e o trecho mais fraco foi cortado e repetido.'], ['Entrevista segura', 'Sem tropeços, sem brilho.'], ['Entrevista afiada', 'Respostas firmes e simpáticas. A audiência gostou.']],
  tv: [['Programa descalibrado', 'A mistura de blocos não combinou com o seu momento e o público trocou de canal.'], ['Programa no ar', 'A mensagem chegou a milhões de casas.'], ['Programa certeiro', 'O formato casou com o que o eleitor precisava ver de você.']],
  debate: [['Foi mal no debate', 'Perdeu o fio, não rebateu e foi atacado.'], ['Debate morno', 'Cumpriu o papel, sem decidir nada.'], ['Venceu o debate', 'Dominou o tema, rebateu com dados e deixou a plateia do seu lado.']],
  plano: [['Proposta mal recebida', 'A conta não fechou e os especialistas criticaram.'], ['Proposta apresentada', 'Rendeu algumas manchetes.'], ['Proposta sólida', 'Número, prazo e fonte do dinheiro: a imprensa elogiou.']],
  jantar: [['Jantar vazio', 'Poucos apareceram.'], ['Jantar de arrecadação', 'A arrecadação saiu dentro do esperado.'], ['Jantar lotado', 'Doadores de peso fecharam a conta da campanha.']],
  alianca: [['Acordo azedou', 'A liderança local saiu da mesa insatisfeita.'], ['Acordo costurado', 'Apoio morno, sem entusiasmo.'], ['Apoio de peso', 'Lideranças locais subiram no seu palanque.']],
  pesquisa: [['Pesquisa interna', 'Você conhece melhor a sua posição.'], ['Pesquisa interna', 'Você conhece melhor a sua posição.'], ['Pesquisa interna', 'Você conhece melhor a sua posição.']],
  apoiar: [['Pedido de voto ignorado', 'A mensagem passou batida.'], ['Você pediu voto', 'Boa conversa nas suas redes.'], ['Sua postagem pegou', 'A mensagem circulou entre amigos e grupos.']],
  rua: [['Bandeiraço desorganizado', 'A militância se dispersou.'], ['Bandeiraço', 'A militância ocupou as ruas.'], ['Bandeiraço histórico', 'A rua parou para ver.']],
  ataque: [['O ataque virou contra você', 'Sem prova, a acusação não colou e você passou por agressivo.'], ['Acusação lançada', 'A denúncia circulou, sem grande efeito.'], ['Ataque certeiro', 'Com documentos na mão, a denúncia pegou.']],
  resposta: [['Nota que piorou', 'A resposta soou defensiva e alimentou a polêmica.'], ['Nota de esclarecimento', 'A resposta estancou parte do desgaste.'], ['Resposta que virou o jogo', 'Rápida, clara e humana: a crise esfriou.']],
  denunciar: [['Denúncia desmentida', 'Sem prova, a crítica foi checada e desmentida.'], ['Crítica publicada', 'A denúncia circulou nos grupos.'], ['Denúncia com prova', 'A documentação convenceu muita gente.']],
};
const band = (q: number): Band => (q < 0.4 ? 0 : q < 0.7 ? 1 : 2);

export function resolver(c: CtxR): Outcome {
  const p = c.d, q = clamp(p.nota, 0, 1), me = c.actor ?? '', know = c.self?.know ?? 0, b = BASE[c.kind], bd = band(q), place = c.uf ? STATES[c.uf].name : 'o país';
  const fadiga = Math.max(0.5, Math.pow(0.9, Math.max(0, c.recentes))), quente = 0.85 + 0.3 * clamp(p.quente ?? 0.5, 0, 1), f = -0.5 + 1.85 * Math.pow(q, 1.1), mult = fadiga * quente;
  const dano = 6 * clamp(p.risco, 0, 1) + 6 * clamp(p.hostilidade, 0, 1);
  const fx: Effect[] = [], flags: Outcome['flags'] = [];
  const add = (id: string, exp: number, apr: number, rej: number, uf?: UF) => fx.push({ id, exp: fold(exp), apr: fold(apr), rej: fold(rej), ...(uf ? { uf } : {}) });
  const gafe = q < 0.38 && (p.risco > 0.45 || p.hostilidade > 0.4), sucesso = q >= 0.66, viral = q >= 0.9 && p.originalidade >= 0.9 && ['post', 'comicio', 'entrevista', 'debate'].includes(c.kind);
  let [title, text] = T[c.kind][bd], verba = -c.custoVerba, crowd: number | undefined;
  switch (c.kind) {
    case 'comicio': { crowd = Math.round((300 + know * 45 + 1900 * q) * (c.uf ? Math.sqrt(STATES[c.uf].electorate / 3) : 1)); add(me, (b.exp + crowd / 400) * Math.max(0.35, f) * fadiga, b.apr * f * mult, b.rej * Math.max(0, f) + dano, c.uf); if (bd === 2) { title = `Praça cheia em ${place}`; text = `${crowd.toLocaleString('pt-BR')} pessoas ouviram o comício. O discurso arrancou aplausos.`; } else text += ` Público: ${crowd.toLocaleString('pt-BR')} pessoas em ${place}.`; break; }
    case 'corpo': case 'panfleto': case 'alianca': add(me, b.exp * Math.max(0.3, f) * fadiga, b.apr * f * mult, b.rej * Math.max(0, f) + dano, c.uf); if (c.uf) text += ` (${place})`; break;
    case 'post': case 'entrevista': case 'tv': case 'debate': case 'plano': add(me, b.exp * Math.max(0.3, f) * fadiga * (viral ? 1.9 : 1), b.apr * f * mult, b.rej * Math.max(0, f) + dano); break;
    case 'apoiar': case 'rua': add(c.alvo ?? '', b.exp * Math.max(0.3, f) * fadiga, b.apr * f * mult, dano * 0.3, c.kind === 'rua' ? c.uf : undefined); text = `${bd === 2 ? 'Mobilização forte' : 'Você divulgou'} por ${c.nameOf(c.alvo ?? '')}${c.uf && c.kind === 'rua' ? ` em ${place}` : ''}.`; break;
    case 'jantar': { verba = Math.round(p.arrecadado ?? 0); const sh = p.duvidosos ?? 0; add(me, b.exp, sh >= 2 ? -6 : 0, sh >= 2 ? 8 : 0); if (sh >= 2) { flags.push('crise'); title = 'Denúncia de caixa 2'; text = 'Doadores duvidosos na mesa viraram escândalo. A verba entrou, a imagem saiu ferida.'; } else text += ` Arrecadação: ${Math.round(p.arrecadado ?? 0)} de verba.`; break; }
    case 'pesquisa': add(me, 0, 2, 0); text = 'Você conhece melhor a sua posição e ajusta o discurso.'; break;
    case 'resposta': { const rec = (p.crise ?? 0) * (0.25 + 0.75 * q); add(me, 1, rec * 0.75 + (p.crise ? 0 : 1.5 * q), -(rec * 0.5) - (p.crise ? 0 : 1 * q) + dano * 0.5); if (!p.crise) text = 'Você se antecipou às críticas, mas não havia crise aberta: efeito pequeno.'; break; }
    case 'ataque': case 'denunciar': {
      const v = c.alvo ?? '', nm = c.alvo ? c.nameOf(c.alvo) : 'o rival', prova = clamp(p.prova ?? 0, 0, 1), back = prova < 0.3 || p.risco > 0.62 || q < 0.3, dmg = (4 + 9 * q) * (0.3 + 0.7 * prova) * fadiga;
      if (back) { flags.push('bumerangue'); add(me, 2, -(3 + 6 * clamp(p.risco, 0, 1)), 4 + 5 * clamp(p.hostilidade, 0, 1) + (prova < 0.3 ? 2 : 0)); add(v, 0, 1.5, -0.5); title = c.kind === 'ataque' ? 'O ataque virou contra você' : 'Denúncia desmentida'; text = `A acusação contra ${nm}${c.tema ? ` (${c.tema})` : ''} não se sustentou${prova < 0.3 ? ': faltaram provas' : ''} e você passou por agressivo.`; }
      else { add(me, c.kind === 'ataque' ? b.exp : 0, c.kind === 'ataque' ? 0.3 * dmg : 0, 0.15 * dano); add(v, 0, -dmg, 2 + 5 * prova * q); title = bd === 2 ? `Ataque certeiro a ${nm}` : `Acusação a ${nm}`; text = `A denúncia${c.tema ? ` sobre ${c.tema.toLowerCase()}` : ''} ${bd === 2 ? 'pegou' : 'circulou'} e ${nm} perdeu pontos.`; }
      break;
    }
  }
  if (gafe && !flags.includes('bumerangue')) flags.push('gafe'); else if (sucesso && !flags.length) flags.push('sucesso'); if (viral) flags.push('viral');
  if (viral) { title = 'Viralizou!'; text = 'Original, claro e humano: a mensagem escapou da bolha e correu o país.'; }
  if (gafe && c.kind !== 'ataque' && c.kind !== 'denunciar') { title = 'Gafe'; text = `${T[c.kind][0][1]} O trecho viralizou pelos motivos errados.`; }
  return { effects: fx, verba, title, text, flags, ...(crowd ? { crowd } : {}), nota: Math.round(q * 100) / 100, ...(p.resumo?.length ? { porque: p.resumo.slice(0, 5) } : {}) };
}
