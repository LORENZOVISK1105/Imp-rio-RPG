import { hashSeed, mulberry32 } from '../engine/prng';
import { ACAO, BANCO, CIDADE, CRIME, JOB, MODELO, MAX_VALOR_ACAO, PRISAO_MS, SALARIO, SETOR, clampStartCash, finite, incomeTax } from './catalog';
import type { Act, Ctx, Entry, Loan, News, P, Result } from './types';
import { diasDoMes } from '../tempo';
import { avaliarOperacao, MESA, premio, seedMesa } from './mesa';

/**
 * MOTOR DA ECONOMIA (puro e testável). Dois verbos:
 *   settle(p, ctx)  — “liquida” os MESES que passaram desde a última vez: salário, aluguéis, lucro da empresa, dividendos, juros, parcelas, fatura, custo de vida,
 *                     impostos, atraso e VAZAMENTOS. É preguiçoso (só roda quando o jogador abre o app ou age) e idempotente: o mesmo mês nunca é cobrado duas vezes.
 *   act(p, a, ctx)  — uma ação do jogador (sacar, pix, empréstimo, comprar, trabalhar, crime…), já validada.
 * O mundo (indicadores, bolsa) vem de world.ts e é igual para todos. O dinheiro só se mexe por aqui.
 */
export const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const SAQUE_DIA = 10_000, SCORE0 = 600;
export const nivelOf = (xp: number) => Math.floor(Math.sqrt(Math.max(0, xp)));

export function newPlayer(name: string, ctx: Ctx): P {
  return { v: 1, seq: 0, at: ctx.now, mes: ctx.w.month, name, banco: '', esp: clampStartCash(ctx.cfg.startCash), conta: 0, poup: 0, camp: 0, sujo: 0, cartao: null, loans: [], cdb: [], bens: [], acoes: {}, empresa: null, segredos: [], presoAte: 0, moradia: { tipo: 'republica' }, cargo: null, fundo: false, atraso: 0, score: SCORE0, xp: 0, trab: {}, saque: { dia: -1, total: 0 } };
}
const copy = (p: P): P => JSON.parse(JSON.stringify(p)) as P;

/** valor de mercado de um bem hoje */
export function valorBem(b: P['bens'][number], ctx: Ctx): number {
  const m = MODELO[b.cat], dm = Math.max(0, ctx.w.month - b.mes);
  if (b.tipo === 'casa') return r2(b.compra * (ctx.w.imob_at(ctx.w.month) / ctx.w.imob_at(b.mes)));
  const d = (m?.deprec ?? 1) / 100; return r2(b.compra * Math.pow(1 - d, dm));
}
export const custoVida = (ctx: Ctx, m = ctx.w.month) => r2(Math.max(1500, ctx.w.ind_at(m).minimo * 2.4));
export function dividasTotal(p: P): number { return r2(p.loans.reduce((a, l) => a + l.saldo, 0) + (p.cartao ? p.cartao.fatura + p.cartao.gasto : 0) + p.atraso); }
/** o patrimônio líquido (sem o dinheiro sujo) */
export function patrimonio(p: P, ctx: Ctx): number {
  const acoes = Object.entries(p.acoes).reduce((a, [t, x]) => a + x.qtd * ctx.w.price(t), 0), bens = p.bens.reduce((a, b) => a + valorBem(b, ctx), 0), cdb = p.cdb.reduce((a, c) => a + c.valor, 0), emp = p.empresa ? p.empresa.capital + p.empresa.caixa : 0;
  return r2(p.esp + p.conta + p.poup + p.camp + cdb + acoes + bens + emp - dividasTotal(p));
}
export const pmt = (valor: number, i: number, n: number) => (i === 0 ? valor / n : (valor * i) / (1 - Math.pow(1 + i, -n)));
export function taxaEmprestimo(p: P, ctx: Ctx, tipo: 'pessoal' | 'financiamento'): number {
  const sp = BANCO[p.banco]?.spread ?? 1.2, base = ctx.w.ind.selic / 12 / 100;
  return r2((base + (tipo === 'pessoal' ? 0.01 + ((700 - p.score) / 700) * 0.02 : 0.004 + ((700 - p.score) / 700) * 0.006) * sp) * 10000) / 10000;
}
export function limiteEmprestimo(p: P, ctx: Ctx): number {
  const renda = p.cargo ? SALARIO[p.cargo.kind] ?? 0 : 0, lim = (50_000 + 0.8 * Math.max(0, patrimonio(p, ctx)) + renda * 12) * (p.score / 600);
  return Math.max(0, Math.min(50_000_000, r2(lim - p.loans.filter((l) => l.tipo === 'pessoal').reduce((a, l) => a + l.saldo, 0))));
}
export const limiteCartao = (p: P) => clamp(Math.round((5_000 + 0.25 * (p.conta + p.poup) + p.score * 20) / 500) * 500, 1_000, 500_000);

