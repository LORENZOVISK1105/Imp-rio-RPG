import { hashSeed, mulberry32 } from '../engine/prng';

/**
 * MESA DE OPERAÇÕES (M&A) — o trabalho de ALTO RISCO e ALTA RECOMPENSA do RP. Uma aquisição em 4 fases, cada uma pontuada de 0 a 1:
 *   1) DUE DILIGENCE  — achar as bandeiras vermelhas num balanço;  2) VALUATION — precificar a empresa (múltiplo muda com a Selic);
 *   3) NEGOCIAÇÃO — 5 rodadas contra um vendedor com preço de reserva escondido;  4) FECHAMENTO — 5 assinaturas com a janela de tempo cada vez mais curta.
 * A nota final é uma MÉDIA GEOMÉTRICA (uma fase ruim derruba tudo) e quem a pontua é o motor, a partir das respostas e da mesma semente: nada é sorteado na hora do pagamento.
 * O prêmio acompanha a economia (PIB sobe, Selic cai = mais negócios). Errar custa a margem de operação. Tudo puro e testável (scripts/test-mesa.ts).
 */
export const MESA = { nivel: 8, margem: 25_000, cd: 6 * 3600, base: 90_000 } as const;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), r2 = (n: number) => Math.round(n * 100) / 100, rng = (s: string) => mulberry32(hashSeed(s));
export const seedMesa = (nome: string, ultimo: number) => `${nome}|mesa|${ultimo}`;

export interface Alvo { nome: string; setor: string; receita: number; ebitda: number; dividaLiquida: number; multiploBase: number }
const SETORES: [string, string, number][] = [['Logística', 'Rodovia & Cia', 7.5], ['Varejo', 'Mercado Real', 6.5], ['Energia', 'Voltagem', 8.5], ['Saúde', 'Clínica Vida', 9], ['Tecnologia', 'Nexo Digital', 11], ['Alimentos', 'Sabor Nacional', 7], ['Construção', 'Alicerce', 6], ['Educação', 'Saber Mais', 8]];
export function alvo(seed: string): Alvo {
  const r = rng(`mesa|alvo|${seed}`), [setor, nome, mult] = SETORES[Math.floor(r() * SETORES.length)], receita = Math.round((40 + r() * 160) * 1e6), margem = 0.14 + r() * 0.14, ebitda = Math.round(receita * margem), dividaLiquida = Math.round(ebitda * (0.4 + r() * 1.8));
  return { nome, setor, receita, ebitda, dividaLiquida, multiploBase: r2(mult + (r() - 0.5)) };
}
/** múltiplo EV/EBITDA justo: juros altos comprimem o múltiplo (−4,5% por ponto de Selic acima de 10,5%) */
export const multiploJusto = (a: Alvo, selic: number) => r2(clamp(a.multiploBase * (1 - 0.045 * (selic - 10.5)), 3, 16) * 1);
export const valorJusto = (a: Alvo, selic: number) => Math.round(a.ebitda * multiploJusto(a, selic) - a.dividaLiquida);

