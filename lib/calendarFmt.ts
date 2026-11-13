export const fmtH = (t: number) => { const d = new Date(t), m = d.getMinutes(); return m ? `${d.getHours()}h${String(m).padStart(2, '0')}` : `${d.getHours()}h`; };
export const fmtDM = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
export const fmtDMY = (t: number) => new Date(t).toLocaleDateString('pt-BR');
export const fmtDT = (t: number) => `${fmtDMY(t)} às ${fmtH(t)}`;
/** epoch ms → valor de <input type="datetime-local"> (horário local) e de volta */
export const toLocalInput = (t?: number) => { if (!t) return ''; const d = new Date(t), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
export const fromLocalInput = (v: string) => { const t = v ? new Date(v).getTime() : NaN; return Number.isFinite(t) ? t : 0; };
