/**
 * SIMULADOR DAS REGRAS DO REALTIME DATABASE (subconjunto usado por este projeto). Avalia as MESMAS expressões do database.rules.json para dizer se uma leitura/escrita
 * seria aceita, sem emulador e sem internet. Serve para provar, nos testes, que a apuração consegue começar (e que ninguém consegue fraudar) — o tipo de falha
 * que deixou a apuração em 0% por falta de permissão. Semântica: o primeiro .read/.write verdadeiro no caminho libera; todos os .validate no caminho precisam passar.
 */
type J = unknown;
const get = (t: J, path: string[]): J => { let c = t as Record<string, J> | undefined; for (const k of path) { if (c === undefined || c === null || typeof c !== 'object') return undefined; c = (c as Record<string, J>)[k] as never; } return c === null ? undefined : (c as J); };
const setIn = (t: J, path: string[], v: J): J => { const root = JSON.parse(JSON.stringify(t ?? {})); if (!path.length) return v; let c = root; for (let i = 0; i < path.length - 1; i++) { if (typeof c[path[i]] !== 'object' || c[path[i]] === null) c[path[i]] = {}; c = c[path[i]]; } if (v === undefined) delete c[path[path.length - 1]]; else c[path[path.length - 1]] = v; return root; };
class Snap {
  constructor(private tree: J, private path: string[]) {}
  child(p: string) { return new Snap(this.tree, [...this.path, ...p.split('/').filter(Boolean)]); }
  parent() { return new Snap(this.tree, this.path.slice(0, -1)); }
  val() { const v = get(this.tree, this.path); return v === undefined ? undefined : v; }
  exists() { return this.val() !== undefined; }
  hasChild(k: string) { return this.child(k).exists(); }
  hasChildren(ks?: string[]) { const v = this.val(); if (!v || typeof v !== 'object') return false; return ks ? ks.every((k) => (v as Record<string, J>)[k] !== undefined) : Object.keys(v).length > 0; }
  isString() { return typeof this.val() === 'string'; } isNumber() { return typeof this.val() === 'number'; } isBoolean() { return typeof this.val() === 'boolean'; }
  numChildren() { const v = this.val(); return v && typeof v === 'object' ? Object.keys(v).length : 0; }
}
const S = String.prototype as unknown as Record<string, unknown>;
S.matches ??= function (this: string, re: RegExp) { return re.test(this); }; S.beginsWith ??= function (this: string, x: string) { return this.startsWith(x); }; S.contains ??= function (this: string, x: string) { return this.includes(x); };
export interface Req { auth?: { uid: string } | null; now: number; db: J; path: string; value?: J }
type Rules = Record<string, unknown>;
const ev = (expr: string, vars: Record<string, J>): boolean => { try { return !!new Function(...Object.keys(vars), `return (${expr});`)(...Object.values(vars)); } catch { return false; } };
function walk(rules: Rules, segs: string[], fn: (node: Rules, binds: Record<string, string>, depth: number) => void, binds: Record<string, string> = {}, depth = 0) {
  fn(rules, binds, depth); if (depth >= segs.length) return;
  const seg = segs[depth], next = (rules[seg] as Rules | undefined) ?? (() => { const w = Object.keys(rules).find((k) => k.startsWith('$')); return w ? ((binds = { ...binds, [w]: seg }), rules[w] as Rules) : undefined; })();
  if (next && typeof next === 'object') walk(next, segs, fn, binds, depth + 1);
}
const ctx = (r: Req, binds: Record<string, string>, after: J) => ({ auth: r.auth ?? null, now: r.now, root: new Snap(r.db, []), data: null as unknown, newData: null as unknown, ...binds, __after: after });
/** a LEITURA em `path` é aceita? */
export function canRead(rules: Rules, r: Req): boolean {
  const segs = r.path.split('/').filter(Boolean); let ok = false;
  walk((rules as { rules: Rules }).rules, segs, (node, binds, depth) => { const e = node['.read'] as string | boolean | undefined; if (e === undefined || ok || depth > segs.length) return; const v = { ...ctx(r, binds, r.db), data: new Snap(r.db, segs.slice(0, depth)), newData: new Snap(r.db, segs.slice(0, depth)) }; ok = e === true || (typeof e === 'string' && ev(e, v)); });
  return ok;
}
/** a ESCRITA (set) de `value` em `path` é aceita? (`value: undefined` = apagar) */
export function canWrite(rules: Rules, r: Req): boolean {
  const segs = r.path.split('/').filter(Boolean), after = setIn(r.db, segs, r.value); let allowed = false, valid = true;
  walk((rules as { rules: Rules }).rules, segs, (node, binds, depth) => {
    const v = { ...ctx(r, binds, after), data: new Snap(r.db, segs.slice(0, depth)), newData: new Snap(after, segs.slice(0, depth)) }, w = node['.write'] as string | boolean | undefined, va = node['.validate'] as string | undefined;
    if (!allowed && w !== undefined) allowed = w === true || (typeof w === 'string' && ev(w, v));
    if (va !== undefined && v.newData.exists()) valid = valid && ev(va, v);
  });
  // .validate dos filhos definidos nas regras do alvo (ex.: plan/salt, config/startCash)
  const node = (() => { let n: Rules | undefined = (rules as { rules: Rules }).rules; const b: Record<string, string> = {}; for (const s of segs) { const nx: Rules | undefined = (n?.[s] as Rules | undefined) ?? ((): Rules | undefined => { const k = Object.keys(n ?? {}).find((x) => x.startsWith('$')); if (k) b[k] = s; return k ? (n![k] as Rules) : undefined; })(); n = nx; if (!n) return { n: undefined, b }; } return { n, b }; })();
  const kids = (n: Rules | undefined, path: string[], b: Record<string, string>) => { if (!n || typeof n !== 'object') return; for (const [k, sub] of Object.entries(n)) { if (k.startsWith('.') || k.startsWith('$') || typeof sub !== 'object') continue; const cp = [...path, k], va = (sub as Rules)['.validate'] as string | undefined, v = { ...ctx(r, b, after), data: new Snap(r.db, cp), newData: new Snap(after, cp) }; if (va !== undefined && v.newData.exists()) valid = valid && ev(va, v); kids(sub as Rules, cp, b); } };
  kids(node.n, segs, node.b);
  return allowed && valid;
}