/* ── 1) Due diligence ── */
export interface LinhaDD { id: number; titulo: string; valor: string; bandeira: boolean; motivo?: string }
export function dueDiligence(seed: string): { alvo: Alvo; linhas: LinhaDD[] } {
  const r = rng(`mesa|dd|${seed}`), a = alvo(seed), mi = (v: number) => `R$ ${(v / 1e6).toFixed(1).replace('.', ',')} mi`, pc = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
  const margem = a.ebitda / a.receita, caixa = Math.round(a.receita * (0.05 + r() * 0.08)), ativo = Math.round(a.receita * (0.9 + r() * 0.4)), cresc = 0.03 + r() * 0.09, clientes = 0.18 + r() * 0.12;
  const base: Omit<LinhaDD, 'id'>[] = [
    { titulo: 'Receita líquida (12 meses)', valor: mi(a.receita), bandeira: false }, { titulo: 'EBITDA', valor: `${mi(a.ebitda)} (margem ${pc(margem)})`, bandeira: false }, { titulo: 'Dívida líquida / EBITDA', valor: `${(a.dividaLiquida / a.ebitda).toFixed(1).replace('.', ',')}x`, bandeira: false },
    { titulo: 'Caixa e equivalentes', valor: mi(caixa), bandeira: false }, { titulo: 'Crescimento anual da receita', valor: pc(cresc), bandeira: false }, { titulo: 'Maior cliente (% da receita)', valor: pc(clientes), bandeira: false },
    { titulo: 'Ativo total', valor: mi(ativo), bandeira: false }, { titulo: 'Processos trabalhistas provisionados', valor: mi(Math.round(a.receita * 0.004)), bandeira: false }, { titulo: 'Contas a receber (dias)', valor: `${Math.round(38 + r() * 20)} dias`, bandeira: false },
  ];
  const falhas: Omit<LinhaDD, 'id'>[] = [
    { titulo: 'Maior cliente (% da receita)', valor: pc(0.62 + r() * 0.2), bandeira: true, motivo: 'Dependência de um único cliente: se ele sai, a empresa quebra.' },
    { titulo: 'Caixa e equivalentes', valor: mi(Math.round(ativo * (1.1 + r() * 0.3))), bandeira: true, motivo: 'O caixa é maior que o ativo total: impossível.' },
    { titulo: 'Contas a receber (dias)', valor: `${Math.round(150 + r() * 80)} dias`, bandeira: true, motivo: 'Prazo de recebimento explodiu: vendas que não viram dinheiro.' },
    { titulo: 'EBITDA', valor: `${mi(a.ebitda)} (margem ${pc(0.55 + r() * 0.2)})`, bandeira: true, motivo: 'A margem declarada não bate com EBITDA ÷ receita.' },
    { titulo: 'Processos trabalhistas provisionados', valor: mi(Math.round(a.receita * 0.0001)), bandeira: true, motivo: 'Provisão quase zero para um passivo que a empresa já sofre.' },
  ];
  const n = 3, idx = base.map((_, i) => i), pick: number[] = []; // sorteia que linhas trocar por bandeiras (cada bandeira substitui uma linha de mesmo título)
  const f = [...falhas].sort(() => r() - 0.5).slice(0, n);
  const linhas = base.map((l) => { const rep = f.find((x) => x.titulo === l.titulo); return rep ? { ...rep } : l; }).map((l, i) => ({ ...l, id: i }));
  void idx; void pick;
  return { alvo: a, linhas };
}
/** acerta bandeiras (+), marcar linha sã custa metade: (acertos − 0,5·erros) ÷ bandeiras */
export function pontuarDD(sel: number[], linhas: LinhaDD[]): number {
  const bandeiras = linhas.filter((l) => l.bandeira), s = new Set(sel.filter((i) => Number.isInteger(i)));
  const ac = bandeiras.filter((l) => s.has(l.id)).length, err = [...s].filter((i) => !linhas[i]?.bandeira).length;
  return bandeiras.length ? clamp((ac - 0.5 * err) / bandeiras.length) : 0;
}
/* ── 2) Valuation: acertar o valor do patrimônio (equity) ── */
export function pontuarVal(oferta: number, justo: number): number { if (!(oferta > 0) || !(justo > 0)) return 0; const e = Math.abs(oferta - justo) / justo; return e <= 0.03 ? 1 : clamp(1 - (e - 0.03) / 0.22); }
/* ── 3) Negociação ── */
export const RODADAS = 5;
export interface Vendedor { pedido: number; reserva: number }
export function vendedor(seed: string, justo: number): Vendedor { const r = rng(`mesa|neg|${seed}`); return { pedido: Math.round(justo * (1.22 + r() * 0.1)), reserva: Math.round(justo * (0.86 + r() * 0.1)) }; }
/** piso de cada rodada: o vendedor cede do pedido até a reserva (na última rodada o piso é a própria reserva) */
export function pisoRodada(v: Vendedor, k: number) { const t = Math.min(RODADAS - 1, Math.max(0, k)) / (RODADAS - 1); return Math.round(v.pedido - (v.pedido - v.reserva) * t); }
/**
 * Uma rodada: aceita se a oferta bate o piso; se ela for um insulto (< 85% do piso) o vendedor ENCERRA a negociação (sem acordo); senão faz uma contraproposta
 * ruidosa (4% a 12% acima do piso, sem revelar o valor exato): dá para estimar, não dá para ler.
 */
