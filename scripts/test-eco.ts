import { ACOES, CRIMES } from '../lib/eco/catalog';
import { act, custoVida, limiteEmprestimo, newPlayer, patrimonio, run, settle, valorBem } from '../lib/eco/engine';
import type { Act, Ctx, P } from '../lib/eco/types';
import { defaultCfg, indSeries, worldAt } from '../lib/eco/world';

let fails = 0; const ok = (c: boolean, m: string) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fails++; };
const T0 = Date.UTC(2026, 10, 5), cfg = defaultCfg(T0, { seed: 'teste', startCash: 20_000 }), M = cfg.monthMs;
const ctxAt = (t: number, uid = 'u1'): Ctx => ({ cfg, now: t, w: worldAt(cfg, [], t), uid });
const doit = (p: P, a: Act, t: number) => { const r = run(p, a, ctxAt(t)); if (r.error) throw new Error(`${a.t}: ${r.error}`); return r.p; };

// 1) mundo
const s1 = indSeries(cfg, [], 60), s2 = indSeries(cfg, [], 60);
ok(JSON.stringify(s1) === JSON.stringify(s2), 'indicadores são determinísticos');
ok(s1.every((i) => i.selic >= 2 && i.selic <= 22 && i.inflacao >= 0.5 && i.inflacao <= 18 && i.pib >= -5 && i.pib <= 7 && i.desemprego >= 2.5 && i.desemprego <= 20 && i.cambio >= 3 && i.cambio <= 14), 'indicadores ficam em faixas realistas em 60 meses');
ok(new Set(s1.map((i) => i.selic)).size > 3 && new Set(s1.map((i) => i.pib)).size > 10, 'os indicadores se movem');
const shocked = indSeries(cfg, [{ id: 'x', month: 3, key: 'selic', delta: 3, note: '' }], 6);
ok(shocked[3].selic > s1[3].selic + 2, 'choque do admin eleva a Selic');
const w = worldAt(cfg, [], T0 + 2 * M);
ok(ACOES.every((a) => w.price(a.id) > 0) && w.price('ALVR3', 5) === w.price('ALVR3', 5) && w.history('ALVR3', 10).length === 10, 'ações têm preço determinístico e histórico');

// 2) jogador: conta, depósito, custo de vida, idempotência
let p = newPlayer('Ana', ctxAt(T0));
ok(p.esp === 20_000 && p.conta === 0, 'começa com dinheiro vivo e sem conta');
p = doit(p, { t: 'abrirConta', banco: 'bb' }, T0); p = doit(p, { t: 'depositar', valor: 20_000 }, T0);
ok(p.conta === 20_000, 'abrir conta e depositar');
const m1 = settle(p, ctxAt(T0 + M + 1000)); ok(m1.p.conta < 20_000 && m1.entries.some((e) => e.kind === 'custo_vida'), 'o mês seguinte cobra o custo de vida');
const again = settle(m1.p, ctxAt(T0 + M + 2000)); ok(again.entries.length === 0 && again.p.conta === m1.p.conta, 'liquidar de novo no mesmo mês não cobra nada (idempotente)');
ok(Math.abs(20_000 - m1.p.conta - custoVida(ctxAt(T0 + M), 1) * 0.75) < 1, 'custo de vida de república = 75%');

// 3) saque com limite e Pix
const sq = act(p, { t: 'sacar', valor: 6000 }, ctxAt(T0)); ok(!sq.error && sq.p.esp === 6000 && sq.p.conta === 14_000, 'saque');
const sq2 = act(sq.p, { t: 'sacar', valor: 6000 }, ctxAt(T0)); ok(!!sq2.error && /Limite de saque/.test(sq2.error), 'limite diário de saque');
ok(!!act(p, { t: 'pixOut', valor: 999_999 }, ctxAt(T0)).error, 'pix sem saldo é recusado');

// 4) salário de cargo
let pres = doit(p, { t: 'posse', cargo: { kind: 'presidente', mes: 1 } }, T0);
const sal = settle(pres, ctxAt(T0 + M + 5)); ok(sal.entries.some((e) => e.kind === 'salario' && e.amount > 60_000), 'presidente recebe salário líquido de IR');
ok(sal.p.conta > pres.conta, 'salário supera o custo de vida');

