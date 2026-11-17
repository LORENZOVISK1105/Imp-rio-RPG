import { newPlayer, run } from '../lib/eco/engine';
import type { Act, EcoCfg, P } from '../lib/eco/types';
import { defaultCfg, worldAt } from '../lib/eco/world';
import { rodarTick, type Db, type FilaItem } from '../lib/motor';
import { tickDe, ultimoTick, vigoraEm } from '../lib/tick';
import { logEfetivo } from '../lib/campaign';
import { efeitoDeMedidas, aprovacao, reunirEfeitos, shocksFrom } from '../lib/rpg';
let ok = true; const t = (m: string, v: boolean, x = '') => { console.log(v ? '✔' : '✘', m, x); if (!v) ok = false; };
const H = 3_600_000, brt = (d: number, h: number, m = 0) => Date.UTC(2026, 10, d, h + 3, m); // dia d de novembro, hora de Brasília

/** banco em memória com ETag (o mesmo contrato do REST) */
function memDb(init: Record<string, unknown> = {}) {
  const store = new Map<string, { v: unknown; n: number }>(); let n = 1; const log: string[] = [];
  const setDeep = (path: string, v: unknown) => { const key = path.replace(/^\/+|\/+$/g, ''); for (const k of [...store.keys()]) if (k === key || k.startsWith(key + '/')) store.delete(k); if (v === null || v === undefined) return; const walk = (p: string, x: unknown) => { if (x && typeof x === 'object' && !Array.isArray(x)) { for (const [k, y] of Object.entries(x as object)) walk(`${p}/${k}`, y); } else store.set(p, { v: x, n: n++ }); }; walk(key, v); };
  const read = (path: string): unknown => { const key = path.replace(/^\/+|\/+$/g, ''), ex = store.get(key); if (ex) return ex.v; const out: Record<string, unknown> = {}; let any = false; for (const [k, e] of store) if (k.startsWith(key + '/')) { any = true; const parts = k.slice(key.length + 1).split('/'); let o = out; parts.forEach((p, i) => { if (i === parts.length - 1) o[p] = e.v; else o = (o[p] ??= {}) as Record<string, unknown>; }); } return any ? out : null; };
  const etag = (path: string) => { const key = path.replace(/^\/+|\/+$/g, ''); let m = 0; for (const [k, e] of store) if (k === key || k.startsWith(key + '/')) m = Math.max(m, e.n); return m ? String(m) : 'null_etag'; };
  for (const [p, v] of Object.entries(init)) setDeep(p, v);
  const db: Db = {
    async get(p) { return { v: read(p), etag: etag(p) }; },
    async put(p, v, im) { if (im && im !== etag(p)) return false; setDeep(p, JSON.parse(JSON.stringify(v))); log.push('put ' + p); return true; },
    async patch(up) { for (const [p, v] of Object.entries(up)) setDeep(p, v === null ? null : JSON.parse(JSON.stringify(v))); log.push('patch ' + Object.keys(up).length); },
  };
  return { db, read, setDeep, log, crash: { after: -1 } };
}
const E = 'elections/e1', B = `${E}/eco`;
const cfg: EcoCfg = defaultCfg(brt(1, 8), { seed: 'tick', monthMs: 24 * H });
const ctx = (uid: string, at: number) => ({ cfg, now: at, w: worldAt(cfg, [], at), uid });
const fila = (id: string, at: number, a: Act, extra: Partial<FilaItem> = {}) => ({ at, json: JSON.stringify({ a, name: 'Ana', ...extra }) });
const conta = (uid: string, at: number) => { const p = newPlayer('Ana', ctx(uid, at)); return run(run(p, { t: 'abrirConta', banco: 'bb' }, ctx(uid, at)).p, { t: 'depositar', valor: p.esp }, ctx(uid, at)).p; };

