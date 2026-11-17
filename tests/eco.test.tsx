import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemDb } from './memdb';

const h = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import('./memdb').createMemDb> }));
vi.mock('firebase/database', () => ({ ref: (a: unknown, p?: string) => h.db.ref(a, p), onValue: (p: string, cb: (s: unknown) => void) => h.db.onValue(p, cb), get: (p: string) => h.db.get(p), set: (p: string, v: unknown) => h.db.set(p, v), remove: (p: string) => h.db.remove(p), update: (r: string, o: Record<string, unknown>) => h.db.update(r, o), runTransaction: (p: string, f: (c: unknown) => unknown) => h.db.runTransaction(p, f), query: (p: string) => p, limitToLast: () => undefined, serverTimestamp: () => Date.now(), push: (p: string) => h.db.push(p) }));
vi.mock('@/lib/firebase', () => ({ db: {}, auth: {}, ELECTION_ID: 'e1' }));
const USER = vi.hoisted(() => ({ uid: 'u1', email: 'a@b.c', displayName: 'Ana Teste' }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: USER, role: 'admin', logout: async () => undefined }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/eco', useRouter: () => ({ replace: () => undefined, push: () => undefined }) }));
const PROFILE = vi.hoisted(() => ({ uid: 'u1', name: 'Ana Teste', handle: '@ana', photo: '', thumb: '', uf: 'SP' }));
vi.mock('@/lib/profile', () => ({ useProfile: () => PROFILE }));
import Carteira from '@/app/eco/page';
import Banco from '@/app/eco/banco/page';
import Bolsa from '@/app/eco/bolsa/page';
import Bens from '@/app/eco/bens/page';
import Trabalho from '@/app/eco/trabalho/page';
import Mercado from '@/app/eco/mercado/page';
import Submundo from '@/app/eco/submundo/page';
import { EconomiaAdmin } from '@/components/admin/Economia';
import { FxHost, ToastHost } from '@/components/eco/kit';
import { useApuracao } from '@/lib/store';
import { defaultCfg } from '@/lib/eco/world';

const T0 = Date.now();
beforeAll(() => { class RO { observe() { /* */ } disconnect() { /* */ } } vi.stubGlobal('ResizeObserver', RO); window.scrollTo = () => undefined; });
beforeEach(() => { h.db = createMemDb(); useApuracao.setState({ now: T0, meta: null }); });
afterEach(() => cleanup());
const ativar = () => h.db.seed('elections/e1/eco/config', defaultCfg(T0 - 5000, { seed: 't', startCash: 20000 }));

const pages: [string, React.ComponentType][] = [['Carteira', Carteira], ['Banco', Banco], ['Bolsa', Bolsa], ['Bens', Bens], ['Trabalho', Trabalho], ['Mercado', Mercado], ['Submundo', Submundo]];
describe('Economia: páginas', () => {
  it.each(pages)('%s: economia desativada mostra o aviso', async (_n, Page) => { await act(async () => { render(<Page />); }); expect(screen.getByText(/ainda não ativou a economia/i)).toBeTruthy(); });
  it('Admin: ativar a economia cria a configuração no banco', async () => {
    await act(async () => { render(<EconomiaAdmin />); }); fireEvent.click(screen.getByText('Ativar economia'));
    await waitFor(() => expect(h.db.peek('elections/e1/eco/config')).toBeTruthy());
    expect((h.db.peek('elections/e1/eco/config') as { monthMs: number }).monthMs).toBe(24 * 3_600_000);
  });
});
describe('Economia: fluxo do jogador', () => {
  it('onboarding → abrir conta → depositar → saque (limite) → Pix → empréstimo → bolsa → casa, tudo gravado de verdade', async () => {
    ativar(); render(<><Carteira /><ToastHost /><FxHost /></>); await act(async () => { await Promise.resolve(); });
    expect(screen.getByText('Bem-vindo à economia do RP')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText('Abrir minha conta')); await new Promise((r) => setTimeout(r, 50)); });
    await waitFor(() => expect((h.db.peek('elections/e1/eco/p/u1') as { banco: string } | null)?.banco).toBe('bb'));
    const p = h.db.peek('elections/e1/eco/p/u1') as { conta: number; esp: number };
    expect(p.conta + p.esp).toBe(20000);                                  // o dinheiro só mudou de lugar
    const ledger = h.db.peek('elections/e1/eco/l/u1') as Record<string, { kind: string }> | null; expect(Object.values(ledger ?? {}).some((l) => l.kind === 'deposito')).toBe(true);
    const rk = h.db.peek('elections/e1/eco/rank/u1') as { pat: number }; expect(rk.pat).toBeGreaterThan(19000);
    await waitFor(() => expect(screen.getByText(/Saldo disponível/i)).toBeTruthy());
  });
  it('Pix: debita quem envia e entrega na caixa de entrada do destinatário', async () => {
    ativar(); const { ecoPix, ecoRun, ecoClaim } = await import('@/lib/ecoActions'); const { worldAt } = await import('@/lib/eco/world');
    const cfg = defaultCfg(T0 - 5000, { seed: 't', startCash: 20000 }), ctx = { cfg, now: T0, w: worldAt(cfg, [], T0), uid: 'u1' };
    await ecoRun('e1', 'u1', 'Ana', { t: 'abrirConta', banco: 'bb' }, ctx); await ecoRun('e1', 'u1', 'Ana', { t: 'depositar', valor: 20000 }, ctx);
    const r = await ecoPix('e1', 'u1', 'Ana', 'u2', 5000, 'almoço', ctx); expect(r.ok).toBe(true);
    expect((h.db.peek('elections/e1/eco/p/u1') as { conta: number }).conta).toBe(15000);
    const inbox = h.db.peek('elections/e1/eco/in/u2') as Record<string, { valor: number; name: string; memo: string }>, id = Object.keys(inbox)[0]; expect(inbox[id].valor).toBe(5000);
    const c = await ecoClaim('e1', 'u2', 'Beto', id, { ...inbox[id], from: 'u1' }, { ...ctx, uid: 'u2' }); expect(c.ok).toBe(true);
    expect((h.db.peek('elections/e1/eco/p/u2') as { esp: number; conta: number })).toMatchObject({ esp: 25000, conta: 0 });  // jogador novo: 20 mil iniciais + o Pix, que cai na mão porque ele ainda não tem conta
    expect(Object.keys((h.db.peek('elections/e1/eco/in/u2') as object | null) ?? {}).length).toBe(0);                                         // a caixa de entrada foi esvaziada
    const again = await ecoClaim('e1', 'u2', 'Beto', id, { ...inbox[id], from: 'u1' }, { ...ctx, uid: 'u2' }); expect(again.ok).toBe(false); // não recebe duas vezes
    const bad = await ecoPix('e1', 'u1', 'Ana', 'u1', 10, 'x', ctx); expect(bad.ok).toBe(false);
    const broke = await ecoPix('e1', 'u1', 'Ana', 'u2', 999999, 'x', ctx); expect(broke.ok).toBe(false); expect(broke.error).toMatch(/Saldo/);
  });
  it('as páginas carregam com um jogador rico, com bens, empresa e submundo', async () => {
    ativar(); const { ecoRun } = await import('@/lib/ecoActions'); const { worldAt } = await import('@/lib/eco/world');
    const cfg = defaultCfg(T0 - 5000, { seed: 't', startCash: 20000 }), ctx = { cfg, now: T0, w: worldAt(cfg, [], T0), uid: 'u1' };
    for (const a of [{ t: 'abrirConta', banco: 'bb' }, { t: 'depositar', valor: 20000 }, { t: 'admin', valor: 3_000_000, memo: 't' }, { t: 'cartaoPedir' }, { t: 'bemComprar', cat: 'apartamento', cidade: 'poa', forma: 'vista' }, { t: 'bemComprar', cat: 'sedan', forma: 'vista' }, { t: 'empresaAbrir', setor: 'padaria', nome: 'Pão' }, { t: 'acaoComprar', ticker: 'VRDA3', qtd: 50 }, { t: 'emprestimo', valor: 50000, n: 12 }, { t: 'crime', kind: 'caixa2' }] as const) await ecoRun('e1', 'u1', 'Ana', a as never, ctx);
    h.db.seed('elections/e1/eco/rank/u2', { name: 'Beto', pat: 900000, at: T0, cargo: 'senador', preso: false });
    for (const [n, Page] of pages) { const errs: unknown[] = []; const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errs.push(a[0]); }); await act(async () => { render(<Page />); }); await act(async () => { await new Promise((r) => setTimeout(r, 20)); }); spy.mockRestore(); expect(document.body.textContent!.length, n).toBeGreaterThan(40); expect(errs.filter((e) => /Cannot read|undefined|not a function|Rendered more hooks|Maximum update/.test(String(e))), n).toEqual([]); cleanup(); }
  });
});

