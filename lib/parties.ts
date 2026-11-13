import type { Bloc, Candidate } from './types';

export interface Party { acronym: string; name: string; number: string; bloc: Bloc; ideology: number; color: string }

/** Partidos FICTÍCIOS do RP. O bloco (esquerda/centro/direita) alimenta a contagem de governadores e o hemiciclo do Senado.
 *  Se o Admin digitar uma sigla que não está aqui, o bloco vem da ideologia do candidato. */
export const PARTIES: Party[] = [
  { acronym: 'FPS', name: 'Frente Popular Solidária', number: '13', bloc: 'esquerda', ideology: -0.8, color: '#e5484d' },
  { acronym: 'ARP', name: 'Aliança Rede Popular', number: '28', bloc: 'esquerda', ideology: -0.55, color: '#ff7a90' },
  { acronym: 'UPD', name: 'União Popular Democrática', number: '50', bloc: 'esquerda', ideology: -0.4, color: '#b83b5e' },
  { acronym: 'PDM', name: 'Partido Democrático Moderno', number: '45', bloc: 'centro', ideology: 0, color: '#f5c542' },
  { acronym: 'MCB', name: 'Movimento Centro Brasil', number: '15', bloc: 'centro', ideology: 0.05, color: '#3dd6b0' },
  { acronym: 'ACN', name: 'Aliança Cidadania Nacional', number: '23', bloc: 'centro', ideology: -0.1, color: '#a78bfa' },
  { acronym: 'FRP', name: 'Frente Republicana', number: '22', bloc: 'direita', ideology: 0.55, color: '#4b7bec' },
  { acronym: 'UCN', name: 'União Conservadora Nacional', number: '44', bloc: 'direita', ideology: 0.8, color: '#1d4ed8' },
  { acronym: 'PRN', name: 'Progressistas da Nova República', number: '11', bloc: 'direita', ideology: 0.4, color: '#60a5fa' },
  { acronym: 'NBR', name: 'Novo Brasil Renovado', number: '30', bloc: 'direita', ideology: 0.65, color: '#38bdf8' },
];
export const PARTY: Record<string, Party> = Object.fromEntries(PARTIES.map((p) => [p.acronym, p]));

export const BLOCS: Bloc[] = ['esquerda', 'centro', 'direita'];
export const BLOC_LABEL: Record<Bloc, string> = { esquerda: 'Esquerda', centro: 'Centro', direita: 'Direita' };
export const BLOC_COLOR: Record<Bloc, string> = { esquerda: '#e5484d', centro: '#f5c542', direita: '#4b7bec' };

export const blocOf = (c: Pick<Candidate, 'party' | 'ideology'>): Bloc => {
  const p = PARTY[c.party];
  if (p) return p.bloc;
  const i = c.ideology ?? 0;
  return i <= -0.33 ? 'esquerda' : i >= 0.33 ? 'direita' : 'centro';
};
export const partyColor = (c: Pick<Candidate, 'party' | 'color'>) => PARTY[c.party]?.color ?? c.color;
