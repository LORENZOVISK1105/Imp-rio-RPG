import { hashSeed, mulberry32 } from './engine/prng';
import type { Profile } from './demog';
import type { Opinion } from './types';
import type { Candidate } from './types';

/**
 * ANÁLISES EXTRAS DA PESQUISA (as "matrizes" do dashboard): quem vota em quem por GRUPO DE ELEITORES (8 grupos), por ESTADO,
 * quanto cada candidato é CONHECIDO e a AVALIAÇÃO DO GOVERNO. Tudo sai das mesmas entrevistas da pesquisa e é salvo junto com ela,
 * então uma pesquisa publicada nunca muda depois.
 */
export interface PlusGroup { id: string; label: string; share: number; margin: number; n: number }
export interface PollPlus {
  groups: PlusGroup[]; byGroup: Record<string, number[]>;          // por grupo: % de cada candidato (e 'bn' = branco, nulo e não sabe)
  states: PlusGroup[]; byState: Record<string, number[]>;
  knowledge: Record<string, number>; govApproval: { approve: number; disapprove: number };
}
export const GROUPS = ['Trabalhadores urbanos', 'Periferias e baixa renda', 'Classe média urbana', 'Empresariado e liberais', 'Agro e interior', 'Conservadores de costumes', 'Servidores e aposentados', 'Jovens e estudantes'] as const;
export type GroupName = (typeof GROUPS)[number];
const AGRO = new Set(['MT', 'MS', 'GO', 'TO', 'RO', 'AC', 'RR', 'AP', 'PR', 'SC', 'RS', 'MG', 'BA', 'PA']);
const SHOW_STATES = [['SP', 'São Paulo'], ['MG', 'Minas Gerais'], ['RS', 'Rio Grande do Sul'], ['BA', 'Bahia']] as const;

/** Em qual grupo cada entrevistado cai (regras sobre o perfil + um sorteio fixo por pessoa para não ficar tudo "caixinha"). */
export function groupOf(p: Profile, r: number): GroupName {
  const rich = p.renda.startsWith('Mais de 5') || p.renda.startsWith('Mais de 10'), poor = p.renda.startsWith('Até');
  if (p.idade < 25 && r < 0.82) return 'Jovens e estudantes';
  if (p.idade >= 60 && r < 0.82) return 'Servidores e aposentados';
  if (rich && p.escolaridade !== 'Fundamental' && r < 0.85) return 'Empresariado e liberais';
  if (AGRO.has(p.uf) && p.regiao !== 'Sudeste' && r < 0.3) return 'Agro e interior';
  if (AGRO.has(p.uf) && p.idade >= 35 && p.renda !== 'Até 2 salários mínimos' && r < 0.18) return 'Agro e interior';
  if (p.religiao === 'Evangélica' && r < 0.5) return 'Conservadores de costumes';
  if (p.religiao === 'Católica' && p.idade >= 45 && r < 0.25) return 'Conservadores de costumes';
  if (p.escolaridade === 'Superior' && !poor && r < 0.8) return 'Classe média urbana';
  if (poor && r < 0.72) return 'Periferias e baixa renda';
  return r < 0.55 ? 'Trabalhadores urbanos' : 'Classe média urbana';
}
const mErr = (n: number) => (n > 0 ? Math.round(196 * Math.sqrt(0.25 / n) * 10) / 10 : 0);

export function buildPlus(interviews: { n: number; p: Profile; answer: string }[], cands: Candidate[], T: number[], opinion: Opinion | undefined, instId: string, key: string, knowReal?: Record<string, number>): PollPlus {
  const N = interviews.length || 1, ids = cands.map((c) => c.id), col = (a: string) => (ids.includes(a) ? ids.indexOf(a) : ids.length); // última coluna = branco/nulo/não sabe
  const g: Record<string, { n: number; v: number[] }> = {}, st: Record<string, { n: number; v: number[] }> = {};
  GROUPS.forEach((x) => (g[x] = { n: 0, v: new Array(ids.length + 1).fill(0) })); [...SHOW_STATES.map((s) => s[0]), 'OUTROS'].forEach((x) => (st[x] = { n: 0, v: new Array(ids.length + 1).fill(0) }));
  const pr = mulberry32(hashSeed(`grp|${key}`));
  interviews.forEach((it) => { const gr = groupOf(it.p, pr()), c = col(it.answer), s = SHOW_STATES.some((x) => x[0] === it.p.uf) ? it.p.uf : 'OUTROS'; g[gr].n++; g[gr].v[c]++; st[s].n++; st[s].v[c]++; });
  const pcts = (e: { n: number; v: number[] }) => e.v.map((x) => (e.n ? Math.round((x / e.n) * 100) : 0));
  const mk = (src: Record<string, { n: number; v: number[] }>, label: (k: string) => string) => Object.keys(src).map((k) => ({ id: k, label: label(k), share: Math.round((src[k].n / N) * 100), margin: mErr(src[k].n), n: src[k].n }));
  const byGroup: Record<string, number[]> = {}, byState: Record<string, number[]> = {};
  const toMatrix = (src: Record<string, { n: number; v: number[] }>, out: Record<string, number[]>, order: string[]) => { [...ids, 'bn'].forEach((id, ci) => (out[id] = order.map((k) => pcts(src[k])[ci]))); };
  toMatrix(g, byGroup, [...GROUPS]); toMatrix(st, byState, [...SHOW_STATES.map((s) => s[0]), 'OUTROS']);
  // conhecimento: vem das próprias entrevistas (quem votaria ou rejeita) e da exposição real da campanha; sem sorteio.
  const knowledge = knowReal ?? Object.fromEntries(cands.map((c, i) => [c.id, Math.round(Math.min(98, Math.max(6, (0.12 + 0.95 * Math.pow(Math.max(T[i], 0.001), 0.75)) * 100)))]));
  // aprovação do governo (sem governo ativo): só o humor nacional, sem ruído
  const mood = opinion?.national ?? 0, approve = Math.round(Math.min(85, Math.max(15, 50 + 24 * mood)));
  return { groups: mk(g, (k) => k), byGroup, states: mk(st, (k) => (k === 'OUTROS' ? 'Demais estados' : SHOW_STATES.find((s) => s[0] === k)![1])), byState, knowledge, govApproval: { approve, disapprove: 100 - approve } };
}
