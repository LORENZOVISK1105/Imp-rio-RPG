/**
 * O CALENDÁRIO DO JOGO (puro e determinístico). Como no Legado RPG: um "mês" do jogo dura alguns DIAS da vida real e o site conta
 * "Mês 3 · dia 4 de 7". A virada de DIA é o tick diário (padrão 08:00 de Brasília); a virada de MÊS paga salários, parcelas e juros e
 * muda os indicadores. Tudo vem de `startAt` + `monthMs` da economia: nada é guardado, todo navegador chega ao mesmo relógio.
 */
export const H = 3_600_000, DIA = 24 * H, FUSO_BRT = -3, HORA_TICK = 8;
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'] as const;
export interface CfgTempo { startAt: number; monthMs: number; /** ano do mês 1 do jogo (padrão: ano de startAt) */ anoInicial?: number; /** 0–11: mês de calendário em que o jogo começa (padrão: janeiro) */ mesInicial?: number }

/** próximo 08:00 de Brasília estritamente depois de `t` */
export function proximoTickBRT(t: number, hora = HORA_TICK): number { const off = FUSO_BRT * H, local = t + off; let tick = Math.floor(local / DIA) * DIA + hora * H; if (tick <= local) tick += DIA; return tick - off; }
/** o primeiro 08:00 BRT que não é anterior a `t` (para o admin alinhar o início da economia ao tick) */
export const alinharAoTick = (t: number, hora = HORA_TICK) => proximoTickBRT(t - 1, hora);
export const diasDoMes = (monthMs: number) => Math.max(1, Math.round(monthMs / DIA));

export interface Relogio {
  /** índice do mês (0 = primeiro) */ mesIdx: number; /** 1-based, para mostrar */ mes: number; dia: number; diasNoMes: number; diaAbs: number;
  mesNome: string; ano: number; mesAnoLabel: string; label: string;
  /** 0..1 dentro do mês e dentro do dia */ progMes: number; progDia: number;
  inicioMes: number; fimMes: number; proximoTick: number; faltaTick: number; faltaMes: number; ultimoDiaDoMes: boolean;
}
export function relogio(cfg: CfgTempo, now: number): Relogio {
  const el = Math.max(0, now - cfg.startAt), mesIdx = Math.floor(el / cfg.monthMs), noMes = el - mesIdx * cfg.monthMs, diasNoMes = diasDoMes(cfg.monthMs), diaMs = cfg.monthMs / diasNoMes;
  const diaIdx = Math.min(diasNoMes - 1, Math.floor(noMes / diaMs)), inicioMes = cfg.startAt + mesIdx * cfg.monthMs, fimMes = inicioMes + cfg.monthMs, proximoTick = Math.min(fimMes, inicioMes + (diaIdx + 1) * diaMs);
  const cal = (cfg.mesInicial ?? 0) + mesIdx, mesNome = MESES[((cal % 12) + 12) % 12], ano = (cfg.anoInicial ?? new Date(cfg.startAt).getFullYear()) + Math.floor(cal / 12);
  return {
    mesIdx, mes: mesIdx + 1, dia: diaIdx + 1, diasNoMes, diaAbs: mesIdx * diasNoMes + diaIdx, mesNome, ano, mesAnoLabel: `${mesNome} de ${ano}`, label: `Mês ${mesIdx + 1} · dia ${diaIdx + 1} de ${diasNoMes}`,
    progMes: Math.min(1, noMes / cfg.monthMs), progDia: Math.min(1, (noMes - diaIdx * diaMs) / diaMs), inicioMes, fimMes, proximoTick, faltaTick: Math.max(0, proximoTick - now), faltaMes: Math.max(0, fimMes - now), ultimoDiaDoMes: diaIdx === diasNoMes - 1,
  };
}
/** o instante em que uma ação feita em `at` passa a valer: o próximo tick diário */
export const efetivoEm = (cfg: CfgTempo | null | undefined, at: number) => { if (!cfg) return proximoTickBRT(at); const el = Math.max(0, at - cfg.startAt), dias = diasDoMes(cfg.monthMs), diaMs = cfg.monthMs / dias; return cfg.startAt + (Math.floor(el / diaMs) + 1) * diaMs; };
