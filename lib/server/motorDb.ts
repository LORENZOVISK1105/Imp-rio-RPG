import type { Db } from '../motor';
import { DB } from './auth';

/** o banco pelo REST com o SEGREDO do Firebase (só no servidor; ignora as regras). Usa ETag para gravações condicionais. */
export function restDb(secret: string): Db {
  const q = `auth=${encodeURIComponent(secret)}`;
  return {
    async get(path) {
      const r = await fetch(`${DB}/${path}.json?${q}`, { cache: 'no-store', headers: { 'X-Firebase-ETag': 'true' } });
      if (!r.ok) throw new Error(`Banco recusou a leitura de ${path.split('/').slice(-2).join('/')} (${r.status})`);
      return { v: await r.json(), etag: r.headers.get('etag') ?? 'null_etag' };
    },
    async put(path, v, ifMatch) {
      const r = await fetch(`${DB}/${path}.json?${q}`, { method: 'PUT', cache: 'no-store', headers: { 'content-type': 'application/json', ...(ifMatch ? { 'if-match': ifMatch } : {}) }, body: JSON.stringify(v) });
      if (r.status === 412) return false;
      if (!r.ok) throw new Error(`Banco recusou a gravação (${r.status})`);
      return true;
    },
    async patch(up) {
      const r = await fetch(`${DB}/.json?${q}`, { method: 'PATCH', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify(up) });
      if (!r.ok) throw new Error(`Banco recusou a atualização (${r.status})`);
    },
  };
}
