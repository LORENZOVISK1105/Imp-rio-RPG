/**
 * AVALIADOR DE TEXTO DO MOTOR — lê o que o JOGADOR escreveu (ou falou, transcrito) e mede, sem sorteio nenhum, o quanto aquilo é bom para o objetivo:
 * clareza, relevância para o tema, concretude (números, prazos, de onde vem o dinheiro), empatia, tom (hostilidade) e risco de gafe. O mesmo texto dá SEMPRE a mesma nota
 * e o resultado explica o porquê (dicas). Serve para discursos de comício, posts, propostas, ataques, notas, pronunciamentos, decretos, respostas a crises e debates.
 */
export type Objetivo = 'propor' | 'defender' | 'atacar' | 'acalmar' | 'agradecer' | 'explicar' | 'convocar' | 'livre';
export interface Contexto {
  tema?: string; objetivo?: Objetivo; /** faixa ideal de palavras */ min?: number; max?: number; /** textos recentes do mesmo autor (anti copia-e-cola) */ anteriores?: string[];
  /** palavras que PRECISAM aparecer (ex.: nome do alvo, nome da crise) — cada uma ausente tira nota de relevância */ exige?: string[];
}
export interface Avaliacao {
  nota: number; claridade: number; relevancia: number; concretude: number; empatia: number; originalidade: number;
  /** 0 = respeitoso … 1 = agressivo */ hostilidade: number; /** 0..1: chance de o texto virar gafe/polêmica (promessa vazia, ofensa, exagero) */ risco: number;
  palavras: number; positivos: string[]; negativos: string[];
}
export const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const words = (t: string) => norm(t).replace(/[^a-z0-9%$\s-]/g, ' ').split(/\s+/).filter(Boolean);
const STOP = new Set('a o as os um uma de do da dos das em no na nos nas e ou que para por com se mas como mais ja ao aos eu voce nos ele ela isso este esta esse essa foi sao ser vai vou ter tem tudo muito sua seu suas seus lhe me te'.split(' '));

