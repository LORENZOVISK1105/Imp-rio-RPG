/** AVATAR DO DEBATE — personagem de terno, personalizável. Só dados (cores/estilos): o desenho 3D está em components/debate/scene.ts */
export interface AvatarCfg { pele: string; cabelo: string; estiloCabelo: 'curto' | 'longo' | 'careca' | 'coque' | 'black' | 'social'; terno: string; camisa: string; gravata: string; gravataEstilo: 'gravata' | 'borboleta' | 'lenco' | 'nenhuma'; oculos: boolean; barba: boolean; pin: boolean; altura: number }
export const PELES = ['#f1c9a5', '#e0ac7e', '#c68642', '#8d5524', '#5a3825', '#ffdbb4'];
export const CABELOS = ['#1a1a1a', '#4a2c17', '#8b5a2b', '#c9a227', '#d1d1d1', '#a52a2a'];
export const TERNOS = ['#1f2a44', '#111827', '#374151', '#4b2e2e', '#14532d', '#312e81', '#7f1d1d', '#0f172a'];
export const CAMISAS = ['#ffffff', '#dbeafe', '#fef3c7', '#fce7f3', '#e5e7eb'];
export const GRAVATAS = ['#b91c1c', '#1d4ed8', '#15803d', '#ca8a04', '#7c3aed', '#111827', '#ffffff'];
export const AVATAR_PADRAO: AvatarCfg = { pele: PELES[1], cabelo: CABELOS[0], estiloCabelo: 'curto', terno: TERNOS[0], camisa: CAMISAS[0], gravata: GRAVATAS[0], gravataEstilo: 'gravata', oculos: false, barba: false, pin: true, altura: 1 };
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d), pick = <T extends string>(v: unknown, l: readonly T[], d: T): T => (typeof v === 'string' && (l as readonly string[]).includes(v) ? (v as T) : d);
/** sanitiza o que vem do banco (ninguém coloca HTML/valores absurdos no avatar de outro) */
export function normalizarAvatar(a: unknown): AvatarCfg { const r = (a ?? {}) as Partial<AvatarCfg>; return { pele: hex(r.pele, AVATAR_PADRAO.pele), cabelo: hex(r.cabelo, AVATAR_PADRAO.cabelo), estiloCabelo: pick(r.estiloCabelo, ['curto', 'longo', 'careca', 'coque', 'black', 'social'] as const, 'curto'), terno: hex(r.terno, AVATAR_PADRAO.terno), camisa: hex(r.camisa, AVATAR_PADRAO.camisa), gravata: hex(r.gravata, AVATAR_PADRAO.gravata), gravataEstilo: pick(r.gravataEstilo, ['gravata', 'borboleta', 'lenco', 'nenhuma'] as const, 'gravata'), oculos: !!r.oculos, barba: !!r.barba, pin: r.pin !== false, altura: Math.max(0.92, Math.min(1.08, typeof r.altura === 'number' ? r.altura : 1)) }; }
