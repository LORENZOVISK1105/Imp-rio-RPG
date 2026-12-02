import { hashSeed, mulberry32 } from '../engine/prng';
import { avaliarTexto } from '../jogo/avaliador';
import type { Desempenho } from '../jogo/acoes';
import { desempenhoDeTexto } from '../jogo/conteudo';

/**
 * DEBATE — lógica pura. O admin configura temas e perguntas; o motor monta o ROTEIRO (abertura, rodadas de pergunta/resposta/réplica/tréplica, encerramento), o relógio
 * (cada etapa tem tempo; o tempo acabando passa a vez) e a PONTUAÇÃO: o que cada candidato falou é lido pelo motor (relevância, concretude, empatia, tom, tempo bem usado)
 * e somado ao voto da plateia. O resultado vira desempenho na campanha. Nada é sorteado: as perguntas são escolhidas pela configuração/semente, a nota vem do que foi dito.
 */
export type TipoEtapa = 'abertura' | 'pergunta' | 'replica' | 'treplica' | 'encerramento';
export interface Pergunta { id: string; tema: string; texto: string }
export interface Tema { id: string; titulo: string; perguntas: Pergunta[] }
export interface DebateCfg { titulo: string; modelo: 'brasil' | 'eua'; temas: Tema[]; rodadas: number; seg: { abertura: number; resposta: number; replica: number; treplica: number; encerramento: number }; maxParticipantes: number; aberto: boolean }
export const CFG_PADRAO: DebateCfg = { titulo: 'Debate presidencial', modelo: 'brasil', rodadas: 3, maxParticipantes: 6, aberto: true, seg: { abertura: 60, resposta: 90, replica: 45, treplica: 30, encerramento: 60 },
  temas: [
    { id: 'eco', titulo: 'Economia e emprego', perguntas: [{ id: 'e1', tema: 'Economia', texto: 'A inflação corrói o salário. Que medidas concretas o senhor adotaria nos primeiros 100 dias?' }, { id: 'e2', tema: 'Emprego', texto: 'Como gerar empregos para os jovens sem aumentar o endividamento do país?' }] },
    { id: 'saude', titulo: 'Saúde', perguntas: [{ id: 's1', tema: 'Saúde', texto: 'Como reduzir as filas do SUS e garantir remédios nos postos?' }] },
    { id: 'seg', titulo: 'Segurança pública', perguntas: [{ id: 'g1', tema: 'Segurança', texto: 'O que fazer para reduzir a violência sem aumentar a letalidade policial?' }] },
    { id: 'edu', titulo: 'Educação', perguntas: [{ id: 'd1', tema: 'Educação', texto: 'Qual a sua prioridade para a educação básica e o ensino técnico?' }] },
    { id: 'int', titulo: 'Integridade', perguntas: [{ id: 'c1', tema: 'Corrupção', texto: 'Que instrumentos concretos de transparência o senhor vai adotar e por que seriam diferentes dos anteriores?' }] },
  ] };