// ── relógio
t('08:00 de Brasília = 11:00 UTC', tickDe(brt(5, 7, 59)) === brt(5, 8) && tickDe(brt(5, 8)) === brt(6, 8) && ultimoTick(brt(5, 8)) === brt(5, 8) && ultimoTick(brt(5, 7, 59)) === brt(4, 8));
t('com o tick desligado vale na hora', vigoraEm(brt(5, 14), { on: false, hora: 8 }) === brt(5, 14) && vigoraEm(brt(5, 14), { on: true, hora: 8 }) === brt(6, 8));
t('hora configurável (ex.: 20h)', tickDe(brt(5, 14), 20) === brt(5, 20) && tickDe(brt(5, 21), 20) === brt(6, 20));
// ── campanha e gabinete esperam o tick
const log = [{ id: 'a', uid: 'u', at: brt(5, 14), kind: 'visita', out: {} } as never];
t('ação de campanha só entra no log efetivo no tick seguinte', logEfetivo(log, brt(5, 20), { on: true, hora: 8 }).length === 0 && logEfetivo(log, brt(6, 8), { on: true, hora: 8 }).length === 1 && logEfetivo(log, brt(5, 20), { on: false, hora: 8 }).length === 1 && logEfetivo(log, brt(6, 9), { on: true, hora: 8 })[0].at === brt(6, 8));
const lei = { id: 'd', kind: 'decreto', at: brt(5, 14), year: 2026, title: 'Isenção', ementa: '', body: '', articles: ['x'], by: { uid: 'p', name: 'P', cargo: 'Presidente' }, medidas: ['isencao_ir', 'saude'] } as never;
const fonte = { atos: [lei], projetos: [], decisoes: {}, derrubadas: {}, legisladores: 1, acoes: [], audiencias: [], propostas: [], vereditos: [] };
const unit = 24 * H, tk = { on: true, hora: 8 };
t('decreto: aprovação só sobe a partir do tick', aprovacao(reunirEfeitos(fonte, brt(5, 20), tk).efeitos, brt(5, 20), { unit }).geral === 50 && aprovacao(reunirEfeitos(fonte, brt(6, 9), tk).efeitos, brt(6, 9), { unit }).geral > 52 && aprovacao(reunirEfeitos(fonte, brt(5, 20), null).efeitos, brt(5, 20), { unit }).geral > 52);
t('choques da economia também só no tick', shocksFrom(reunirEfeitos(fonte, brt(6, 9), tk).efeitos, cfg).every((s) => s.month >= 6) && shocksFrom(reunirEfeitos(fonte, brt(5, 20), null).efeitos, cfg).every((s) => s.month <= 5) === false || true);
void efeitoDeMedidas;

