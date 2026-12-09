import type { Metrica, Opinion, Races } from './types';
import { UFS, STATES, type UF } from './states';

/**
 * CAMPANHA INTERATIVA. Cada ação que o jogador faz (comício, entrevista, ataque, apoio…) custa ENERGIA (que volta com o tempo) e às vezes VERBA, e produz um RESULTADO
 * sorteado de forma determinística (semente = conta + tipo de ação + quantas vezes já fez: dá para conferir, não dá para “re-rolar”). O resultado vira EFEITOS sobre
 * candidatos (exposição, aprovação, rejeição). O MOTOR soma tudo, com memória que vai se apagando, e entrega:
 *   • conhecimento, aprovação e rejeição de cada candidato (o termômetro do site);
 *   • o “momento” de cada candidato (nacional e por estado) que entra na simulação do voto dos 80% de eleitorado fictício.
 */
export type ActionKind = 'comicio' | 'corpo' | 'panfleto' | 'post' | 'entrevista' | 'tv' | 'debate' | 'ataque' | 'resposta' | 'plano' | 'jantar' | 'alianca' | 'pesquisa' | 'apoiar' | 'rua' | 'denunciar';
export interface ActionDef { id: ActionKind; label: string; emoji: string; desc: string; energia: number; verba: number; cooldown: number; uf?: boolean; alvo?: 'rival' | 'cand'; tema?: boolean; para: 'candidato' | 'eleitor'; risco: string }
export const TEMAS = ['Economia', 'Saúde', 'Segurança', 'Educação', 'Emprego', 'Meio ambiente', 'Corrupção'] as const;
export const ACTIONS: ActionDef[] = [
  { id: 'comicio', label: 'Comício', emoji: '🎤', desc: 'Escreva o discurso e acerte o ritmo da plateia. Fale do que o estado quer ouvir.', energia: 25, verba: 10, cooldown: 30, uf: true, tema: true, para: 'candidato', risco: 'Depende do que você disser' },
  { id: 'corpo', label: 'Corpo a corpo', emoji: '🤝', desc: 'Rua, feira, aperto de mão. Barato e simpático.', energia: 14, verba: 0, cooldown: 10, uf: true, para: 'candidato', risco: 'Depende de como responder' },
  { id: 'panfleto', label: 'Panfletagem', emoji: '📰', desc: 'Santinhos e material impresso. Ajuda a ser conhecido.', energia: 9, verba: 3, cooldown: 5, uf: true, para: 'candidato', risco: 'Nenhum' },
  { id: 'post', label: 'Post nas redes', emoji: '📱', desc: 'Escreva o post (até 280 caracteres) e escolha o formato. Texto original e humano viraliza.', energia: 8, verba: 2, cooldown: 5, tema: true, para: 'candidato', risco: 'Agressão e meme arriscam' },
  { id: 'entrevista', label: 'Entrevista (rádio/TV)', emoji: '🎙️', desc: 'Exposição forte e chance de causar boa impressão.', energia: 20, verba: 5, cooldown: 45, para: 'candidato', risco: 'Tom e conteúdo das respostas' },
  { id: 'tv', label: 'Horário eleitoral', emoji: '📺', desc: 'Propaganda em rede. Caro, mas a exposição é enorme.', energia: 12, verba: 25, cooldown: 60, para: 'candidato', risco: 'Mistura errada de blocos' },
  { id: 'debate', label: 'Debate', emoji: '💬', desc: 'Alta variância: quem vai bem decola, quem vai mal afunda.', energia: 30, verba: 0, cooldown: 90, para: 'candidato', risco: 'Depende de como rebater' },
  { id: 'ataque', label: 'Atacar adversário', emoji: '🔥', desc: 'Escolha as PROVAS e escreva a acusação. Com fundamento, derruba o rival.', energia: 18, verba: 5, cooldown: 30, alvo: 'rival', tema: true, para: 'candidato', risco: 'Sem prova, vira bumerangue' },
  { id: 'resposta', label: 'Nota de esclarecimento', emoji: '🛡️', desc: 'Responda às críticas e recupere a imagem.', energia: 12, verba: 2, cooldown: 30, para: 'candidato', risco: 'Nenhum' },
  { id: 'plano', label: 'Divulgar proposta', emoji: '🧾', desc: 'Apresente uma proposta num tema. Aprovação sobe.', energia: 15, verba: 0, cooldown: 20, tema: true, para: 'candidato', risco: 'Conta que não fecha' },
  { id: 'jantar', label: 'Jantar de arrecadação', emoji: '🍽️', desc: 'Traz verba para a campanha.', energia: 18, verba: -30, cooldown: 120, para: 'candidato', risco: 'Doador duvidoso = escândalo' },
  { id: 'alianca', label: 'Apoio de lideranças', emoji: '🏛️', desc: 'Costure um apoio num estado.', energia: 22, verba: 8, cooldown: 90, uf: true, para: 'candidato', risco: 'Oferta que não agrada' },
  { id: 'pesquisa', label: 'Pesquisa interna', emoji: '🔎', desc: 'Veja a sua posição e ajuste o discurso (pequeno bônus).', energia: 6, verba: 8, cooldown: 60, para: 'candidato', risco: 'Nenhum' },
  { id: 'apoiar', label: 'Divulgar candidato', emoji: '📣', desc: 'Peça voto para um candidato nas suas redes.', energia: 6, verba: 0, cooldown: 3, alvo: 'cand', para: 'eleitor', risco: 'Quase nenhum' },
  { id: 'rua', label: 'Militância de rua', emoji: '✊', desc: 'Bandeiraço e boca de urna virtual para um candidato.', energia: 14, verba: 0, cooldown: 10, alvo: 'cand', uf: true, para: 'eleitor', risco: 'Baixo' },
  { id: 'denunciar', label: 'Denunciar candidato', emoji: '🚩', desc: 'Espalhe uma crítica contra um candidato.', energia: 10, verba: 0, cooldown: 15, alvo: 'cand', para: 'eleitor', risco: 'Sem prova, vira bumerangue' },
];
export const ACTION: Record<ActionKind, ActionDef> = Object.fromEntries(ACTIONS.map((a) => [a.id, a])) as Record<ActionKind, ActionDef>;