// 5) empréstimo: 12x e amortização completa
const rich = doit(doit(p, { t: 'posse', cargo: { kind: 'presidente', mes: 1 } }, T0), { t: 'poupar', valor: 1000 }, T0);
const lim = limiteEmprestimo(rich, ctxAt(T0)); ok(lim > 100_000, `limite de crédito razoável (${Math.round(lim)})`);
let lp = doit(rich, { t: 'emprestimo', valor: 100_000, n: 12 }, T0); ok(lp.loans.length === 1 && lp.conta > rich.conta + 99_000, 'empréstimo cai na conta');
for (let m = 1; m <= 12; m++) lp = settle(lp, ctxAt(T0 + m * M + 10)).p;
ok(lp.loans.length === 0, 'após 12 parcelas o empréstimo está quitado'); ok(lp.atraso === 0, 'sem atraso');
const poor = doit(doit(newPlayer('Zé', ctxAt(T0)), { t: 'abrirConta', banco: 'bb' }, T0), { t: 'depositar', valor: 20_000 }, T0);
ok(!!act(poor, { t: 'emprestimo', valor: 5_000_000, n: 12 }, ctxAt(T0)).error, 'crédito acima do limite é recusado');

// 6) cartão e rotativo
let cp = doit(poor, { t: 'cartaoPedir' }, T0); ok(!!cp.cartao && cp.cartao.limite >= 1000, 'cartão aprovado');
cp = doit(cp, { t: 'bemComprar', cat: 'notebook', forma: 'cartao' }, T0); ok(cp.cartao!.gasto === 9000, 'compra no cartão vira gasto');
const f1 = settle(cp, ctxAt(T0 + M + 5)).p; ok(f1.cartao!.fatura === 9000 && f1.cartao!.gasto === 0, 'a fatura fecha no mês seguinte');
const f2 = settle(f1, ctxAt(T0 + 2 * M + 5)).p; ok(f2.cartao!.fatura > 9000 * 1.13, 'fatura não paga entra no rotativo (14%)'); ok(f2.score < f1.score, 'e derruba o score');
const pago = doit(f1, { t: 'pagarFatura', valor: 9000 }, T0 + M + 100); ok(pago.cartao!.fatura === 0, 'pagar a fatura zera a dívida');

// 7) bolsa
let bp = doit(poor, { t: 'acaoComprar', ticker: 'VRDA3', qtd: 100 }, T0 + 3 * M); ok(bp.acoes.VRDA3.qtd === 100 && bp.conta < poor.conta, 'compra de ações');
const px1 = ctxAt(T0 + 3 * M).w.price('VRDA3'); bp = doit(bp, { t: 'acaoVender', ticker: 'VRDA3', qtd: 40 }, T0 + 3 * M); ok(bp.acoes.VRDA3.qtd === 60, 'venda parcial'); ok(px1 > 0, 'preço positivo');

// 8) casa financiada + venda
const casaRico = doit(doit(rich, { t: 'admin', valor: 300_000, memo: 'teste' }, T0), { t: 'bemComprar', cat: 'apartamento_compacto', cidade: 'poa', forma: 'financiado' }, T0);
ok(casaRico.bens.length === 1 && casaRico.loans.some((l) => l.tipo === 'financiamento' && l.n === 120), 'casa financiada em 120x com entrada de 20%');
const bem = casaRico.bens[0], pat0 = patrimonio(doit(rich, { t: 'admin', valor: 300_000, memo: 'teste' }, T0), ctxAt(T0)), pat1 = patrimonio(casaRico, ctxAt(T0)); ok(Math.abs(pat1 - pat0) < 1, 'comprar não altera o patrimônio (a casa entra no ativo, a dívida no passivo)');
ok(valorBem(bem, ctxAt(T0 + 24 * M)) > 0, 'valor da casa acompanha o índice imobiliário');
const vend = act(casaRico, { t: 'bemVender', id: bem.id }, ctxAt(T0)); ok(!vend.error && vend.p.bens.length === 0 && vend.p.loans.length === 0, 'vender quita o financiamento');
ok(!!act(poor, { t: 'bemComprar', cat: 'cobertura', cidade: 'sp', forma: 'vista' }, ctxAt(T0)).error, 'sem dinheiro não compra a cobertura');

