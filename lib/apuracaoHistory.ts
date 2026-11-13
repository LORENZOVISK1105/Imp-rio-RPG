'use client';
import { create } from 'zustand';
import type { ApurationEngine } from './engine/ApurationEngine';
import type { UF } from './states';
import type { Candidate, Office, Snapshot } from './types';

/**
 * Histórico da apuração (o gráfico "Ao longo da apuração") e a TRAVA do desfecho. Mesma lógica do site original, sem o mapa de municípios:
 * uma fotografia da corrida a cada 1% de apuração; ao entrar no meio da contagem o passado é reconstruído (o motor é determinístico).
 */
export const HISTORY_STEP = 1;
/** De qual disputa é o histórico/gráfico: o Brasil (presidente) ou um estado (presidente, governador ou senador naquele estado). */
export interface HistScope { office: Office; uf: UF | null }
export const scopeKey = (s: HistScope) => `${s.office}|${s.uf ?? 'br'}`;
export interface HistoryPoint { apurado: number; t: number; /** % de cada candidato (por id) entre os votos válidos */ [candId: string]: number }
const norm = (rows: { id: string; share: number }[], ids: string[]) => { const m = new Map(rows.map((r) => [r.id, r.share])), v = ids.map((i) => Math.max(0, m.get(i) ?? 0)), s = v.reduce((a, b) => a + b, 0) || 1; return v.map((x) => x / s); };
export const rowsOfScope = (snap: Snapshot, scope?: HistScope) => (scope?.uf ? snap.states[scope.uf]?.races[scope.office]?.ranking ?? snap.states[scope.uf]?.ranking ?? [] : snap.ranking);
export const nationalPoint = (snap: Snapshot, cands: Candidate[], t = Date.now(), scope?: HistScope): HistoryPoint => {
  const sh = norm(rowsOfScope(snap, scope), cands.map((c) => c.id)), p: HistoryPoint = { apurado: scope?.uf ? snap.states[scope.uf]?.apuradoPct ?? 0 : snap.apuradoPct, t }; cands.forEach((c, i) => (p[c.id] = Math.round(sh[i] * 10000) / 100)); return p;
};


interface HistStore {
  historyData: HistoryPoint[]; histKey: string; lastPushed: number; epoch: number;
  isSecondRoundDefined: boolean; lockedAt: number | null; lockIds: string[]; lockKind: 'runoff' | 'elected' | null;
  pushSnapshot: (snap: Snapshot, cands: Candidate[], t?: number, scope?: HistScope) => void; backfillHistory: (engine: ApurationEngine, from: number, to: number, cands: Candidate[], key: string, scope?: HistScope) => void;
  checkSecondRoundLock: (snap: Snapshot, engine?: ApurationEngine, from?: number, to?: number) => boolean; reset: () => void;
}
export const useHistory = create<HistStore>((set, get) => ({
  historyData: [], histKey: '', lastPushed: -1, epoch: 0, isSecondRoundDefined: false, lockedAt: null, lockIds: [], lockKind: null,

  pushSnapshot(snap, cands, t = Date.now(), scope) {
    const { lastPushed, historyData } = get(), pct = scope?.uf ? snap.states[scope.uf]?.apuradoPct ?? 0 : snap.apuradoPct; if (pct < lastPushed + HISTORY_STEP - 1e-9 && lastPushed >= 0) return;
    if (pct <= 0) return; set({ historyData: [...historyData, nationalPoint(snap, cands, t, scope)], lastPushed: Math.floor(pct / HISTORY_STEP) * HISTORY_STEP });
  },

  /** Reconstrói o histórico até agora (entrar no meio da apuração não deixa o gráfico vazio). */
  backfillHistory(engine, from, to, cands, key, scope) {
    if (get().histKey === key || to <= from) return;
    const pts: HistoryPoint[] = [], N = 240; let last = -1;
    for (let k = 0; k <= N; k++) { const t = from + ((to - from) * k) / N, snap = engine.at(t), pct = scope?.uf ? snap.states[scope.uf]?.apuradoPct ?? 0 : snap.apuradoPct; if (pct > 0 && (last < 0 || pct >= last + HISTORY_STEP)) { pts.push(nationalPoint(snap, cands, t, scope)); last = Math.floor(pct / HISTORY_STEP) * HISTORY_STEP; } }
    set({ historyData: pts, histKey: key, lastPushed: last });
  },

  /** O 2º turno (ou a eleição no 1º turno) ficou matematicamente definido? Liga o gatilho UMA vez e descobre o instante exato em que aconteceu. */
  checkSecondRoundLock(snap, engine, from, to) {
    const s = get(); if (s.isSecondRoundDefined) return true;
    const o = snap.outcome; if (!o) return false;
    let at = Date.now();
    if (engine && from !== undefined && to !== undefined) { let lo = from, hi = to; for (let k = 0; k < 24 && hi - lo > 1000; k++) { const mid = (lo + hi) / 2; if (engine.at(mid).outcome) hi = mid; else lo = mid; } at = hi; }
    set({ isSecondRoundDefined: true, lockedAt: at, lockIds: o.ids, lockKind: o.kind });
    return true;
  },
  reset: () => set({ historyData: [], histKey: '', lastPushed: -1, isSecondRoundDefined: false, lockedAt: null, lockIds: [], lockKind: null, epoch: 0 }),
}));
