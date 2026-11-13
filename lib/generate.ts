import { DEP_SEATS } from './seats';
import { mulberry32 } from './engine/prng';
import { PARTIES } from './parties';
import { UFS, type UF } from './states';
import type { Candidate, Races } from './types';

export const MALE = ['Marcos', 'Ricardo', 'Paulo', 'Eduardo', 'Carlos', 'André', 'Rodrigo', 'Fábio', 'Gustavo', 'Henrique', 'Leonardo', 'Otávio', 'Sérgio', 'Tiago', 'Wagner', 'Murilo', 'Caio', 'Renato'];
export const FEMALE = ['Helena', 'Raquel', 'Camila', 'Luciana', 'Patrícia', 'Renata', 'Sílvia', 'Vanessa', 'Beatriz', 'Fernanda', 'Juliana', 'Mariana', 'Cláudia', 'Denise', 'Lívia', 'Tereza', 'Aline', 'Bianca'];
export const LAST = ['Andrade', 'Mota', 'Prado', 'Barros', 'Nogueira', 'Teixeira', 'Amaral', 'Veloso', 'Brandão', 'Cardoso', 'Duarte', 'Esteves', 'Faria', 'Guedes', 'Lacerda', 'Macedo', 'Neves', 'Pacheco', 'Queiroz', 'Rangel', 'Siqueira', 'Tavares', 'Valente', 'Bastos', 'Coelho', 'Dantas', 'Falcão', 'Moura'];
const TITLE_M = ['', '', '', 'Dr.', 'Delegado', 'Coronel'], TITLE_F = ['', '', '', 'Dra.', 'Delegada', 'Professora'];

/**
 * Gera candidatos FICTÍCIOS para governador e senador de todos os estados (o Admin edita depois).
 * Cada disputa recebe partidos diferentes entre si; a ideologia é a do partido com uma pequena variação.
 * Número de urna: governador = número do partido (2 dígitos); senador = número do partido + 1 dígito (3 dígitos).
 */
export function generateRaces(o: { seed: number; govPerState: number; senPerState: number }): Pick<Races, 'governador' | 'senador'> {
  const rng = mulberry32(o.seed), pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  const governador: Races['governador'] = {}, senador: Races['senador'] = {};
  const make = (kind: 'g' | 's', uf: UF, n: number): Candidate[] => {
    const parties = [...PARTIES].sort(() => rng() - 0.5).slice(0, Math.min(n, PARTIES.length)), used = new Set<string>(), nums = new Set<string>();
    return parties.map((p, i) => {
      const female = rng() < 0.4, first = pick(female ? FEMALE : MALE), last = pick(LAST), title = pick(female ? TITLE_F : TITLE_M);
      let name = `${title ? title + ' ' : ''}${first} ${last}`; while (used.has(name)) name = `${first} ${pick(LAST)}`; used.add(name);
      let number = kind === 'g' ? p.number : p.number + Math.floor(1 + rng() * 9); while (nums.has(number)) number = p.number + Math.floor(1 + rng() * 9); nums.add(number);
      return { id: `${kind}-${uf}-${i}`, name, number, party: p.acronym, color: p.color, ideology: Math.max(-1, Math.min(1, p.ideology + (rng() - 0.5) * 0.3)) };
    });
  };
  for (const uf of UFS) { governador[uf] = make('g', uf, o.govPerState); senador[uf] = make('s', uf, o.senPerState); }
  return { governador, senador };
}

/** Presidenciáveis fictícios (modo teste do admin): partidos distintos, um por bloco quando possível. */
export function generatePresidents(seed: number, n = 3): Candidate[] {
  const rng = mulberry32(seed), pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)], used = new Set<string>();
  const order = [...PARTIES].sort(() => rng() - 0.5), byBloc = ['esquerda', 'direita', 'centro'].map((b) => order.find((p) => p.bloc === b)!);
  return byBloc.slice(0, n).map((p, i) => {
    const female = rng() < 0.4, first = pick(female ? FEMALE : MALE); let name = `${first} ${pick(LAST)}`; while (used.has(name)) name = `${first} ${pick(LAST)}`; used.add(name);
    return { id: `p-${i}`, name, number: p.number, party: p.acronym, color: p.color, ideology: p.ideology };
  });
}

/** Deputados federais fictícios (modo teste/preview): cadeiras + 12 candidatos por estado, partidos repetidos como numa lista real; número = partido + 2 dígitos. */
export function generateDeputies(seed: number, ufs: UF[] = UFS): NonNullable<Races['deputado']> {
  const rng = mulberry32(seed ^ 0x9e3779b1), pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)], out: NonNullable<Races['deputado']> = {};
  for (const uf of ufs) {
    const n = Math.min(90, DEP_SEATS[uf] + 12), used = new Set<string>(), parties = [...PARTIES].sort(() => rng() - 0.5).slice(0, Math.min(PARTIES.length, Math.max(4, Math.ceil(n / 5))));
    out[uf] = Array.from({ length: n }, (_, i) => {
      const p = parties[i % parties.length], female = rng() < 0.4, first = pick(female ? FEMALE : MALE), last = pick(LAST); let name = `${first} ${last}`; while (used.has(name)) name = `${first} ${pick(LAST)} ${pick(LAST)}`; used.add(name);
      return { id: `d-${uf}-${i}`, name, number: p.number + String(10 + i).padStart(2, '0'), party: p.acronym, color: p.color, ideology: Math.max(-1, Math.min(1, p.ideology + (rng() - 0.5) * 0.3)) };
    });
  }
  return out;
}
