export const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/**
 * CRONOGRAMA DO EVENTO. O admin marca as datas; o relógio do servidor decide a fase (nenhum botão de "iniciar").
 *   registro de candidaturas → campanha → votação (urna aberta) → apuração (só a hora de INÍCIO: o fim é a própria contagem, no ritmo dos EUA) → posse.
 * Todas as datas são epoch ms. Dá para colocar eventos extras (debate, entrevista…) que aparecem no calendário.
 */
export interface Extra { id: string; title: string; desc?: string; at: number; until?: number }
export interface Agenda { regStart?: number; regEnd?: number; campStart: number; campEnd: number; voteStart: number; voteEnd: number; countStart: number; posse?: number; /** fim do período de GOVERNANÇA: o RP segue ativo até aqui; depois o admin marca as datas do próximo ciclo eleitoral */ govEnd?: number }
export type Stage = 'sem_agenda' | 'antes' | 'registro' | 'pos_registro' | 'campanha' | 'pos_campanha' | 'votacao' | 'entre' | 'apuracao' | 'encerrada' | 'governanca' | 'novo_ciclo';

const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
/** devolve a frase do problema, ou null se a agenda está certa. 2º turno não tem registro de candidaturas. */
export function validateAgenda(a: Partial<Agenda>, round: 1 | 2 = 1): string | null {
  if (round === 1) {
    if (!ok(a.regStart) || !ok(a.regEnd)) return 'Preencha o início e o fim do registro de candidaturas.';
    if (a.regEnd <= a.regStart) return 'O fim do registro precisa ser depois do início.';
  }
  if (!ok(a.campStart) || !ok(a.campEnd)) return 'Preencha o início e o fim da campanha.';
  if (!ok(a.voteStart) || !ok(a.voteEnd)) return 'Preencha a abertura e o fechamento das urnas.';
  if (!ok(a.countStart)) return 'Preencha a hora em que a apuração começa.';
  if (round === 1 && a.regEnd! > a.campStart) return 'A campanha só começa depois que o registro termina.';
  if (a.campEnd <= a.campStart) return 'O fim da campanha precisa ser depois do início.';
  if (a.campEnd > a.voteStart) return 'A campanha precisa terminar antes de a urna abrir.';
  if (a.voteEnd <= a.voteStart) return 'O fechamento da urna precisa ser depois da abertura.';
  if (a.countStart < a.voteEnd) return 'A apuração só pode começar depois que a urna fecha.';
  if (a.posse !== undefined && a.posse !== 0 && (!ok(a.posse) || a.posse < a.countStart)) return 'A posse precisa ser depois do início da apuração.';
  if (a.govEnd !== undefined && a.govEnd !== 0 && (!ok(a.govEnd) || a.govEnd <= Math.max(a.posse || 0, a.countStart))) return 'O fim da governança (próximas eleições) precisa ser depois da posse e do início da apuração.';
  return null;
}

/** em que fase do evento estamos agora. `countEnd` só existe depois que a contagem foi congelada (o fim sai dela). */
export function stageAt(a: Partial<Agenda> | null | undefined, now: number, countEnd?: number): Stage {
  if (!a || !a.voteStart || !a.countStart) return 'sem_agenda';
  const first = a.regStart ?? a.campStart ?? a.voteStart;
  if (now < first) return 'antes';
  if (a.regStart && a.regEnd && now < a.regEnd) return 'registro';
  if (a.campStart && now < a.campStart) return 'pos_registro';
  if (a.campEnd && now < a.campEnd) return 'campanha';
  if (now < a.voteStart) return 'pos_campanha';
  if (a.voteEnd && now < a.voteEnd) return 'votacao';
  if (now < a.countStart) return 'entre';
  if (countEnd === undefined || now < countEnd) return 'apuracao';
  if (a.posse && now < a.posse) return 'encerrada';
  if (a.govEnd) return now < a.govEnd ? 'governanca' : 'novo_ciclo';
  return 'encerrada';
}
export const STAGE_LABEL: Record<Stage, string> = {
  sem_agenda: 'Sem agenda', antes: 'Aguardando o início', registro: 'Registro de candidaturas', pos_registro: 'Candidaturas em análise', campanha: 'Campanha eleitoral',
  pos_campanha: 'Reta final · urna ainda fechada', votacao: 'Votação · urna aberta', entre: 'Urna fechada · apuração em instantes', apuracao: 'Apuração em andamento', encerrada: 'Eleição encerrada', governanca: 'Governança · o RP segue ativo', novo_ciclo: 'Hiato encerrado · aguardando o novo ciclo',
};
/** próximo marco: rótulo e quanto falta (ms) */
export function nextMark(a: Partial<Agenda> | null | undefined, now: number): { label: string; at: number } | null {
  if (!a) return null;
  const marks: [string, number | undefined][] = [['Registro abre', a.regStart], ['Registro fecha', a.regEnd], ['Campanha começa', a.campStart], ['Campanha termina', a.campEnd], ['Urna abre', a.voteStart], ['Urna fecha', a.voteEnd], ['Apuração começa', a.countStart], ['Posse', a.posse], ['Fim da governança', a.govEnd]];
  const n = marks.filter((m): m is [string, number] => !!m[1] && m[1] > now).sort((x, y) => x[1] - y[1])[0];
  return n ? { label: n[0], at: n[1] } : null;
}

