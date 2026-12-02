import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const snapOf = (v: unknown) => ({ val: () => v, exists: () => v !== null && v !== undefined, forEach: () => undefined });
vi.mock('firebase/database', () => ({ ref: (_: unknown, p?: string) => p ?? '', onValue: (_p: string, cb: (s: unknown) => void) => { cb(snapOf(null)); return () => undefined; }, get: async () => snapOf(null), set: async () => undefined, update: async () => undefined, remove: async () => undefined, serverTimestamp: () => 1, runTransaction: async () => ({ committed: true }), getDatabase: () => ({}), query: (r: unknown) => r, limitToLast: () => undefined, orderByChild: () => undefined, equalTo: () => undefined }));
vi.mock('@/lib/firebase', () => ({ db: {}, auth: { currentUser: { getIdToken: async () => 't' } }, ELECTION_ID: 'e1', firebaseConfig: {} }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { uid: 'u1', email: 'a@b.c', displayName: 'Lorenzo Teste', photoURL: null }, role: 'admin', loading: false, needsVerification: false, logout: async () => undefined }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ replace: () => undefined, push: () => undefined }) }));
vi.mock('@/lib/profile', async (orig) => ({ ...(await orig<typeof import('@/lib/profile')>()), useProfile: () => ({ uid: 'u1', name: 'Lorenzo Teste', handle: '@lorenzo', bio: '', photo: 'data:image/jpeg;base64,AAAA', thumb: 'data:image/jpeg;base64,AAAA', uf: 'SP', city: '', at: 1 }) }));

import { ApurationEngine } from '@/lib/engine/ApurationEngine';
import { judgeCandidacies, normalize, type Candidacy } from '@/lib/candidacy';
import { planDoc } from '@/lib/freeze';
import { candMap, planFrom, useApuracao, type Meta } from '@/lib/store';

const H = 3_600_000;
beforeAll(() => {
  class RO { observe() { /* */ } unobserve() { /* */ } disconnect() { /* */ } }
  vi.stubGlobal('ResizeObserver', RO); vi.stubGlobal('IntersectionObserver', RO);
  Object.defineProperty(window, 'matchMedia', { writable: true, value: () => ({ matches: false, addEventListener() { /* */ }, removeEventListener() { /* */ }, addListener() { /* */ }, removeListener() { /* */ } }) });
  window.HTMLElement.prototype.scrollIntoView = () => undefined;
  window.scrollTo = () => undefined;
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});
afterEach(() => cleanup());

const mkC = (i: number, o: Partial<Candidacy> = {}): Candidacy => ({ ...normalize(`uid${i}xxxxxxxx`, { office: 'presidente', number: String(10 + i), party: 'PDM', partyName: '', color: '#123456', ideology: 0, slogan: 'Lema' }, { name: `Candidato ${i}`, thumb: 'data:image/jpeg;base64,AAAA' }, 1000 + i), status: 'deferida', ...o });
function populate(stage: 'voting' | 'counting') {
  const now = Date.now(), J = judgeCandidacies([mkC(1), mkC(2), mkC(3)], 2, ['presidente']);
  const ag = stage === 'voting' ? { campStart: now - 5 * H, campEnd: now - 3 * H, voteStart: now - H, voteEnd: now + 5 * H, countStart: now + 6 * H } : { campStart: now - 9 * H, campEnd: now - 7 * H, voteStart: now - 6 * H, voteEnd: now - 4 * H, countStart: now - H };
  const meta: Meta = { round: 1, title: 'Eleição Teste', started: 1, regStart: now - 20 * H, regEnd: now - 10 * H, ...ag, racesJson: JSON.stringify(J.races), judgedAt: now - 9 * H };
  let engine = null, snap = null, plan = null;
  if (stage === 'counting') { plan = planDoc({ races: J.races, ballots: [`${J.races.presidente[0].id}|||||SP`, `${J.races.presidente[1].id}|||||SP`], playersTotal: 5, salt: 7 }); engine = ApurationEngine.create(planFrom('e1', meta, J.races, plan as never)); snap = engine.at(now); }
  useApuracao.setState({ meta, planData: plan as never, offices: ['presidente'], races: J.races, cmap: candMap(J.races), engine, snap, now, phase: stage });
}
const reset = () => useApuracao.setState({ meta: null, planData: null, offices: null, races: { presidente: [], governador: {}, senador: {}, senSeats: 2 }, cmap: {}, engine: null, snap: null, phase: 'loading' });

const pages: [string, () => Promise<{ default: React.ComponentType }>][] = [
  ['Resumo', () => import('@/app/eleicoes/page')], ['Candidatos', () => import('@/app/eleicoes/candidatos/page')], ['Candidatura', () => import('@/app/candidatura/page')], ['Campanha', () => import('@/app/campanha/page')], ['Governar', () => import('@/app/governar/page')], ['Debate', () => import('@/app/debate/page')],
  ['Calendário', () => import('@/app/temporada/calendario/page')], ['Gabinete', () => import('@/app/gabinete/page')], ['Diário', () => import('@/app/diario/page')], ['Pesquisas', () => import('@/app/eleicoes/pesquisas/page')], ['Perfil', () => import('@/app/perfil/page')], ['Admin', () => import('@/app/admin/page')], ['Urna', () => import('@/app/urna/page')],
];
describe.each([['sem evento', null], ['votação aberta', 'voting'], ['apuração em andamento', 'counting']] as const)('páginas — %s', (_n, stage) => {
  it.each(pages)('%s renderiza sem erro', async (_name, load) => {
    reset(); if (stage) populate(stage);
    const Page = (await load()).default;
    const errs: unknown[] = []; const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errs.push(a[0]); });
    await act(async () => { render(<Page />); });
    expect(document.body.textContent?.length).toBeGreaterThan(10);
    spy.mockRestore();
    const fatal = errs.filter((e) => /Cannot read|undefined|is not a function|Minified React|Objects are not valid|Hydration|Maximum update/.test(String(e)));
    expect(fatal).toEqual([]);
  });
});
describe('Admin: todas as abas abrem', () => {
  it('clica em cada aba', async () => {
    reset(); populate('counting'); const Admin = (await import('@/app/admin/page')).default;
    await act(async () => { render(<Admin />); });
    for (const t of ['Cronograma', 'Candidaturas', 'Anúncios', 'Banners ao vivo', 'Pesquisas', 'Urna & Apuração', 'Eleitores', 'Fatos', 'Acesso']) { await act(async () => { fireEvent.click(screen.getByRole('tab', { name: t })); }); expect(document.body.textContent?.length).toBeGreaterThan(50); }
  });
});