/** o admin pode digitar qualquer coisa: valida e limita */
export function normalizarCfg(raw: unknown): DebateCfg {
  const r = (raw ?? {}) as Partial<DebateCfg>, n = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d), s = r.seg ?? ({} as Partial<DebateCfg['seg']>);
  const temas = (Array.isArray(r.temas) ? r.temas : CFG_PADRAO.temas).map((t, i) => ({ id: String(t?.id ?? `t${i}`).slice(0, 20), titulo: String(t?.titulo ?? `Tema ${i + 1}`).slice(0, 60), perguntas: (Array.isArray(t?.perguntas) ? t.perguntas : []).map((p, k) => ({ id: String(p?.id ?? `${i}-${k}`).slice(0, 20), tema: String(p?.tema ?? t?.titulo ?? '').slice(0, 30), texto: String(p?.texto ?? '').slice(0, 280) })).filter((p) => p.texto.trim()) })).filter((t) => t.perguntas.length).slice(0, 12);
  return { titulo: String(r.titulo ?? CFG_PADRAO.titulo).slice(0, 80), modelo: r.modelo === 'eua' ? 'eua' : 'brasil', temas: temas.length ? temas : CFG_PADRAO.temas, rodadas: n(r.rodadas, 3, 1, 8), maxParticipantes: n(r.maxParticipantes, 6, 2, 6), aberto: r.aberto !== false,
    seg: { abertura: n(s.abertura, 60, 10, 300), resposta: n(s.resposta, 90, 15, 300), replica: n(s.replica, 45, 10, 180), treplica: n(s.treplica, 30, 10, 120), encerramento: n(s.encerramento, 60, 10, 300) } };
}
export interface Etapa { idx: number; tipo: TipoEtapa; /** slot (podium) que fala */ slot: number; seg: number; pergunta?: Pergunta; rodada?: number; /** a quem responde (réplica/tréplica) */ contra?: number }
/** Monta o roteiro. Cada rodada: uma pergunta vai a um candidato (resposta), outro rebate (réplica), o primeiro treplica. A pergunta de cada rodada vem da lista de temas (ordem circular, embaralhada pela semente). */
export function roteiro(cfg: DebateCfg, slots: number[], seed: string): Etapa[] {
  const n = slots.length; if (n < 2) return [];
  const r = mulberry32(hashSeed(`deb|${seed}`)), todas = cfg.temas.flatMap((t) => t.perguntas.map((p) => ({ ...p, tema: p.tema || t.titulo }))), ord = [...todas]; for (let i = ord.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
  const out: Omit<Etapa, 'idx'>[] = [];
  slots.forEach((s) => out.push({ tipo: 'abertura', slot: s, seg: cfg.seg.abertura }));
  for (let k = 0; k < cfg.rodadas; k++) { const q = ord[k % ord.length], a = slots[(k * 2) % n], b = slots[(k * 2 + 1) % n];
    out.push({ tipo: 'pergunta', slot: a, seg: cfg.seg.resposta, pergunta: q, rodada: k }); out.push({ tipo: 'replica', slot: b, seg: cfg.seg.replica, pergunta: q, rodada: k, contra: a }); out.push({ tipo: 'treplica', slot: a, seg: cfg.seg.treplica, pergunta: q, rodada: k, contra: b });
    if (n > 2) { const c = slots[(k * 2 + 2) % n]; if (c !== a && c !== b) out.push({ tipo: 'replica', slot: c, seg: cfg.seg.replica, pergunta: q, rodada: k, contra: a }); } }
  slots.slice().reverse().forEach((s) => out.push({ tipo: 'encerramento', slot: s, seg: cfg.seg.encerramento }));
  return out.map((e, idx) => ({ ...e, idx }));
}
export const duracaoTotal = (rt: Etapa[]) => rt.reduce((s, e) => s + e.seg, 0);
export interface Estado { /** púlpitos que participam, congelados no início (“0,1,2”): o roteiro não muda no meio */ sl?: string; idx: number; /** início da etapa (relógio do servidor) */ inicio: number; /** 'lobby' | 'andando' | 'pausado' | 'fim' */ fase: 'lobby' | 'andando' | 'pausado' | 'fim'; /** quando pausou (ms), para descontar */ pausadoEm?: number; seed: string }
/** o relógio de uma etapa: restante em segundos, dado o relógio do servidor (já corrigido) */
export function relogio(rt: Etapa[], st: Estado, agoraServidor: number) {
  const e = rt[st.idx]; if (!e || st.fase === 'lobby' || st.fase === 'fim') return { etapa: e, restante: e?.seg ?? 0, decorrido: 0, vencida: st.fase === 'fim', fracao: 0 };
  const ref = st.fase === 'pausado' && st.pausadoEm ? st.pausadoEm : agoraServidor, decorrido = Math.max(0, (ref - st.inicio) / 1000), restante = Math.max(0, e.seg - decorrido);
  return { etapa: e, restante, decorrido, vencida: restante <= 0, fracao: Math.min(1, decorrido / e.seg) };
}
/** quem pode avançar a etapa vencida: o admin imediatamente; qualquer participante depois de 2 s de tolerância (para o debate nunca travar se o admin sair) */
export const podeAvancar = (admin: boolean, participante: boolean, restante: number, vencidaHaMs: number) => admin || (participante && restante <= 0 && vencidaHaMs >= 2000);

/* ── pontuação ── */
export interface Fala { idx: number; slot: number; uid: string; texto: string; seg: number; usado: number }
export interface Avaliada { idx: number; slot: number; nota: number; tempo: number; texto: number; hostilidade: number; risco: number; concretude: number; empatia: number; resumo: string[] }
/** o motor lê uma fala: conteúdo (avaliador de texto, relevante ao tema da pergunta), uso do tempo (falar pouco é fraco; estourar corta) e tom */
export function avaliarFala(f: Fala, e: Etapa, anteriores: string[] = []): Avaliada {
  const alvo = Math.max(0.35, e.tipo === 'treplica' ? 0.5 : 0.55), uso = f.seg > 0 ? Math.max(0, Math.min(1, f.usado / f.seg)) : 0, tempo = uso >= alvo ? 1 : uso / alvo;
  const obj = e.tipo === 'abertura' || e.tipo === 'encerramento' ? 'convocar' : e.tipo === 'pergunta' ? 'propor' : 'defender', min = Math.max(6, Math.round(f.seg * 0.5 * 0.9)), max = Math.round(f.seg * 2.8);
  const a = avaliarTexto(f.texto, { tema: e.pergunta?.tema, objetivo: obj, min, max, anteriores });
  const nota = Math.max(0, Math.min(1, a.nota * (0.55 + 0.45 * tempo)));
  return { idx: f.idx, slot: f.slot, nota: Math.round(nota * 100) / 100, tempo: Math.round(tempo * 100) / 100, texto: a.nota, hostilidade: a.hostilidade, risco: a.risco, concretude: a.concretude, empatia: a.empatia, resumo: [uso < alvo ? `✘ Usou só ${Math.round(uso * 100)}% do tempo.` : '✔ Tempo bem usado.', ...a.positivos.map((x) => `✔ ${x}`), ...a.negativos.slice(0, 2).map((x) => `✘ ${x}`)] };
}
export interface Placar { slot: number; uid: string; motor: number; plateia: number; total: number; falas: number; hostilidade: number; risco: number; concretude: number; empatia: number; resumo: string[] }
/** Resultado final: 70% o que o motor leu nas falas + 30% o voto da plateia (um voto por pessoa por rodada). Quem não falou nada leva zero no motor. */
export function resultado(rt: Etapa[], falas: Fala[], votos: Record<string, number>[] /* por rodada: uid votante → slot */, slots: { slot: number; uid: string }[]): Placar[] {
  const av = falas.map((f) => avaliarFala(f, rt[f.idx])).filter(Boolean), tot: Record<number, number> = {}; votos.forEach((v) => Object.values(v).forEach((s) => (tot[s] = (tot[s] ?? 0) + 1))); const soma = Object.values(tot).reduce((a, b) => a + b, 0);
  const out = slots.map(({ slot, uid }) => { const m = av.filter((x) => x.slot === slot), k = (c: keyof Avaliada) => (m.length ? m.reduce((s, x) => s + (x[c] as number), 0) / m.length : 0), motor = k('nota') * Math.min(1, m.length / Math.max(1, rt.filter((e) => e.slot === slot).length) + 0.0), pl = soma ? (tot[slot] ?? 0) / soma : 1 / Math.max(1, slots.length);
    return { slot, uid, motor: Math.round(motor * 100) / 100, plateia: Math.round(pl * 100) / 100, total: Math.round((0.7 * motor + 0.3 * pl * Math.min(1, slots.length / 1.5)) * 100) / 100, falas: m.length, hostilidade: k('hostilidade'), risco: k('risco'), concretude: k('concretude'), empatia: k('empatia'), resumo: m.flatMap((x) => x.resumo).slice(0, 5) }; });
  return out.sort((a, b) => b.total - a.total);
}
/** vira desempenho de campanha (alimenta resolver() → conhecimento/aprovação/rejeição); quem venceu ganha um bônus de nota */
export function desempenhoDoDebate(p: Placar, posicao: number, total: number): Desempenho {
  const bonus = total > 1 ? (1 - posicao / (total - 1)) * 0.18 - 0.06 : 0, d = desempenhoDeTexto({ nota: Math.max(0, Math.min(1, p.total + bonus)), claridade: p.total, relevancia: p.motor, concretude: p.concretude, empatia: p.empatia, originalidade: 1, hostilidade: p.hostilidade, risco: p.risco, palavras: 0, positivos: [], negativos: [] }, { quente: 0.7 });
  d.resumo = [`${posicao === 0 ? '🏆 Venceu' : `${posicao + 1}º lugar`} no debate (motor ${Math.round(p.motor * 100)} · plateia ${Math.round(p.plateia * 100)}).`, ...p.resumo]; return d;
}
