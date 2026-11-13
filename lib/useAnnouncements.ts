'use client';
import { useEffect, useRef } from 'react';
import { UFS } from './states';
import { useApuracao, type Stamp } from './store';

const OFFICE = { presidente: 'PRESIDENTE', governador: 'GOVERNADOR', senador: 'SENADOR' } as const;

/**
 * Compara cada novo lote com o anterior e anuncia SÓ o que acabou de acontecer: presidente eleito / 2º turno definido e governadores e
 * senadores eleitos (ou em 2º turno) estado a estado. A primeira leitura só "memoriza" o que já estava decidido: abrir a tela no meio
 * da apuração (ou depois dela) não repete anúncios antigos.
 */
export function useAnnouncements() {
  const engine = useApuracao((s) => s.engine), snap = useApuracao((s) => s.snap), cmap = useApuracao((s) => s.cmap), seen = useRef<Set<string> | null>(null), lastEngine = useRef(engine);
  useEffect(() => {
    if (lastEngine.current !== engine) { lastEngine.current = engine; seen.current = null; } // outra eleição/teste: recomeça a memória
    if (!snap) return;
    const names = (ids: string[]) => ids.map((i) => cmap[i]?.name ?? '').filter(Boolean).join(' × ');
    const found: { key: string; stamp: Omit<Stamp, 'id' | 'until'> }[] = [];
    if (snap.outcome) found.push({ key: `P|${snap.outcome.kind}|${snap.outcome.ids.join()}`, stamp: { kind: snap.outcome.kind, office: 'presidente', title: snap.outcome.kind === 'elected' ? 'ELEITO(A)' : '2º TURNO', names: names(snap.outcome.ids), ids: snap.outcome.ids, early: snap.outcome.early } });
    for (const uf of UFS) for (const o of ['governador', 'senador'] as const) {
      const r = snap.states[uf].races[o];
      if (r?.decided && r.status !== 'counting') found.push({ key: `${o}|${uf}|${r.status}|${r.winners.join()}`, stamp: { kind: r.status, office: o, uf, title: r.status === 'elected' ? 'ELEITO(A)' : '2º TURNO', names: names(r.winners), ids: r.winners, early: r.early } });
    }
    if (!seen.current) { seen.current = new Set(found.map((f) => f.key)); return; }
    const fresh = found.filter((f) => !seen.current!.has(f.key)); fresh.forEach((f) => seen.current!.add(f.key));
    if (!fresh.length) return;
    const t = Date.now(), live = useApuracao.getState();
    live.pushStamps(fresh.slice(0, 6).map((f, i) => ({ ...f.stamp, id: `${f.key}|${t}`, until: (live.now || t) + (f.stamp.uf ? 8_000 : 14_000) + i * 400 })));
  }, [snap, engine, cmap]);
}
export const OFFICE_LABEL = OFFICE;
