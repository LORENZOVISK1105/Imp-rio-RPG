import { create } from 'zustand';

export interface Toast { id: number; icon: string; text: string; sub?: string; tone: 'ok' | 'bad' | 'info' }
interface S { toasts: Toast[]; push: (t: Omit<Toast, 'id'>) => void; drop: (id: number) => void }
let n = 1;
/** avisos que aparecem no canto da tela (Pix recebido, salário, parcela atrasada, operação…) */
export const useToasts = create<S>((set) => ({ toasts: [], push: (t) => { const id = n++; set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] })); setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 6500); }, drop: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })) }));
