import { STATES, UFS, type UF } from '../states';
import { REGION } from '../regions';
import type { Candidate, Metrica, Office, Opinion } from '../types';
import { clamp, norm, sum } from './math';

/**
 * O ELEITOR SIMULADO (NPC). Nada aqui é sorteado: cada eleitor vota pelo que a campanha entregou.
 *
 * Base empírica (TSE, 2002–2022): o 2º turno presidencial teve vencedores entre 50,9% e 61,3% (margem de 1,8 a 22,5 pontos; mediana ≈ 11) e o líder
 * do 1º turno sempre venceu; a avaliação do governo e a identificação ideológica (56% em 2002 → 84% em 2022) são os maiores preditores do voto;
 * rejeição alta tira o candidato do jogo; candidato desconhecido não decola. O modelo junta isso em quatro forças por candidato:
 *   1. POSIÇÃO — o eleitorado é polarizado (dois polos + um centro). Cada polo vota no lado dele; o efeito da distância tem teto (não existe "70 × 30" só por ser de esquerda);
 *   2. IMAGEM — aprovação construída pela campanha (50 = neutro);
 *   3. REJEIÇÃO — quanto mais gente "não votaria nele de jeito nenhum", mais voto perdido;
 *   4. CONHECIMENTO — quem ninguém conhece só aparece no voto de quem já tem partido; comício, TV e entrevista fazem o nome circular.
 * Mais o "momento" (fatos reais do servidor, economia, governo, pesquisas). O resultado é a média dos votos de 17 faixas ideológicas, ponderada pelo perfil do estado.
 */
export const MODELO = {
  /** peso da proximidade ideológica e distância a partir da qual ela não piora mais */ delta: 1.1, distMax: 0.8,
  /** peso da aprovação (por 50 pontos) e da rejeição (por 85 pontos acima do piso de 15) */ aprov: 0.7, rej: 0.8,
  /** escala de conhecimento (pontos) e piso de reconhecimento por cargo: quem ninguém viu ainda aparece na cédula */ conhece: 40,
  piso: { presidente: 0.6, governador: 0.45, senador: 0.35, deputado: 0.25 } as Record<Office | 'deputado', number>,
  /** perfil do eleitorado: polo esquerdo/direito (média ±0,6), centro, % de centro e quanto a tendência do estado inclina os polos */ polo: 0.62, sPolo: 0.3, sCentro: 0.25, centro: 0.24, kLean: 3.6,
  momentoMax: 0.9,
} as const;
export const NEUTRO: Metrica = { know: 0, approval: 50, rejection: 15 };

const BINS = Array.from({ length: 17 }, (_, i) => -1 + i * 0.125);
const gauss = (x: number, m: number, s: number) => Math.exp(-((x - m) ** 2) / (2 * s * s));
const sig = (x: number) => 1 / (1 + Math.exp(-x));
const cacheEl = new Map<number, number[]>();
/** pesos das 17 faixas ideológicas (−1…+1) de um estado com tendência `lean` (−1 esquerda … +1 direita) */
export function eleitorado(lean: number): number[] {
  const k = Math.round(lean * 500); const hit = cacheEl.get(k); if (hit) return hit;
  const l = k / 500, wR = (1 - MODELO.centro) * sig(MODELO.kLean * l), wL = 1 - MODELO.centro - wR;
  const w = norm(BINS.map((x) => wL * gauss(x, -MODELO.polo, MODELO.sPolo) + wR * gauss(x, MODELO.polo, MODELO.sPolo) + MODELO.centro * gauss(x, 0, MODELO.sCentro)));
  if (cacheEl.size > 4000) cacheEl.clear(); cacheEl.set(k, w); return w;
}

/** métrica do candidato naquele estado (a local, se houve ação lá; senão a nacional; senão o neutro) */
export const metricOf = (op: Opinion | undefined, id: string, uf?: UF): Metrica => (uf ? op?.metricsByState?.[uf]?.[id] : undefined) ?? op?.metrics?.[id] ?? NEUTRO;
const momentOf = (op: Opinion | undefined, id: string, uf?: UF) => clamp((op?.momentum[id] ?? 0) + (uf ? op?.byState?.[uf]?.[id] ?? 0 : 0), -MODELO.momentoMax, MODELO.momentoMax);
const piso = (o: Office) => MODELO.piso[o] ?? 0.4;

export interface Forcas { ideo: number; imagem: number; rejeicao: number; conhece: number; momento: number }
/** as forças (logits) que não dependem do eleitor: imagem, rejeição, conhecimento e momento */
export function forcasDe(c: Candidate, o: { office: Office; uf?: UF; opinion?: Opinion }): Omit<Forcas, 'ideo'> {
  const m = metricOf(o.opinion, c.id, o.uf), f = piso(o.office), aw = f + (1 - f) * (1 - Math.exp(-Math.max(0, m.know) / MODELO.conhece));
  return { imagem: (MODELO.aprov * (m.approval - 50)) / 50, rejeicao: (-MODELO.rej * (m.rejection - 15)) / 85, conhece: Math.log(aw), momento: momentOf(o.opinion, c.id, o.uf) };
}
export const campanhaLogit = (c: Candidate, o: { office: Office; uf?: UF; opinion?: Opinion }) => { const f = forcasDe(c, o); return f.imagem + f.rejeicao + f.conhece + f.momento; };

