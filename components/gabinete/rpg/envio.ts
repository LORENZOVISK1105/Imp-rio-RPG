'use client';
import { auth } from '@/lib/firebase';
import type { Ato, Canal } from '@/lib/gabinete';

/** manda UM ato a UM canal pelo servidor do site (que guarda o segredo do webhook). `imagem` = foto do papel assinado (Discord). */
export async function enviarAoCanal(c: Canal, ato: Ato, imagem?: string, teste = false) {
  const token = (await auth.currentUser?.getIdToken()) ?? '';
  const r = await fetch('/api/gabinete/enviar', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ ato, canal: c, teste, ...(imagem && c.kind === 'discord' ? { imagem } : {}) }) });
  const j = (await r.json().catch(() => ({}))) as { error?: string }; if (!r.ok) throw new Error(j.error ?? 'Falha ao enviar.');
}
/** envia a todos os canais escolhidos e devolve as falhas (texto) */
export async function enviarAosCanais(canais: Canal[], ato: Ato, imagem?: string) {
  const falhas: string[] = [];
  for (const c of canais) { try { await enviarAoCanal(c, ato, imagem); } catch (e) { falhas.push(`${c.name}: ${(e as Error).message}`); } }
  return falhas;
}
