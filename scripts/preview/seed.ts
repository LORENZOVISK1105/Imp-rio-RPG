/** Dados de exemplo do PREVIEW (banco em memória): uma eleição já apurada com presidente, governador, senadores e deputado de SP eleitos, economia ligada e alguns atos. */
import { ApurationEngine } from '../../lib/engine/ApurationEngine';
import { cargosFrom } from '../../lib/eco/cargos';
import { planDoc } from '../../lib/freeze';
import { generateDeputies, generatePresidents, generateRaces } from '../../lib/generate';
import { candMap, planFrom, type Meta } from '../../lib/store';
import { defaultCfg, worldAt } from '../../lib/eco/world';
import type { Races } from '../../lib/types';
import { novaAssinatura, type AcaoLog, type Audiencia, type Decisao, type Projeto, type Proposta } from '../../lib/rpg';
import { newPlayer, run } from '../../lib/eco/engine';
import { rodarTick, type Db } from '../../lib/motor';
import { ultimoTick } from '../../lib/tick';
import { __getAt, __notify, __setAt } from './firebase-database';

const E = 'elections/eleicao-impressa', H = 3_600_000;
const PEOPLE: Record<string, [string, string]> = { me: ['Lorenzo Toebe', 'SP'], pres: ['Helena Prado', 'SP'], gov1: ['Ricardo Mota', 'SP'], sen1: ['Camila Nogueira', 'SP'], sen2: ['Paulo Barros', 'SP'], dep1: ['Beatriz Amaral', 'SP'], cid1: ['Caio Veloso', 'RJ'] };
export function seed() {
  const now = Date.now(), seedN = 20261011;
  const races: Races = { presidente: generatePresidents(seedN, 3).slice(0, 2), ...generateRaces({ seed: seedN, govPerState: 3, senPerState: 3 }), senSeats: 2, deputado: generateDeputies(seedN, ['SP']) };
  [...races.presidente, ...Object.values(races.governador).flat(), ...Object.values(races.senador).flat(), ...Object.values(races.deputado ?? {}).flat()].forEach((c) => { if (c) c.uid = `npc-${c.id}`; });
  const meta: Meta = { round: 1, title: 'Eleição 2026', started: now - 80 * H, regStart: now - 90 * H, regEnd: now - 60 * H, campStart: now - 60 * H, campEnd: now - 40 * H, voteStart: now - 36 * H, voteEnd: now - 30 * H, countStart: now - 28 * H, racesJson: JSON.stringify(races), judgedAt: now - 59 * H, posse: now - 2 * H };
  const plan = planDoc({ races, ballots: [], playersTotal: 6, salt: 7 });
  const engine = ApurationEngine.create(planFrom('eleicao-impressa', meta, races, plan as never));
  const win = cargosFrom({ engine, races, cmap: candMap(races) });
  const pick = (kind: string, uf?: string, i = 0) => win.filter((w) => w.cargo.kind === kind && (!uf || w.cargo.uf === uf))[i]?.uid;
  const map: Record<string, string | undefined> = { pres: pick('presidente'), gov1: pick('governador', 'SP'), sen1: pick('senador', 'SP', 0), sen2: pick('senador', 'SP', 1), dep1: pick('deputado', 'SP', 0) };
  Object.entries(map).forEach(([mine, npc]) => { if (!npc) return; [...races.presidente, ...Object.values(races.governador).flat(), ...Object.values(races.senador).flat(), ...Object.values(races.deputado ?? {}).flat()].forEach((c) => { if (c?.uid === npc) c.uid = mine; }); });
  meta.racesJson = JSON.stringify(races);
  __setAt('admins/me', true);
  Object.entries(PEOPLE).forEach(([uid, [name, uf]]) => { __setAt(`profiles/${uid}`, { name, uf, handle: `@${uid}`, bio: '', photo: '', thumb: '', city: '', at: now }); __setAt(`directory/${uid}`, { name, handle: `@${uid}`, uf }); });
  __setAt(`${E}/meta`, meta); __setAt(`${E}/offices`, ['presidente', 'governador', 'senador', 'deputado']); __setAt(`${E}/plan`, plan);
  const pres = races.presidente.find((c) => c.uid === 'pres');
  if (pres) __setAt(`${E}/governo`, { uid: 'pres', name: PEOPLE.pres[0], office: 'Presidente', candidateId: pres.id, since: now - 2 * H });
  __setAt(`${E}/eco/config`, defaultCfg(now - 72 * H, { seed: 'preview', monthMs: 24 * H }));
  // —— Gabinete RPG de exemplo: mandatos, projetos (um pendente, um vetado, um ofício), audiência com propostas e uma ação de governo ——
  const mand = { pres: ['presidente', 'Helena Prado'], gov1: ['governador', 'Ricardo Mota'], sen1: ['senador', 'Camila Nogueira'], sen2: ['senador', 'Paulo Barros'], dep1: ['deputado', 'Beatriz Amaral'] } as const;
  Object.entries(mand).forEach(([uid, [office, name]]) => __setAt(`${E}/mandatos/${uid}`, { office, name, ...(office !== 'presidente' ? { uf: 'SP' } : {}), since: now - 2 * H }));
  const G = `${E}/gabinete`, put = (path: string, v: unknown) => __setAt(`${G}/${path}`, v);
  const proj = (id: string, uid: string, name: string, cargo: Projeto['autor']['cargo'], titulo: string, medidas: string[], at: number, tipo: Projeto['tipo'] = 'pl'): Projeto => ({ id, tipo, at, autor: { uid, name, cargo, uf: 'SP' }, titulo, ementa: 'Texto de exemplo para a demonstração do gabinete.', justificativa: 'A medida é necessária para melhorar a vida da população.', artigos: tipo === 'pl' ? ['Fica instituído o programa descrito nesta lei.', 'Esta lei entra em vigor na data de sua publicação.'] : [], medidas, assinatura: novaAssinatura(name, 'saint', at), ...(tipo === 'oficio' ? { pedido: 'Solicito verba federal para as obras de contenção de encostas no litoral.' } : {}) });
  const A = proj('p1', 'sen1', 'Camila Nogueira', 'senador', 'Lei do Passe Livre Estudantil', ['educacao', 'auxilio'], now - 5 * H), B = proj('p2', 'dep1', 'Beatriz Amaral', 'deputado', 'Lei do Teto Rígido de Gastos', ['austeridade'], now - 30 * H), C = proj('p3', 'gov1', 'Ricardo Mota', 'governador', 'Verba para contenção de encostas', ['obras'], now - 2 * H, 'oficio');
  [A, B, C].forEach((p) => put(`projetos/${p.id}`, { uid: p.autor.uid, at: p.at, json: JSON.stringify(p) }));
  const veto: Decisao = { projetoId: 'p2', at: now - 20 * H, tipo: 'vetou', razoes: 'O texto cria despesa sem indicar a fonte de receita.', assinatura: novaAssinatura('Helena Prado', 'herr', now - 20 * H), by: { uid: 'pres', name: 'Helena Prado' } };
  put('decisoes/p2', { at: veto.at, json: JSON.stringify(veto) });
  const aud: Audiencia = { id: 'a1', at: now - 2 * H, ate: now + 20 * H, tema: 'Transporte', pergunta: 'Como melhorar o transporte público?', por: { uid: 'pres', name: 'Helena Prado' } };
  put('audiencias/a1', { at: aud.at, ate: aud.ate, json: JSON.stringify(aud) });
  const pr = (uid: string, name: string, titulo: string, texto: string): Proposta => ({ id: `${uid}_1`, aud: 'a1', uid, name, uf: 'RJ', at: now - H, titulo, texto, tema: 'Transporte' });
  [pr('cid1', 'Caio Veloso', 'Tarifa zero aos domingos', 'Que o ônibus seja gratuito aos domingos para incentivar o lazer e ajudar quem trabalha em plantão.'), pr('dep1', 'Beatriz Amaral', 'Faixas exclusivas de ônibus', 'Criar faixas exclusivas nas avenidas principais para o ônibus andar mais rápido.')].forEach((p) => put(`propostas/a1/${p.id}`, { uid: p.uid, at: p.at, json: JSON.stringify(p) }));
  const ac: AcaoLog = { id: 'ac1', at: now - 3 * H, acao: 'cadeia', escolha: 'conciliador', res: 'bom', manchete: 'Presidente fala à nação e é bem recebido', by: 'pres' };
  put('canais', { json: JSON.stringify([{ id: 'c1', kind: 'discord', name: '#anúncios-rp', url: 'https://discord.com/api/webhooks/123456789/abcDEF-ghi' }]) });
  put('acoes/ac1', { uid: 'pres', at: ac.at, json: JSON.stringify(ac) });
  // —— TICK de exemplo: ligado, com a economia alinhada às 8h e um jogador com conta; `window.__tick(agora)` roda o MOTOR REAL contra este banco em memória
  const cfgEco = defaultCfg(ultimoTick(now - 72 * H), { seed: 'preview', monthMs: 24 * H });
  __setAt(`${E}/eco/config`, cfgEco); __setAt(`${E}/tick`, { on: true, hora: 8, ultimo: ultimoTick(now) - 24 * H });
  const cx = (uid: string, at: number) => ({ cfg: cfgEco, now: at, w: worldAt(cfgEco, [], at), uid });
  ['pres', 'sen1', 'me'].forEach((uid) => { let p = newPlayer(PEOPLE[uid][0], cx(uid, now - 3 * H)); p = run(p, { t: 'abrirConta', banco: 'bb' }, cx(uid, now - 3 * H)).p; p = run(p, { t: 'depositar', valor: 20000 }, cx(uid, now - 3 * H)).p; __setAt(`${E}/eco/p/${uid}`, p); });
  const dbm: Db = {
    async get(path) { const v = __getAt(path) ?? null; return { v: v === null ? null : JSON.parse(JSON.stringify(v)), etag: v === null ? 'null_etag' : JSON.stringify(v).length + ':' + JSON.stringify(v).slice(0, 80) }; },
    async put(path, v, im) { const cur = __getAt(path) ?? null, tag = cur === null ? 'null_etag' : JSON.stringify(cur).length + ':' + JSON.stringify(cur).slice(0, 80); if (im && im !== tag) return false; __setAt(path, JSON.parse(JSON.stringify(v))); __notify(path); return true; },
    async patch(up) { Object.entries(up).forEach(([k, v]) => { __setAt(k, v === null ? null : JSON.parse(JSON.stringify(v))); __notify(k); }); },
  };
  (window as unknown as { __get: (p: string) => unknown }).__get = (p) => JSON.parse(JSON.stringify(__getAt(p) ?? null));
  (window as unknown as { __tick: (agora?: number) => Promise<unknown> }).__tick = (agora = Date.now()) => rodarTick(dbm, 'eleicao-impressa', agora);
}
