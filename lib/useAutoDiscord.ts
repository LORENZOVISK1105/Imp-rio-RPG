'use client';
import { useEffect, useRef } from 'react';
import { claim } from './actions';
import { auth } from './firebase';
import { useGovStore } from './govData';
import { eventosDoGoverno, type Evento } from './jogo/eventos';
import { governosEm } from './jogo/motor';
import { useApuracao } from './store';
import { useAuth } from './auth';

/** O admin (com a página aberta) faz o motor ANUNCIAR no Discord o que aconteceu no jogo. Cada evento sai uma vez só (claim por chave). Não bloqueia nada se falhar. */
export async function anunciar(e: Evento) { const tok = await auth.currentUser?.getIdToken(); if (!tok) return false; const r = await fetch('/api/motor/anunciar', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` }, body: JSON.stringify({ evento: e }) }).catch(() => null); return !!r?.ok; }
export function useAutoDiscord(eid: string) {
  const { role } = useAuth(), { now, testing } = useApuracao(), parsed = useGovStore((g) => g.parsed), loaded = useGovStore((g) => g.loaded), feitos = useRef(new Set<string>()), bucket = Math.floor((now || 0) / 30_000);
  useEffect(() => {
    if (role !== 'admin' || testing || !loaded || !parsed.cfg.ativo || !parsed.mandatos.length) return;
    const t = now || Date.now(), vivos = governosEm(parsed, t), resp: Record<string, Set<string>> = {}; for (const [uid, rs] of Object.entries(parsed.respostas)) resp[uid] = new Set(rs.map((r) => r.sid));
    for (const ev of eventosDoGoverno(vivos, parsed.movs, resp, t, parsed.cfg)) { if (feitos.current.has(ev.key)) continue; feitos.current.add(ev.key); void claim(eid, `disc-${ev.key}`).then((mine) => (mine ? anunciar(ev) : undefined)).catch(() => undefined); }
  }, [role, testing, loaded, parsed, bucket, eid]); // eslint-disable-line react-hooks/exhaustive-deps
}
