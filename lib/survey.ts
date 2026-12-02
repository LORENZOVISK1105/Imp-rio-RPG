import type { Opinion, Office, Races } from './types';
import { racesFor } from './opinion';
import type { GovCtx, Poll, RealVotes } from './polls';
import { estimulada } from './pollView';
import type { UF } from './states';

/**
 * PESQUISAS INTERATIVAS. O admin abre um QUESTIONÁRIO (intenção de voto 1º/2º turno, ou aprovação do governo) com data para abrir e fechar. Os eleitores respondem
 * dentro do site, numa “entrevista” (uma resposta por conta, sigilosa: só o admin enxerga as respostas). Quando a pesquisa fecha, o admin gera o resultado: as respostas
 * reais viram a pesquisa (V18: `buildPoll`, com ou sem o eleitorado fictício) e ela é publicada no mesmo cartão do V18/Legado. O MOTOR lê as pesquisas publicadas
 * (efeito “bandwagon” nos votos simulados) e a aprovação do governo (humor social).
 */
export type SurveyKind = 'intencao' | 'aprovacao';
export interface Survey {
  id: string; kind: SurveyKind; title: string; instituteId: string; contractor: string; office: Office; uf?: UF; round: 1 | 2; opens: number; closes: number; target: number; createdAt: number;
  /** candidatos da disputa no momento em que a pesquisa foi criada (a ordem do cartão é sorteada por entrevistado) */ cands: string[];
}
export const DEMO = {
  sexo: ['Mulher', 'Homem', 'Outro / prefiro não dizer'],
  faixa: ['16 a 24 anos', '25 a 34 anos', '35 a 44 anos', '45 a 59 anos', '60 anos ou mais'],
  escolaridade: ['Fundamental', 'Médio', 'Superior'],
  renda: ['Até 2 salários mínimos', 'De 2 a 5 salários mínimos', 'Mais de 5 salários mínimos'],
  religiao: ['Católica', 'Evangélica', 'Outra', 'Sem religião'],
} as const;
export type DemoKey = keyof typeof DEMO;
export const MOTIVOS = ['Economia', 'Segurança', 'Saúde', 'Educação', 'Emprego', 'Corrupção', 'Propostas', 'Simpatia pelo candidato', 'Tradição / partido', 'Voto útil'] as const;
export const AVALIACAO = [['otimo', 'Ótimo', '😍'], ['bom', 'Bom', '🙂'], ['regular', 'Regular', '😐'], ['ruim', 'Ruim', '🙁'], ['pessimo', 'Péssimo', '😡']] as const;
export interface Answer {
  /** o que a pessoa disse sem ver a lista ('' = não sabe) */ spont: string;
  /** voto estimulado: id do candidato, 'BRANCO' (branco/nulo/nenhum) ou 'NS' */ est: string; rej: string[]; certeza: 'decidido' | 'pode_mudar'; motivos: string[];
  demo: Partial<Record<DemoKey, string>>;
  /** aprovação */ aval?: 'otimo' | 'bom' | 'regular' | 'ruim' | 'pessimo'; aprova?: 'aprova' | 'desaprova' | 'ns'; tema?: string;
}
export const surveyOpen = (s: Survey, now: number) => now >= s.opens && now < s.closes;
export const surveyProblem = (s: Survey): string | null => !s.title.trim() ? 'Dê um título à pesquisa.' : s.closes <= s.opens ? 'O fechamento precisa ser depois da abertura.' : s.kind === 'intencao' && s.cands.length < 2 ? 'A disputa precisa de pelo menos 2 candidatos na lista oficial.' : s.target < 10 ? 'A amostra alvo mínima é 10.' : null;

/** respostas → votos reais para o V18 `buildPoll` */
export function realFrom(answers: Answer[]): RealVotes {
  const counts: Record<string, number> = {}; let bn = 0, ns = 0;
  answers.forEach((a) => { if (a.est === 'BRANCO') bn++; else if (a.est === 'NS' || !a.est) ns++; else counts[a.est] = (counts[a.est] ?? 0) + 1; });
  return { counts, bn, ns, weight: 1 };
}
export const rejectionOf = (answers: Answer[]): Record<string, number> => { const m: Record<string, number> = {}; answers.forEach((a) => a.rej.forEach((id) => (m[id] = (m[id] ?? 0) + 1))); return m; };

