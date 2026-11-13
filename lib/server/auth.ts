import { firebaseConfig } from '../firebase';

export const DB = firebaseConfig.databaseURL.replace(/\/$/, '');
export const ELECTION = process.env.NEXT_PUBLIC_ELECTION_ID?.trim() || 'eleicao-impressa';
/** valida o token do Firebase e devolve o uid (ou null) */
export async function uidOf(idToken: string): Promise<string | null> {
  const key = firebaseConfig.apiKey; if (!key || !idToken) return null;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }) });
  return r.ok ? ((await r.json()).users?.[0]?.localId as string | undefined) ?? null : null;
}
/** lê o banco COMO o usuário (as regras valem): o servidor não precisa de segredo para saber quem é admin ou governante */
export async function dbGet<T>(path: string, idToken: string): Promise<T | null> {
  const r = await fetch(`${DB}/${path}.json?auth=${encodeURIComponent(idToken)}`, { cache: 'no-store' });
  return r.ok ? ((await r.json()) as T | null) : null;
}
export async function canPublish(idToken: string): Promise<{ uid: string; admin: boolean } | null> {
  const uid = await uidOf(idToken); if (!uid) return null;
  const admin = (await dbGet<boolean>(`admins/${uid}`, idToken)) === true;
  const gov = await dbGet<{ uid?: string }>(`elections/${ELECTION}/governo`, idToken);
  return admin || gov?.uid === uid ? { uid, admin } : null;
}
/** bloqueia endereços internos (SSRF) nos webhooks digitados pelo usuário */
export function safeUrl(u: string): URL | null {
  try { const x = new URL(u); if (x.protocol !== 'https:') return null; const h = x.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(\d+\.){3}\d+$/.test(h) || h.includes(':') || h.startsWith('[')) return null; return x; } catch { return null; }
}
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');