class Led { entries: Entry[] = []; news: News[] = []; constructor(public p: P, public ctx: Ctx, public at = ctx.now) {}
  e(kind: string, amount: number, where: Entry['where'], memo: string) { this.entries.push({ at: this.at, kind, amount: r2(amount), where, memo }); }
  n(kind: News['kind'], text: string, scandal?: number) { this.news.push({ at: this.at, uid: this.ctx.uid, kind, text, ...(scandal ? { scandal: r2(scandal) } : {}) }); }
  /** entra dinheiro: na conta (ou na mão, se ainda não tem conta) */
  credit(v: number, kind: string, memo: string) { if (v <= 0) return; if (this.p.banco) { this.p.conta = r2(this.p.conta + v); this.e(kind, v, 'conta', memo); } else { this.p.esp = r2(this.p.esp + v); this.e(kind, v, 'esp', memo); } }
  /** sai dinheiro: conta → poupança → (o que faltar vira dívida em atraso). Devolve o que ficou faltando. */
  charge(v: number, kind: string, memo: string): number {
    let rest = r2(v); if (rest <= 0) return 0; const p = this.p;
    const take = (field: 'conta' | 'poup' | 'esp', where: Entry['where']) => { const t = Math.min(rest, p[field]); if (t > 0) { p[field] = r2(p[field] - t); rest = r2(rest - t); this.e(kind, -t, where, memo); } };
    take('conta', 'conta'); take('poup', 'poup'); take('esp', 'esp');
    if (rest > 0) { p.atraso = r2(p.atraso + rest); this.e(kind, -rest, 'conta', `${memo} (em atraso)`); p.score = clamp(p.score - 15, 0, 1000); }
    return rest;
  }
}