export function rodada(v: Vendedor, k: number, oferta: number, seed = ''): { aceita: boolean; saiu: boolean; contra: number } {
  const piso = pisoRodada(v, k), u = rng(`mesa|contra|${seed}|${k}`)();
  if (oferta >= piso) return { aceita: true, saiu: false, contra: Math.round(oferta) };
  return { aceita: false, saiu: oferta < piso * 0.85, contra: Math.round(piso * (1.04 + 0.08 * u)) };
}
/** percorre as ofertas na ordem; o primeiro "sim" fecha o negócio, um "saiu" encerra sem acordo */
export function precoFechado(v: Vendedor, ofertas: number[], seed = ''): number | null { for (let k = 0; k < Math.min(RODADAS, ofertas.length); k++) { const o = ofertas[k]; if (!Number.isFinite(o) || o <= 0) return null; const r = rodada(v, k, o, seed); if (r.aceita) return Math.round(o); if (r.saiu) return null; } return null; }
export function pontuarNeg(v: Vendedor, justo: number, preco: number | null): number { if (preco === null) return 0; const pior = justo * 1.18, melhor = v.reserva; return clamp((pior - preco) / Math.max(1, pior - melhor)); }
/* ── 4) Fechamento: acertar a janela de cada assinatura ── */
export interface Janela { alvo: number; larg: number; dur: number }
export function janelas(seed: string): Janela[] { const r = rng(`mesa|fech|${seed}`); return Array.from({ length: 5 }, (_, i) => ({ alvo: 0.2 + r() * 0.6, larg: 0.16 - i * 0.022, dur: 2600 - i * 300 })); }
export const pontuarJanela = (pos: number, j: Janela) => (Number.isFinite(pos) ? clamp(1 - Math.max(0, Math.abs(pos - j.alvo) - j.larg * 0.15) / (j.larg * 2.2)) : 0);

/* ── Operação completa ── */
export interface Respostas { dd: number[]; oferta: number; neg: number[]; fech: number[] }
export interface Avaliacao { dd: number; val: number; neg: number; fech: number; total: number; preco: number | null; justo: number; colapso: boolean }
export function avaliarOperacao(seed: string, selic: number, r: Respostas): Avaliacao {
  const d = dueDiligence(seed), justo = valorJusto(d.alvo, selic), v = vendedor(seed, justo), J = janelas(seed);
  const dd = pontuarDD(r.dd ?? [], d.linhas), val = pontuarVal(r.oferta, justo), preco = precoFechado(v, r.neg ?? [], seed), neg = pontuarNeg(v, justo, preco), fech = J.reduce((s, j, i) => s + pontuarJanela(r.fech?.[i] ?? NaN, j), 0) / J.length;
  const colapso = Math.min(dd, val, neg, fech) < 0.3, geo = Math.pow(Math.max(dd, 0.001), 0.25) * Math.pow(Math.max(val, 0.001), 0.25) * Math.pow(Math.max(neg, 0.001), 0.3) * Math.pow(Math.max(fech, 0.001), 0.2);
  return { dd, val, neg, fech, total: r2(clamp(colapso ? geo * 0.5 : geo)), preco, justo, colapso };
}
export type Faixa = 'perda' | 'parcial' | 'baixo' | 'cheio' | 'bom' | 'perfeito';
export const macroMesa = (pib: number, selic: number) => clamp(1 + 0.05 * (pib - 2) - 0.03 * (selic - 10.5), 0.7, 1.4);
/** o RESULTADO LÍQUIDO da operação para a conta do jogador (negativo = perdeu parte/toda a margem) */
export function premio(total: number, ind: { pib: number; selic: number }): { faixa: Faixa; liquido: number; rotulo: string } {
  const m = macroMesa(ind.pib, ind.selic), b = MESA.base * m;
  if (total < 0.55) return { faixa: 'perda', liquido: -MESA.margem, rotulo: 'Negócio desfeito: margem perdida' };
  if (total < 0.7) return { faixa: 'parcial', liquido: -Math.round(MESA.margem * 0.4), rotulo: 'Fechou no prejuízo' };
  if (total < 0.8) return { faixa: 'baixo', liquido: Math.round(b * 0.25), rotulo: 'Operação apertada' };
  if (total < 0.9) return { faixa: 'cheio', liquido: Math.round(b), rotulo: 'Operação fechada' };
  if (total < 0.96) return { faixa: 'bom', liquido: Math.round(b * 1.8), rotulo: 'Excelente operação' };
  return { faixa: 'perfeito', liquido: Math.round(b * 3), rotulo: 'Operação perfeita' };
}
export const premioMaximo = (ind: { pib: number; selic: number }) => Math.round(MESA.base * macroMesa(ind.pib, ind.selic) * 3);