export type BlockId = 'registro' | 'campanha' | 'votacao' | 'apuracao' | 'posse' | 'governanca' | 'extra';
export interface Block { id: BlockId; label: string; from: number; to?: number; desc: string; extra?: Extra }
const DAY = 86_400_000;
const fmtH = (t: number) => { const d = new Date(t), m = d.getMinutes(); return m ? `${d.getHours()}h${String(m).padStart(2, '0')}` : `${d.getHours()}h`; };
const fmtD = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
/** as faixas do calendário (na ordem do evento) */
export function blocksOf(a: Partial<Agenda> | null | undefined, extras: Extra[] = [], countEnd?: number): Block[] {
  if (!a) return [];
  const out: Block[] = [];
  if (a.regStart && a.regEnd) out.push({ id: 'registro', label: 'Registro de candidaturas', from: a.regStart, to: a.regEnd, desc: `De ${fmtD(a.regStart)} às ${fmtH(a.regStart)} até ${fmtD(a.regEnd)} às ${fmtH(a.regEnd)}. Quem quer disputar monta a candidatura (nome e foto vêm do perfil) e o motor confirma tudo quando o prazo acaba.` });
  if (a.campStart && a.campEnd) out.push({ id: 'campanha', label: 'Campanha', from: a.campStart, to: a.campEnd, desc: `De ${fmtD(a.campStart)} às ${fmtH(a.campStart)} até ${fmtD(a.campEnd)} às ${fmtH(a.campEnd)}. A campanha acontece nos grupos (Discord, WhatsApp…); o site guarda a lista oficial de candidatos.` });
  if (a.voteStart && a.voteEnd) out.push({ id: 'votacao', label: 'Urnas abertas', from: a.voteStart, to: a.voteEnd, desc: `Das ${fmtH(a.voteStart)} às ${fmtH(a.voteEnd)} de ${fmtD(a.voteStart)}. Voto em cédula de papel: marque, confira e deposite na urna. Cada conta vota uma vez.` });
  if (a.countStart) out.push({ id: 'apuracao', label: 'Apuração', from: a.countStart, to: countEnd, desc: `Começa às ${fmtH(a.countStart)} de ${fmtD(a.countStart)}. Cédula por cédula, como nos EUA: não há hora para acabar — a última urna é quem encerra.` });
  if (a.posse) out.push({ id: 'posse', label: 'Posse', from: a.posse, desc: `Em ${fmtD(a.posse)} às ${fmtH(a.posse)} o eleito assume e o Gabinete é liberado.` });
  if (a.govEnd) out.push({ id: 'governanca', label: 'Governança', from: a.posse || a.countStart || a.voteEnd || a.govEnd, to: a.govEnd, desc: `Até ${fmtD(a.govEnd)} às ${fmtH(a.govEnd)}. O RP segue ativo: o governo age, os cidadãos tocam a vida e as notícias correm. Depois disso o administrador marca as datas do próximo ciclo eleitoral.` });
  extras.forEach((e) => out.push({ id: 'extra', label: e.title, from: e.at, to: e.until, desc: e.desc ?? '', extra: e }));
  return out.sort((x, y) => x.from - y.from);
}
/** os dias do calendário: do primeiro ao último marco (mínimo de 7 dias) */
export function daysOf(blocks: Block[], now: number): { t: number; blocks: Block[]; today: boolean; past: boolean }[] {
  if (!blocks.length) return [];
  const first = startOfDay(Math.min(...blocks.map((b) => b.from))), lastRaw = Math.max(...blocks.map((b) => b.to ?? b.from)), last = startOfDay(lastRaw);
  const n = Math.min(120, Math.max(7, Math.round((last - first) / DAY) + 1)), today = startOfDay(now);
  return Array.from({ length: n }, (_, i) => {
    const t = first + i * DAY, end = t + DAY;
    return { t, today: t === today, past: end <= now, blocks: blocks.filter((b) => b.from < end && (b.to ?? b.from + 1) >= t) };
  });
}
export const parseExtras = (json?: string): Extra[] => { try { const v = json ? (JSON.parse(json) as Extra[]) : []; return Array.isArray(v) ? v.filter((e) => e && typeof e.title === 'string' && ok(e.at)).slice(0, 40) : []; } catch { return []; } };

/** a janela da governança: começa na posse (ou no fim da apuração) e vai até `govEnd` */
export function govWindow(a: Partial<Agenda> | null | undefined, countEnd?: number): { from: number; to: number } | null {
  if (!a?.govEnd) return null;
  return { from: a.posse || countEnd || a.countStart || a.voteEnd || a.govEnd, to: a.govEnd };
}
