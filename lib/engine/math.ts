export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const norm = (a: number[]) => { const s = sum(a) || 1; return a.map((x) => x / s); };
export const argmax = (a: number[]) => a.reduce((m, x, i) => (x > a[m] ? i : m), 0);
export const rec = (ids: string[], vals: number[]) => Object.fromEntries(ids.map((id, i) => [id, vals[i]])) as Record<string, number>;

/** Método do maior resto: distribui `total` inteiro proporcionalmente, somando EXATAMENTE `total`. */
export function largestRemainder(total: number, weights: number[]): number[] {
  const s = sum(weights) || 1;
  const exact = weights.map((w) => (total * w) / s);
  const base = exact.map(Math.floor);
  const rest = total - sum(base);
  exact.map((e, i) => [e - base[i], i] as const).sort((a, b) => b[0] - a[0]).slice(0, rest).forEach(([, i]) => base[i]++);
  return base;
}