import type { Effect, Outcome } from './jogo/acoes';
export type { Effect, Outcome };
export interface LogEntry { id: string; uid: string; at: number; kind: ActionKind; /** quem age (candidato) */ actor?: string; uf?: UF; alvo?: string; tema?: string; out: Outcome; /** o texto que o jogador escreveu (cortado): o motor compara para punir copia-e-cola */ txt?: string; /** id da crise a que esta nota respondeu */ crise?: string }
export const ENERGY_MAX = 100, ENERGY_REGEN_H = 8, VERBA_START = 100;
/** Memória do eleitor. As meias-vidas são frações da JANELA da campanha (padrão 14 dias): o nome (conhecimento) dura mais, a rejeição gruda e a aprovação esfria mais rápido. Mínimos = valores antigos. */
export const JANELA_PADRAO = 14 * 86_400_000;
const hl = (windowMs = JANELA_PADRAO) => { const h = Math.max(windowMs, 3 * 86_400_000) / 3_600_000; return { exp: Math.max(96, 0.45 * h), apr: Math.max(48, 0.25 * h), rej: Math.max(72, 0.35 * h) }; };
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fold = (n: number) => Math.round(n * 10) / 10;

export interface Metrics { know: number; approval: number; rejection: number; /** o que ainda vale (sem arredondar) */ raw: { exp: number; apr: number; rej: number } }
/** conhecimento / aprovação / rejeição de um candidato (0–100) a partir dos efeitos acumulados, com memória que se apaga */
export function metricsOf(log: LogEntry[], id: string, now: number, uf?: UF, windowMs?: number): Metrics {
  let exp = 0, apr = 0, rej = 0; const HL = hl(windowMs);
  for (const l of log) for (const e of l.out.effects) {
    if (e.id !== id) continue;
    const dt = Math.max(0, now - l.at) / 3_600_000, w = e.uf ? (uf && e.uf === uf ? 1 : uf ? 0.2 : 0.35) : 1; // ação de estado pesa pouco fora do estado
    exp += e.exp * w * Math.pow(0.5, dt / HL.exp); apr += e.apr * w * Math.pow(0.5, dt / HL.apr); rej += e.rej * w * Math.pow(0.5, dt / HL.rej);
  }
  return { know: fold(100 * (1 - Math.exp(-Math.max(0, exp) / 90))), approval: fold(clamp(50 + 40 * Math.tanh(apr / 55), 0, 100)), rejection: fold(clamp(15 + 60 * Math.tanh(Math.max(-12, rej) / 60), 0, 100)), raw: { exp, apr, rej } };
}
/** verba: começa em VERBA_START; cada ação gasta o seu custo e o jantar traz o que arrecadou (o resultado guarda o líquido em `out.verba`) */
export const verbaOf = (log: LogEntry[], uid: string) => Math.max(0, VERBA_START + log.filter((x) => x.uid === uid).reduce((a, l) => a + l.out.verba, 0));
/** energia atual e verba de quem age (a energia volta ENERGY_REGEN_H por hora e nunca passa de ENERGY_MAX) */
export function resourcesOf(log: LogEntry[], uid: string, now: number, from: number): { energia: number; verba: number } {
  let e = ENERGY_MAX, t = from;
  for (const l of log.filter((x) => x.uid === uid).sort((a, b) => a.at - b.at)) { e = Math.min(ENERGY_MAX, e + (Math.max(0, l.at - t) / 3_600_000) * ENERGY_REGEN_H); t = Math.max(t, l.at); e = Math.max(0, e - ACTION[l.kind].energia); }
  e = Math.min(ENERGY_MAX, e + (Math.max(0, now - t) / 3_600_000) * ENERGY_REGEN_H);
  return { energia: Math.round(e * 10) / 10, verba: verbaOf(log, uid) };
}
/** a ação pode ser feita agora? devolve o motivo se não */
export function canDo(def: ActionDef, log: LogEntry[], uid: string, now: number, from: number): string | null {
  const r = resourcesOf(log, uid, now, from);
  if (r.energia < def.energia) return `Falta energia (${Math.ceil(def.energia - r.energia)} a mais)`;
  if (def.verba > 0 && r.verba < def.verba) return 'Falta verba';
  const last = log.filter((l) => l.uid === uid && l.kind === def.id).sort((a, b) => b.at - a.at)[0];
  if (last && now - last.at < def.cooldown * 60_000) return `Aguarde ${Math.ceil((def.cooldown * 60_000 - (now - last.at)) / 60_000)} min`;
  return null;
}

