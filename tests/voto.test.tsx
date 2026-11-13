import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ turnoutExists: false, castVote: vi.fn(async () => undefined), plays: [] as string[] }));
const snapOf = (v: unknown) => ({ val: () => v, exists: () => v !== null && v !== undefined });
vi.mock('firebase/database', () => ({ ref: (_: unknown, p?: string) => p ?? '', onValue: (p: string, cb: (s: unknown) => void) => { cb(p.includes('/turnout/') ? snapOf(h.turnoutExists ? true : null) : snapOf(null)); return () => undefined; }, get: async () => snapOf(h.turnoutExists ? true : null), set: async () => undefined, update: async () => undefined, remove: async () => undefined, serverTimestamp: () => 1, runTransaction: async () => ({ committed: true }) }));
vi.mock('@/lib/firebase', () => ({ db: {}, auth: {}, ELECTION_ID: 'e1' }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { uid: 'u1', displayName: 'Lorenzo' }, role: 'user' }) }));
vi.mock('@/lib/actions', () => ({ castVote: (...a: unknown[]) => h.castVote(...(a as [])) }));
vi.mock('@/lib/profile', () => ({ useProfile: () => ({ uid: 'u1', name: 'Lorenzo Teste', photo: '', thumb: '', uf: 'SP' }) }));
vi.mock('@/lib/data', () => ({ useUserState: () => 'SP', useVoted: (_e: string, _u: string) => (h.turnoutExists ? true : false) }));
import { UrnaImpressa } from '@/components/UrnaImpressa';
import { candMap, useApuracao } from '@/lib/store';

const cands = [1, 2].map((i) => ({ id: `p${i}`, name: `Candidato ${i}`, number: `1${i}`, party: 'P', color: '#123456' }));
const races = { presidente: cands, governador: {}, senador: {}, senSeats: 2 as const };
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] }); h.turnoutExists = false; h.castVote.mockClear(); h.plays.length = 0; localStorage.clear();
  class A { src: string; constructor(s: string) { this.src = s; } play() { h.plays.push(this.src); return Promise.resolve(); } pause() { /* */ } }
  vi.stubGlobal('Audio', A);
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get() { return Array.from((this as HTMLElement).parentElement?.children ?? []).indexOf(this as HTMLElement) * 50; } });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return 50; } });
  const now = Date.now(); useApuracao.setState({ meta: { round: 1, title: 'Eleição', voteStart: now - 1000, voteEnd: now + 6 * 3_600_000, countStart: now + 7 * 3_600_000, campStart: now - 9e6, campEnd: now - 5e6 } as never, races, cmap: candMap(races), now, phase: 'voting', testing: null });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const adv = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

describe('Votação de ponta a ponta', () => {
  it('assina, imprime, marca X, revisa, ensaca, o scanner aceita e grava UMA cédula; a urna trava e não deixa votar de novo', async () => {
    const { unmount } = render(<UrnaImpressa />);
    fireEvent.click(screen.getByText(/Clique para assinar/)); fireEvent.click(screen.getByText('Receber a cédula')); await adv(2100);
    expect(screen.getByText('Presidente da República')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Marcar X em Candidato 2'));
    fireEvent.click(screen.getByText(/Revisar a cédula/)); await adv(100);
    expect(screen.getByText(/Candidato 2 · 12/)).toBeTruthy();
    fireEvent.click(screen.getByText(/Dobrar e pôr no envelope/)); await adv(5200 + 1600);       // dobra, envelope, lacre → scanner
    expect(screen.getByText('Scanner óptico · OVC-2026'.toUpperCase().replace('Ó', 'Ó'))).toBeTruthy();
    fireEvent.click(screen.getByText('Prefiro não arrastar: inserir a cédula')); await adv(6500); // o scanner puxa, lê e engole
    expect(h.castVote).toHaveBeenCalledTimes(1);
    expect(h.castVote.mock.calls[0]).toEqual(['e1', 'u1', 'p2||||SP']);
    expect(h.plays).toEqual(['/sounds/confirma-urna.mp3']);                                      // o som da urna, uma vez
    await adv(10_000);                                                                           // a animação final fecha sozinha
    expect(screen.getByText(/urna está/i)).toBeTruthy(); expect(screen.queryByText('Receber a cédula')).toBeNull();
    expect(h.plays.length).toBe(1);                                                              // nada de som repetido
    unmount(); render(<UrnaImpressa />);                                                         // abriu a urna de novo (ou recarregou a página)
    expect(screen.queryByText('Receber a cédula')).toBeNull(); expect(screen.getByText(/Sua cédula já está na urna/)).toBeTruthy();
  });
  it('se o banco já registra o comparecimento, a urna nem abre', () => {
    h.turnoutExists = true; render(<UrnaImpressa />);
    expect(screen.getByText(/Sua cédula já está na urna/)).toBeTruthy(); expect(screen.queryByText('Receber a cédula')).toBeNull();
  });
  it('urna fechada (fora do horário) não deixa votar', () => {
    useApuracao.setState({ phase: 'between' }); render(<UrnaImpressa />);
    expect(screen.getByText(/VOTAÇÃO ENCERRADA/)).toBeTruthy(); expect(screen.queryByText('Receber a cédula')).toBeNull();
  });
});
