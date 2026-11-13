import type { Canal } from '@/lib/gabinete';
import type { Mandato } from '@/lib/rpg';
/** o que cada sala do gabinete recebe da página */
export interface Sala { eid: string; uid: string; nome: string; cargo: string; mandato?: Mandato; canais: Canal[]; dir: { uid: string; name: string; handle: string; uf?: string }[]; now: number; admin: boolean }
