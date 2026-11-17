/**
 * O TICK DIÁRIO (às 8h, horário de Brasília): tudo o que o jogador FAZ durante o dia (campanha, economia, leis e ações do Gabinete) só passa a valer
 * no próximo tick. Votar e apurar continuam em tempo real, e os anúncios (Diário, Discord, WhatsApp) saem na hora.
 *
 * Duas ideias simples:
 *  • “vale a partir de” (`tickDe`): uma ação feita em `at` entra em vigor no PRIMEIRO tick depois dela. Os cálculos (aprovação, campanha, choques da economia)
 *    usam esse horário em vez de `at`: assim todo navegador e o servidor concordam, sem ninguém precisar “rodar” nada para as contas.
 *  • “fila” (economia): o que mexe em saldo entra numa fila e o servidor (`lib/motor.ts`) a processa no tick, com o mesmo motor de sempre.
 * O Brasil não tem horário de verão desde 2019: Brasília é sempre UTC−3.
 */
export interface TickCfg { on: boolean; /** hora do tick em Brasília (0–23) */ hora: number; /** compra e venda na bolsa continuam na hora */ bolsaImediata?: boolean; /** último tick já processado pelo servidor */ ultimo?: number }
export const TICK_OFF: TickCfg = { on: false, hora: 8 };
export const TICK_HORA = 8, BRT_H = 3, DIA = 86_400_000;
const hora = (h: number) => (Number.isFinite(h) && h >= 0 && h < 24 ? Math.floor(h) : TICK_HORA);
/** lê o nó `tick` do banco: sem nó = desligado (o administrador liga no Painel Admin depois de testar o servidor) */
export const tickCfg = (raw: unknown): TickCfg => { const r = (raw ?? {}) as Partial<TickCfg>; return { on: r.on === true, hora: hora(r.hora ?? TICK_HORA), bolsaImediata: r.bolsaImediata === true, ...(typeof r.ultimo === 'number' ? { ultimo: r.ultimo } : {}) }; };
/** o instante (UTC, ms) do tick do dia `d` (um instante qualquer desse dia em Brasília) */
const noDia = (t: number, h: number) => { const local = t - BRT_H * 3_600_000, dia0 = local - (((local % DIA) + DIA) % DIA); return dia0 + h * 3_600_000 + BRT_H * 3_600_000; };
/** o primeiro tick DEPOIS de `t` (uma ação feita exatamente às 8h00 entra no tick do dia seguinte) */
export const tickDe = (t: number, h = TICK_HORA): number => { const a = noDia(t, hora(h)); return a > t ? a : a + DIA; };
/** o tick mais recente (≤ now) */
export const ultimoTick = (now: number, h = TICK_HORA): number => { const a = noDia(now, hora(h)); return a <= now ? a : a - DIA; };
export const proximoTick = (now: number, h = TICK_HORA): number => tickDe(now, h);
/** quando a ação passa a valer: com o tick desligado, na hora */
export const vigoraEm = (at: number, c?: Pick<TickCfg, 'on' | 'hora'> | null): number => (c?.on ? tickDe(at, c.hora) : at);
export const jaVale = (at: number, now: number, c?: Pick<TickCfg, 'on' | 'hora'> | null) => vigoraEm(at, c) <= now;
export const fmtTick = (t: number) => new Date(t).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
export const fmtEm = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)), h = Math.floor(m / 60); return h ? `${h}h ${m % 60}min` : `${m}min`; };