/** liquida os meses que passaram */
export function settle(p0: P, ctx: Ctx): Result {
  const p = copy(p0), cur = ctx.w.month, led = new Led(p, ctx);
  if (cur - p.mes > 48) p.mes = cur - 48;
  for (let m = p.mes + 1; m <= cur; m++) {
    const i = ctx.w.ind_at(m), tm = Math.min(ctx.now, ctx.cfg.startAt + m * ctx.cfg.monthMs); led.at = tm;
    const tick = Math.floor((m * ctx.cfg.monthMs) / ctx.cfg.tickMs);
    // ── entradas
    if (p.cargo && m >= p.cargo.mes) { const bruto = SALARIO[p.cargo.kind] ?? 0, ir = incomeTax(bruto); led.credit(r2(bruto - ir), 'salario', `Salário de ${p.cargo.kind} (bruto ${bruto.toLocaleString('pt-BR')}, IR ${ir.toLocaleString('pt-BR')})`); led.n('salario', `${p.name} recebeu o salário de ${p.cargo.kind}.`); }
    p.bens.filter((b) => b.tipo === 'casa' && b.alugada).forEach((b) => led.credit(r2(valorBem(b, ctx) * 0.0045), 'aluguel', `Aluguel recebido · ${b.nome}`));
    if (p.empresa) { const s = SETOR[p.empresa.setor], rng = mulberry32(hashSeed(`${ctx.uid}|emp|${m}`)); const z = (rng() + rng() + rng() - 1.5) * 1.6;
      const lucro = r2(p.empresa.capital * (s.margem + 0.012 * s.pibSens * (i.pib - 2) - 0.004 * (i.selic - 10.5) * (s.id === 'construtora' ? 2 : 0.5) + s.vol * z) - p.empresa.capital * 0.012); p.empresa.caixa = r2(p.empresa.caixa + lucro);
      led.e('empresa', lucro, 'invest', `Resultado de ${p.empresa.nome}`); if (p.empresa.caixa < -p.empresa.capital * 0.6) { led.n('empresa', `${p.empresa.nome}, de ${p.name}, faliu.`); p.empresa = null; } }
    for (const [t, x] of Object.entries(p.acoes)) { const dy = ACAO[t]?.dy ?? 0, d = r2((x.qtd * ctx.w.price(t, tick) * dy) / 1200); if (d > 0) led.credit(d, 'dividendos', `Dividendos ${t}`); }
    // ── rendimentos
    if (p.poup > 0) { const rate = i.selic > 8.5 ? 0.005 : (0.7 * i.selic) / 1200, j = r2(p.poup * rate); p.poup = r2(p.poup + j); led.e('juros', j, 'poup', 'Rendimento da poupança'); }
    for (const c of p.cdb) { const j = r2(c.valor * ((i.selic * 0.98) / 1200)); c.valor = r2(c.valor + j); }
    // ── saídas
    const cv = custoVida(ctx, m), mor = p.moradia, casa = mor.tipo === 'propria' ? p.bens.find((b) => b.id === mor.bem) : undefined;
    led.charge(mor.tipo === 'propria' && casa ? cv * 0.5 : mor.tipo === 'aluguel' ? cv * 0.5 + (mor.aluguel ?? 0) : cv * 0.75, 'custo_vida', mor.tipo === 'aluguel' ? 'Custo de vida + aluguel' : mor.tipo === 'propria' ? 'Custo de vida (casa própria)' : 'Custo de vida (república)');
    for (const b of p.bens) { const v = valorBem(b, ctx); const imp = b.tipo === 'casa' ? v * 0.006 / 12 : b.tipo === 'carro' ? v * 0.07 / 12 : 0; if (imp > 0) led.charge(imp, 'imposto', b.tipo === 'casa' ? `IPTU · ${b.nome}` : `IPVA e seguro · ${b.nome}`); }
    for (const l of p.loans.slice()) {
      if (l.restantes <= 0) continue; const j = r2(l.saldo * l.taxa), am = Math.min(l.saldo, r2(l.parcela - j)), pago = r2(j + am), falta = led.charge(pago, 'parcela', `Parcela ${l.n - l.restantes + 1}/${l.n} · ${l.tipo === 'financiamento' ? 'financiamento' : 'empréstimo'}`);
      l.saldo = r2(l.saldo - (falta > 0 ? Math.max(0, am - falta) : am)); l.restantes -= 1; if (falta > 0) { p.score = clamp(p.score - 25, 0, 1000); led.n('divida', `${p.name} atrasou uma parcela.`); }
      if (l.restantes <= 0 || l.saldo <= 0.5) p.loans = p.loans.filter((x) => x.id !== l.id);
    }
    if (p.cartao) { if (p.cartao.fatura > 0) { const j = r2(p.cartao.fatura * 0.14); p.cartao.fatura = r2(p.cartao.fatura + j); p.score = clamp(p.score - 25, 0, 1000); led.e('juros', -j, 'cartao', 'Juros do rotativo do cartão'); led.n('divida', `${p.name} entrou no rotativo do cartão.`); } p.cartao.fatura = r2(p.cartao.fatura + p.cartao.gasto); p.cartao.gasto = 0; }
    if (p.atraso > 0) { const j = r2(p.atraso * 0.08); p.atraso = r2(p.atraso + j); const t = Math.min(p.atraso, p.conta + p.poup); if (t > 0) { const f = led.charge(t, 'divida', 'Pagamento de contas em atraso'); p.atraso = r2(p.atraso - (t - f)); } }
    else if (p.score < 1000) p.score = Math.min(1000, p.score + 3);
    // ── vazamentos (o crime que apareceu)
    for (const s of p.segredos.slice()) {
      const c = CRIME[s.kind], pr = clamp((c?.vaza ?? 0.06) * (1 + s.valor / 1_000_000) * (p.cargo ? 1.3 : 1), 0, 0.6);
      if (mulberry32(hashSeed(`${ctx.uid}|${s.id}|${m}`))() < pr) {
        const multa = r2(s.valor * 1.5); led.charge(multa, 'multa', `Multa da operação · ${c?.nome ?? s.kind}`); p.sujo = r2(Math.max(0, p.sujo - s.valor)); p.segredos = p.segredos.filter((x) => x.id !== s.id);
        const ate = tm + PRISAO_MS; if (ate > ctx.now) p.presoAte = Math.max(p.presoAte, ate); p.score = clamp(p.score - 150, 0, 1000);
        led.n('vazou', `VAZOU: ${p.name} foi alvo de operação por ${c?.nome.toLowerCase() ?? 'crime'} (R$ ${s.valor.toLocaleString('pt-BR')}).`, 0.5 + Math.min(0.5, s.valor / 2_000_000));
      }
    }
  }
  p.mes = Math.max(p.mes, cur); p.at = ctx.now; if (p.presoAte && p.presoAte <= ctx.now) p.presoAte = 0;
  return { p, entries: led.entries, news: led.news };
}