/** léxicos por tema (radicais, sem acento): quem fala do tema usa essas palavras */
export const LEXICO: Record<string, string[]> = {
  Economia: ['econom', 'emprego', 'salari', 'imposto', 'inflac', 'juros', 'renda', 'preco', 'combustivel', 'pib', 'industri', 'comerci', 'empres', 'credito', 'divida', 'orcament', 'tribut', 'investiment', 'custo', 'arrecad'],
  Saúde: ['saude', 'hospital', 'sus', 'vacina', 'medic', 'upa', 'ubs', 'leito', 'consulta', 'fila', 'enferm', 'remedio', 'atendiment', 'epidemi', 'cirurgi', 'prevenc'],
  Segurança: ['seguranc', 'polici', 'violenc', 'crime', 'faccao', 'patrulh', 'delegaci', 'homicidi', 'assalto', 'furto', 'preso', 'preven', 'inteligenc', 'armamento', 'guarda'],
  Educação: ['educac', 'escola', 'professor', 'ensino', 'universidad', 'creche', 'aluno', 'merenda', 'alfabetiz', 'evasao', 'curricul', 'bolsa', 'formac', 'tecnic'],
  Emprego: ['emprego', 'vaga', 'trabalh', 'salari', 'carteira', 'qualificac', 'contrata', 'desempreg', 'renda', 'sindicat', 'jornada', 'estagi', 'primeiro emprego'],
  'Meio ambiente': ['ambient', 'clima', 'desmat', 'queimad', 'florest', 'rio', 'poluic', 'carbono', 'reciclag', 'sustent', 'amazoni', 'energia limpa', 'solar', 'eolic', 'agua'],
  Corrupção: ['corrup', 'propina', 'desvio', 'transparenc', 'fiscaliz', 'auditor', 'licitac', 'contas', 'controladoria', 'denunc', 'rachadinha', 'improbidade', 'compliance'],
  Infraestrutura: ['estrada', 'rodovia', 'ponte', 'metro', 'transporte', 'saneament', 'moradia', 'obra', 'porto', 'ferrovia', 'energia', 'asfalt', 'esgoto', 'habitac'],
  Social: ['auxilio', 'bolsa', 'fome', 'pobreza', 'beneficio', 'assistenc', 'cesta', 'moradia', 'famili', 'idoso', 'crianca', 'inclusao', 'cadunico', 'mulher'],
  Costumes: ['familia', 'religi', 'igreja', 'valores', 'liberdade', 'cultura', 'tradic', 'respeito', 'diversidade', 'escola sem', 'genero'],
};
const VERBOS_ACAO = /\b(vou|vamos|criar|criarei|implant|constru|reduz|aument|invest|contrat|constru|ampli|lanc|garant|zerar|zero|dobr|reform|modern|digitaliz|abrir|abrirei|entreg|cumpr|fiscaliz|punir|prender|cortar|baixar|elevar|pagar|financ)/;
const PRAZO = /\b(\d+\s*(dias?|semanas?|meses|mes|anos?)|ate\s+(o\s+)?(fim|final|proximo|20\d\d)|primeiro\s+ano|primeiros?\s+\d+|ja\s+em\s+20\d\d|em\s+\d+\s*(dias|meses|anos))\b/;
const NUMERO = /(\d+([.,]\d+)?\s*(%|por cento|mil|milhoes?|milhao|bilhoes?|bilhao|reais|r\$)|r\$\s*\d|\b\d{2,}\b)/;
const FONTE = /\b(recursos?|orcament|verba|cortand|reallocand|realoc|economia de|arrecad|parceria|fundo|emenda|reserva|sem aumentar imposto|financiad|custo de|custara|custar|pagar com)/;
const EMPATIA = /\b(voce|voces|nos|nossa|nosso|nossas|nossos|juntos|familias?|trabalhador|trabalhadoras|maes|pais|jovens|idosos|povo|brasileir|populac|cidadaos|comunidade|escuto|ouvi|entendo|sei que|sinto|solidari|respeito|dor|sofr|desculp|pedimos desculpas|peco desculpas)/;
const AGRESSAO = /\b(idiota|burro|burra|imbecil|ladrao|ladra|canalha|vagabundo|vagabunda|safado|safada|lixo|nojento|nojenta|covarde|mentiroso|mentirosa|criminoso|bandido|desgraca|incompetente|ridiculo|ridicula|vergonha|palhaco|palhaca|cretino|corrupto|fascista|comunista|traidor|traidora|verme|escoria|merda|porra|caralho|cala a boca)\b/;
const ABSOLUTO = /\b(nunca|jamais|garanto|100\s*%|cem por cento|todo mundo|ninguem|sempre|impossivel|acabar com|zerar a|vou resolver tudo|resolvo tudo|milagre)\b/;
const PROVA = /\b(prova|provas|documento|documentos|relatorio|auditoria|dados|segundo|de acordo com|conforme|consta|registro|video|audio|processo|contrato|laudo|fonte|investigac)/;
const TEORIA = /\b(conspiracao|complo|globalista|urna fraudada|fraude nas urnas|golpe|illuminati|deep state|manipulad)/;
const OBJ: Record<Objetivo, RegExp> = {
  propor: /\b(proposta|propomos|propoe|vou|vamos|criar|implant|programa|plano|projeto|meta)/, defender: /\b(esclarec|nota|fato|verdade|contrario|nao houve|desmente|rebato|documento|explic|investigac|colaborar)/,
  atacar: /\b(denunc|acus|falhou|falhas?|promessa|cobr|responsabil|omiss|mentiu|contradic|escandalo|prova|rombo|desvio|contas)/, acalmar: /\b(calma|tranquil|seguranc|garant|apoio|atendiment|medidas|equipe|acompanh|solidari|respeito|prioridade)/,
  agradecer: /\b(obrigad|agradec|gratidao|honra|confianca|apoio|parabens|reconhec)/, explicar: /\b(porque|portanto|ou seja|isso significa|por exemplo|como funciona|explico|entenda|em resumo|primeiro|segundo|alem disso)/, convocar: /\b(venha|vamos|participe|convoco|chamo|junte|apoie|assine|compare|estaremos|nos vemos|todos|todas)/, livre: /./,
};
const jaccard = (a: string[], b: string[]) => { const A = new Set(a.filter((w) => !STOP.has(w))), B = new Set(b.filter((w) => !STOP.has(w))); if (!A.size || !B.size) return 0; let i = 0; A.forEach((w) => B.has(w) && i++); return i / (A.size + B.size - i); };

