'use client';
import { onValue, ref } from 'firebase/database';
import { useEffect, useState } from 'react';
import type { Candidacy } from './candidacy';
import { db } from './firebase';
import { parseCanais, type Ato, type Canal } from './gabinete';

export interface Governo { uid: string; name: string; office: string; candidateId: string; since: number }
const parse = <T,>(v: { json?: string } | null | undefined): T | null => { try { return v?.json ? (JSON.parse(v.json) as T) : null; } catch { return null; } };

/** quem governa (gravado pelo motor quando a contagem termina e o presidente está eleito) */
export function useGoverno(eid: string) {
  const [g, setG] = useState<Governo | null | undefined>(undefined);
  useEffect(() => onValue(ref(db, `elections/${eid}/governo`), (s) => setG((s.val() as Governo | null) ?? null), () => setG(null)), [eid]);
  return g;
}
/** candidaturas: o admin vê todas; cada jogador lê a própria */
export function useCandidacies(eid: string, uid: string | undefined, all: boolean) {
  const [list, setList] = useState<Candidacy[]>([]);
  useEffect(() => {
    if (!uid) return;
    return onValue(ref(db, all ? `elections/${eid}/candidacies` : `elections/${eid}/candidacies/${uid}`), (s) => {
      const v = s.val(); setList(all ? (Object.values(v ?? {}) as Candidacy[]) : v ? [v as Candidacy] : []);
    }, () => undefined);
  }, [eid, uid, all]);
  return list;
}
export function useAtos(eid: string) {
  const [a, setA] = useState<Ato[] | null>(null);
  useEffect(() => onValue(ref(db, `elections/${eid}/gabinete/atos`), (s) => setA(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => parse<Ato>(v)).filter(Boolean).sort((x, y) => y!.at - x!.at) as Ato[]), () => setA([])), [eid]);
  return a;
}
export function useCanais(eid: string, enabled: boolean) {
  const [c, setC] = useState<Canal[]>([]);
  useEffect(() => { if (!enabled) return; return onValue(ref(db, `elections/${eid}/gabinete/canais/json`), (s) => setC(parseCanais(s.val() as string | undefined)), () => undefined); }, [eid, enabled]);
  return c;
}
export type ConsultaVotos = Record<string, Record<string, 'sim' | 'nao' | 'abs'>>;
export function useConsultas(eid: string) {
  const [c, setC] = useState<ConsultaVotos>({});
  useEffect(() => onValue(ref(db, `elections/${eid}/gabinete/consultas`), (s) => setC((s.val() ?? {}) as ConsultaVotos), () => undefined), [eid]);
  return c;
}
/** o eleitor já depositou a cédula? (só o próprio comparecimento) */
export function useVoted(eid: string, uid: string | undefined) {
  const [v, setV] = useState<boolean | undefined>(undefined);
  useEffect(() => { if (!uid) return; return onValue(ref(db, `elections/${eid}/turnout/${uid}`), (s) => setV(s.exists()), () => setV(undefined)); }, [eid, uid]);
  return v;
}
/** O domicílio eleitoral é SEMPRE o estado do perfil (uma fonte só): o que você escolheu no perfil é onde você vota. */
export function useUserState(uid: string | undefined) {
  const [u, setU] = useState<string | null | undefined>(undefined);
  useEffect(() => { if (!uid) return; return onValue(ref(db, `profiles/${uid}/uf`), (s) => setU((s.val() as string | null) || null), () => setU(null)); }, [uid]);
  return u;
}
export function useTurnoutList(eid: string, enabled: boolean) {
  const [t, setT] = useState<string[]>([]);
  useEffect(() => { if (!enabled) return; return onValue(ref(db, `elections/${eid}/turnout`), (s) => setT(Object.keys(s.val() ?? {})), () => undefined); }, [eid, enabled]);
  return t;
}
export function useUsers(enabled: boolean) {
  const [u, setU] = useState<Record<string, { name: string; email: string; photo?: string }>>({});
  useEffect(() => { if (!enabled) return; return onValue(ref(db, 'users'), (s) => setU((s.val() ?? {}) as typeof u), () => undefined); }, [enabled]);
  return u;
}

