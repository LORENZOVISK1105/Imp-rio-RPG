import type { UF } from './states';

export type Office = 'presidente' | 'governador' | 'senador';
export type Bloc = 'esquerda' | 'centro' | 'direita';

export interface Candidate {
  id: string; name: string; /** número de urna ("13", "131") */ number: string; party: string; color: string; photo?: string;
  /** Posição política (-1 esquerda … +1 direita). Não é resultado: só diz à máquina onde o candidato "joga". */
  ideology?: number;
  /** dono da candidatura (conta do jogador) — o site liga o candidato ao perfil, ao Gabinete e ao Diário Oficial */ uid?: string; slogan?: string; vice?: string;
}

/** Todas as disputas de uma eleição. Governador e senador têm uma lista de candidatos POR ESTADO. */
export interface Races {
  presidente: Candidate[];
  governador: Partial<Record<UF, Candidate[]>>;
  senador: Partial<Record<UF, Candidate[]>>;
  /** vagas ao Senado por estado nesta eleição (1 ou 2); cada eleitor tem tantos votos quantas vagas. */
  senSeats: 1 | 2;
  /** Deputado Federal: lista por estado (a apuração própria está em lib/deputado). Opcional: eleições antigas não têm. */
  deputado?: Partial<Record<UF, Candidate[]>>;
}

/** As quatro janelas do Admin (epoch ms). Regra: voteStart < voteEnd ≤ countStart < countEnd. */
export interface Schedule { voteStart: number; voteEnd: number; countStart: number; countEnd: number }
export type Phase = 'scheduled' | 'voting' | 'between' | 'counting' | 'finished';

export interface ElectionConfig {
  round: 1 | 2; races: Races;
  /** Pesos das fontes de opinião: jogadores reais (20%), contas fictícias (20%) e, no que sobra, a população simulada (60%). */
  weights: Weights;
  electorate: number;       // eleitorado apto (ex.: 156.000.000)
  turnout: number;          // comparecimento (0..1); cai quando contas fictícias se abstêm
  totalSections: number;    // total de urnas/seções do país (499.258)
  batchMs: number;          // a tela recebe "boletins" em lotes
  schedule: Schedule;
  /** só no 2º turno */ transfer?: Transfer;
}

export interface Weights { players: number; fakes: number }
/** Momento de cada candidato (em "logits"), vindo do registro de fatos: nacional e, se o fato for local, por estado. */
/** Termômetro de um candidato (0–100), vindo SÓ do que ele fez na campanha: conhecimento, aprovação e rejeição. */
export interface Metrica { know: number; approval: number; rejection: number }
export interface Opinion {
  momentum: Record<string, number>; byState?: Partial<Record<UF, Record<string, number>>>;
  /** Métricas de campanha por candidato (nacional) e, quando houve ação local, por estado. O eleitor simulado vota POR ELAS. */
  metrics?: Record<string, Metrica>; metricsByState?: Partial<Record<UF, Record<string, Metrica>>>;
  /** Humor social (-1 pessimista … +1 otimista) por estado e no país, vindo do tom dos fatos: alimenta pesquisas e votos simulados. */
  mood?: Partial<Record<UF, number>>; national?: number;
}
/** Apoio de um candidato eliminado no 2º turno: a quem ele pede o voto (to = null: neutro) e com que força (0..1). */
export interface Endorse { to: string | null; strength: number; why?: string }
/**
 * Transferência de votos no 2º turno, como na vida real: os eleitores de quem ficou para trás se redistribuem entre os finalistas
 * conforme a proximidade ideológica e os apoios (decididos pela Aura). r1 = % de cada candidato no 1º turno, por disputa e estado
 * (chave "presidente|SP", "governador|RS"); elim = candidatos eliminados (precisamos da ideologia deles).
 */
export interface Transfer { r1: Record<string, Record<string, number>>; elim: Candidate[]; endorsements: Record<string, Endorse> }

/** Tudo que se precisa para reproduzir a apuração idêntica em qualquer navegador.
 *  realVotes é um mapa ÚNICO id-do-candidato → votos reais (os ids são globais: "g-SP-0", "s-RJ-2", "a"…). */
export interface ElectionPlan { config: ElectionConfig; realVotes: Record<string, number>; /** votos das contas fictícias (mesmo formato) */ fakeVotes?: Record<string, number>; opinion?: Opinion; seed: string }

export type Tag = 'leader' | 'elected' | 'runoff' | 'out' | 'defeated';
export interface RankRow { id: string; votes: number; share: number; gap: number; tag?: Tag }
/** "Resultado decidido" da disputa presidencial. early = matematicamente definido antes dos 100%. */
export interface Outcome { kind: 'elected' | 'runoff'; ids: string[]; early: boolean }

/** Estado de UMA disputa dentro de UM estado (ou do país, no caso do presidente). */
export interface RaceState {
  office: Office; ranking: RankRow[]; status: 'counting' | 'elected' | 'runoff';
  /** resultado travado (eleito/2º turno): ao chegar a 100% do estado OU matematicamente antes. */
  decided: boolean; early: boolean;
  /** quem está ganhando (ou já ganhou): 1 candidato; 2 se for 2º turno; `seats` no Senado. */
  winners: string[]; seats: number;
  /** votos em branco e nulos contados até agora, e % sobre o TOTAL de votos apurados (como o TSE mostra). */
  blank: number; nul: number; blankPct: number; nulPct: number;
}
/** Eleitorado, comparecimento e abstenção do que já foi apurado (como no painel do TSE). */
export interface Turnout { electorate: number; turnout: number; abstention: number; turnoutPct: number; abstentionPct: number }
export interface BlankNull { blank: number; nul: number; blankPct: number; nulPct: number }

export interface StateSnap {
  uf: UF; apurado: number; /** % mostrada: 1 casa, travada em 99,9 até TODAS as urnas do estado serem apuradas */ apuradoPct: number; /** progresso contínuo (0..1) */ p: number; done: boolean;
  /** campos da disputa presidencial (ou da primeira disputa existente), mantidos por compatibilidade */
  leader: string | null; counted: Record<string, number>; shares: Record<string, number>; ranking: RankRow[];
  totalVotes: number; countedVotes: number; sections: number; sectionsCounted: number; turnout: Turnout;
  races: Partial<Record<Office, RaceState>>;
}

export interface PartyCount { party: string; color: string; bloc: Bloc; elected: number; leading: number }
export interface GovSummary { total: number; elected: number; runoff: number; open: number; parties: PartyCount[]; blocs: Record<Bloc, number> }
export interface SeatSlot { uf: UF; candidateId: string | null; decided: boolean; party: string; bloc: Bloc; color: string }
export interface SenSummary { seatsTotal: number; decidedSeats: number; slots: SeatSlot[]; parties: PartyCount[]; blocs: Record<Bloc, number> }

export interface Snapshot {
  tick: number; phase: Phase; finished: boolean;
  /** true durante uma "pausa" simulada: nenhum boletim novo chegou desde o lote anterior. */
  stalled: boolean;
  apurado: number; /** % mostrada: 1 casa, travada em 99,9 até TODAS as urnas do país serem apuradas */ apuradoPct: number; seed: string | null;
  /** brancos e nulos somados do país, por cargo */ totals: Partial<Record<Office, BlankNull>>;
  /** disputa presidencial (vazios se não houver presidente nesta eleição) */
  ranking: RankRow[]; outcome: Outcome | null;
  totalVotes: number; countedVotes: number; sections: number; sectionsCounted: number; turnout: Turnout;
  states: Record<UF, StateSnap>;
  governors: GovSummary | null; senate: SenSummary | null;
}
