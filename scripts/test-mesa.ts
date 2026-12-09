import { alvo, avaliarOperacao, dueDiligence, janelas, MESA, multiploJusto, pisoRodada, precoFechado, premio, pontuarDD, pontuarVal, premioMaximo, RODADAS, rodada, valorJusto, vendedor, type Respostas } from '../lib/eco/mesa';
let fails = 0; const ok = (c: boolean, m: string, d = '') => { console.log(`${c ? '✔' : '✘'} ${m} ${d}`); if (!c) fails++; };
const IND = { pib: 2, selic: 10.5 };
/** o "jogador perfeito": acha todas as bandeiras, precifica exato, negocia até a reserva e acerta as janelas */
function perfeito(seed: string, selic = 10.5): Respostas {
  const d = dueDiligence(seed), justo = valorJusto(d.alvo, selic), v = vendedor(seed, justo);
  return { dd: d.linhas.filter((l) => l.bandeira).map((l) => l.id), oferta: justo, neg: [0, 1, 2, 3].map((k) => Math.ceil(pisoRodada(v, k) * 0.86)).concat(v.reserva), fech: janelas(seed).map((j) => j.alvo) };
}
const seeds = Array.from({ length: 40 }, (_, i) => `s${i}`);
ok(seeds.every((s) => dueDiligence(s).linhas.filter((l) => l.bandeira).length === 3 && dueDiligence(s).linhas.length === 9), 'due diligence: 9 linhas, exatamente 3 bandeiras vermelhas');
ok(JSON.stringify(dueDiligence('x')) === JSON.stringify(dueDiligence('x')) && JSON.stringify(dueDiligence('x')) !== JSON.stringify(dueDiligence('y')), 'determinístico por semente');
ok(seeds.every((s) => valorJusto(alvo(s), 10.5) > 0), 'valor justo sempre positivo');
ok(multiploJusto(alvo('a'), 18) < multiploJusto(alvo('a'), 6), 'Selic alta comprime o múltiplo (negócio mais barato)');
const tot = seeds.map((s) => avaliarOperacao(s, 10.5, perfeito(s)));
ok(tot.every((a) => a.total >= 0.97 && !a.colapso), 'jogador perfeito: nota ≥ 0,97 em todas as sementes', `mín ${Math.min(...tot.map((a) => a.total))}`);
ok(tot.every((a) => a.preco !== null && a.preco <= a.justo), 'o perfeito fecha pelo preço de reserva (abaixo do justo)');
// jogador aleatório / desatento
const ruim = (s: string): Respostas => ({ dd: [0, 1, 2], oferta: valorJusto(alvo(s), 10.5) * 1.6, neg: [1, 1, 1, 1, 1], fech: [0.05, 0.95, 0.05, 0.95, 0.05] });
ok(seeds.every((s) => avaliarOperacao(s, 10.5, ruim(s)).total < 0.4), 'respostas ruins nunca passam de 0,4');
ok(seeds.every((s) => avaliarOperacao(s, 10.5, { dd: [], oferta: 0, neg: [], fech: [] }).total < 0.05), 'em branco = nada');
// DIFÍCIL: uma única fase fraca derruba a operação para fora do lucro cheio
const fraco = (s: string): Respostas => ({ ...perfeito(s), fech: janelas(s).map((j) => (j.alvo > 0.5 ? 0.05 : 0.95)) });
ok(seeds.every((s) => premio(avaliarOperacao(s, 10.5, fraco(s)).total, IND).liquido <= 0), 'errar todo o fechamento custa a margem (negócio desfeito)');
const meia = (s: string): Respostas => { const p = perfeito(s), d = dueDiligence(s); return { ...p, dd: [d.linhas.find((l) => l.bandeira)!.id] }; };
ok(seeds.every((s) => avaliarOperacao(s, 10.5, meia(s)).total < 0.9), 'achar só 1 de 3 bandeiras impede a operação perfeita');
// negociação
const v = vendedor('n', 1_000_000); ok(v.pedido > v.reserva && pisoRodada(v, 0) === v.pedido && pisoRodada(v, RODADAS - 1) === v.reserva && pisoRodada(v, 2) < pisoRodada(v, 1), 'vendedor cede do pedido até a reserva e nunca abaixo dela');
ok(!rodada(v, 0, v.reserva, 'n').aceita && rodada(v, 0, v.reserva, 'n').saiu && rodada(v, RODADAS - 1, v.reserva, 'n').aceita, 'oferta de reserva logo de cara é um insulto (ele sai); no fim é aceita');
ok(precoFechado(v, [1, 1, 1, 1, 1], 'n') === null && precoFechado(v, [v.pedido], 'n') === v.pedido && precoFechado(v, [Math.round(pisoRodada(v, 0) * 0.9), Math.round(pisoRodada(v, 1) * 0.9), Math.round(pisoRodada(v, 2) * 0.9), Math.round(pisoRodada(v, 3) * 0.9), v.reserva], 'n') === v.reserva, 'oferta baixíssima = sem acordo; aceita o pedido de cara; blefar sem insultar e fechar no fim funciona');
const contras = [0, 1, 2, 3].map((k) => rodada(v, k, Math.round(pisoRodada(v, k) * 0.9), 'n').contra / pisoRodada(v, k)); ok(contras.every((c) => c >= 1.04 && c <= 1.12) && new Set(contras.map((c) => c.toFixed(3))).size > 1, 'a contraproposta é ruidosa (não revela o piso exato)');
// o exploit óbvio (esperar a última rodada com a oferta mais baixa) NÃO fecha o melhor preço: quem só joga baixo é expulso
ok(seeds.every((s) => { const d = dueDiligence(s), j = valorJusto(d.alvo, 10.5), vv = vendedor(s, j); return precoFechado(vv, [1, 1, 1, 1, vv.reserva], s) === null; }), 'esperar até a última rodada com ofertas ridículas faz o vendedor sair');
// DD / valuation
const dd = dueDiligence('q'); const bands = dd.linhas.filter((l) => l.bandeira).map((l) => l.id);
ok(pontuarDD(bands, dd.linhas) === 1 && pontuarDD([], dd.linhas) === 0 && pontuarDD(dd.linhas.map((l) => l.id), dd.linhas) <= 0.01, 'DD: todas = 1, nenhuma = 0, marcar tudo ≈ 0');
ok(pontuarVal(1000, 1000) === 1 && pontuarVal(1030, 1000) === 1 && pontuarVal(1300, 1000) === 0 && pontuarVal(1100, 1000) > 0.5, 'valuation: ±3% = 1; ≥25% de erro = 0');
// prêmio
const P = (t: number, i = IND) => premio(t, i);
ok(P(0.3).liquido === -MESA.margem && P(0.6).liquido < 0 && P(0.75).liquido > 0 && P(0.85).liquido > P(0.75).liquido && P(0.93).liquido > P(0.85).liquido && P(0.99).liquido > P(0.93).liquido, 'prêmio sobe com a nota; abaixo de 0,7 perde margem');
ok(P(0.99).liquido >= 250_000 && premioMaximo(IND) >= 250_000, 'operação perfeita paga mais de R$ 250 mil (o turno comum paga até ~R$ 4 mil)', `R$ ${P(0.99).liquido.toLocaleString('pt-BR')}`);
ok(P(0.99, { pib: 4, selic: 6 }).liquido > P(0.99).liquido && P(0.99, { pib: -1, selic: 16 }).liquido < P(0.99).liquido, 'economia aquecida (PIB alto, Selic baixa) paga mais; recessão paga menos');
// rentabilidade esperada: quem joga no "chute" tem esperança negativa (risco real)
const chute = seeds.map((s) => premio(avaliarOperacao(s, 10.5, ruim(s)).total, IND).liquido); ok(chute.every((x) => x < 0), 'quem chuta sempre perde a margem');
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
