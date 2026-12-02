import { clampStartCash, finite } from './catalog';
import { gaussian, hashSeed, mulberry32 } from '../engine/prng';
import { ACOES } from './catalog';
import type { EcoCfg, Ind, Shock, WorldView } from './types';

/**
 * O MUNDO ECONÔMICO é DETERMINÍSTICO: a semente, as datas e os choques do admin bastam para todo navegador chegar aos MESMOS números (PIB, Selic, inflação,
 * desemprego, câmbio, salário mínimo, Ibovespa e o preço de cada ação a cada tick). Nada precisa de servidor: o motor “roda” em cada tela.
 * Mês a mês: a Selic reage à inflação, o PIB reage à Selic, o desemprego reage ao PIB. Os choques do admin entram aditivos no mês marcado.
 */
export const BASE: Ind = { selic: 10.5, inflacao: 4.5, pib: 2.0, desemprego: 8.0, cambio: 5.4, minimo: 1518, ibov: 100_000 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r2 = (n: number) => Math.round(n * 100) / 100;

class Gen {
  inds: Ind[] = [{ ...BASE }]; imob: number[] = [1]; prices = new Map<string, number[]>();
  constructor(readonly cfg: EcoCfg, readonly shocks: Shock[]) { ACOES.forEach((a) => this.prices.set(a.id, [a.preco0])); }
  ind(m: number): Ind { while (this.inds.length <= m) this.step(); return this.inds[Math.max(0, m)]; }
  imobAt(m: number) { this.ind(m); return this.imob[Math.max(0, m)]; }
  private step() {
    const m = this.inds.length, p = this.inds[m - 1], rng = mulberry32(hashSeed(`${this.cfg.seed}|ind|${m}`)), z = [0, 0, 0, 0, 0].map(() => gaussian(rng));
    const sh = (k: Shock['key']) => this.shocks.filter((s) => s.month === m && s.key === k).reduce((a, s) => a + s.delta, 0);
    const selic = clamp(Math.round((p.selic + clamp(0.35 * (p.inflacao - 4.5) * 0.3 + 0.3 * z[0], -0.75, 0.75)) * 4) / 4 + sh('selic'), 2, 22);
    const inflacao = clamp(0.85 * p.inflacao + 0.15 * 4.5 + 0.35 * z[1] - 0.03 * (selic - 10.5) + sh('inflacao'), 0.5, 18);
    const pib = clamp(0.8 * p.pib + 0.2 * 2 + 0.45 * z[2] - 0.08 * (selic - 10.5) + sh('pib'), -5, 7);
    const desemprego = clamp(p.desemprego - 0.12 * (pib - 2) + 0.1 * z[3] + sh('desemprego'), 2.5, 20);
    const cambio = clamp(p.cambio * Math.exp(0.012 * z[4] + 0.002 * (inflacao - 4.5)) + sh('cambio'), 3, 14);
    const minimo = Math.round(p.minimo * (1 + Math.max(0, inflacao) / 1200 * 0.5));
    const ibov = p.ibov * Math.exp(0.006 + 0.004 * (pib - 2) - 0.002 * (selic - 10.5) + 0.04 * z[0] * 0.5);
    this.inds.push({ selic: r2(selic), inflacao: r2(inflacao), pib: r2(pib), desemprego: r2(desemprego), cambio: r2(cambio), minimo, ibov: Math.round(ibov) });
    this.imob.push(this.imob[m - 1] * (1 + (inflacao / 12 + 0.1 * pib / 12) / 100 + 0.0015 * z[3]));
  }
  tpm() { return this.cfg.monthMs / this.cfg.tickMs; }
  priceAt(id: string, tick: number): number {
    const a = ACOES.find((x) => x.id === id); if (!a) return 0; const arr = this.prices.get(id)!, tpm = this.tpm();
    for (let k = arr.length; k <= tick; k++) {
      const m = Math.floor(k / tpm), i = this.ind(m), rng = mulberry32(hashSeed(`${this.cfg.seed}|${id}|${k}`));
      const mu = 0.006 + a.beta * 0.0025 * (i.pib - 2) - 0.0016 * (i.selic - 10.5) * (a.beta > 1 ? 1.2 : 0.8), sg = a.sigma / Math.sqrt(tpm);
      arr.push(Math.max(0.5, arr[k - 1] * Math.exp((mu - 0.5 * a.sigma * a.sigma) / tpm + sg * gaussian(rng))));
    }
    return arr[Math.max(0, tick)];
  }
}
const cache = new Map<string, Gen>();
const gen = (cfg: EcoCfg, shocks: Shock[]) => { const k = `${cfg.seed}|${cfg.monthMs}|${cfg.tickMs}|${shocks.map((s) => `${s.id}:${s.month}:${s.key}:${s.delta}`).join(',')}`; let g = cache.get(k); if (!g) { if (cache.size > 6) cache.clear(); g = new Gen(cfg, shocks); cache.set(k, g); } return g; };

/** a “fotografia” do mundo no instante `now` */
export function worldAt(cfg: EcoCfg, shocks: Shock[], now: number): WorldView {
  const g = gen(cfg, shocks), el = Math.max(0, now - cfg.startAt), month = Math.floor(el / cfg.monthMs), tick = Math.floor(el / cfg.tickMs);
  return {
    month, tick, ind: g.ind(month), ind_at: (m) => g.ind(m), imob_at: (m) => g.imobAt(m), price: (id, t = tick) => Math.round(g.priceAt(id, t) * 100) / 100,
    history: (id, n, step = 1) => { const out: number[] = []; for (let i = n - 1; i >= 0; i--) out.push(Math.round(g.priceAt(id, Math.max(0, tick - i * step)) * 100) / 100); return out; },
  };
}
export const indSeries = (cfg: EcoCfg, shocks: Shock[], months: number): Ind[] => { const g = gen(cfg, shocks); return Array.from({ length: months + 1 }, (_, m) => g.ind(m)); };
export const defaultCfg = (now: number, o: Partial<EcoCfg> = {}): EcoCfg => {
  const mk = (v: unknown, d: number, lo: number, hi: number) => (finite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  return { enabled: true, startAt: now, seed: `eco-${now.toString(36)}`, createdAt: now, ...o, monthMs: mk(o.monthMs, 24 * 3_600_000, 3_600_000, 30 * 24 * 3_600_000), tickMs: mk(o.tickMs, 30_000, 5_000, 3_600_000), startCash: clampStartCash(o.startCash) };
};
