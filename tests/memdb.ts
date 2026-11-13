/** um “Firebase” em memória para os testes: árvore de dados, onValue ao vivo, update multi-caminho e runTransaction. */
type Cb = (s: unknown) => void;
const split = (p: string) => p.split('/').filter(Boolean);
export function createMemDb() {
  let root: Record<string, unknown> = {}; const listeners: { path: string; cb: Cb }[] = [];
  const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const get = (path: string): unknown => { let n: unknown = root; for (const k of split(path)) { if (n && typeof n === 'object' && k in (n as object)) n = (n as Record<string, unknown>)[k]; else return null; } return n === undefined ? null : clone(n); };
  const put = (path: string, v: unknown) => { const ks = split(path); if (!ks.length) { root = (v ?? {}) as Record<string, unknown>; return; } let n = root; ks.slice(0, -1).forEach((k) => { if (typeof n[k] !== 'object' || n[k] === null) n[k] = {}; n = n[k] as Record<string, unknown>; }); if (v === null || v === undefined) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = clone(v); };
  const snap = (p: string) => { const v = get(p); return { val: () => v, exists: () => v !== null, forEach: () => undefined }; };
  const emit = (path: string) => listeners.filter((l) => l.path.startsWith(path) || path.startsWith(l.path)).forEach((l) => l.cb(snap(l.path)));
  const join = (r: string, k: string) => `${r}/${k}`.replace(/\/+/g, '/');
  return {
    ref: (_: unknown, p?: string) => p ?? '',
    onValue: (p: string, cb: Cb) => { const l = { path: p, cb }; listeners.push(l); cb(snap(p)); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; },
    get: async (p: string) => snap(p), set: async (p: string, v: unknown) => { put(p, v); emit(p); }, remove: async (p: string) => { put(p, null); emit(p); },
    update: async (r: string, o: Record<string, unknown>) => { Object.entries(o).forEach(([k, v]) => put(join(r, k), v)); Object.keys(o).forEach((k) => emit(join(r, k))); },
    runTransaction: async (p: string, fn: (cur: unknown) => unknown) => { const nv = fn(get(p)); if (nv === undefined) return { committed: false, snapshot: snap(p) }; put(p, nv); emit(p); return { committed: true, snapshot: snap(p) }; },
    query: (p: string) => p, limitToLast: () => undefined, serverTimestamp: () => Date.now(), push: (p: string) => `${p}/${Math.random().toString(36).slice(2, 8)}`,
    peek: get, seed: (p: string, v: unknown) => { put(p, v); emit(p); },
  };
}
