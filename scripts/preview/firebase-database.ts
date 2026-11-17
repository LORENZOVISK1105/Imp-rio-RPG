
/** Banco em memória com a mesma API do Firebase RTDB (só o que o app usa) + dados de exemplo gerados pelas funções REAIS do projeto. */
type Json = unknown; const root: Record<string, Json> = {}; const subs = new Set<{ path: string; cb: (s: unknown) => void }>();
const parts = (p: string) => p.split('/').filter(Boolean);
const getAt = (p: string): unknown => parts(p).reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), root);
const setAt = (p: string, v: unknown) => { const ks = parts(p); if (!ks.length) return; let o = root as Record<string, unknown>; ks.slice(0, -1).forEach((k) => { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k] as Record<string, unknown>; }); if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v)); };
const snap = (path: string) => { const v = getAt(path); return { val: () => (v === undefined ? null : JSON.parse(JSON.stringify(v))), exists: () => v !== undefined && v !== null, key: parts(path).pop() ?? null }; };
const notify = (path: string) => subs.forEach((s) => { if (s.path.startsWith(path) || path.startsWith(s.path)) s.cb(snap(s.path)); });
export const getDatabase = () => ({}); export const ref = (_db: unknown, path = '') => ({ path });
export const onValue = (r: { path: string }, cb: (s: unknown) => void) => { const e = { path: r.path, cb }; subs.add(e); setTimeout(() => cb(snap(r.path)), 0); return () => subs.delete(e); };
export const get = async (r: { path: string }) => snap(r.path);
export const set = async (r: { path: string }, v: unknown) => { setAt(r.path, v); notify(r.path); };
export const update = async (r: { path: string }, v: Record<string, unknown>) => { Object.entries(v).forEach(([k, x]) => setAt(`${r.path}/${k}`, x)); notify(r.path); };
export const remove = async (r: { path: string }) => { setAt(r.path, null); notify(r.path); };
export const runTransaction = async (r: { path: string }, fn: (c: unknown) => unknown) => { const nv = fn(getAt(r.path)); if (nv !== undefined) { setAt(r.path, nv); notify(r.path); } return { committed: nv !== undefined }; };
export const serverTimestamp = () => Date.now();


export const __setAt = setAt; export const __notify = notify; export const __getAt = getAt;
export const query = (r: { path: string }) => r; export const limitToLast = () => undefined; export const orderByChild = () => undefined; export const equalTo = () => undefined;
export const push = (r: { path: string }) => { const key = Math.random().toString(36).slice(2, 10); return { path: `${r.path}/${key}`, key }; };
export const onChildAdded = () => () => undefined; export const increment = (n: number) => n;