/** o texto diz DE ONDE VEM o dinheiro? */
export const temFonte = (t: string) => FONTE.test(norm(t));
export function avaliarTexto(texto: string, ctx: Contexto = {}): Avaliacao {
  const raw = (texto ?? '').trim(), nt = norm(raw), w = words(raw), n = w.length, ob = ctx.objetivo ?? 'livre', min = ctx.min ?? 18, max = ctx.max ?? 140;
  const pos: string[] = [], neg: string[] = [];
  if (n === 0) return { nota: 0, claridade: 0, relevancia: 0, concretude: 0, empatia: 0, originalidade: 1, hostilidade: 0, risco: 0.5, palavras: 0, positivos: [], negativos: ['Você não escreveu nada.'] };

  // CLAREZA: tamanho dentro da faixa, frases curtas, sem gritaria, sem repetição
  const sents = raw.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter((s) => words(s).length), avgLen = n / Math.max(1, sents.length);
  const len = n < min ? clamp(n / min) * 0.9 : n > max ? clamp(1 - (n - max) / max) : 1, sentFit = avgLen <= 24 ? 1 : clamp(1 - (avgLen - 24) / 30);
  const caps = (raw.match(/[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{4,}/g) ?? []).join('').length / Math.max(1, raw.replace(/\s/g, '').length), shout = (raw.match(/[!?]{2,}/g) ?? []).length;
  const uniq = new Set(w.filter((x) => !STOP.has(x))).size / Math.max(1, w.filter((x) => !STOP.has(x)).length), noise = clamp(caps * 2 + shout * 0.15);
  const claridade = clamp(0.5 * len + 0.3 * sentFit + 0.2 * clamp(uniq * 1.15) - noise * 0.5);
  if (n < min) neg.push(`Curto demais (${n} palavras; o ideal é de ${min} a ${max}).`); else if (n > max) neg.push(`Longo demais (${n} palavras): o eleitor perde o fio.`); else pos.push('Tamanho na medida.');
  if (noise > 0.25) neg.push('Muita gritaria (MAIÚSCULAS e “!!!”): passa nervosismo, não firmeza.');
  if (avgLen > 30) neg.push('Frases longas demais: quebre em frases curtas.');

  // RELEVÂNCIA: tema + objetivo + palavras exigidas
  const tema = ctx.tema ? LEXICO[ctx.tema] ?? [] : [], hitsTema = tema.length ? tema.filter((k) => nt.includes(k)).length : 0, temaOk = tema.length ? clamp(hitsTema / 3) : 1, objOk = OBJ[ob].test(nt) ? 1 : 0.25;
  const exige = (ctx.exige ?? []).filter(Boolean).map(norm), faltam = exige.filter((e) => !nt.includes(e)), exigeOk = exige.length ? 1 - faltam.length / exige.length : 1;
  const relevancia = clamp(0.45 * temaOk + 0.3 * objOk + 0.25 * exigeOk);
  if (ctx.tema) (hitsTema >= 3 ? pos : neg).push(hitsTema >= 3 ? `Foca bem em ${ctx.tema}.` : `Quase não fala de ${ctx.tema}: cite o problema real do tema.`);
  if (faltam.length) neg.push(`Faltou citar: ${faltam.join(', ')}.`);
  if (objOk < 1 && ob !== 'livre') neg.push(`O texto não cumpre o objetivo (“${ob}”).`);

  // CONCRETUDE: verbo de ação + número + prazo + fonte do dinheiro (ou prova, se for ataque)
  const acao = VERBOS_ACAO.test(nt) ? 1 : 0, num = NUMERO.test(nt) ? 1 : 0, prazo = PRAZO.test(nt) ? 1 : 0, fonte = FONTE.test(nt) ? 1 : 0, prova = PROVA.test(nt) ? 1 : 0;
  const concretude = ob === 'atacar' || ob === 'defender' ? clamp(0.5 * prova + 0.25 * num + 0.25 * acao) : clamp(0.3 * acao + 0.3 * num + 0.2 * prazo + 0.2 * fonte);
  if (concretude >= 0.7) pos.push(ob === 'atacar' ? 'Ataque com fundamento (cita provas/dados).' : 'Concreto: tem ação, número e prazo.'); else if (ob === 'atacar' && !prova) neg.push('Acusação sem prova: cite um documento, dado ou fato.'); else if (ob === 'propor') { if (!num) neg.push('Sem números: quanto, para quantos?'); if (!prazo) neg.push('Sem prazo: para quando?'); if (!fonte) neg.push('Sem fonte do dinheiro: de onde sai a verba?'); }

  // EMPATIA e HOSTILIDADE
  const emp = (nt.match(new RegExp(EMPATIA.source, 'g')) ?? []).length, empatia = clamp(emp / Math.max(3, n / 12));
  const ag = (nt.match(new RegExp(AGRESSAO.source, 'g')) ?? []).length, hostilidade = clamp(ag * 0.35 + caps * 1.2 + shout * 0.05);
  if (ag) neg.push('Ofensas pessoais: o eleitor desconta de quem agride.'); else if (empatia >= 0.6) pos.push('Fala com as pessoas (empatia).');

  // ORIGINALIDADE: copia e cola de textos recentes
  const sim = Math.max(0, ...(ctx.anteriores ?? []).map((t) => jaccard(w, words(t)))), originalidade = clamp(1 - Math.max(0, sim - 0.35) / 0.4);
  if (originalidade < 0.8) neg.push('Muito parecido com algo que você já disse: repetir cansa o eleitor.');

  // RISCO de gafe: absolutos, teoria da conspiração, ofensas, promessa sem número
  const abs = ABSOLUTO.test(nt) ? 1 : 0, teo = TEORIA.test(nt) ? 1 : 0;
  const risco = clamp(0.1 + 0.3 * abs * (num ? 0.5 : 1) + 0.35 * teo + 0.45 * hostilidade + 0.2 * (1 - claridade) + (ob === 'atacar' && !prova ? 0.25 : 0) - 0.15 * empatia);
  if (abs) neg.push('Promessa absoluta (“nunca”, “garanto”, “100%”): vira munição para o adversário.'); if (teo) neg.push('Teoria da conspiração derruba a credibilidade.');

  // NOTA (pesos por objetivo)
  const W: Record<Objetivo, [number, number, number, number]> = { propor: [0.2, 0.25, 0.4, 0.15], defender: [0.25, 0.25, 0.3, 0.2], atacar: [0.2, 0.25, 0.4, 0.15], acalmar: [0.25, 0.2, 0.15, 0.4], agradecer: [0.3, 0.15, 0.05, 0.5], explicar: [0.35, 0.3, 0.25, 0.1], convocar: [0.25, 0.2, 0.15, 0.4], livre: [0.3, 0.25, 0.25, 0.2] };
  const [wc, wr, wk, we] = W[ob];
  let nota = wc * claridade + wr * relevancia + wk * concretude + we * empatia;
  nota = nota * (0.55 + 0.45 * originalidade) * (1 - 0.7 * hostilidade) * (1 - 0.35 * risco);
  return { nota: r3(clamp(nota * 1.04)), claridade: r3(claridade), relevancia: r3(relevancia), concretude: r3(concretude), empatia: r3(empatia), originalidade: r3(originalidade), hostilidade: r3(hostilidade), risco: r3(risco), palavras: n, positivos: pos, negativos: neg };
}
/** nota 0..1 → rótulo */
export const rotuloNota = (n: number) => (n >= 0.8 ? 'Excelente' : n >= 0.62 ? 'Muito bom' : n >= 0.45 ? 'Razoável' : n >= 0.28 ? 'Fraco' : 'Péssimo');
