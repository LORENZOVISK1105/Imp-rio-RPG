import type { Office, Snapshot } from './types';
import type { UF } from './states';

/**
 * BANNERS AO VIVO (faixa no rodapé da tela, estilo TV). O admin monta a lista de ELEMENTOS (a ordem é a ordem na tela): texto, etiqueta, um candidato com a % da
 * votação (manual ou “ao vivo”, puxada da apuração) e o placar de uma disputa. O banner sobe com uma tecla (e toca o áudio) e desce com outra.
 */
export type BannerEl =
  | { k: 'texto'; texto: string; emoji: string; tam: 'p' | 'm' | 'g' }
  | { k: 'chip'; texto: string; cor: string }
  | { k: 'candidato'; office: Office; uf: UF | ''; id: string; modo: 'manual' | 'vivo'; pct: number }
  | { k: 'placar'; office: Office; uf: UF | ''; top: number }
  /** o bloco de APURAÇÃO AO VIVO (estilo telejornal): local, % dos precincts apurados e os primeiros colocados com foto, votos e % */
  | { k: 'apuracao'; office: Office; uf: UF | ''; top: number; votos: boolean };
export interface Banner { id: string; nome: string; at: number; elementos: BannerEl[] }
export interface LiveCfg { showKey: string; hideKey: string; broadcast: boolean; soundUrl: string; armedId: string }
/** áudio padrão da faixa (o da urna): toca UMA vez quando sobe e UMA vez quando desce */
export const BANNER_SOUND = '/sounds/confirma-urna.mp3';
export const DEFAULT_CFG: LiveCfg = { showKey: 'b', hideKey: 'n', broadcast: true, soundUrl: '', armedId: '' };
/** o que viaja para os telespectadores quando o admin transmite */
export interface LiveState { visible: boolean; seq: number; at: number; soundUrl: string; banner: Banner | null }
export const MAX_EL = 12;
export const newId = () => Math.random().toString(36).slice(2, 10);
export const bannerProblem = (b: Banner): string | null => !b.nome.trim() ? 'Dê um nome ao banner.' : b.elementos.length === 0 ? 'Coloque pelo menos um elemento.' : b.elementos.length > MAX_EL ? `No máximo ${MAX_EL} elementos.` : null;

export type RankRow = { id: string; share: number; votes: number };
/** ranking da disputa no snapshot (nacional para presidente; por estado para os demais) */
export function rankingOf(snap: Snapshot | null, office: Office, uf: UF | ''): RankRow[] {
  if (!snap) return [];
  const r = office === 'presidente' && !uf ? snap.ranking : snap.states[(uf || 'SP') as UF]?.races[office]?.ranking;
  return (r ?? []) as RankRow[];
}
/** progresso da apuração do local (nacional ou de um estado) para o bloco ao vivo */
export function progressOf(snap: Snapshot | null, office: Office, uf: UF | ''): { pct: number; counted: number; total: number } {
  if (!snap) return { pct: 0, counted: 0, total: 0 };
  const st = uf ? snap.states[uf as UF] : null;
  return st ? { pct: st.apuradoPct, counted: st.sectionsCounted, total: st.sections } : { pct: snap.apuradoPct, counted: snap.sectionsCounted, total: snap.sections };
}
export const pctOf = (snap: Snapshot | null, e: Extract<BannerEl, { k: 'candidato' }>) => (e.modo === 'manual' ? e.pct : (rankingOf(snap, e.office, e.uf).find((x) => x.id === e.id)?.share ?? 0) * 100);
export const keyLabel = (k: string) => (k === ' ' ? 'Espaço' : k.length === 1 ? k.toUpperCase() : k);
