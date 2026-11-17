import { hashSeed, gaussian, mulberry32 } from './engine/prng';
import type { Opinion, Races } from './types';
import { UFS, STATES, type UF } from './states';

/**
 * CAMPANHA INTERATIVA. Cada ação que o jogador faz (comício, entrevista, ataque, apoio…) custa ENERGIA (que volta com o tempo) e às vezes VERBA, e produz um RESULTADO
 * sorteado de forma determinística (semente = conta + tipo de ação + quantas vezes já fez: dá para conferir, não dá para “re-rolar”). O resultado vira EFEITOS sobre
 * candidatos (exposição, aprovação, rejeição). O MOTOR soma tudo, com memória que vai se apagando, e entrega:
 *   • conhecimento, aprovação e rejeição de cada candidato (o termômetro do site);
 *   • o “momento” de cada candidato (nacional e por estado) que entra na simulação do voto dos 80% de eleitorado fictício.
 */
import { vigoraEm } from './tick';
export type ActionKind = 'comicio' | 'corpo' | 'panfleto' | 'post' | 'entrevista' | 'tv' | 'debate' | 'ataque' | 'resposta' | 'plano' | 'jantar' | 'alianca' | 'pesquisa' | 'apoiar' | 'rua' | 'denunciar';
export interface ActionDef { id: ActionKind; label: string; emoji: string; desc: string; energia: number; verba: number; cooldown: number; uf?: boolean; alvo?: 'rival' | 'cand'; tema?: boolean; para: 'candidato' | 'eleitor'; risco: string }
export const TEMAS = ['Economia', 'Saúde', 'Segurança', 'Educação', 'Emprego', 'Meio ambiente', 'Corrupção'] as const;
export const ACTIONS: ActionDef[] = [
  { id: 'comicio', label: 'Comício', emoji: '🎤', desc: 'Encha uma praça num estado. Muita exposição e simpatia local.', energia: 25, verba: 10, cooldown: 30, uf: true, para: 'candidato', risco: 'Gafe ao vivo (10%)' },
  { id: 'corpo', label: 'Corpo a corpo', emoji: '🤝', desc: 'Rua, feira, aperto de mão. Barato e simpático.', energia: 14, verba: 0, cooldown: 10, uf: true, para: 'candidato', risco: 'Quase nenhum (4%)' },
  { id: 'panfleto', label: 'Panfletagem', emoji: '📰', desc: 'Santinhos e material impresso. Ajuda a ser conhecido.', energia: 9, verba: 3, cooldown: 5, uf: true, para: 'candidato', risco: 'Nenhum' },
  { id: 'post', label: 'Post nas redes', emoji: '📱', desc: 'Alcance nacional. Pode viralizar… ou virar polêmica.', energia: 8, verba: 2, cooldown: 5, para: 'candidato', risco: 'Polêmica (10%)' },
  { id: 'entrevista', label: 'Entrevista (rádio/TV)', emoji: '🎙️', desc: 'Exposição forte e chance de causar boa impressão.', energia: 20, verba: 5, cooldown: 45, para: 'candidato', risco: 'Gafe (15%)' },
  { id: 'tv', label: 'Horário eleitoral', emoji: '📺', desc: 'Propaganda em rede. Caro, mas a exposição é enorme.', energia: 12, verba: 25, cooldown: 60, para: 'candidato', risco: 'Rejeição por excesso se repetir muito' },
  { id: 'debate', label: 'Debate', emoji: '💬', desc: 'Alta variância: quem vai bem decola, quem vai mal afunda.', energia: 30, verba: 0, cooldown: 90, para: 'candidato', risco: 'Vai mal (depende da sua imagem)' },
  { id: 'ataque', label: 'Atacar adversário', emoji: '🔥', desc: 'Denuncie um rival. Derruba a aprovação dele…', energia: 18, verba: 5, cooldown: 30, alvo: 'rival', tema: true, para: 'candidato', risco: 'Efeito bumerangue (30%)' },
  { id: 'resposta', label: 'Nota de esclarecimento', emoji: '🛡️', desc: 'Responda às críticas e recupere a imagem.', energia: 12, verba: 2, cooldown: 30, para: 'candidato', risco: 'Nenhum' },
  { id: 'plano', label: 'Divulgar proposta', emoji: '🧾', desc: 'Apresente uma proposta num tema. Aprovação sobe.', energia: 15, verba: 0, cooldown: 20, tema: true, para: 'candidato', risco: 'Baixo (6%)' },
  { id: 'jantar', label: 'Jantar de arrecadação', emoji: '🍽️', desc: 'Traz verba para a campanha.', energia: 18, verba: -30, cooldown: 120, para: 'candidato', risco: 'Denúncia de caixa 2 (12%)' },
  { id: 'alianca', label: 'Apoio de lideranças', emoji: '🏛️', desc: 'Costure um apoio num estado.', energia: 22, verba: 8, cooldown: 90, uf: true, para: 'candidato', risco: 'A liderança pode abandonar (10%)' },
  { id: 'pesquisa', label: 'Pesquisa interna', emoji: '🔎', desc: 'Veja a sua posição e ajuste o discurso (pequeno bônus).', energia: 6, verba: 8, cooldown: 60, para: 'candidato', risco: 'Nenhum' },
  { id: 'apoiar', label: 'Divulgar candidato', emoji: '📣', desc: 'Peça voto para um candidato nas suas redes.', energia: 6, verba: 0, cooldown: 3, alvo: 'cand', para: 'eleitor', risco: 'Quase nenhum' },
  { id: 'rua', label: 'Militância de rua', emoji: '✊', desc: 'Bandeiraço e boca de urna virtual para um candidato.', energia: 14, verba: 0, cooldown: 10, alvo: 'cand', uf: true, para: 'eleitor', risco: 'Baixo' },
  { id: 'denunciar', label: 'Denunciar candidato', emoji: '🚩', desc: 'Espalhe uma crítica contra um candidato.', energia: 10, verba: 0, cooldown: 15, alvo: 'cand', para: 'eleitor', risco: 'Bumerangue (25%)' },
];
export const ACTION: Record<ActionKind, ActionDef> = Object.fromEntries(ACTIONS.map((a) => [a.id, a])) as Record<ActionKind, ActionDef>;