export interface Approval {
  id: string; surveyId: string; title: string; instituteId: string; createdAt: number; n: number; margin: number;
  aval: Record<'otimo' | 'bom' | 'regular' | 'ruim' | 'pessimo', number>; aprova: number; desaprova: number; ns: number; temas: { tema: string; pct: number }[];
}
export function approvalFrom(s: Survey, answers: Answer[], now: number): Approval {
  const n = Math.max(1, answers.length), pc = (v: number) => Math.round((v / n) * 1000) / 10, cnt = (f: (a: Answer) => boolean) => answers.filter(f).length;
  const temas: Record<string, number> = {}; answers.forEach((a) => { if (a.tema) temas[a.tema] = (temas[a.tema] ?? 0) + 1; });
  return { id: `ap-${s.id}`, surveyId: s.id, title: s.title, instituteId: s.instituteId, createdAt: now, n: answers.length, margin: Math.round(196 * Math.sqrt(0.25 / n) * 10) / 10,
    aval: { otimo: pc(cnt((a) => a.aval === 'otimo')), bom: pc(cnt((a) => a.aval === 'bom')), regular: pc(cnt((a) => a.aval === 'regular')), ruim: pc(cnt((a) => a.aval === 'ruim')), pessimo: pc(cnt((a) => a.aval === 'pessimo')) },
    aprova: pc(cnt((a) => a.aprova === 'aprova')), desaprova: pc(cnt((a) => a.aprova === 'desaprova')), ns: pc(cnt((a) => !a.aprova || a.aprova === 'ns')), temas: Object.entries(temas).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([tema, v]) => ({ tema, pct: pc(v) })) };
}

/**
 * O QUE O MOTOR APRENDE COM AS PESQUISAS.
 *  • Pesquisa de intenção publicada → efeito “bandwagon”: quem aparece na frente ganha um pouco de momento e quem aparece atrás perde (peso cai à metade a cada 72 h,
 *    e pesquisas com amostra pequena pesam menos).
 *  • Aprovação do governo → humor social do país (Opinion.national), que alimenta o voto simulado.
 */
export function pollsOpinion(polls: Poll[], approvals: Approval[], races: Races, now: number): Opinion | undefined {
  const mom: Record<string, number> = {}; let mood = 0, any = false;
  for (const p of polls) {
    const est = estimulada(p), cands = racesFor(races, p.office, p.uf); if (!est || est.items.length < 2 || !cands.length) continue;
    const w = Math.pow(0.5, Math.max(0, now - p.createdAt) / (72 * 3_600_000)) * Math.min(1, Math.sqrt(p.n / 1500)), tot = est.items.reduce((a, i) => a + i.pct, 0) || 1;
    est.items.forEach((i) => { if (p.office === 'presidente' && !p.uf) { mom[i.id] = (mom[i.id] ?? 0) + 0.6 * (i.pct / tot - 1 / est.items.length) * w; any = true; } else { mom[i.id] = (mom[i.id] ?? 0) + 0.6 * (i.pct / tot - 1 / est.items.length) * w; any = true; } });
  }
  for (const a of approvals) { const w = Math.pow(0.5, Math.max(0, now - a.createdAt) / (96 * 3_600_000)) * Math.min(1, Math.sqrt(a.n / 300)); mood += ((a.aprova - a.desaprova) / 100) * 0.8 * w; any = true; }
  if (!any) return undefined;
  return { momentum: Object.fromEntries(Object.entries(mom).map(([k, v]) => [k, Math.round(Math.max(-0.3, Math.min(0.3, v)) * 1000) / 1000])), national: Math.round(Math.tanh(mood) * 1000) / 1000 };
}

/**
 * O GOVERNO ATIVO como a pesquisa o enxerga: quem governa (e onde fica na ideologia) e o HUMOR do país, de −1 a +1.
 * O humor vem do DESEMPENHO REAL do governante (áreas, omissões, manifestações e economia, calculado pelo motor de governo); sem governo calculado, cai para a opinião nacional.
 */
export function govCtx(gov: { name: string; candidateId: string } | null | undefined, races: Races, opinion: Opinion | undefined, humorDoGoverno?: number): GovCtx | undefined {
  if (!gov) return undefined;
  const c = races.presidente.find((x) => x.id === gov.candidateId);
  return { nome: gov.name, ideology: c?.ideology ?? 0, mood: Math.max(-1, Math.min(1, humorDoGoverno ?? opinion?.national ?? 0)) };
}
