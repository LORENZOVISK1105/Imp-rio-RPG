'use client';
import { useEffect, useRef } from 'react';
import { claim, empossarMandato, judgeNow } from './actions';
import { useGovStore } from './govData';
import { useApuracao } from './store';
import { UFS, type UF } from './states';

/**
 * O MOTOR (roda no navegador do admin com o site aberto): ao fim do registro, julga as candidaturas e monta as listas; ao fim da contagem com um
 * presidente eleito, dá posse (libera o Gabinete). Cada tarefa é reivindicada UMA vez (motor/{chave}), então dois admins abertos não duplicam.
 */
export function useAutoMotor(eid: string, isAdmin: boolean) {
  const { meta, snap, phase, races, cmap, now, testing } = useApuracao(), busy = useRef('');
  useEffect(() => {
    if (!isAdmin || !meta || testing || !now) return;
    const key = `judge-${meta.round}-${meta.regEnd ?? 0}`;
    if (meta.round === 1 && meta.regEnd && now >= meta.regEnd && now < meta.voteStart && !meta.judgedAt && busy.current !== key) {
      busy.current = key;
      void claim(eid, key).then((mine) => (mine ? judgeNow(eid) : undefined)).catch(() => { busy.current = ''; });
    }
  }, [isAdmin, meta, now, eid, testing]);
  const mandatos = useGovStore((g) => g.parsed.mandatos), govLoaded = useGovStore((g) => g.loaded);
  useEffect(() => { // posse automática de TODOS os eleitos (presidente, governadores, senadores) que são jogadores
    if (!isAdmin || !meta || testing || phase !== 'finished' || !snap?.finished || !govLoaded) return;
    const has = new Set(mandatos.map((m) => m.uid)), todo: { id: string; cargo: 'presidente' | 'governador' | 'senador'; uf?: UF }[] = [];
    if (snap.outcome?.kind === 'elected' && races.presidente.length) todo.push({ id: snap.outcome.ids[0], cargo: 'presidente' });
    for (const uf of UFS) { const st = snap.states[uf]; const g = st?.races.governador, s = st?.races.senador; if (g?.decided && g.status === 'elected') todo.push({ id: g.winners[0], cargo: 'governador', uf }); if (s?.decided) s.winners.forEach((id) => todo.push({ id, cargo: 'senador', uf })); }
    for (const t of todo) {
      const c = cmap[t.id], key = `posse-${meta.round}-${meta.voteStart}-${t.cargo}-${t.uf ?? 'BR'}-${t.id}`;
      if (!c?.uid || has.has(c.uid) || busy.current.includes(key)) continue; busy.current += `|${key}`;
      void claim(eid, key).then((mine) => (mine ? empossarMandato(eid, { uid: c.uid!, name: c.name, cargo: t.cargo, ...(t.uf ? { uf: t.uf } : {}), candidateId: c.id }) : undefined)).catch(() => { busy.current = busy.current.replace(`|${key}`, ''); });
    }
  }, [isAdmin, meta, phase, snap, races, cmap, eid, testing, mandatos, govLoaded]);
}
