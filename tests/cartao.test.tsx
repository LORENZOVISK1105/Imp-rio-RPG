import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CartaoApuracao } from '@/components/admin/CartaoApuracao';
import { buildCardData } from '@/lib/cartaoApuracao';
import { ApurationEngine, makeSeed } from '@/lib/engine/ApurationEngine';
import type { Candidate, Metrica, Races } from '@/lib/types';

afterEach(cleanup);
const T0 = 1_800_000_000_000, M = 60000, schedule = { voteStart: T0, voteEnd: T0 + 60 * M, countStart: T0 + 60 * M, countEnd: T0 + 180 * M };
const c = (id: string, name: string, ideology: number): Candidate => ({ id, name, number: '45', party: 'FPS', color: id === 'a' ? '#e5484d' : '#3b82f6', ideology });
const races: Races = { presidente: [c('a', 'Lorenzo', -0.8), c('b', 'Junin da Silva Sauro', 0.3)], governador: {}, senador: {}, senSeats: 2 };
const metrics: Record<string, Metrica> = { a: { know: 60, approval: 68, rejection: 22 }, b: { know: 55, approval: 62, rejection: 25 } };
const eng = ApurationEngine.create({ config: { round: 2, races, weights: { players: 0.2, fakes: 0 }, electorate: 156e6, turnout: 0.79, totalSections: 499258, batchMs: 4000, schedule }, realVotes: {}, opinion: { momentum: {}, metrics }, seed: makeSeed('x', {}, 1) });
const cmap = Object.fromEntries(races.presidente.map((x) => [x.id, x]));

describe('cartão da apuração', () => {
  it('monta os dados e renderiza no meio da contagem', () => {
    const snap = eng.at(schedule.countStart + 50 * M), d = buildCardData(snap, cmap, { office: 'presidente', uf: null, top: 4, ano: '2026', orgao: 'Justiça Eleitoral', now: schedule.countStart + 50 * M, round: 2, mapa: true });
    expect(d.fase).toBe('apurando'); expect(d.linhas).toHaveLength(2); expect(d.mapa).toHaveLength(27);
    const { container } = render(<CartaoApuracao d={d} />);
    expect(container.textContent).toContain('Lorenzo'); expect(container.textContent).toContain('URNAS APURADAS'); expect(container.textContent).toContain('APURAÇÃO AO VIVO');
    expect(container.textContent).toContain(d.linhas[0].pct.toFixed(2).replace('.', ',') + '%');
  });
  it('estado e apuração encerrada', () => {
    const snap = eng.at(schedule.countEnd + 1), d = buildCardData(snap, cmap, { office: 'presidente', uf: 'SP', top: 3, ano: '2026', orgao: 'X', now: schedule.countEnd + 1, round: 2, mapa: true });
    expect(d.fase).toBe('encerrada'); expect(d.mapa).toBeNull(); expect(d.titulo).toContain('São Paulo');
    const full = buildCardData(snap, cmap, { office: 'presidente', uf: null, top: 3, ano: '2026', orgao: 'X', now: 1, round: 2, mapa: false });
    expect(full.decisao).toMatch(/eleito/);
    expect(render(<CartaoApuracao d={full} />).container.textContent).toContain('ELEITO');
  });
  it('antes da contagem não quebra', () => {
    const d = buildCardData(null, cmap, { office: 'presidente', uf: null, top: 3, ano: '2026', orgao: 'X', now: 1, round: 1, mapa: true });
    expect(d.fase).toBe('aguardando'); expect(render(<CartaoApuracao d={d} />).container.textContent).toContain('ainda não começou');
  });
});