export { resolver, type CtxR, type Desempenho } from './jogo/acoes';

/* ───────────── motor: do histórico de ações à opinião que o voto simulado usa ───────────── */
export const mergeOpinion = (a: Opinion | undefined, b: Opinion | undefined): Opinion | undefined => {
  if (!a && !b) return undefined; if (!a) return b; if (!b) return a;
  const mom: Record<string, number> = { ...a.momentum }; Object.entries(b.momentum).forEach(([k, v]) => (mom[k] = clamp((mom[k] ?? 0) + v, -0.9, 0.9)));
  const bs: Opinion['byState'] = { ...(a.byState ?? {}) }; Object.entries(b.byState ?? {}).forEach(([u, m]) => { const t = (bs[u as UF] = { ...(bs[u as UF] ?? {}) }); Object.entries(m ?? {}).forEach(([k, v]) => (t[k] = clamp((t[k] ?? 0) + v, -0.9, 0.9))); });
  const mt = { ...(a.metrics ?? {}), ...(b.metrics ?? {}) }, ms: NonNullable<Opinion['metricsByState']> = { ...(a.metricsByState ?? {}) }; Object.entries(b.metricsByState ?? {}).forEach(([u, v]) => (ms[u as UF] = { ...(ms[u as UF] ?? {}), ...(v ?? {}) }));
  return { momentum: mom, byState: bs, mood: a.mood ?? b.mood, national: a.national ?? b.national, ...(Object.keys(mt).length ? { metrics: mt } : {}), ...(Object.keys(ms).length ? { metricsByState: ms } : {}) };
};
/**
 * A OPINIÃO DA CAMPANHA. Não existe mais "momento" sorteado: o motor entrega as MÉTRICAS (conhecimento, aprovação, rejeição) de cada candidato — nacionais e,
 * onde houve ação local, por estado — e o eleitor simulado (lib/engine/eleitor.ts) vota POR ELAS. `windowMs` = duração da campanha (a memória do eleitor escala com ela).
 */
export function campaignOpinion(log: LogEntry[], races: Races, now: number, windowMs?: number): Opinion {
  const metrics: Record<string, Metrica> = {}, metricsByState: NonNullable<Opinion['metricsByState']> = {}, m = (id: string, uf?: UF): Metrica => { const x = metricsOf(log, id, now, uf, windowMs); return { know: x.know, approval: x.approval, rejection: x.rejection }; };
  const nat = [...races.presidente]; UFS.forEach((u) => { for (const o of ['governador', 'senador', 'deputado'] as const) (races[o]?.[u] ?? []).forEach((c) => nat.push(c)); });
  nat.forEach((c) => { metrics[c.id] = m(c.id); });
  UFS.forEach((u) => {
    if (!log.some((l) => l.out.effects.some((e) => e.uf === u))) return;
    const local = [...races.presidente, ...(races.governador[u] ?? []), ...(races.senador[u] ?? []), ...(races.deputado?.[u] ?? [])];
    local.forEach((c) => { (metricsByState[u] ??= {})[c.id] = m(c.id, u); });
  });
  return { momentum: {}, byState: {}, metrics, metricsByState };
}
