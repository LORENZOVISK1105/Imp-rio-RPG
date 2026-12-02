import { runPoll, type Interview, type Poll, type PollCtx, type PollSpec, type RealVotes } from './polls';

/**
 * ÚNICO ponto de entrada para fabricar uma pesquisa no painel do admin, com as duas fontes do pedido:
 * Cidadãos simulados (eleitorado fictício) são SEMPRE entrevistados, com o humor social atual (campanha, economia, governo); as respostas reais dos jogadores entram somadas, com o peso escolhido.
 */
/** `useNpc` foi mantido só por compatibilidade: o eleitorado fictício SEMPRE entra na pesquisa (o motor entrevista cidadãos simulados com o humor atual do país) */
export interface BuildOpts { useNpc?: boolean; real?: RealVotes | null; npcN?: number }
export function buildPoll(spec: PollSpec, ctx: PollCtx, o: BuildOpts): { poll: Poll; interviews: Interview[] } {
  const real = o.real && (Object.values(o.real.counts).reduce((a, b) => a + b, 0) + o.real.bn + o.real.ns) > 0 ? o.real : null;
  return runPoll({ ...spec, n: o.npcN ?? spec.n }, { ...ctx, real: real ?? undefined });
}
