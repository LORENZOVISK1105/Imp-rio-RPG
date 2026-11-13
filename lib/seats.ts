import type { UF } from './states';

export type CandOffice = 'presidente' | 'governador' | 'senador' | 'deputado';
export const OFFICES: CandOffice[] = ['presidente', 'governador', 'senador', 'deputado'];
export const OFFICE_LABEL: Record<CandOffice, string> = { presidente: 'Presidente', governador: 'Governador', senador: 'Senador', deputado: 'Deputado Federal' };
/** quantos dígitos tem o número de urna de cada cargo (como no Brasil) */
export const NUMBER_LEN: Record<CandOffice, number> = { presidente: 2, governador: 2, senador: 3, deputado: 4 };
/** cadeiras da Câmara por estado (513 no total) */
export const DEP_SEATS: Record<UF, number> = { SP: 70, MG: 53, RJ: 46, BA: 39, RS: 31, PR: 30, PE: 25, CE: 22, PA: 17, SC: 16, MA: 18, GO: 17, AM: 8, ES: 10, PB: 12, RN: 8, MT: 8, AL: 9, PI: 10, DF: 8, MS: 8, SE: 8, RO: 8, TO: 8, AC: 8, AP: 8, RR: 8 } as Record<UF, number>;
