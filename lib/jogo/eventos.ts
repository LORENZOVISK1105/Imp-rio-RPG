import { AREAS, defDe, movimento, situacoes, type GovCfg, type Mandato, type Mov } from './governo';
import type { GovernoVivo } from './motor';

/**
 * EVENTOS DO JOGO QUE VIRAM ANÚNCIO NO DISCORD — o motor percebe o que aconteceu (crise aberta, omissão, movimento que atingiu a meta, resultado de debate) e o admin
 * não precisa escrever nada. Cada evento tem uma CHAVE estável: o mesmo evento nunca é anunciado duas vezes (o claim no banco garante, mesmo com vários admins online).
 */
export interface Evento { key: string; at: number; titulo: string; texto: string; cor: number; emoji: string }
const nome = (m: Mandato) => `${m.name} (${m.cargo}${m.uf ? ` ${m.uf}` : ''})`;
export function eventosDoGoverno(vivos: GovernoVivo[], movs: Mov[], respondidas: Record<string, Set<string>>, now: number, cfg: GovCfg, janelaMs = 6 * 3_600_000): Evento[] {
  const out: Evento[] = [], recente = (t: number) => now - t <= janelaMs && t <= now;
  for (const { m, e } of vivos) {
    for (const s of situacoes(m, now, cfg)) {
      const d = defDe(s.defId); if (!d) continue;
      if (d.gravidade === 3 && recente(s.abre)) out.push({ key: `crise-${s.id}`, at: s.abre, emoji: '🔥', cor: 0xf97316, titulo: `Crise: ${d.titulo}`, texto: `${nome(m)} precisa responder em até ${Math.round((s.prazo - s.abre) / 3_600_000)} h. Área afetada: ${AREAS.find((a) => a.id === d.area)?.rotulo}.` });
      if (s.prazo <= now && recente(s.prazo) && !respondidas[m.uid]?.has(s.id)) out.push({ key: `omis-${s.id}`, at: s.prazo, emoji: '⛔', cor: 0xdc2626, titulo: `Omissão: ${d.titulo}`, texto: `${nome(m)} deixou a situação sem resposta no prazo. Aprovação atual: ${e.aprovacao.toFixed(0)}%.` });
    }
  }
  for (const mv of movs) { const alvo = vivos.find((v) => v.m.uid === mv.alvo); if (!alvo) continue; const st = movimento(mv, alvo.e.areas, now, 20); if (st.vitoria && recente(mv.at + 1)) out.push({ key: `mov-${mv.id}`, at: now, emoji: '📣', cor: 0xea580c, titulo: `Movimento ganhou força: ${mv.titulo}`, texto: `${mv.apoios} apoios contra ${nome(alvo.m)}. A aprovação do governo sofre um impacto de −${st.dano.toFixed(1)} ponto(s).` }); }
  return out.sort((a, b) => a.at - b.at);
}
export const eventoDebate = (did: string, titulo: string, ranking: { nome: string; total: number }[]): Evento => ({ key: `deb-${did}`, at: Date.now(), emoji: '🎤', cor: 0x2563eb, titulo: `Resultado do debate: ${titulo}`, texto: ranking.map((r, i) => `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}º`} ${r.nome} — ${Math.round(r.total * 100)} pontos`).join('\n') });
/** payload de embed do Discord */
export const embedDe = (e: Evento, org: string, site?: string) => ({ username: org.slice(0, 80), embeds: [{ title: `${e.emoji} ${e.titulo}`.slice(0, 250), description: e.texto.slice(0, 1800), color: e.cor, timestamp: new Date(e.at).toISOString(), footer: { text: org.slice(0, 60) }, ...(site ? { url: site } : {}) }] });
