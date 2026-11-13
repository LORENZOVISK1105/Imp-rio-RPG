import { create } from 'zustand';
export type FxKind = 'stamp' | 'coins' | 'siren' | 'keys';
interface S { fx: { id: number; kind: FxKind; text: string; sub?: string; tone: 'ok' | 'bad' } | null; show: (kind: FxKind, text: string, o?: { sub?: string; tone?: 'ok' | 'bad' }) => void; clear: () => void }
let n = 1;
/** efeitos de tela cheia das operações: carimbo (APROVADO), chuva de moedas (salário), sirene (preso), chaves (casa nova) */
export const useFx = create<S>((set) => ({ fx: null, show: (kind, text, o) => { const id = n++; set({ fx: { id, kind, text, sub: o?.sub, tone: o?.tone ?? 'ok' } }); setTimeout(() => set((s) => (s.fx?.id === id ? { fx: null } : s)), kind === 'siren' ? 3200 : 2300); }, clear: () => set({ fx: null }) }));
