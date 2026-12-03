import type { UF } from '@/lib/states';
import type { Candidate, Office, RankRow, Snapshot, StateSnap, Turnout } from '@/lib/types';

/** Marca do topo configurável: NEXT_PUBLIC_ORG_NAME (faixa dourada) e NEXT_PUBLIC_BRAND_LOGO (URL de imagem; vazio = usa o título da eleição, editável no admin). */
export const ORG_NAME = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Justiça Eleitoral';
export const BRAND_LOGO = process.env.NEXT_PUBLIC_BRAND_LOGO?.trim() || '';

export interface BoardProps {
  office: Office; uf: UF | null; national: boolean; title: string; round: number; electionTitle: string; endAt: number; year: number | string; offices: Office[]; ufsWithRace: UF[]; seats: number;
  cands: Candidate[]; cmap: Record<string, Candidate>; list: RankRow[]; decision: { kind: 'runoff' | 'elected'; ids: string[]; at: number | null } | null;
  snap: Snapshot | null; st: StateSnap | undefined; turnout: Turnout | undefined; blank: number; nul: number; blankPct: number; nulPct: number; valid: number; pct: number; labels?: unknown; histKey: string; now: number;
  setOffice: (o: Office) => void; onDeputado: () => void; hasDep: boolean; setFocus: (u: UF | null) => void;
}
