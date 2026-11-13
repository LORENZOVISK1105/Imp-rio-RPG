'use client';
import { useEffect, useRef } from 'react';
import { claim, empossar, empossarTodos, judgeNow } from './actions';
import { cargosFrom } from './eco/cargos';
import { useApuracao } from './store';

/**
 * O MOTOR (roda no navegador do admin com o site aberto): ao fim do registro, julga as candidaturas e monta as listas; ao fim da contagem com um
 * presidente eleito, dá posse (libera o Gabinete). Cada tarefa é reivindicada UMA vez (motor/{chave}), então dois admins abertos não duplicam.
 */
export function useAutoMotor(eid: string, isAdmin: boolean) {
  const { meta, snap, phase, races, cmap, now, testing, engine, planData } = useApuracao(), busy = useRef('');
  useEffect(() => {
    if (!isAdmin || !meta || testing || !now) return;
    const key = `judge-${meta.round}-${meta.regEnd ?? 0}`;
    if (meta.round === 1 && meta.regEnd && now >= meta.regEnd && now < meta.voteStart && !meta.judgedAt && busy.current !== key) {
      busy.current = key;
      void claim(eid, key).then((mine) => (mine ? judgeNow(eid) : undefined)).catch(() => { busy.current = ''; });
    }
  }, [isAdmin, meta, now, eid, testing]);
  useEffect(() => {
    if (!isAdmin || !meta || testing || phase !== 'finished' || !snap?.finished || snap.outcome?.kind !== 'elected' || !races.presidente.length) return;
    const c = cmap[snap.outcome.ids[0]], key = `posse-${meta.round}-${meta.voteStart}`;
    if (!c?.uid || busy.current === key) return;
    busy.current = key;
    void claim(eid, key).then((mine) => (mine ? empossar(eid, { uid: c.uid!, name: c.name, office: 'Presidente', candidateId: c.id }) : undefined)).catch(() => { busy.current = ''; });
  }, [isAdmin, meta, phase, snap, races, cmap, eid, testing]);
  // posse de TODOS os eleitos (governadores, senadores, deputados): é o que libera o gabinete de cada um e a permissão de propor leis
  useEffect(() => {
    if (!isAdmin || !meta || testing || phase !== 'finished' || !snap?.finished || !engine) return;
    const key = `mandatos-${meta.round}-${meta.voteStart}`; if (busy.current === key) return;
    const lista = cargosFrom({ engine, races, cmap, real: planData?.realVotes, wPlayers: planData?.weights?.players, opinion: planData?.opinion });
    if (!lista.length) return; busy.current = key;
    const ms = lista.map((x) => { const c = Object.values(cmap).find((k) => k.uid === x.uid); return { uid: x.uid, name: c?.name ?? 'Eleito', office: x.cargo.kind, ...(x.cargo.uf ? { uf: x.cargo.uf } : {}), ...(c?.id ? { candidateId: c.id } : {}), ...(c?.party ? { party: c.party } : {}) }; });
    void claim(eid, key).then((mine) => (mine ? empossarTodos(eid, ms) : undefined)).catch(() => { busy.current = ''; });
  }, [isAdmin, meta, phase, snap, races, cmap, engine, planData, eid, testing]);
}
