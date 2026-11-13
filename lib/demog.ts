import { STATES, UFS, type UF } from './states';
import { REGION } from './regions';
import { gaussian } from './engine/prng';

/**
 * Perfil demográfico do eleitorado, nas MESMAS categorias que o Datafolha usa nos cruzamentos (sexo, idade, escolaridade,
 * renda familiar em salários mínimos, região, religião). Pesos aproximados do eleitorado brasileiro (TSE/IBGE).
 */
export const SEGMENTS = {
  sexo: [['Feminino', 52.5], ['Masculino', 47.5]],
  faixa: [['16 a 24 anos', 14], ['25 a 34 anos', 19], ['35 a 44 anos', 20], ['45 a 59 anos', 26], ['60 anos ou mais', 21]],
  escolaridade: [['Fundamental', 31], ['Médio', 47], ['Superior', 22]],
  renda: [['Até 2 salários mínimos', 46], ['Mais de 2 a 5 SM', 36], ['Mais de 5 a 10 SM', 12], ['Mais de 10 SM', 6]],
  religiao: [['Católica', 50], ['Evangélica', 28], ['Sem religião', 11], ['Outras', 11]],
} as const;
export type SegKey = keyof typeof SEGMENTS | 'regiao';
export const SEG_LABEL: Record<SegKey, string> = { sexo: 'Sexo', faixa: 'Idade', escolaridade: 'Escolaridade', renda: 'Renda familiar', religiao: 'Religião', regiao: 'Região' };
export const REGIAO_DATAFOLHA = { N: 'Norte/Centro-Oeste', CO: 'Norte/Centro-Oeste', NE: 'Nordeste', SE: 'Sudeste', S: 'Sul' } as const;

/** Cidades de cada estado (capital + as maiores) para os cartões de entrevista. */
export const CITIES: Record<UF, string[]> = {
  AC: ['Rio Branco', 'Cruzeiro do Sul', 'Sena Madureira', 'Tarauacá'], AL: ['Maceió', 'Arapiraca', 'Palmeira dos Índios', 'Rio Largo'], AM: ['Manaus', 'Parintins', 'Itacoatiara', 'Manacapuru'], AP: ['Macapá', 'Santana', 'Laranjal do Jari', 'Oiapoque'],
  BA: ['Salvador', 'Feira de Santana', 'Vitória da Conquista', 'Camaçari'], CE: ['Fortaleza', 'Caucaia', 'Juazeiro do Norte', 'Sobral'], DF: ['Brasília', 'Ceilândia', 'Taguatinga', 'Samambaia'], ES: ['Vitória', 'Vila Velha', 'Serra', 'Cariacica'],
  GO: ['Goiânia', 'Aparecida de Goiânia', 'Anápolis', 'Rio Verde'], MA: ['São Luís', 'Imperatriz', 'Timon', 'Caxias'], MG: ['Belo Horizonte', 'Uberlândia', 'Contagem', 'Juiz de Fora'], MS: ['Campo Grande', 'Dourados', 'Três Lagoas', 'Corumbá'],
  MT: ['Cuiabá', 'Várzea Grande', 'Rondonópolis', 'Sinop'], PA: ['Belém', 'Ananindeua', 'Santarém', 'Marabá'], PB: ['João Pessoa', 'Campina Grande', 'Santa Rita', 'Patos'], PE: ['Recife', 'Jaboatão dos Guararapes', 'Caruaru', 'Petrolina'],
  PI: ['Teresina', 'Parnaíba', 'Picos', 'Floriano'], PR: ['Curitiba', 'Londrina', 'Maringá', 'Ponta Grossa'], RJ: ['Rio de Janeiro', 'São Gonçalo', 'Duque de Caxias', 'Niterói'], RN: ['Natal', 'Mossoró', 'Parnamirim', 'São Gonçalo do Amarante'],
  RO: ['Porto Velho', 'Ji-Paraná', 'Ariquemes', 'Vilhena'], RR: ['Boa Vista', 'Rorainópolis', 'Caracaraí', 'Pacaraima'], RS: ['Porto Alegre', 'Caxias do Sul', 'Pelotas', 'Canoas'], SC: ['Florianópolis', 'Joinville', 'Blumenau', 'Chapecó'],
  SE: ['Aracaju', 'Nossa Senhora do Socorro', 'Lagarto', 'Itabaiana'], SP: ['São Paulo', 'Campinas', 'Guarulhos', 'Ribeirão Preto'], TO: ['Palmas', 'Araguaína', 'Gurupi', 'Porto Nacional'],
};

export interface Profile { sexo: string; idade: number; faixa: string; escolaridade: string; renda: string; religiao: string; uf: UF; regiao: string; cidade: string }

const pick = (rng: () => number, table: readonly (readonly [string, number])[]) => { let t = rng() * table.reduce((a, [, w]) => a + w, 0); for (const [k, w] of table) if ((t -= w) <= 0) return k; return table[0][0]; };
const AGE: Record<string, [number, number]> = { '16 a 24 anos': [16, 24], '25 a 34 anos': [25, 34], '35 a 44 anos': [35, 44], '45 a 59 anos': [45, 59], '60 anos ou mais': [60, 88] };
const EL_TOTAL = UFS.reduce((a, u) => a + STATES[u].electorate, 0);

export function drawUF(rng: () => number): UF { let t = rng() * EL_TOTAL; for (const u of UFS) if ((t -= STATES[u].electorate) <= 0) return u; return 'SP'; }

/** Sorteia uma pessoa do eleitorado. Com `uf` fixo (pesquisa estadual) só muda o resto do perfil. */
export function drawProfile(rng: () => number, uf?: UF): Profile {
  const u = uf ?? drawUF(rng), faixa = pick(rng, SEGMENTS.faixa), [a, b] = AGE[faixa], cities = CITIES[u];
  return {
    sexo: pick(rng, SEGMENTS.sexo), faixa, idade: Math.round(a + rng() * (b - a)), escolaridade: pick(rng, SEGMENTS.escolaridade), renda: pick(rng, SEGMENTS.renda), religiao: pick(rng, SEGMENTS.religiao),
    uf: u, regiao: REGIAO_DATAFOLHA[REGION[u]], cidade: rng() < 0.45 ? cities[0] : cities[1 + Math.floor(rng() * (cities.length - 1))],
  };
}

/**
 * Quanto o perfil desloca a pessoa no eixo esquerda(-1)…direita(+1). São tendências MÉDIAS bem documentadas nas pesquisas brasileiras
 * (evangélicos e renda mais alta pendem à direita; renda baixa e "sem religião" à esquerda), aplicadas de forma suave.
 */
export function profileShift(p: Profile): number {
  const rel = { 'Evangélica': 0.22, 'Católica': 0.03, 'Sem religião': -0.18, 'Outras': -0.05 }[p.religiao] ?? 0;
  const inc = { 'Até 2 salários mínimos': -0.08, 'Mais de 2 a 5 SM': 0, 'Mais de 5 a 10 SM': 0.08, 'Mais de 10 SM': 0.12 }[p.renda] ?? 0;
  const edu = { Fundamental: 0.02, 'Médio': 0, Superior: -0.05 }[p.escolaridade] ?? 0;
  const age = p.idade >= 60 ? 0.06 : p.idade < 25 ? -0.03 : 0;
  return rel + inc + edu + age;
}
export const personalLean = (rng: () => number, base: number, p: Profile, sd = 0.28) => Math.max(-1.2, Math.min(1.2, base + profileShift(p) + gaussian(rng) * sd));