export type DirEntry = { uid: string; name: string; handle: string; uf: string };
export function useDirectory(enabled = true) {
  const [d, setD] = useState<DirEntry[]>([]);
  useEffect(() => { if (!enabled) return; return onValue(ref(db, 'directory'), (s) => setD(Object.entries((s.val() ?? {}) as Record<string, Omit<DirEntry, 'uid'>>).map(([uid, v]) => ({ uid, ...v })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))), () => undefined); }, [enabled]);
  return d;
}

export function useAnuncios(eid: string, enabled: boolean) {
  const [a, setA] = useState<import('./anuncio').Anuncio[]>([]);
  useEffect(() => { if (!enabled) return; return onValue(ref(db, `elections/${eid}/anuncios`), (s) => setA(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => parse<import('./anuncio').Anuncio>(v)).filter(Boolean).sort((x, y) => y!.at - x!.at) as import('./anuncio').Anuncio[]), () => undefined); }, [eid, enabled]);
  return a;
}

/** todas as ações de campanha (públicas: viram o diário da campanha e alimentam o motor) */
export function useCampanha(eid: string) {
  const [l, setL] = useState<import('./campaign').LogEntry[]>([]);
  useEffect(() => onValue(ref(db, `elections/${eid}/campanha`), (s) => setL(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => parse<import('./campaign').LogEntry>(v)).filter(Boolean).sort((a, b) => a!.at - b!.at) as import('./campaign').LogEntry[]), () => undefined), [eid]);
  return l;
}

/** Pesquisas PUBLICADAS (todos veem), da mais nova para a mais antiga. */
export function usePolls(eid: string) {
  const [polls, setPolls] = useState<import('./polls').Poll[]>([]);
  useEffect(() => onValue(ref(db, `elections/${eid}/polls`), (s) => setPolls(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => parse<import('./polls').Poll>(v)).filter(Boolean).sort((a, b) => b!.createdAt - a!.createdAt) as import('./polls').Poll[]), () => undefined), [eid]);
  return polls;
}

/** Só as pesquisas do turno em andamento: no 2º turno ninguém quer ver a pesquisa do 1º (o admin apaga/gerencia tudo no painel). Sem evento iniciado, mostra todas. */
export const pollsDoTurno = <T extends { round: 1 | 2 }>(list: T[], round: 1 | 2 | undefined): T[] => (round ? list.filter((p) => p.round === round) : list);

export function useSurveys(eid: string) {
  const [l, setL] = useState<import('./survey').Survey[]>([]);
  useEffect(() => onValue(ref(db, `elections/${eid}/pesquisas/lista`), (s) => setL(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => parse<import('./survey').Survey>(v)).filter(Boolean).sort((a, b) => b!.createdAt - a!.createdAt) as import('./survey').Survey[]), () => undefined), [eid]);
  return l;
}
/** quantos já responderam cada pesquisa (só a contagem: as respostas são sigilosas) e se EU já respondi */
export function useParticipacao(eid: string, uid: string | undefined) {
  const [p, setP] = useState<Record<string, Record<string, true>>>({});
  useEffect(() => { if (!uid) return; return onValue(ref(db, `elections/${eid}/pesquisas/participantes`), (s) => setP((s.val() ?? {}) as Record<string, Record<string, true>>), () => undefined); }, [eid, uid]);
  return p;
}
export function useAnswers(eid: string, sid: string | null) {
  const [a, setA] = useState<import('./survey').Answer[]>([]);
  useEffect(() => { if (!sid) { setA([]); return; } return onValue(ref(db, `elections/${eid}/pesquisas/respostas/${sid}`), (s) => setA(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => parse<import('./survey').Answer>(v)).filter(Boolean) as import('./survey').Answer[]), () => undefined); }, [eid, sid]);
  return a;
}
export function useApprovals(eid: string) {
  const [l, setL] = useState<import('./survey').Approval[]>([]);
  useEffect(() => onValue(ref(db, `elections/${eid}/approvals`), (s) => setL(Object.values((s.val() ?? {}) as Record<string, { json: string }>).map((v) => parse<import('./survey').Approval>(v)).filter(Boolean).sort((a, b) => b!.createdAt - a!.createdAt) as import('./survey').Approval[]), () => undefined), [eid]);
  return l;
}