export interface VoterCtx { office: Office; uf?: UF; lean: number; opinion?: Opinion; seats?: number; /** zera uma força (para atribuição) */ sem?: keyof Forcas }
const dist = (x: number, c: Candidate) => Math.min(MODELO.distMax, Math.abs(x - (c.ideology ?? 0)));
/** Fatias do eleitor simulado numa disputa (já normalizadas). */
export function voterShares(cands: Candidate[], ctx: VoterCtx): number[] {
  if (!cands.length) return [];
  const F = cands.map((c) => forcasDe(c, ctx)), w = eleitorado(ctx.lean), sharp = (ctx.seats ?? 1) > 1 ? 0.6 : 1, out = cands.map(() => 0);
  BINS.forEach((x, j) => {
    const sc = cands.map((c, i) => sharp * ((ctx.sem === 'ideo' ? 0 : -MODELO.delta * dist(x, c)) + (ctx.sem === 'imagem' ? 0 : F[i].imagem) + (ctx.sem === 'rejeicao' ? 0 : F[i].rejeicao) + (ctx.sem === 'conhece' ? 0 : F[i].conhece) + (ctx.sem === 'momento' ? 0 : F[i].momento))), m = Math.max(...sc), e = sc.map((s) => Math.exp(s - m)), t = sum(e);
    e.forEach((v, i) => (out[i] += (w[j] * v) / t));
  });
  return consolida(norm(out), cands, ctx.office === 'presidente' ? 0.7 : ctx.office === 'governador' ? 0.5 : 0, ctx.seats ?? 1);
}
/**
 * VOTO ÚTIL. Em disputas com 3+ candidatos, o eleitor de quem não tem chance migra (parcialmente) para o finalista mais próximo dele — por isso, nas eleições
 * reais, o 3º colocado quase nunca passa de 25% e o 4º em diante fica abaixo de 10%. Só mexe nos que estão atrás; NÃO encolhe a vantagem do líder.
 */
export function consolida(sh: number[], cands: Candidate[], force: number, seats = 1): number[] {
  if (sh.length < 3 || force <= 0 || seats > 1) return sh;
  return passe(passe(sh, cands, force), cands, force * 0.6); // duas ondas: o eleitor percebe a viabilidade e reavalia (efeito Duverger)
}
const passe = (sh: number[], cands: Candidate[], force: number): number[] => {
  const idx = sh.map((_, i) => i).sort((a, b) => sh[b] - sh[a]), [a, b] = idx, out = [...sh];
  for (const i of idx.slice(2)) {
    const f = clamp(force * 0.9 * (1 - sh[i] / Math.max(sh[b], 1e-6)), 0, 0.65), mv = sh[i] * f, wa = Math.exp(-2 * Math.abs((cands[i].ideology ?? 0) - (cands[a].ideology ?? 0))), wb = Math.exp(-2 * Math.abs((cands[i].ideology ?? 0) - (cands[b].ideology ?? 0)));
    out[i] -= mv; out[a] += (mv * wa) / (wa + wb); out[b] += (mv * wb) / (wa + wb);
  }
  return out;
};

/* ───────────── ATRIBUIÇÃO: "por que o resultado foi esse?" ─────────────
 * Para cada força, refaz a eleição nacional SEM ela (neutra para todos) e mede a diferença em pontos percentuais. É uma conta exata do modelo, não um palpite. */
export type Fator = keyof Forcas;
export const FATOR_LABEL: Record<Fator, string> = { ideo: 'posição política', imagem: 'imagem (aprovação)', rejeicao: 'rejeição', conhece: 'conhecimento', momento: 'fatos, economia e governo' };
export interface Atribuicao { id: string; share: number; pontos: Record<Fator, number> }
export function atribuicao(cands: Candidate[], opinion: Opinion | undefined, leanOf: (uf: UF) => number, office: Office = 'presidente', only?: UF | null, seats = 1): Atribuicao[] {
  if (cands.length < 2) return [];
  const ufs = only ? [only] : UFS, wsum = sum(ufs.map((u) => STATES[u].electorate)), nat = (sem?: Fator) => { const acc = cands.map(() => 0); ufs.forEach((uf) => voterShares(cands, { office, uf, lean: leanOf(uf), opinion, sem, seats }).forEach((s, i) => (acc[i] += (s * STATES[uf].electorate) / wsum))); return acc; };
  const full = nat(), fatores: Fator[] = ['ideo', 'imagem', 'rejeicao', 'conhece', 'momento'], without = Object.fromEntries(fatores.map((f) => [f, nat(f)])) as Record<Fator, number[]>;
  return cands.map((c, i) => ({ id: c.id, share: full[i], pontos: Object.fromEntries(fatores.map((f) => [f, (full[i] - without[f][i]) * 100])) as Record<Fator, number> }));
}
/** frase curta para a tela de resultados: o que mais ajudou e o que mais atrapalhou cada candidato (em pontos percentuais) */
export function porQueTexto(a: Atribuicao): string {
  const e = (Object.entries(a.pontos) as [Fator, number][]).filter(([, v]) => Math.abs(v) >= 0.6).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])), up = e.find(([, v]) => v > 0), dn = e.find(([, v]) => v < 0);
  const f = (v: number) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')} pt`;
  const parts = [up && `${FATOR_LABEL[up[0]]} ${f(up[1])}`, dn && `${FATOR_LABEL[dn[0]]} ${f(dn[1])}`].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'campanhas parelhas';
}
export const regiaoDe = (uf: UF) => REGION[uf];
