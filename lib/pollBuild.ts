import { runPoll, INSTITUTE, type Interview, type Poll, type PollCtx, type PollSpec, type RealVotes } from './polls';
import { racesFor } from './opinion';

/**
 * ÚNICO ponto de entrada para fabricar uma pesquisa no painel do admin, com as duas fontes do pedido:
 *  • só Forms (jogadores reais): a pesquisa sai APENAS com essas respostas (amostra = quem respondeu, margem de erro honesta, sem matrizes que não existem);
 *  • [Entrevistar Eleitores Fakes] ligado: cidadãos simulados (NPCs) entrevistados com o humor social atual; se também houver Forms, as respostas reais entram com o peso escolhido.
 */
export interface BuildOpts { useNpc: boolean; real?: RealVotes | null; npcN?: number }
export function buildPoll(spec: PollSpec, ctx: PollCtx, o: BuildOpts): { poll: Poll; interviews: Interview[] } {
  const real = o.real && (Object.values(o.real.counts).reduce((a, b) => a + b, 0) + o.real.bn + o.real.ns) > 0 ? o.real : null;
  if (!o.useNpc && !real) throw new Error('Nada para pesquisar: cole o link da planilha do Forms ou clique em [Entrevistar Eleitores Fakes].');
  if (o.useNpc) return runPoll({ ...spec, n: o.npcN ?? spec.n }, { ...ctx, real: real ?? undefined });
  // só Forms: usa a pesquisa completa como "molde" (instituto, registro, datas) e troca o miolo pelas respostas reais
  const { poll } = runPoll({ ...spec, n: 60 }, { ...ctx, real: undefined }), cands = racesFor(ctx.races, spec.office, spec.uf), inst = INSTITUTE[spec.instituteId], R = real!;
  const total = Object.values(R.counts).reduce((a, b) => a + b, 0) + R.bn + R.ns, pc = (v: number) => Math.round((v / total) * (inst.decimals ? 1000 : 100)) / (inst.decimals ? 10 : 1);
  const items = cands.map((c) => ({ id: c.id, label: c.name, party: c.party, color: c.color, photo: c.photo, pct: pc(R.counts[c.id] ?? 0) })).sort((a, b) => b.pct - a.pct);
  const est = { ...poll.blocks[0], items, extras: [{ label: 'Branco/nulo/nenhum', pct: pc(R.bn) }, { label: 'Não sabe', pct: pc(R.ns) }], valid: undefined };
  const margin = 196 * Math.sqrt(0.25 / Math.max(1, total));
  return { poll: { ...poll, blocks: [est], n: total, margin, marginText: `${margin.toFixed(1).replace('.', ',')} pontos percentuais, para mais ou para menos`, seg: { cols: [], tables: [] }, plus: undefined, certeza: { decided: 0, mayChange: 0 }, trendNote: undefined, contractor: `${poll.contractor} · respostas dos jogadores`, sources: { forms: total, npc: 0, weight: 1, ...(R.formsUrl ? { formsUrl: R.formsUrl } : {}) }, id: poll.id }, interviews: [] };
}
