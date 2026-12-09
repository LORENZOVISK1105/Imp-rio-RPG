import { STATES, UFS, type UF } from './states';
import type { Candidate, Office, RankRow, Snapshot, StateSnap } from './types';

/** Mapa de blocos (cartograma) do Brasil: cada estado é um quadrado na posição aproximada. [coluna, linha] */
export const TILES: Record<UF, [number, number]> = {
  RR: [2, 0], AP: [4, 0], AM: [1, 1], PA: [3, 1], MA: [4, 1], CE: [5, 1], RN: [6, 1], AC: [0, 2], RO: [1, 2], MT: [2, 2], TO: [3, 2], PI: [4, 2], PE: [5, 2], PB: [6, 2],
  GO: [3, 3], DF: [4, 3], BA: [5, 3], AL: [6, 3], MS: [2, 4], MG: [4, 4], ES: [5, 4], SE: [6, 4], SP: [3, 5], RJ: [4, 5], PR: [3, 6], SC: [4, 6], RS: [3, 7],
};
export interface CardLinha { id: string; nome: string; partido: string; numero: string; cor: string; foto?: string; pct: number; votos: number; tag?: string }
export interface CardData {
  ano: string; orgao: string; titulo: string; subtitulo: string; fase: 'aguardando' | 'apurando' | 'encerrada'; apuradoPct: number; hora: string;
  linhas: CardLinha[]; mais: number;
  stats: { eleitorado: number; comparecimento: number; compPct: number; abstencao: number; absPct: number; validos: number; validosPct: number; bn: number; bnPct: number };
  urnas: { apuradas: number; total: number }; mapa: { uf: UF; cor?: string; leader?: string; done: boolean }[] | null; decisao: string | null; selo: string;
}
export interface CardOpts { office: Office; uf: UF | null; top: number; ano: string; orgao: string; titulo?: string; now: number; round: number; mapa: boolean }
const TAG: Record<string, string> = { leader: 'LIDERANDO', elected: 'ELEITO', runoff: '2º TURNO', out: '', defeated: '' };
const CARGO: Record<Office, string> = { presidente: 'Presidente da República', governador: 'Governador', senador: 'Senador' };

/** Monta os dados do cartão a partir do que o motor já calculou (nada é inventado: só reorganiza o snapshot). */
export function buildCardData(snap: Snapshot | null, cmap: Record<string, Candidate>, o: CardOpts): CardData {
  const nacional = o.office === 'presidente' && !o.uf, st: StateSnap | undefined = o.uf ? snap?.states[o.uf] : undefined;
  const rank: RankRow[] = !snap ? [] : nacional ? snap.ranking : st?.races[o.office]?.ranking ?? [];
  const bnRace = nacional ? snap?.totals.presidente : st?.races[o.office];
  const turn = nacional ? snap?.turnout : st?.turnout, valid = rank.reduce((a, r) => a + r.votes, 0), blank = (bnRace?.blank ?? 0) + (bnRace?.nul ?? 0), all = valid + blank;
  const finished = !!snap?.finished, started = !!snap && (snap.countedVotes > 0 || snap.phase === 'counting' || finished);
  const apurado = !snap ? 0 : nacional ? snap.apuradoPct : st?.apuradoPct ?? 0;
  const ok = rank.filter((r) => cmap[r.id]).slice(0, o.top);
  const decided = !!snap?.outcome && nacional ? snap.outcome : null, win = decided && cmap[decided.ids[0]];
  const decisao = decided ? (decided.kind === 'elected' ? `${win?.name ?? 'Candidato'} é eleito${decided.early ? ' (matematicamente)' : ''}` : 'Disputa vai para o 2º turno') : null;
  const sections = nacional ? { apuradas: snap?.sectionsCounted ?? 0, total: snap?.sections ?? 0 } : { apuradas: st?.sectionsCounted ?? 0, total: st?.sections ?? 0 };
  const where = o.uf ? STATES[o.uf].name : 'Brasil';
  return {
    ano: o.ano, orgao: o.orgao, titulo: o.titulo?.trim() || `${CARGO[o.office]}${o.uf ? ` · ${where}` : ''}`, subtitulo: `${o.round === 2 ? '2º turno' : '1º turno'} · ${where}`,
    fase: finished ? 'encerrada' : started ? 'apurando' : 'aguardando', apuradoPct: apurado, hora: new Date(o.now).toLocaleTimeString('pt-BR'),
    linhas: ok.map((r) => { const c = cmap[r.id]; return { id: r.id, nome: c.name, partido: c.party, numero: c.number, cor: c.color, foto: c.photo, pct: r.share * 100, votos: r.votes, tag: r.tag ? TAG[r.tag] || undefined : undefined }; }), mais: Math.max(0, rank.length - ok.length),
    stats: { eleitorado: turn?.electorate ?? 0, comparecimento: turn?.turnout ?? 0, compPct: (turn?.turnoutPct ?? 0) * 100, abstencao: turn?.abstention ?? 0, absPct: (turn?.abstentionPct ?? 0) * 100, validos: valid, validosPct: all ? (valid / all) * 100 : 0, bn: blank, bnPct: all ? (blank / all) * 100 : 0 },
    urnas: sections, selo: finished ? 'APURAÇÃO ENCERRADA' : started ? 'APURAÇÃO AO VIVO' : 'AGUARDANDO APURAÇÃO',
    mapa: o.mapa && nacional && snap ? UFS.map((uf) => { const s = snap.states[uf], id = s?.races.presidente?.ranking[0]; const has = !!id && id.votes > 0; return { uf, cor: has ? cmap[id!.id]?.color : undefined, leader: has ? cmap[id!.id]?.name : undefined, done: !!s?.done }; }) : null, decisao,
  };
}
export const fmtInt = (n: number) => Math.round(n).toLocaleString('pt-BR');
export const fmtPct = (n: number, d = 2) => n.toFixed(d).replace('.', ',') + '%';
export const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