const BLOQUEADA_PRESO = new Set(['trabalhar', 'operacao', 'crime', 'lavar', 'bemComprar', 'empresaAbrir', 'acaoComprar', 'campPagar', 'emprestimo']);
const fail = (p: P, error: string): Result => ({ p, entries: [], news: [], error });
/** executa UMA ação (o `p` já deve estar liquidado) */
export function act(p0: P, a: Act, ctx: Ctx): Result {
  const p = copy(p0), led = new Led(p, ctx), v = 'valor' in a ? r2(a.valor) : 0;
  if (p.presoAte > ctx.now && BLOQUEADA_PRESO.has(a.t)) return fail(p0, 'Você está preso: só operações bancárias básicas.');
  if ('valor' in a && (!finite(a.valor) || Math.abs(a.valor) > MAX_VALOR_ACAO)) return fail(p0, 'Valor inválido.');
  if ('qtd' in a && (!finite(a.qtd) || a.qtd > MAX_VALOR_ACAO)) return fail(p0, 'Quantidade inválida.');
  if ('valor' in a && !(v > 0) && a.t !== 'admin') return fail(p0, 'Informe um valor maior que zero.');
  const done = (out?: Record<string, unknown>): Result => ({ p, entries: led.entries, news: led.news, ...(out ? { out } : {}) });
  const dia = Math.floor((ctx.now - ctx.cfg.startAt) / (ctx.cfg.monthMs / diasDoMes(ctx.cfg.monthMs)));
  switch (a.t) {
    case 'abrirConta': { if (p.banco) return fail(p0, 'Você já tem conta.'); const b = BANCO[a.banco]; if (!b) return fail(p0, 'Banco inválido.'); if (b.minPat > patrimonio(p, ctx)) return fail(p0, `O ${b.nome} exige patrimônio de R$ ${b.minPat.toLocaleString('pt-BR')}.`); p.banco = b.id; return done(); }
    case 'sacar': { const b = BANCO[p.banco]; if (!b) return fail(p0, 'Abra uma conta primeiro.'); if (p.saque.dia !== dia) p.saque = { dia, total: 0 }; if (p.saque.total + v > SAQUE_DIA) return fail(p0, `Limite de saque do dia: R$ ${SAQUE_DIA.toLocaleString('pt-BR')}.`); const tot = v + b.saque; if (p.conta < tot) return fail(p0, 'Saldo insuficiente.'); p.conta = r2(p.conta - tot); p.esp = r2(p.esp + v); p.saque.total = r2(p.saque.total + v); led.e('saque', -v, 'conta', 'Saque'); if (b.saque) led.e('tarifa', -b.saque, 'conta', 'Tarifa de saque'); return done(); }
    case 'depositar': { if (!p.banco) return fail(p0, 'Abra uma conta primeiro.'); if (p.esp < v) return fail(p0, 'Você não tem tanto dinheiro vivo.'); p.esp = r2(p.esp - v); p.conta = r2(p.conta + v); led.e('deposito', v, 'conta', 'Depósito em espécie'); return done(); }
    case 'pixOut': { if (!p.banco) return fail(p0, 'Abra uma conta para usar o Pix.'); if (p.conta < v) return fail(p0, 'Saldo insuficiente.'); p.conta = r2(p.conta - v); led.e('pix_out', -v, 'conta', a.memo ?? 'Pix enviado'); return done(); }
    case 'pixIn': { if (a.camp) { p.camp = r2(p.camp + v); led.e('doacao', v, 'camp', a.memo); } else led.credit(v, 'pix_in', a.memo); return done(); }
    case 'poupar': { if (p.conta < v) return fail(p0, 'Saldo insuficiente.'); p.conta = r2(p.conta - v); p.poup = r2(p.poup + v); led.e('investimento', -v, 'conta', 'Poupança'); return done(); }
    case 'resgatarPoup': { if (p.poup < v) return fail(p0, 'Você não tem tanto na poupança.'); p.poup = r2(p.poup - v); p.conta = r2(p.conta + v); led.e('resgate', v, 'conta', 'Resgate da poupança'); return done(); }
    case 'cdbAplicar': { if (v < 1000) return fail(p0, 'Aplicação mínima: R$ 1.000.'); if (![3, 6, 12].includes(a.meses)) return fail(p0, 'Prazo inválido.'); if (p.conta < v) return fail(p0, 'Saldo insuficiente.'); p.conta = r2(p.conta - v); p.cdb.push({ id: `c${p.seq}-${p.cdb.length}`, valor: v, mes: ctx.w.month, venc: ctx.w.month + a.meses }); led.e('investimento', -v, 'conta', `CDB ${a.meses} meses`); return done(); }
    case 'cdbResgatar': { const c = p.cdb.find((x) => x.id === a.id); if (!c) return fail(p0, 'Aplicação não encontrada.'); const cedo = ctx.w.month < c.venc, liq = r2(c.valor * (cedo ? 0.99 : 1)); p.cdb = p.cdb.filter((x) => x.id !== a.id); p.conta = r2(p.conta + liq); led.e('resgate', liq, 'conta', cedo ? 'CDB resgatado antes do prazo (−1%)' : 'CDB resgatado'); return done({ cedo }); }
    case 'emprestimo': { if (!p.banco) return fail(p0, 'Abra uma conta primeiro.'); if (![6, 12, 24, 36].includes(a.n)) return fail(p0, 'Prazo inválido.'); const lim = limiteEmprestimo(p, ctx); if (v > lim) return fail(p0, `Seu limite de crédito é R$ ${lim.toLocaleString('pt-BR')}.`); const tx = taxaEmprestimo(p, ctx, 'pessoal'), parc = r2(pmt(v, tx, a.n)); const l: Loan = { id: `l${p.seq}`, tipo: 'pessoal', principal: v, saldo: v, taxa: tx, n: a.n, restantes: a.n, parcela: parc, mes: ctx.w.month }; p.loans.push(l); p.conta = r2(p.conta + v); led.e('emprestimo', v, 'conta', `Empréstimo ${a.n}x de ${parc.toLocaleString('pt-BR')}`); return done({ parcela: parc, taxa: tx }); }
    case 'quitar': { const l = p.loans.find((x) => x.id === a.id); if (!l) return fail(p0, 'Dívida não encontrada.'); if (p.conta < l.saldo) return fail(p0, `Para quitar são necessários R$ ${l.saldo.toLocaleString('pt-BR')} na conta.`); p.conta = r2(p.conta - l.saldo); led.e('parcela', -l.saldo, 'conta', 'Quitação antecipada'); p.loans = p.loans.filter((x) => x.id !== a.id); p.score = clamp(p.score + 10, 0, 1000); return done(); }
    case 'cartaoPedir': { if (!p.banco) return fail(p0, 'Abra uma conta primeiro.'); if (p.cartao) return fail(p0, 'Você já tem cartão.'); if (p.score < 400) return fail(p0, 'Seu score está baixo demais para ter cartão.'); p.cartao = { limite: limiteCartao(p) * (p.banco === 'itau' ? 1.3 : 1), gasto: 0, fatura: 0 }; return done(); }
    case 'pagarFatura': { if (!p.cartao) return fail(p0, 'Você não tem cartão.'); const dev = p.cartao.fatura + p.cartao.gasto, pg = Math.min(v, dev); if (pg <= 0) return fail(p0, 'Não há fatura a pagar.'); if (p.conta < pg) return fail(p0, 'Saldo insuficiente.'); p.conta = r2(p.conta - pg); const f = Math.min(pg, p.cartao.fatura); p.cartao.fatura = r2(p.cartao.fatura - f); p.cartao.gasto = r2(p.cartao.gasto - (pg - f)); led.e('fatura', -pg, 'conta', 'Pagamento da fatura'); if (p.cartao.fatura === 0) p.score = clamp(p.score + 5, 0, 1000); return done(); }
    case 'acaoComprar': { const ac = ACAO[a.ticker]; if (!ac) return fail(p0, 'Papel inválido.'); const q = Math.floor(a.qtd); if (q < 1) return fail(p0, 'Quantidade inválida.'); const px = ctx.w.price(a.ticker), tot = r2(px * q * 1.0005); if (p.conta < tot) return fail(p0, `Faltam R$ ${r2(tot - p.conta).toLocaleString('pt-BR')} na conta.`); p.conta = r2(p.conta - tot); const c = p.acoes[a.ticker] ?? { qtd: 0, pm: 0 }; c.pm = r2((c.pm * c.qtd + px * q) / (c.qtd + q)); c.qtd += q; p.acoes[a.ticker] = c; led.e('bolsa', -tot, 'conta', `Compra de ${q} ${a.ticker} a R$ ${px}`); return done({ preco: px, total: tot }); }
    case 'acaoVender': { const c = p.acoes[a.ticker], q = Math.floor(a.qtd); if (!c || q < 1 || c.qtd < q) return fail(p0, 'Você não tem essa quantidade.'); const px = ctx.w.price(a.ticker), bruto = px * q * 0.9995, ganho = Math.max(0, (px - c.pm) * q), ir = r2(ganho * 0.15), liq = r2(bruto - ir); c.qtd -= q; if (c.qtd === 0) delete p.acoes[a.ticker]; p.conta = r2(p.conta + liq); led.e('bolsa', liq, 'conta', `Venda de ${q} ${a.ticker} a R$ ${px}${ir ? ` (IR ${ir.toLocaleString('pt-BR')})` : ''}`); return done({ preco: px, ganho: r2((px - c.pm) * q), ir }); }
    case 'bemComprar': {
      const m = MODELO[a.cat]; if (!m) return fail(p0, 'Item inválido.'); const cd = a.cidade ? CIDADE[a.cidade] : undefined; if (m.local && !cd) return fail(p0, 'Escolha a cidade.');
      const preco = r2(m.preco * (cd?.mult ?? 1) * (m.tipo === 'casa' ? ctx.w.imob_at(ctx.w.month) : 1)), id = `b${p.seq}-${p.bens.length}`;
      const bem = { id, tipo: m.tipo, cat: m.id, nome: cd ? `${m.nome} em ${cd.nome}` : m.nome, compra: preco, mes: ctx.w.month, ...(cd ? { cidade: cd.nome, uf: cd.uf } : {}) };
      if (a.forma === 'vista') { if (p.conta < preco) return fail(p0, `Faltam R$ ${r2(preco - p.conta).toLocaleString('pt-BR')} na conta.`); p.conta = r2(p.conta - preco); led.e('compra', -preco, 'conta', `Compra: ${bem.nome}`); }
      else if (a.forma === 'cartao') { if (!p.cartao) return fail(p0, 'Você precisa de um cartão.'); if (p.cartao.fatura + p.cartao.gasto + preco > p.cartao.limite) return fail(p0, 'Limite do cartão insuficiente.'); p.cartao.gasto = r2(p.cartao.gasto + preco); led.e('compra', -preco, 'cartao', `Compra no cartão: ${bem.nome}`); }
      else { if (m.tipo === 'luxo') return fail(p0, 'Esse item não tem financiamento.'); const ent = r2(preco * 0.2), fin = r2(preco - ent); if (p.conta < ent) return fail(p0, `A entrada é R$ ${ent.toLocaleString('pt-BR')}.`); const n = m.tipo === 'casa' ? 120 : 48, tx = taxaEmprestimo(p, ctx, 'financiamento'); p.conta = r2(p.conta - ent); p.loans.push({ id: `l${p.seq}`, tipo: 'financiamento', principal: fin, saldo: fin, taxa: tx, n, restantes: n, parcela: r2(pmt(fin, tx, n)), mes: ctx.w.month, bem: id }); led.e('compra', -ent, 'conta', `Entrada: ${bem.nome}`); }
      p.bens.push(bem); led.n('compra', `${p.name} comprou ${bem.nome}.`); return done({ bem, preco });
    }
    case 'bemVender': { const b = p.bens.find((x) => x.id === a.id); if (!b) return fail(p0, 'Bem não encontrado.'); const val = r2(valorBem(b, ctx) * 0.96), l = p.loans.find((x) => x.bem === b.id), liq = r2(val - (l?.saldo ?? 0)); if (liq < 0) return fail(p0, 'O financiamento é maior que o valor de venda.'); p.bens = p.bens.filter((x) => x.id !== a.id); if (l) p.loans = p.loans.filter((x) => x.id !== l.id); if (p.moradia.bem === b.id) p.moradia = { tipo: 'republica' }; p.conta = r2(p.conta + liq); led.e('venda', liq, 'conta', `Venda: ${b.nome}`); return done({ valor: val }); }
    case 'morar': { if (a.tipo === 'propria') { const b = p.bens.find((x) => x.id === a.bem && x.tipo === 'casa'); if (!b) return fail(p0, 'Escolha uma casa sua.'); if (b.alugada) return fail(p0, 'Esse imóvel está alugado.'); p.moradia = { tipo: 'propria', bem: b.id }; } else if (a.tipo === 'aluguel') { const m = MODELO[a.cat ?? 'apartamento_compacto']; if (!m) return fail(p0, 'Imóvel inválido.'); p.moradia = { tipo: 'aluguel', aluguel: r2(m.preco * 0.005 * ctx.w.imob_at(ctx.w.month)) }; } else p.moradia = { tipo: 'republica' }; return done(); }
    case 'alugar': { const b = p.bens.find((x) => x.id === a.id && x.tipo === 'casa'); if (!b) return fail(p0, 'Imóvel não encontrado.'); if (a.sim && p.moradia.bem === b.id) return fail(p0, 'Você mora aqui. Mude de moradia antes.'); b.alugada = a.sim; return done(); }
    case 'empresaAbrir': { const s = SETOR[a.setor]; if (!s) return fail(p0, 'Setor inválido.'); if (p.empresa) return fail(p0, 'Você já tem uma empresa.'); if (!a.nome.trim()) return fail(p0, 'Dê um nome à empresa.'); if (p.conta < s.capital) return fail(p0, `O capital inicial é R$ ${s.capital.toLocaleString('pt-BR')}.`); p.conta = r2(p.conta - s.capital); p.empresa = { setor: s.id, nome: a.nome.trim().slice(0, 40), capital: s.capital, caixa: 0, nivel: 1, mes: ctx.w.month }; led.e('empresa', -s.capital, 'conta', `Capital: ${p.empresa.nome}`); led.n('empresa', `${p.name} abriu ${p.empresa.nome}.`); return done(); }
    case 'empresaAportar': { if (!p.empresa) return fail(p0, 'Você não tem empresa.'); if (p.conta < v) return fail(p0, 'Saldo insuficiente.'); p.conta = r2(p.conta - v); p.empresa.capital = r2(p.empresa.capital + v); p.empresa.nivel = 1 + Math.floor(Math.log2(Math.max(1, p.empresa.capital / SETOR[p.empresa.setor].capital))); led.e('empresa', -v, 'conta', 'Aporte na empresa'); return done(); }
    case 'empresaRetirar': { if (!p.empresa) return fail(p0, 'Você não tem empresa.'); if (p.empresa.caixa < v) return fail(p0, 'O caixa da empresa não tem isso.'); p.empresa.caixa = r2(p.empresa.caixa - v); p.conta = r2(p.conta + v); led.e('empresa', v, 'conta', 'Distribuição de lucros'); return done(); }
    case 'empresaFechar': { if (!p.empresa) return fail(p0, 'Você não tem empresa.'); const liq = r2(Math.max(0, (p.empresa.capital + p.empresa.caixa) * 0.7)); led.credit(liq, 'empresa', `Encerramento de ${p.empresa.nome}`); p.empresa = null; return done({ valor: liq }); }
    case 'operacao': {
      // MESA DE OPERAÇÕES: o motor refaz a pontuação a partir das respostas e da semente (nome + última operação) e cobra/paga o líquido
      if (nivelOf(p.xp) < MESA.nivel) return fail(p0, `A Mesa de Operações exige o nível ${MESA.nivel} (você está no ${nivelOf(p.xp)}).`);
      const last = p.trab.mesa ?? 0; if (ctx.now - last < MESA.cd * 1000) return fail(p0, `A mesa reabre em ${Math.ceil((MESA.cd * 1000 - (ctx.now - last)) / 60000)} min.`);
      const rs = a.resp; if (!rs || !Array.isArray(rs.dd) || !Array.isArray(rs.neg) || !Array.isArray(rs.fech) || rs.dd.length > 9 || rs.neg.length > 5 || rs.fech.length > 5 || ![...rs.dd, ...rs.neg, ...rs.fech, rs.oferta].every((x) => typeof x === 'number' && Number.isFinite(x))) return fail(p0, 'Resposta inválida.');
      if (p.conta < MESA.margem) return fail(p0, `Para operar você precisa de R$ ${MESA.margem.toLocaleString('pt-BR')} de margem na conta.`);
      const av = avaliarOperacao(seedMesa(p.name, last), ctx.w.ind.selic, rs), pr = premio(av.total, ctx.w.ind), liq = r2(pr.liquido);
      p.trab.mesa = ctx.now; p.conta = r2(p.conta + liq); p.xp += liq > 0 ? (pr.faixa === 'perfeito' ? 6 : 3) : 1;
      led.e('operacao', liq, 'conta', `Mesa de Operações: ${pr.rotulo}`);
      if (pr.faixa === 'perfeito' || pr.faixa === 'bom') led.n('empresa', `${p.name} fechou uma aquisição de alto nível na Mesa de Operações (+R$ ${liq.toLocaleString('pt-BR')}).`);
      return done({ ...av, ...pr, liquido: liq });
    }
    case 'trabalhar': { const j = JOB[a.job]; if (!j) return fail(p0, 'Trabalho inválido.'); if (nivelOf(p.xp) < j.nivel) return fail(p0, `Precisa do nível ${j.nivel} (você está no ${nivelOf(p.xp)}).`); const last = p.trab[j.id] ?? 0; if (ctx.now - last < j.cd * 1000) return fail(p0, `Aguarde ${Math.ceil((j.cd * 1000 - (ctx.now - last)) / 1000)} s.`); const s = clamp(a.score, 0, 1), pay = r2(j.base * (0.6 + 0.8 * s) * (1 + (ctx.w.ind.pib - 2) * 0.03)); p.trab[j.id] = ctx.now; p.xp += s > 0.85 ? 2 : 1; led.credit(pay, 'trabalho', `Turno: ${j.nome}`); return done({ pay }); }
    case 'fundo': { if (p.fundo) return fail(p0, 'Você já recebeu o fundo eleitoral.'); p.fundo = true; p.camp = r2(p.camp + v); led.e('fundo', v, 'camp', 'Fundo eleitoral'); led.n('fundo', `${p.name} recebeu o fundo eleitoral.`); return done(); }
    case 'posse': { if (!p.cargo) p.cargo = a.cargo; return done(); }
    case 'campTransf': { if (p.conta < v) return fail(p0, 'Saldo insuficiente.'); p.conta = r2(p.conta - v); p.camp = r2(p.camp + v); led.e('campanha', -v, 'conta', 'Transferência para a conta de campanha'); led.e('campanha', v, 'camp', 'Recebido da conta pessoal'); return done(); }
    case 'campPagar': { if (p.camp < v) return fail(p0, `A conta de campanha tem R$ ${p.camp.toLocaleString('pt-BR')}.`); p.camp = r2(p.camp - v); led.e('campanha', -v, 'camp', a.memo); return done(); }
    case 'campReceber': { p.camp = r2(p.camp + v); led.e('campanha', v, 'camp', a.memo); return done(); }
    case 'crime': {
      const c = CRIME[a.kind]; if (!c) return fail(p0, 'Operação inválida.'); if (c.id === 'desvio' && !p.cargo) return fail(p0, 'Só quem ocupa um cargo consegue desviar verba.');
      const rng = mulberry32(hashSeed(`${ctx.uid}|crime|${p.seq}|${a.kind}`)), ok = rng() < c.chance, valor = Math.round((c.min + rng() * (c.max - c.min)) * (p.cargo ? 1.3 : 1) / 100) * 100;
      if (ok) { p.sujo = r2(p.sujo + valor); p.segredos.push({ id: `s${p.seq}`, kind: c.id, valor, mes: ctx.w.month }); led.e('sujo', valor, 'sujo', `${c.nome}: dinheiro sujo`); return done({ ok: true, valor }); }
      const multa = r2(valor * 0.5); led.charge(multa, 'multa', `Flagrante · ${c.nome}`); p.presoAte = ctx.now + PRISAO_MS; p.score = clamp(p.score - 120, 0, 1000); led.n('preso', `PRESO: ${p.name} foi pego em flagrante (${c.nome.toLowerCase()}).`, 0.7); return done({ ok: false, valor, multa });
    }
    case 'lavar': {
      if (p.sujo < v) return fail(p0, 'Você não tem tanto dinheiro sujo.');
      if (a.via === 'empresa') { if (!p.empresa) return fail(p0, 'Lavar por empresa exige ter uma empresa.'); if (v > p.empresa.capital * 0.5) return fail(p0, `A empresa só absorve até R$ ${r2(p.empresa.capital * 0.5).toLocaleString('pt-BR')} por vez.`); }
      const fee = a.via === 'empresa' ? 0.18 : 0.3, liq = r2(v * (1 - fee)), rng = mulberry32(hashSeed(`${ctx.uid}|lav|${p.seq}`));
      if (a.via === 'laranja' && rng() < 0.08) { const multa = r2(v * 0.6); p.sujo = r2(p.sujo - v); led.charge(multa, 'multa', 'O laranja entregou o esquema'); p.presoAte = ctx.now + PRISAO_MS; led.n('preso', `PRESO: ${p.name} caiu pela delação do laranja.`, 0.8); return done({ ok: false }); }
      p.sujo = r2(p.sujo - v); let rest = v; for (const s of p.segredos) { const t = Math.min(rest, s.valor); s.valor = r2(s.valor - t); rest = r2(rest - t); if (rest <= 0) break; } p.segredos = p.segredos.filter((s) => s.valor > 0);
      led.credit(liq, 'lavagem', `Lavagem via ${a.via === 'empresa' ? 'empresa' : 'laranja'} (taxa ${Math.round(fee * 100)}%)`); led.n('lavagem', `${p.name} movimentou valores “limpos”.`); return done({ ok: true, valor: liq });
    }
    case 'trocarBanco': { // portabilidade da conta: leva o saldo, mas exige o nome limpo e o patrimônio que o novo banco pede
      const b = BANCO[a.banco]; if (!p.banco) return fail(p0, 'Abra uma conta primeiro.'); if (!b) return fail(p0, 'Banco inválido.'); if (b.id === p.banco) return fail(p0, 'Você já é cliente desse banco.');
      if (p.atraso > 0) return fail(p0, 'Com contas em atraso nenhum banco aceita a portabilidade. Renegocie a dívida primeiro.'); if (b.minPat > patrimonio(p, ctx)) return fail(p0, `O ${b.nome} exige patrimônio de R$ ${b.minPat.toLocaleString('pt-BR')}.`);
      if ((p.trocaBancoMes ?? -99) > ctx.w.month - 2) return fail(p0, 'A portabilidade só pode ser feita uma vez a cada 2 meses.');
      p.banco = b.id; p.trocaBancoMes = ctx.w.month; if (p.cartao) p.cartao.limite = r2(p.cartao.limite * 0.8); led.n('divida', `${p.name} mudou a conta para o ${b.nome}.`); return done({ banco: b.id });
    }
    case 'renegociar': { // “feirão” de renegociação: quita contas em atraso com desconto (35% à vista, 20% se parcelado em parte)
      if (p.atraso <= 0) return fail(p0, 'Você não tem contas em atraso.'); const desc = 0.35, devido = r2(p.atraso * (1 - desc)), pg = Math.min(v, devido); if (p.conta < pg) return fail(p0, `Para renegociar é preciso ter R$ ${pg.toLocaleString('pt-BR')} na conta.`);
      p.conta = r2(p.conta - pg); const abate = r2(pg / (1 - desc)); p.atraso = r2(Math.max(0, p.atraso - abate)); if (p.atraso < 1) p.atraso = 0; p.score = clamp(p.score + (p.atraso === 0 ? 40 : 10), 0, 1000);
      led.e('divida', -pg, 'conta', `Renegociação de dívida (desconto de ${Math.round(desc * 100)}%)`); return done({ pago: pg, abatido: abate });
    }
    case 'admin': { if (a.valor >= 0) led.credit(a.valor, 'admin', a.memo); else led.charge(-a.valor, 'admin', a.memo); return done(); }
    case 'soltar': { p.presoAte = 0; return done(); }
  }
}

/** liquida e executa; é isto que a transação do banco roda */
export function run(p: P, a: Act, ctx: Ctx): Result {
  const s = settle(p, ctx), r = act(s.p, a, ctx); if (r.error) return { ...r, p: s.p, entries: s.entries, news: s.news, error: r.error };
  r.p.seq = s.p.seq + 1; return { p: r.p, entries: [...s.entries, ...r.entries], news: [...s.news, ...r.news], out: r.out };
}
