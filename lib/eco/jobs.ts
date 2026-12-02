import { hashSeed, mulberry32 } from '../engine/prng';

/** LÓGICA PURA DOS MINIGAMES DE TRABALHO: geração (por semente, para variar a cada turno) e pontuação (0..1). A tela só mostra e coleta os toques. */
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rng = (seed: string) => mulberry32(hashSeed(seed));
export const pick = <T,>(r: () => number, l: T[]): T => l[Math.floor(r() * l.length)];
export const shuffle = <T,>(r: () => number, l: T[]): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ── Motorista de app: melhor rota numa malha com trânsito ── */
export interface Malha { w: number; h: number; custo: number[][]; ini: [number, number]; fim: [number, number] }
export function malha(seed: string, w = 6, h = 5): Malha { const r = rng(`malha|${seed}`); return { w, h, custo: Array.from({ length: h }, () => Array.from({ length: w }, () => (r() < 0.3 ? 5 + Math.floor(r() * 4) : 1 + Math.floor(r() * 3)))), ini: [0, Math.floor(r() * h)], fim: [w - 1, Math.floor(r() * h)] }; }
/** custo mínimo (Dijkstra) de entrar nas células do caminho, sem contar a de partida */
export function melhorCusto(m: Malha): number {
  const d = Array.from({ length: m.h }, () => Array(m.w).fill(Infinity)), q: [number, number, number][] = [[0, m.ini[0], m.ini[1]]]; d[m.ini[1]][m.ini[0]] = 0;
  while (q.length) { q.sort((a, b) => a[0] - b[0]); const [c, x, y] = q.shift()!; if (c > d[y][x]) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue; const nc = c + m.custo[ny][nx]; if (nc < d[ny][nx]) { d[ny][nx] = nc; q.push([nc, nx, ny]); } } }
  return d[m.fim[1]][m.fim[0]];
}
export function pontuarRota(m: Malha, caminho: [number, number][]): number {
  if (!caminho.length) return 0; const [fx, fy] = caminho[caminho.length - 1]; if (fx !== m.fim[0] || fy !== m.fim[1]) return 0; let c = 0, [px, py] = m.ini;
  for (const [x, y] of caminho) { if (Math.abs(x - px) + Math.abs(y - py) !== 1) return 0; c += m.custo[y][x]; [px, py] = [x, y]; }
  return clamp(melhorCusto(m) / c);
}
/* ── Caixa: troco ── */
export const NOTAS = [100, 50, 20, 10, 5, 2, 1] as const;
export interface Cliente { itens: { nome: string; preco: number }[]; total: number; pagou: number; troco: number }
const PRODUTOS = [['Arroz 5kg', 27], ['Feijão', 9], ['Leite', 6], ['Pão', 7], ['Café', 18], ['Sabão', 12], ['Macarrão', 5], ['Óleo', 8], ['Queijo', 32], ['Suco', 11], ['Biscoito', 4], ['Detergente', 3]] as [string, number][];
export function cliente(seed: string, i: number): Cliente { const r = rng(`caixa|${seed}|${i}`), n = 2 + Math.floor(r() * 3), itens = Array.from({ length: n }, () => { const [nome, preco] = pick(r, PRODUTOS); return { nome, preco }; }), total = itens.reduce((s, x) => s + x.preco, 0), pagou = [20, 50, 100, 200].find((v) => v > total + 3) ?? Math.ceil(total / 100) * 100 + 100; return { itens, total, pagou, troco: pagou - total }; }
export const pontuarTroco = (c: Cliente, dado: number) => (dado === c.troco ? 1 : clamp(1 - Math.abs(dado - c.troco) / Math.max(5, c.troco) * 2) * 0.4);
/* ── Mecânico: diagnóstico ── */
export interface CasoMec { sintoma: string; pistas: string[]; opcoes: string[]; certa: number }
const MEC: { s: string; p: string[]; c: string; e: string[] }[] = [
  { s: 'O carro não liga e as luzes do painel estão fracas.', p: ['Ao girar a chave só se ouve um clique.', 'Os faróis piscam fraco.'], c: 'Bateria', e: ['Velas', 'Correia dentada', 'Radiador'] }, { s: 'Barulho agudo ao frear e o volante vibra.', p: ['O ruído some quando não se pisa no freio.', 'O disco está com ranhuras.'], c: 'Pastilhas e disco de freio', e: ['Amortecedor', 'Bateria', 'Escapamento'] },
  { s: 'O motor esquenta rápido e sai vapor do capô.', p: ['O nível do reservatório está baixo.', 'Há manchas de líquido verde no chão.'], c: 'Radiador / arrefecimento', e: ['Filtro de ar', 'Alternador', 'Embreagem'] }, { s: 'O carro falha e perde força na subida.', p: ['A luz de injeção acende às vezes.', 'Consumo de combustível aumentou.'], c: 'Velas / bicos injetores', e: ['Pneus', 'Bateria', 'Direção'] },
  { s: 'Direção puxa para um lado e o pneu gasta de um lado só.', p: ['O carro desvia em linha reta.', 'O desgaste é irregular.'], c: 'Alinhamento e balanceamento', e: ['Freio', 'Velas', 'Radiador'] }, { s: 'Ao trocar de marcha a embreagem patina e o motor sobe de giro.', p: ['O pedal está “mole”.', 'Cheiro de queimado na arrancada.'], c: 'Embreagem', e: ['Bateria', 'Filtro de óleo', 'Escapamento'] },
];
export function casosMec(seed: string, n = 4): CasoMec[] { const r = rng(`mec|${seed}`); return shuffle(r, MEC).slice(0, n).map((c) => { const opcoes = shuffle(r, [c.c, ...c.e]); return { sintoma: c.s, pistas: c.p, opcoes, certa: opcoes.indexOf(c.c) }; }); }
/* ── Enfermagem: triagem por gravidade ── */
export interface Paciente { id: string; nome: string; queixa: string; gravidade: number }
const PAC: [string, number][] = [['Dor forte no peito irradiando para o braço', 10], ['Falta de ar intensa e lábios azulados', 9], ['Corte profundo sangrando muito', 8], ['Febre alta há 3 dias e prostração', 6], ['Torção de tornozelo, inchado', 4], ['Dor de garganta leve', 2], ['Pedido de atestado médico', 1], ['Dor de cabeça moderada, sem outros sintomas', 3], ['Queimadura extensa no braço', 8]];
export function pacientes(seed: string, n = 5): Paciente[] { const r = rng(`pac|${seed}`), nomes = ['Sr. João', 'Dona Maria', 'Pedro', 'Luana', 'Seu Tião', 'Camila', 'Rafael', 'Dona Zeca']; const q = shuffle(r, PAC).slice(0, n), nm = shuffle(r, nomes); return q.map(([queixa, gravidade], i) => ({ id: `p${i}`, nome: nm[i], queixa, gravidade })); }
export function pontuarOrdem(ids: string[], real: string[]): number { let ok = 0, tot = 0; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { tot++; if (real.indexOf(ids[i]) < real.indexOf(ids[j])) ok++; } return tot ? ok / tot : 0; }
export const ordemReal = (p: Paciente[]) => [...p].sort((a, b) => b.gravidade - a.gravidade).map((x) => x.id);
/* ── Fiscal (Papers, Please): documentos ── */
export interface Viajante { nome: string; doc: { nome: string; nasc: string; validade: string; pais: string; carimbo: boolean }; bilhete: { nome: string; destino: string }; valido: boolean; motivo?: string }
export const REGRA_DOC = (hoje: string) => [`Documento deve estar dentro da validade (hoje: ${hoje}).`, 'Nome do documento e do bilhete precisam ser iguais.', 'O documento precisa ter o carimbo de emissão.'];
export function viajantes(seed: string, n = 6, hoje = '2026-11-30'): Viajante[] {
  const r = rng(`doc|${seed}`), nomes = ['Ana Souza', 'Bruno Lima', 'Carla Dias', 'Diego Alves', 'Elisa Rocha', 'Fábio Nunes', 'Gabi Torres', 'Hugo Pires'];
  return Array.from({ length: n }, (_, i) => { const nome = pick(r, nomes), tipo = r(); let validade = `${2027 + Math.floor(r() * 5)}-0${1 + Math.floor(r() * 9)}-15`, nb = nome, carimbo = true, motivo: string | undefined;
    if (tipo < 0.22) { validade = `2025-0${1 + Math.floor(r() * 9)}-10`; motivo = 'Documento vencido.'; } else if (tipo < 0.44) { nb = pick(r, nomes.filter((x) => x !== nome)); motivo = 'Nome diferente no bilhete.'; } else if (tipo < 0.62) { carimbo = false; motivo = 'Sem carimbo de emissão.'; }
    return { nome, doc: { nome, nasc: `19${70 + Math.floor(r() * 30)}-0${1 + Math.floor(r() * 9)}-0${1 + Math.floor(r() * 9)}`, validade, pais: pick(r, ['Brasil', 'Chile', 'Peru', 'Uruguai']), carimbo }, bilhete: { nome: nb, destino: pick(r, ['Lisboa', 'Madri', 'Santiago', 'Lima']) }, valido: !motivo && validade > hoje, motivo: motivo ?? (validade > hoje ? undefined : 'Documento vencido.') }; });
}
/* ── Freelancer: caça ao bug ── */
export interface Trecho { titulo: string; linhas: string[]; bug: number; dica: string }
export const TRECHOS: Trecho[] = [
  { titulo: 'Soma dos itens do carrinho', linhas: ['function total(itens) {', '  let soma = 0;', '  for (let i = 0; i <= itens.length; i++) {', '    soma += itens[i].preco;', '  }', '  return soma;', '}'], bug: 2, dica: 'O laço passa do fim da lista.' },
  { titulo: 'Maior de dois números', linhas: ['function maior(a, b) {', '  if (a < b) {', '    return a;', '  }', '  return b;', '}'], bug: 2, dica: 'Retorna o menor, não o maior.' },
  { titulo: 'Verifica maioridade', linhas: ['function maiorDeIdade(idade) {', '  if (idade > 18) {', '    return true;', '  }', '  return false;', '}'], bug: 1, dica: 'Quem tem exatamente 18 anos fica de fora.' },
  { titulo: 'Desconto de 10%', linhas: ['function comDesconto(preco) {', '  const desconto = preco * 10;', '  return preco - desconto;', '}'], bug: 1, dica: '10% é 0,10, não 10.' },
  { titulo: 'Média das notas', linhas: ['function media(notas) {', '  let s = 0;', '  for (const n of notas) s += n;', '  return s / notas.length + 1;', '}'], bug: 3, dica: 'Soma 1 indevidamente.' },
  { titulo: 'Busca usuário por id', linhas: ['function achar(lista, id) {', '  for (const u of lista) {', '    if (u.id = id) {', '      return u;', '    }', '  }', '}'], bug: 2, dica: 'Atribuição (=) em vez de comparação (===).' },
];
export const trechos = (seed: string, n = 4) => shuffle(rng(`bug|${seed}`), TRECHOS).slice(0, n);
/* ── Consultor: planilha ── */
export interface QPlan { cab: string[]; linhas: (string | number)[][]; pergunta: string; opcoes: number[]; certa: number }
export function planilha(seed: string, i: number): QPlan { const r = rng(`plan|${seed}|${i}`), meses = ['Jan', 'Fev', 'Mar', 'Abr'], lojas = ['Centro', 'Norte', 'Sul'], linhas = lojas.map((l) => [l, ...meses.map(() => 20 + Math.floor(r() * 80))]), kind = i % 3; let pergunta = '', certa = 0;
  if (kind === 0) { const k = Math.floor(r() * 3); certa = (linhas[k].slice(1) as number[]).reduce((a, b) => a + b, 0); pergunta = `Qual o total de vendas da loja ${lojas[k]}?`; }
  else if (kind === 1) { const m = 1 + Math.floor(r() * 4); certa = linhas.reduce((s, l) => s + (l[m] as number), 0); pergunta = `Qual o total de todas as lojas em ${meses[m - 1]}?`; }
  else { const k = Math.floor(r() * 3); certa = Math.max(...(linhas[k].slice(1) as number[])) - Math.min(...(linhas[k].slice(1) as number[])); pergunta = `Qual a diferença entre o melhor e o pior mês da loja ${lojas[k]}?`; }
  const opcoes = shuffle(r, [certa, certa + 10, certa - 10, certa + 7]); return { cab: ['Loja', ...meses], linhas, pergunta, opcoes, certa: opcoes.indexOf(certa) };
}
/* ── Eletricista: ligue as cores ── */
export const FIOS = [{ id: 'r', cor: '#ef4444', n: 'vermelho' }, { id: 'a', cor: '#3b82f6', n: 'azul' }, { id: 'v', cor: '#22c55e', n: 'verde' }, { id: 'y', cor: '#eab308', n: 'amarelo' }, { id: 'p', cor: '#a855f7', n: 'roxo' }];
export const fiosEmbaralhados = (seed: string, n = 4) => { const r = rng(`fios|${seed}`), base = FIOS.slice(0, n); return { esq: shuffle(r, base), dir: shuffle(r, base) }; };
/* ── Cozinha: ponto certo ── */
export interface Prato { id: string; nome: string; emoji: string; ini: number; ponto: number; janela: number; queima: number }
export function pratos(seed: string, n = 4): Prato[] { const r = rng(`coz|${seed}`), base: [string, string][] = [['Bife', '🥩'], ['Ovo', '🍳'], ['Pão de queijo', '🧀'], ['Peixe', '🐟'], ['Omelete', '🥚'], ['Batata', '🍟']]; return shuffle(r, base).slice(0, n).map(([nome, emoji], i) => ({ id: `d${i}`, nome, emoji, ini: 600 + i * 1500 + Math.floor(r() * 500), ponto: 3500 + Math.floor(r() * 2500), janela: 700, queima: 2000 })); }
/** nota de retirar um prato `dt` ms depois de começar: 1 no ponto certo, cai fora da janela, 0 se cru demais ou queimado */
export function pontuarPrato(p: Prato, dt: number): number { const d = dt - p.ponto; if (Math.abs(d) <= p.janela / 2) return 1 - (Math.abs(d) / (p.janela / 2)) * 0.25; if (d < 0) return clamp(1 + d / p.ponto, 0, 0.55); return d > p.queima ? 0 : clamp(0.55 - d / p.queima * 0.55, 0, 0.55); }
/* ── Pontuação final comum ── */
export const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
