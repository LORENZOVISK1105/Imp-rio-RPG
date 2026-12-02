/**
 * DURAÇÃO DA APURAÇÃO — controle do admin. Dois modos:
 *  • “auto”  : o motor decide (como sempre foi): sorteia, pela semente pública da apuração, entre COUNT_HOURS.min e COUNT_HOURS.max horas;
 *  • “manual”: o admin escolhe quanto tempo a apuração vai durar (de 10 minutos a 72 horas).
 * O valor é GRAVADO NO PLANO quando a apuração começa (plan.countMs): depois disso ninguém muda mais, para a contagem nunca “pular” no meio.
 */
export const COUNT_MANUAL = { minMin: 10, maxMin: 72 * 60 };
export interface CountCfg { countMode?: 'auto' | 'manual'; countMinutes?: number }
export const clampCountMinutes = (m: unknown) => (typeof m === 'number' && Number.isFinite(m) ? Math.min(COUNT_MANUAL.maxMin, Math.max(COUNT_MANUAL.minMin, Math.round(m))) : undefined);
/** ms da duração manual (ou undefined se o motor decide) */
export const manualCountMs = (c: CountCfg | null | undefined): number | undefined => { if (c?.countMode !== 'manual') return undefined; const m = clampCountMinutes(c.countMinutes); return m ? m * 60_000 : undefined; };
export const fmtDuracao = (min: number) => { const h = Math.floor(min / 60), m = min % 60; return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`; };
