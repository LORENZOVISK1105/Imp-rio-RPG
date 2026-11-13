import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ listeners: {} as Record<string, (s: { val: () => unknown }) => void>, set: vi.fn(), update: vi.fn(), role: 'admin' as string }));
vi.mock('firebase/database', () => ({ ref: (_: unknown, p: string) => p, onValue: (p: string, cb: (s: { val: () => unknown }) => void) => { h.listeners[p.replace(/^.*\//, '')] = cb; return () => undefined; }, set: (...a: unknown[]) => h.set(...a), update: (...a: unknown[]) => h.update(...a) }));
vi.mock('@/lib/firebase', () => ({ db: {}, ELECTION_ID: 'e1' }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ role: h.role }) }));
const snap = { apuradoPct: 10, sectionsCounted: 5, sections: 50, ranking: [], states: { SP: { apuradoPct: 63.2, sectionsCounted: 632, sections: 1000, races: { presidente: { ranking: [{ id: 'a', votes: 1234567, share: 0.52 }, { id: 'b', votes: 987654, share: 0.41 }] } } } } };
const cmap = { a: { id: 'a', name: 'Ana Souza', number: '13', party: 'PDM', color: '#e11d48' }, b: { id: 'b', name: 'Bruno Lima', number: '22', party: 'PL', color: '#2563eb' } };
vi.mock('@/lib/store', () => ({ useApuracao: () => ({ snap, cmap }) }));
import { LiveBanner } from '@/components/LiveBanner';

const banner = { id: 'x', nome: 'Apuração SP', at: 1, elementos: [{ k: 'apuracao', office: 'presidente', uf: 'SP', top: 2, votos: true }] };
const plays: string[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'] }); plays.length = 0; h.set.mockClear(); h.update.mockClear(); h.role = 'admin';
  class A { src: string; volume = 1; constructor(s: string) { this.src = s; } play() { plays.push(this.src); return Promise.resolve(); } }
  vi.stubGlobal('Audio', A);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const feed = () => { act(() => { h.listeners.liveCfg({ val: () => ({ showKey: 'b', hideKey: 'n', broadcast: true, soundUrl: '', armedId: 'x' }) }); h.listeners.banners({ val: () => ({ x: { json: JSON.stringify(banner) } }) }); }); };

describe('Faixa ao vivo (banner)', () => {
  it('admin: tecla sobe a faixa com a apuração de SP (foto/nome/votos/%), toca o som da urna 1x; tecla desce e toca 1x', () => {
    render(<LiveBanner />); feed();
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('region', { name: 'Faixa ao vivo' })).toBeTruthy();
    expect(screen.getByText('Apuração · São Paulo')).toBeTruthy();
    expect(screen.getByText(/63,2%/)).toBeTruthy(); expect(screen.getByText(/632 de 1\.000/)).toBeTruthy();
    expect(screen.getByText('Ana Souza')).toBeTruthy(); expect(screen.getByText(/1\.234\.567 votos/)).toBeTruthy(); expect(screen.getByText(/52,0/)).toBeTruthy();
    expect(plays).toEqual(['/sounds/confirma-urna.mp3']);
    fireEvent.keyDown(window, { key: 'b', repeat: true }); expect(plays.length).toBe(1); // segurar a tecla não repete o som
    act(() => { vi.advanceTimersByTime(1000); });
    fireEvent.keyDown(window, { key: 'n' });
    expect(plays).toEqual(['/sounds/confirma-urna.mp3', '/sounds/confirma-urna.mp3']);
    expect(h.set).toHaveBeenCalledTimes(1); expect(h.update).toHaveBeenCalledTimes(1);
    expect((h.set.mock.calls[0][1] as { visible: boolean }).visible).toBe(true); expect((h.update.mock.calls[0][1] as { visible: boolean }).visible).toBe(false);
  });
  it('não dispara enquanto o admin digita num campo', () => {
    render(<><input aria-label="campo" /><LiveBanner /></>); feed();
    fireEvent.keyDown(screen.getByLabelText('campo'), { key: 'b' });
    expect(screen.queryByRole('region', { name: 'Faixa ao vivo' })).toBeNull(); expect(plays.length).toBe(0);
  });
  it('eleitor: recebe a faixa transmitida pelo admin e ouve o som UMA vez', () => {
    h.role = 'user'; render(<LiveBanner />);
    act(() => { h.listeners.live({ val: () => ({ visible: true, seq: Date.now(), at: Date.now(), soundUrl: '', banner }) }); });
    expect(screen.getByText('Apuração · São Paulo')).toBeTruthy(); expect(plays.length).toBe(1);
    act(() => { h.listeners.live({ val: () => ({ visible: true, seq: Date.now(), at: Date.now(), soundUrl: '', banner }) }); }); // mesmo estado de novo: nada de som extra
  });
  it('sem banner armado: avisa em vez de ficar mudo', () => {
    render(<LiveBanner />); act(() => { h.listeners.liveCfg({ val: () => ({ showKey: 'b', hideKey: 'n', broadcast: false, soundUrl: '', armedId: '' }) }); });
    fireEvent.keyDown(window, { key: 'b' }); expect(screen.getByText(/Nenhum banner armado/)).toBeTruthy();
  });
});