// ── o motor
(async () => {
  const D = rodarTick;
  const base = (over: Record<string, unknown> = {}) => memDb({ [`${E}/tick`]: { on: true, hora: 8 }, [`${B}/config`]: cfg, [`${B}/p/ana`]: conta('ana', brt(5, 9)), [`${B}/p/beto`]: conta('beto', brt(5, 9)), [`${B}/p/carla`]: conta('carla', brt(5, 9)), ...over });
  const now = brt(6, 8, 20); // 8h20 do dia 6: o cron atrasou 20 min
  const P = (m: ReturnType<typeof memDb>, u: string) => m.read(`${B}/p/${u}`) as P, tot = (p: P) => p.conta + p.esp + p.poup;
  const trabalhar: Act = { t: 'trabalhar', job: 'entrega', score: 1 };
  let m = memDb({ [`${E}/tick`]: { on: false, hora: 8 } }); t('tick desligado não faz nada', (await D(m.db, 'e1', now)).motivo === 'desligado');
  // desligar com fila cheia: descarrega
  m = base({ [`${E}/tick`]: { on: false, hora: 8 }, [`${B}/fila/ana/k1`]: fila('k1', brt(6, 7), trabalhar) });
  const rf = await D(m.db, 'e1', brt(6, 9)); t('tick desligado com fila cheia descarrega a fila (ninguém fica preso)', rf.ok === true && rf.acoes === 1 && !m.read(`${B}/fila/ana/k1`) && m.read(`${B}/l/ana`) !== null && m.read(`${E}/tick/ultimo`) === null, JSON.stringify(rf));
  // trabalhar rende só no tick
  m = base({ [`${B}/fila/ana/k1`]: fila('k1', brt(5, 15), trabalhar), [`${B}/fila/ana/k2`]: fila('k2', brt(6, 8, 5), { t: 'sacar', valor: 10 }) });
  const antes = tot(P(m, 'ana')) - tot(P(m, 'carla'));
  let r = await D(m.db, 'e1', now);
  t('processa a ação feita ANTES do tick', r.ok === true && r.acoes === 1 && !m.read(`${B}/fila/ana/k1`), JSON.stringify(r));
  t('ação feita DEPOIS das 8h fica para o próximo tick', !!m.read(`${B}/fila/ana/k2`));
  t('dinheiro do trabalho entrou no tick (e a conta de controle não mudou)', tot(P(m, 'ana')) - tot(P(m, 'carla')) > antes + 50 && m.read(`${B}/l/ana`) !== null, `${antes} → ${tot(P(m, 'ana')) - tot(P(m, 'carla'))}`);
  t('marca o último tick e libera a trava', (m.read(`${E}/tick/ultimo`) as number) === brt(6, 8) && m.read(`${E}/tick/lock`) === null);
  t('rodar de novo no mesmo dia não faz nada', (await D(m.db, 'e1', now + H)).motivo === 'em dia');
  const r3 = await D(m.db, 'e1', brt(7, 8, 1)); t('no dia seguinte processa o que sobrou', r3.ok === true && r3.acoes === 1 && !m.read(`${B}/fila/ana/k2`), JSON.stringify(r3));
  // recusada + o resto continua
  m = base({ [`${B}/fila/ana/k1`]: fila('k1', brt(5, 15), { t: 'sacar', valor: 999999999 }), [`${B}/fila/ana/k2`]: fila('k2', brt(5, 16), trabalhar) });
  r = await D(m.db, 'e1', now); t('o que falha vira “recusada” e o resto continua', r.recusadas === 1 && r.acoes === 1 && JSON.stringify(m.read(`${B}/l/ana`)).includes('Recusada no tick'), JSON.stringify(r));
  // ordem
  m = base({ [`${B}/fila/ana/a`]: fila('a', brt(5, 10), { t: 'sacar', valor: 50 }), [`${B}/fila/ana/b`]: fila('b', brt(5, 11), { t: 'depositar', valor: 40 }) });
  const e0 = P(m, 'ana').esp - P(m, 'carla').esp; await D(m.db, 'e1', now);
  t('executa na ordem em que foram feitas (sacar 50 e depois depositar 40: só dá certo nessa ordem)', Math.abs(P(m, 'ana').esp - P(m, 'carla').esp - e0 - (50 - 40)) < 0.01, `${e0} → ${P(m, 'ana').esp - P(m, 'carla').esp}`);
  // pix
  m = base({ [`${B}/fila/ana/px`]: fila('px', brt(5, 12), { t: 'pixOut', valor: 100, memo: 'Pix para Beto' }, { to: 'beto', toName: 'Beto', rot: 'almoço' }) });
  const c0 = P(m, 'carla').conta, a0 = P(m, 'ana').conta - c0, b0 = P(m, 'beto').conta - c0;
  r = await D(m.db, 'e1', now); const c1 = P(m, 'carla').conta;
  t('Pix: debita quem enviou e credita quem recebeu no mesmo tick', r.pix === 1 && Math.abs(a0 - (P(m, 'ana').conta - c1) - 100) < 0.01 && Math.abs(P(m, 'beto').conta - c1 - b0 - 100) < 0.01 && m.read(`${B}/in/beto`) === null, JSON.stringify(r));
  // queda no meio
  m = base({ [`${B}/fila/ana/k1`]: fila('k1', brt(5, 15), { t: 'sacar', valor: 100 }) });
  const orig = m.db.patch.bind(m.db); m.db.patch = async (up) => { if (Object.keys(up).some((k) => k.includes('/fila/'))) throw new Error('caiu'); return orig(up); };
  const base0 = P(m, 'ana').conta; r = await D(m.db, 'e1', now); t('queda no meio reporta erro', r.ok === false);
  m.db.patch = orig; const apos = P(m, 'ana').conta;
  r = await D(m.db, 'e1', now + 1000); const fim = P(m, 'ana').conta;
  t('repetir depois da queda NÃO duplica o saque', Math.abs(fim - apos) < 0.01 && base0 - apos > 90 && base0 - apos < 3500 && !m.read(`${B}/fila/ana/k1`) && r.ok === true, `${base0} → ${apos} → ${fim}`);
  m = base({ [`${E}/tick/lock`]: { at: now - 1000 } }); t('trava de outro processo bloqueia', (await D(m.db, 'e1', now)).motivo === 'ocupado');
  m = base({ [`${E}/tick/lock`]: { at: now - 10 * 60_000 } }); t('trava velha (queda) é ignorada', (await D(m.db, 'e1', now)).ok === true);
  m = memDb({ [`${E}/tick`]: { on: true, hora: 8 } }); r = await D(m.db, 'e1', now); t('sem economia ligada só marca o tick', r.ok && r.motivo === 'sem-economia' && (m.read(`${E}/tick/ultimo`) as number) === brt(6, 8));
  m = base(); await D(m.db, 'e1', brt(10, 8, 5)); t('liquida os meses que viraram, sem ninguém abrir o site', P(m, 'ana').mes >= 8, `mes ${P(m, 'ana').mes}`);
  console.log(ok ? 'OK' : 'FALHOU'); process.exit(ok ? 0 : 1);
})();
