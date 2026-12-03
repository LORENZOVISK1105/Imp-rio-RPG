import { metricsOf, type LogEntry } from './campaign';
import { racesFor } from './opinion';
import type { UF } from './states';
import type { Office, Races } from './types';

/**
 * A BASE REAL de uma pesquisa: um retrato (gravado junto com ela, nunca muda depois) do que existia no jogo na hora de gerar:
 * as ações de campanha dos jogadores (conhecimento, aprovação, rejeição de cada candidato, como no termômetro do site) e o governo ativo.
 * Nada aqui é sorteado: tudo sai do histórico de ações que está no banco.
 */
export interface BasisCand { id: string; name: string; party: string; color: string; /** candidato de um jogador real (tem conta) */ real: boolean; /** ações que ele mesmo fez */ proprias: number; /** ações (de qualquer jogador) que afetaram a imagem dele */ efeitos: number; /** idem, nas 24 h antes da pesquisa */ efeitos24h: number; know: number; aprovacao: number; rejeicao: number }
export interface PollBasis { at: number; cands: BasisCand[]; acoesTotal: number; acoes24h: number; jogadoresAtivos: number; governo?: { nome: string; humor: number } }

export function buildBasis(log: LogEntry[], races: Races, office: Office, uf: UF | undefined, now: number, governo?: { nome: string; humor: number }): PollBasis {
  const lista = log.filter((l) => l.at <= now), dia = 24 * 3_600_000, cands = racesFor(races, office, uf);
  return {
    at: now, acoesTotal: lista.length, acoes24h: lista.filter((l) => now - l.at <= dia).length, jogadoresAtivos: new Set(lista.map((l) => l.uid)).size, ...(governo ? { governo } : {}),
    cands: cands.map((c) => { const m = metricsOf(lista, c.id, now, uf), ef = lista.filter((l) => l.out.effects.some((e) => e.id === c.id)); return { id: c.id, name: c.name, party: c.party, color: c.color, real: !!c.uid, proprias: lista.filter((l) => l.actor === c.id).length, efeitos: ef.length, efeitos24h: ef.filter((l) => now - l.at <= dia).length, know: Math.round(m.know), aprovacao: Math.round(m.approval), rejeicao: Math.round(m.rejection) }; }),
  };
}
