import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const snapOf = (v: unknown) => ({ val: () => v, exists: () => v !== null && v !== undefined, forEach: () => undefined });
vi.mock('firebase/database', () => ({ ref: (_: unknown, p?: string) => p ?? '', onValue: (_p: string, cb: (s: unknown) => void) => { cb(snapOf(null)); return () => undefined; }, get: async () => snapOf(null), set: async () => undefined, update: async () => undefined, remove: async () => undefined, serverTimestamp: () => 1, runTransaction: async () => ({ committed: true }), getDatabase: () => ({}), query: (r: unknown) => r, limitToLast: () => undefined, orderByChild: () => undefined, equalTo: () => undefined }));
vi.mock('@/lib/firebase', () => ({ db: {}, auth: { currentUser: { getIdToken: async () => 't' } }, ELECTION_ID: 'e1', firebaseConfig: {} }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { uid: 'u1', email: 'a@b.c', displayName: 'Lorenzo Teste', photoURL: null }, role: 'admin', loading: false, needsVerification: false, logout: async () => undefined }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ replace: () => undefined, push: () => undefined }) }));

import { useApuracao, type Meta } from '@/lib/store';
import { Mesa } from '@/components/eco/Mesa';
import { Fichas, ContagemHero, LinhaDoTempo } from '@/components/Contagens';
import { marcosDe } from '@/lib/contagem';

const D = 86_400_000;
beforeAll(() => { Object.defineProperty(window, 'matchMedia', { writable: true, value: () => ({ matches: false, addEventListener() { /* */ }, removeEventListener() { /* */ }, addListener() { /* */ }, removeListener() { /* */ } }) }); window.scrollTo = () => undefined; });
afterEach(() => cleanup());
const now = Date.now();
const engineFim = { config: { schedule: { countEnd: now - 31 * D + 5 * 3_600_000 } } };
const metaGov = (): Meta => ({ round: 1, title: 'Eleição 2026', started: 1, regStart: now - 40 * D, regEnd: now - 38 * D, campStart: now - 38 * D, campEnd: now - 33 * D, voteStart: now - 32 * D, voteEnd: now - 31 * D, countStart: now - 31 * D + 3_600_000, posse: now - 30 * D, govEnd: now + 20 * D });

describe('governança', () => {
  it('a página mostra a contagem até as próximas eleições e as atividades', async () => {
    useApuracao.setState({ meta: metaGov(), now, engine: engineFim, offices: ['presidente'] } as never);
    const { default: Governanca } = await import('@/app/governanca/page');
    await act(async () => { render(<Governanca />); });
    expect(screen.getByText('Próximas eleições em')).toBeTruthy(); expect(screen.getAllByText('Governança').length).toBeGreaterThan(0); expect(screen.getByText('Trabalho e negócios')).toBeTruthy(); expect(screen.getByRole('timer')).toBeTruthy();
  });
  it('sem fim de governança marcado, avisa o que fazer', async () => {
    useApuracao.setState({ meta: { ...metaGov(), govEnd: undefined }, now, engine: engineFim, offices: ['presidente'] } as never);
    const { default: Governanca } = await import('@/app/governanca/page');
    await act(async () => { render(<Governanca />); });
    expect(screen.getByText('Sem período de governança')).toBeTruthy();
  });
  it('o Resumo na governança leva para a página da governança', async () => {
    useApuracao.setState({ meta: metaGov(), now, engine: engineFim, offices: ['presidente'] } as never);
    const { default: Resumo } = await import('@/app/eleicoes/page');
    await act(async () => { render(<Resumo />); });
    expect(screen.getByText('Ir para a Governança')).toBeTruthy(); expect(screen.getByText('Linha do tempo')).toBeTruthy(); expect(screen.getByText('PRÓXIMO MARCO')).toBeTruthy();
  });
});
describe('contagens', () => {
  it('fichas, destaque e linha do tempo renderizam', () => {
    const m = marcosDe(metaGov(), []);
    const { container } = render(<><Fichas ate={now + 2 * D + 3_600_000} agora={now} /><ContagemHero marcos={m} agora={now} /><LinhaDoTempo marcos={m} agora={now} /></>);
    expect(container.querySelectorAll('.ficha').length).toBe(8); expect(container.querySelectorAll('.linha-tempo__item').length).toBe(m.length); expect(container.querySelectorAll('.linha-tempo__item--proximo').length).toBe(1);
  });
});
describe('Mesa de Operações (UI)', () => {
  it('percorre as fases e envia as respostas', async () => {
    const onSubmit = vi.fn(async () => ({ ok: true, out: { dd: 1, val: 1, neg: 1, fech: 1, total: 1, preco: 1, justo: 1, colapso: false, faixa: 'perfeito', liquido: 270000, rotulo: 'Operação perfeita' } }));
    await act(async () => { render(<Mesa nome="Ana" ultimo={0} selic={10.5} pib={2} conta={100000} onCancel={() => undefined} onSubmit={onSubmit} />); });
    expect(screen.getByText('Aceitar a operação')).toBeTruthy(); fireEvent.click(screen.getByText('Aceitar a operação'));
    expect(screen.getByText(/bandeiras vermelhas/)).toBeTruthy(); fireEvent.click(screen.getByText(/Confirmar 0 marcada/));
    expect(screen.getByLabelText('Valor do patrimônio')).toBeTruthy(); fireEvent.change(screen.getByLabelText('Valor do patrimônio'), { target: { value: '1000000' } }); fireEvent.click(screen.getByText('Travar o valuation'));
    expect(screen.getByLabelText('Sua oferta')).toBeTruthy();
  });
  it('sem margem na conta não deixa começar', async () => {
    await act(async () => { render(<Mesa nome="Ana" ultimo={0} selic={10.5} pib={2} conta={100} onCancel={() => undefined} onSubmit={async () => ({ ok: false })} />); });
    expect(screen.queryByText('Aceitar a operação')).toBeNull(); expect(screen.getByText(/precisa de/)).toBeTruthy();
  });
});