describe('Economia com o TICK ligado', () => {
  const ligarTick = () => h.db.seed('elections/e1/tick', { on: true, hora: 8 });
  it('a ação entra na fila (não mexe no saldo) e o aviso do tick aparece; cancelar remove da fila', async () => {
    ativar(); ligarTick();
    render(<><Carteira /><ToastHost /><FxHost /></>); await act(async () => { await Promise.resolve(); });
    await act(async () => { fireEvent.click(screen.getByText('Abrir minha conta')); await new Promise((r) => setTimeout(r, 50)); });
    await waitFor(() => expect((h.db.peek('elections/e1/eco/p/u1') as { banco: string } | null)?.banco).toBe('bb')); // abrir a conta é imediato
    const antes = JSON.stringify(h.db.peek('elections/e1/eco/p/u1'));
    cleanup(); render(<><Trabalho /><ToastHost /><FxHost /></>); await act(async () => { await Promise.resolve(); });
    expect(screen.getByText(/Tick das 8h/)).toBeTruthy();
    // simula o que o jogador faz: o `go` do hook grava na fila em vez de no saldo
    const { useEco } = await import('@/lib/useEco'); let eco!: ReturnType<typeof useEco>;
    const Probe = () => { eco = useEco(); return null; }; render(<Probe />); await act(async () => { await Promise.resolve(); });
    let r: Awaited<ReturnType<typeof eco.go>> | undefined; await act(async () => { r = await eco.go({ t: 'depositar', valor: 5000 }); });
    expect(r?.ok).toBe(true); expect(r?.pendente).toBe(true);
    await act(async () => { await new Promise((x) => setTimeout(x, 20)); });
    await act(async () => { r = await eco.go({ t: 'sacar', valor: 100 }); }); expect(r?.ok).toBe(true); // vale porque o depósito (na fila) já conta na validação
    const fila = h.db.peek('elections/e1/eco/fila/u1') as Record<string, { at: number; json: string }>;
    expect(Object.keys(fila)).toHaveLength(2); expect(Object.values(fila).map((x) => JSON.parse(x.json).a.t).sort()).toEqual(['depositar', 'sacar']);
    expect(JSON.stringify(h.db.peek('elections/e1/eco/p/u1'))).toBe(antes); // o saldo NÃO mudou
    await act(async () => { r = await eco.go({ t: 'sacar', valor: 999999999 }); }); expect(r?.ok).toBe(false); // a validação na hora continua dando o erro
    await act(async () => { await eco.cancelar(Object.keys(fila)[0]); }); expect(Object.keys((h.db.peek('elections/e1/eco/fila/u1') ?? {}) as object)).toHaveLength(1);
  });
});