export interface Effect { id: string; exp: number; apr: number; rej: number; uf?: UF }
export interface Outcome { effects: Effect[]; verba: number; title: string; text: string; flags: ('viral' | 'gafe' | 'bumerangue' | 'sucesso' | 'crise')[]; crowd?: number }
export interface LogEntry { id: string; uid: string; at: number; kind: ActionKind; /** quem age (candidato) */ actor?: string; uf?: UF; alvo?: string; tema?: string; out: Outcome }
export const ENERGY_MAX = 100, ENERGY_REGEN_H = 8, VERBA_START = 100;
const HL = { exp: 96, apr: 48, rej: 72 }; // meia-vida (horas) da memória do eleitor
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fold = (n: number) => Math.round(n * 10) / 10;

export interface Metrics { know: number; approval: number; rejection: number; /** o que ainda vale (sem arredondar) */ raw: { exp: number; apr: number; rej: number } }
/** conhecimento / aprovação / rejeição de um candidato (0–100) a partir dos efeitos acumulados, com memória que se apaga */
export function metricsOf(log: LogEntry[], id: string, now: number, uf?: UF): Metrics {
  let exp = 0, apr = 0, rej = 0;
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

export interface Ctx { uid: string; actor?: string; kind: ActionKind; uf?: UF; alvo?: string; tema?: string; nth: number; self?: Metrics; nameOf: (id: string) => string }
const pick = <T,>(r: () => number, l: T[]) => l[Math.floor(r() * l.length)];
/** O RESULTADO da ação: determinístico (semente = conta + ação + n-ésima vez) e dependente da sua imagem atual (quem é conhecido enche praça; quem tem rejeição alta sofre mais). */
export function resolve(c: Ctx): Outcome {
  const rng = mulberry32(hashSeed(`${c.uid}|${c.kind}|${c.nth}`)), g = () => gaussian(rng), d = ACTION[c.kind], me = c.actor ?? '', know = c.self?.know ?? 0, rejn = c.self?.rejection ?? 15, apr = c.self?.approval ?? 50;
  const place = c.uf ? STATES[c.uf].name : 'o país', fx: Effect[] = [], flags: Outcome['flags'] = [], tail = (n: number) => 1 + 0.18 * g() + n;
  const add = (id: string, exp: number, aprv: number, rej: number, uf?: UF) => fx.push({ id, exp: fold(exp), apr: fold(aprv), rej: fold(rej), ...(uf ? { uf } : {}) });
  let title = '', text = '', crowd: number | undefined, verba = -d.verba;
  const slip = (p: number) => rng() < p * (1 + (rejn - 15) / 100);
  switch (c.kind) {
    case 'comicio': { crowd = Math.round((400 + know * 55) * tail(0) * (c.uf ? Math.sqrt(STATES[c.uf].electorate / 3) : 1)); const bad = slip(0.1); add(me, 10 + crowd / 400, 5 + (bad ? -6 : 3), bad ? 7 : 1, c.uf); if (bad) { flags.push('gafe'); title = 'Gafe no palanque'; text = `Em ${place}, a fala errada viralizou. A plateia de ${crowd.toLocaleString('pt-BR')} pessoas ouviu, as redes também.`; } else { flags.push('sucesso'); title = `Praça cheia em ${place}`; text = `${crowd.toLocaleString('pt-BR')} pessoas ouviram o comício. A plateia vibrou e as câmeras registraram.`; } break; }
    case 'corpo': { const bad = slip(0.04); add(me, 5 * tail(0), bad ? 0 : 5, bad ? 2 : 0, c.uf); title = bad ? 'Aperto de mão azedou' : `Rua em ${place}`; text = bad ? 'Um eleitor cobrou promessa antiga e o vídeo circulou.' : 'Muitos apertos de mão, selfies e conversa de feira.'; break; }
    case 'panfleto': add(me, 4.5 * tail(0), 0.5, 0, c.uf); title = `Santinhos em ${place}`; text = 'Material distribuído nas esquinas. O nome começa a ficar conhecido.'; break;
    case 'post': { const roll = rng(); if (roll < 0.12) { flags.push('viral'); add(me, 24, 4, 0); title = 'Viralizou!'; text = 'O post escapou da bolha e foi compartilhado por todo o país.'; } else if (roll > 0.9) { add(me, 6, -3, 5); title = 'Virou polêmica'; text = 'A publicação foi mal interpretada e rendeu uma semana de crítica.'; flags.push('crise'); } else { add(me, 6 * tail(0), 2, 0); title = 'Post publicado'; text = 'Boa repercussão entre seguidores e apoiadores.'; } break; }
    case 'entrevista': { const bad = slip(0.15); add(me, 10 * tail(0), bad ? -7 : 8, bad ? 6 : -1); if (bad) { flags.push('gafe'); title = 'Entrevista difícil'; text = 'Uma pergunta pegou de surpresa e o trecho foi cortado e repetido.'; } else { flags.push('sucesso'); title = 'Entrevista afiada'; text = 'Respostas firmes e simpáticas. A audiência gostou.'; } break; }
    case 'tv': { const n = 1; add(me, 17 * tail(0), 3, 1.5 * n); title = 'Programa no ar'; text = 'O horário eleitoral levou a sua mensagem a milhões de casas.'; break; }
    case 'debate': { const p = clamp(0.5 + (apr - 50) / 120 - (rejn - 15) / 200 + 0.05 * g(), 0.15, 0.85), win = rng() < p; add(me, 9, win ? 10 : -9, win ? -2 : 7); flags.push(win ? 'sucesso' : 'gafe'); title = win ? 'Venceu o debate' : 'Foi mal no debate'; text = win ? 'Dominou o tema e deixou a plateia do seu lado.' : 'Perdeu o fio, gaguejou e foi atacado.'; break; }
    case 'ataque': { const back = rng() < 0.3 * (1 + (rejn - 15) / 150), v = c.alvo ?? '', nm = c.alvo ? c.nameOf(c.alvo) : 'o rival'; if (back) { flags.push('bumerangue'); add(me, 2, -4, 7); title = 'O ataque virou contra você'; text = `A acusação contra ${nm} (${c.tema ?? 'tema'}) não colou e você passou por agressivo.`; } else { flags.push('sucesso'); add(me, 3, 0, 2); add(v, 0, -(6 + 3 * Math.abs(g())), 4 + 2 * Math.abs(g())); title = `Ataque a ${nm}`; text = `A denúncia sobre ${(c.tema ?? 'o tema').toLowerCase()} pegou e ${nm} perdeu pontos.`; } break; }
    case 'resposta': add(me, 1, 4.5 + Math.abs(g()), -(4 + 1.5 * Math.abs(g()))); title = 'Nota de esclarecimento'; text = 'A resposta rápida estancou o desgaste da sua imagem.'; break;
    case 'plano': { const bad = rng() < 0.06; add(me, 4, bad ? -2 : 7 + Math.abs(g()), bad ? 3 : -1); title = bad ? 'Proposta mal recebida' : `Proposta: ${c.tema ?? 'tema'}`; text = bad ? 'Os especialistas criticaram a conta da proposta.' : 'A proposta foi bem recebida e rendeu manchetes favoráveis.'; break; }
    case 'jantar': { const bad = slip(0.12); verba = 30 + Math.round(10 * g()); add(me, 1, bad ? -6 : 0, bad ? 8 : 0); title = bad ? 'Denúncia de caixa 2' : 'Jantar lotado'; text = bad ? 'A arrecadação virou escândalo. A verba entrou, a imagem saiu ferida.' : `A arrecadação rendeu ${verba} de verba.`; if (bad) flags.push('crise'); break; }
    case 'alianca': { const bad = rng() < 0.1; add(me, 8, bad ? -4 : 6, bad ? 3 : 0, c.uf); title = bad ? 'Liderança desistiu do apoio' : `Apoio fechado em ${place}`; text = bad ? 'O acordo azedou em público.' : 'Lideranças locais subiram no seu palanque.'; break; }
    case 'pesquisa': add(me, 0, 2, 0); title = 'Pesquisa interna concluída'; text = `Sua posição: conhecimento ${(c.self?.know ?? 0).toFixed(0)}% · aprovação ${(c.self?.approval ?? 50).toFixed(0)}% · rejeição ${(c.self?.rejection ?? 15).toFixed(0)}%.`; break;
    case 'apoiar': { const nm = c.nameOf(c.alvo ?? ''), viral = rng() < 0.06; add(c.alvo ?? '', viral ? 5 : 2 * tail(0), 1, 0); title = viral ? 'Sua postagem pegou' : `Você pediu voto para ${nm}`; text = viral ? 'Alguém importante compartilhou.' : 'Boa conversa nas suas redes.'; if (viral) flags.push('viral'); break; }
    case 'rua': { const nm = c.nameOf(c.alvo ?? ''); add(c.alvo ?? '', 5 * tail(0), 2, 0, c.uf); title = `Bandeiraço por ${nm}`; text = `A militância ocupou as ruas de ${place}.`; break; }
    case 'denunciar': { const back = rng() < 0.25, nm = c.nameOf(c.alvo ?? ''); if (back) { flags.push('bumerangue'); title = 'Denúncia desmentida'; text = `A crítica a ${nm} foi checada e desmentida.`; add(c.alvo ?? '', 1, 1, -1); } else { add(c.alvo ?? '', 0, -3 - Math.abs(g()), 2); title = `Crítica a ${nm}`; text = 'A denúncia circulou nos grupos.'; } break; }
  }
  return { effects: fx, verba, title, text, flags, ...(crowd ? { crowd } : {}) };
}

/* ───────────── motor: do histórico de ações à opinião que o voto simulado usa ───────────── */
export const mergeOpinion = (a: Opinion | undefined, b: Opinion | undefined): Opinion | undefined => {
  if (!a && !b) return undefined; if (!a) return b; if (!b) return a;
  const mom: Record<string, number> = { ...a.momentum }; Object.entries(b.momentum).forEach(([k, v]) => (mom[k] = clamp((mom[k] ?? 0) + v, -0.9, 0.9)));
  const bs: Opinion['byState'] = { ...(a.byState ?? {}) }; Object.entries(b.byState ?? {}).forEach(([u, m]) => { const t = (bs[u as UF] = { ...(bs[u as UF] ?? {}) }); Object.entries(m ?? {}).forEach(([k, v]) => (t[k] = clamp((t[k] ?? 0) + v, -0.9, 0.9))); });
  return { momentum: mom, byState: bs, mood: a.mood ?? b.mood, national: a.national ?? b.national };
};
/** O momento (em logits) de cada candidato: nacional e por estado. Subtrai a média da disputa: só a DIFERENÇA entre candidatos muda o voto. */
export function campaignOpinion(log: LogEntry[], races: Races, now: number): Opinion {
  const groups: { ids: string[]; uf?: UF }[] = [{ ids: races.presidente.map((c) => c.id) }];
  UFS.forEach((u) => { for (const o of ['governador', 'senador', 'deputado'] as const) { const l = races[o]?.[u]; if (l?.length) groups.push({ ids: l.map((c) => c.id), uf: u }); } });
  const raw = (id: string, uf?: UF) => { const m = metricsOf(log, id, now, uf); return 0.9 * (m.approval - 50) / 50 + 0.5 * (m.know / 100 - 0.3) - 0.9 * (m.rejection - 15) / 100; };
  const sq = (x: number) => Math.round(0.5 * Math.tanh(1.2 * x) * 1000) / 1000, momentum: Record<string, number> = {}, byState: NonNullable<Opinion['byState']> = {};
  groups.forEach((g) => { const mean = g.ids.reduce((a, id) => a + raw(id), 0) / g.ids.length; g.ids.forEach((id) => { const v = sq(raw(id) - mean); if (v) momentum[id] = v; }); });
  // por estado: o que foi feito LÁ (efeitos com uf) além do nacional
  UFS.forEach((u) => { const ids = new Set<string>(); log.forEach((l) => l.out.effects.forEach((e) => { if (e.uf === u) ids.add(e.id); })); if (!ids.size) return; const all = [...races.presidente, ...(races.governador[u] ?? []), ...(races.senador[u] ?? [])].map((c) => c.id); const loc = (id: string) => raw(id, u) - raw(id); const mean = all.reduce((a, id) => a + loc(id), 0) / Math.max(1, all.length); all.forEach((id) => { const v = sq(0.6 * (loc(id) - mean)); if (v) (byState[u] ??= {})[id] = v; }); });
  return { momentum, byState };
}

/** TICK: a ação de campanha é registrada na hora (e gasta energia/verba na hora), mas o EFEITO nas métricas e nos votos só vale a partir do próximo tick. Devolve o log como o motor deve enxergá-lo. */
export function logEfetivo(log: LogEntry[], now: number, tk?: { on: boolean; hora: number } | null): LogEntry[] {
  if (!tk?.on) return log;
  return log.filter((l) => vigoraEm(l.at, tk) <= now).map((l) => ({ ...l, at: vigoraEm(l.at, tk) }));
}