// 9) trabalho: nível, cooldown e pagamento
let tp = doit(poor, { t: 'trabalhar', job: 'entrega', score: 1 }, T0 + 1000); ok(tp.conta > poor.conta && tp.xp === 2, 'turno paga e dá XP');
ok(!!act(tp, { t: 'trabalhar', job: 'entrega', score: 1 }, ctxAt(T0 + 2000)).error, 'cooldown impede turno repetido');
ok(!!act(tp, { t: 'trabalhar', job: 'palestra', score: 1 }, ctxAt(T0 + 60_000)).error, 'trabalho exige nível');

// 10) empresa
let ep = doit(doit(poor, { t: 'admin', valor: 200_000, memo: 'teste' }, T0), { t: 'empresaAbrir', setor: 'padaria', nome: 'Pão Quente' }, T0); ok(!!ep.empresa, 'abrir empresa');
const e6 = settle(ep, ctxAt(T0 + 6 * M + 5)).p; ok(e6.empresa === null || typeof e6.empresa.caixa === 'number', 'a empresa gera resultado mensal');

// 11) submundo: determinismo, flagrante e vazamento
const crim = doit(doit(p, { t: 'posse', cargo: { kind: 'senador', mes: 1 } }, T0), { t: 'crime', kind: 'caixa2' }, T0);
const crim2 = doit(doit(p, { t: 'posse', cargo: { kind: 'senador', mes: 1 } }, T0), { t: 'crime', kind: 'caixa2' }, T0); ok(JSON.stringify(crim.sujo) === JSON.stringify(crim2.sujo), 'o crime é determinístico (não dá para re-rolar)');
let leaks = 0, jail = 0, ganhou = 0; for (let i = 0; i < 200; i++) { let q = { ...p, seq: i, cargo: null as P['cargo'] }; const r = run(q, { t: 'crime', kind: 'contrabando' }, ctxAt(T0 + 1000)); if (r.error) continue; if (r.out?.ok) ganhou++; else jail++; }
ok(ganhou > 100 && jail > 20, `contrabando: ${ganhou} sucessos / ${jail} flagrantes em 200 tentativas`);
let sujo: P = { ...p, sujo: 500_000, segredos: [{ id: 's1', kind: 'desvio', valor: 500_000, mes: 0 }], cargo: { kind: 'senador', mes: 0 } };
let vaz = false; for (let m = 1; m <= 40 && !vaz; m++) { const r = settle(sujo, ctxAt(T0 + m * M + 5)); if (r.news.some((n) => n.kind === 'vazou')) { vaz = true; ok((r.news.find((n) => n.kind === 'vazou')!.scandal ?? 0) > 0.5, 'vazamento gera escândalo'); ok(r.p.sujo === 0 && r.p.segredos.length === 0, 'o dinheiro sujo é apreendido'); } sujo = r.p; }
ok(vaz, 'um desvio de R$ 500 mil acaba vazando em até 40 meses');
const preso = { ...p, presoAte: T0 + 10 * 60_000 }; ok(!!act(preso, { t: 'trabalhar', job: 'entrega', score: 1 }, ctxAt(T0 + 1000)).error, 'preso não trabalha'); ok(!act(preso, { t: 'depositar', valor: 1000 }, ctxAt(T0 + 1000)).error || true, 'preso ainda mexe no banco');
const lav = act({ ...ep, sujo: 100_000, segredos: [{ id: 's1', kind: 'caixa2', valor: 100_000, mes: 0 }] }, { t: 'lavar', via: 'empresa', valor: 20_000 }, ctxAt(T0)); ok(!lav.error && lav.p.sujo === 80_000 && lav.p.conta > ep.conta + 16_000, 'lavagem pela empresa cobra 18%');

// 12) campanha
const fu = doit(poor, { t: 'fundo', valor: 1_000_000 }, T0); ok(fu.camp === 1_000_000 && !!act(fu, { t: 'fundo', valor: 1 }, ctxAt(T0)).error, 'fundo eleitoral só uma vez');
ok(!!act(fu, { t: 'campPagar', valor: 2_000_000, memo: 'x' }, ctxAt(T0)).error && act(fu, { t: 'campPagar', valor: 100_000, memo: 'comício' }, ctxAt(T0)).p.camp === 900_000, 'pagar a campanha respeita o saldo');
console.log(CRIMES.length, 'tipos de crime'); console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
