'use client';
import { onValue, ref } from 'firebase/database';
import { create } from 'zustand';
import { db } from './firebase';
import { ApurationEngine, countDurationMs, makeSeed } from './engine/ApurationEngine';
import { manualCountMs, type CountCfg } from './apuracaoConfig';
import type { Agenda } from './cronograma';
import type { CandOffice } from './seats';
import { generateDeputies, generatePresidents, generateRaces } from './generate';
import type { UF } from './states';
import type { Candidate, ElectionConfig, ElectionPlan, Office, Opinion, Phase, Races, Snapshot, Transfer, Weights } from './types';

/** /elections/{id}/meta — visível para quem está logado. As datas do cronograma são epoch ms. `racesJson` guarda TODAS as listas de candidatos (montadas pelo motor).
 *  Não existe "fim da apuração": só o início. O fim sai da própria contagem (ver countDurationMs). */
export interface Meta extends Agenda, CountCfg {
  /** false = modo seguro: só o admin congela o plano (padrão/ausente: qualquer jogador logado congela na hora da apuração) */ autoFreeze?: boolean;
  /** texto do selo "ELEIÇÕES ____" (o admin escreve: 2026, 2027…); vazio = ano da votação */ brandYear?: string;
  title?: string; round: 1 | 2; /** a temporada foi INICIADA pelo admin (cargos e regras travados) */ started?: number; racesJson?: string; extrasJson?: string; /** quando o motor julgou as candidaturas */ judgedAt?: number; judgeWarnings?: string;
  /** só no 2º turno: de onde vêm os votos dos eliminados e a quem cada um apoiou (o admin pode sobrescrever) */ transferJson?: string;
}
/** /elections/{id}/plan — gravado UMA vez após o fim da votação: votos reais anônimos (id → contagem) + salt (timestamp do servidor). */
export interface PlanData {
  realVotes?: Record<string, number>; fakeVotes?: Record<string, number>; opinion?: Opinion; opinionJson?: string; weights?: Weights; salt: number;
  /** contas que existiam e quantas votaram: a diferença é ABSTENÇÃO */
  stats?: { playersTotal: number; playersVoted: number; fakesTotal: number; fakesVoted: number };
  /** duração da contagem em ms, travada no plano: vem do modo manual do admin (ou do modo teste); sem ela, o motor decide pela semente */ countMs?: number;
}
/** Participação: com contas fictícias ativas, a abstenção delas reduz o comparecimento nacional. */
export function turnoutOf(stats?: PlanData['stats']): number {
  if (!stats || stats.fakesTotal <= 0) return BASE_TURNOUT;
  const total = stats.playersTotal + stats.fakesTotal, voted = stats.playersVoted + stats.fakesVoted;
  return Math.max(0.3, Math.min(0.95, BASE_TURNOUT * (total ? voted / total : 1)));
}

export const EMPTY_RACES: Races = { presidente: [], governador: {}, senador: {}, senSeats: 2 };
export const TOTAL_SECTIONS = 499_258; // urnas (seções) do país: cada uma fecha a ata das cédulas de papel antes de reportar (mesmo total do motor e dos testes)
const fix = (c: Candidate): Candidate => ({ ...c, number: c.number ?? '', party: c.party ?? '' });

export function parseRaces(m: Meta | null): Races {
  if (!m) return EMPTY_RACES;
  try {
    if (m.racesJson) {
      const r = JSON.parse(m.racesJson) as Races, map = (o: Races['governador'] | undefined) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, (v ?? []).map(fix)]));
      return { presidente: (r.presidente ?? []).map(fix), governador: map(r.governador), senador: map(r.senador), senSeats: r.senSeats === 1 ? 1 : 2, deputado: map(r.deputado) };
    }
  } catch { /* meta incompleta */ }
  return EMPTY_RACES;
}
export const ELECTORATE = 156_000_000, BASE_TURNOUT = 0.79; // eleitorado apto e comparecimento "normal" (2022: ~79%)
export const DEFAULT_WEIGHTS: Weights = { players: 0.2, fakes: 0.2 }; // o resto (60%) é a população simulada
/** Transferência de votos do 2º turno guardada na meta (null no 1º turno ou se o JSON estiver quebrado). */
export function parseTransfer(m: Meta | null | undefined): Transfer | undefined {
  if (!m || m.round !== 2 || !m.transferJson) return undefined;
  try { const t = JSON.parse(m.transferJson) as Transfer; return t && t.r1 && Array.isArray(t.elim) && t.endorsements ? t : undefined; } catch { return undefined; }
}
export const configFromMeta = (m: Meta, races: Races, countEnd: number, o: { weights?: Weights; turnout?: number; transfer?: Transfer } = {}): ElectionConfig => ({
  round: m.round, races, weights: o.weights ?? DEFAULT_WEIGHTS, electorate: ELECTORATE, turnout: o.turnout ?? BASE_TURNOUT, totalSections: TOTAL_SECTIONS, batchMs: 4000,
  schedule: { voteStart: m.voteStart, voteEnd: m.voteEnd, countStart: m.countStart, countEnd }, ...(o.transfer ? { transfer: o.transfer } : {}),
});
/** Monta o plano completo (jogadores + opinião + pesos + comparecimento) a partir do que está no banco. O FIM da contagem sai da semente: ninguém o digita. */
export function planFrom(eid: string, meta: Meta, races: Races, plan: PlanData): ElectionPlan {
  const rv = plan.realVotes ?? {}, fv = plan.fakeVotes ?? {}, seed = makeSeed(eid, rv, plan.salt, fv), countEnd = meta.countStart + (plan.countMs ?? manualCountMs(meta) ?? countDurationMs(seed));
  let opinion = plan.opinion; if (!opinion && plan.opinionJson) { try { opinion = JSON.parse(plan.opinionJson) as Opinion; } catch { /* sem opinião */ } }
  return { config: configFromMeta(meta, races, countEnd, { weights: plan.weights, turnout: turnoutOf(plan.stats), transfer: parseTransfer(meta) }), realVotes: rv, fakeVotes: fv, opinion, seed };
}
/** quais cargos existem nesta eleição (as abas só habilitam o que tem candidato) */
export const officesOf = (r: Races): Office[] => [
  ...(r.presidente.length ? (['presidente'] as const) : []),
  ...(Object.values(r.governador).some((l) => l?.length) ? (['governador'] as const) : []),
  ...(Object.values(r.senador).some((l) => l?.length) ? (['senador'] as const) : []),
];
export const candMap = (r: Races): Record<string, Candidate> => Object.fromEntries([...r.presidente, ...Object.values(r.governador).flat(), ...Object.values(r.senador).flat(), ...Object.values(r.deputado ?? {}).flat()].filter(Boolean).map((c) => [(c as Candidate).id, c as Candidate]));

export type TestMode = null | 'voto' | 'apuracao';
/** Um anúncio de TV: aparece perto do mapa, anima e SOME sozinho (nada de tela cheia atrapalhando a apuração). */
export interface Stamp { id: string; kind: 'elected' | 'runoff'; office: Office; uf?: UF; title: string; names: string; ids: string[]; early: boolean; until: number }
interface ApuracaoStore {
  meta: Meta | null; planData: PlanData | null; races: Races; cmap: Record<string, Candidate>;
  /** cargos em disputa NESTA temporada (definidos pelo admin antes de iniciar; null = ainda não definido) */ offices: CandOffice[] | null;
  engine: ApurationEngine | null; snap: Snapshot | null;
  /** Relógio do SERVIDOR (ms), atualizado a cada segundo. 0 = ainda não sincronizou. */
  now: number; phase: Phase | 'loading';
  /** Cargo mostrado (aba do header) e visão estadual: focus null = Brasil; 'SP' = mapa com zoom + painel só de SP. */
  office: Office; focus: UF | null; hover: UF | null;
  /** Modo teste do admin: roda tudo LOCALMENTE (candidatos aleatórios), sem gravar nada no banco. */
  testing: TestMode;
  /** Modo transmissão: esconde sidebar e topo para a apuração ocupar a tela (live/OBS). */
  tv: boolean; setTv: (v: boolean) => void;
  /** anúncios ativos, e até quando cada candidato / estado fica "brilhando" na tela */
  stamps: Stamp[]; flash: Record<string, number>; flashUF: Record<string, number>; pushStamps: (s: Stamp[]) => void;
  /** rodízio automático Presidente → Governadores → Senadores (só quando o admin liga) */
  auto: { on: boolean; sec: number }; setAuto: (a: Partial<{ on: boolean; sec: number }>) => void;
  setHover: (uf: UF | null) => void; setFocus: (uf: UF | null) => void; setOffice: (o: Office) => void;
  connect: (eid: string) => () => void;
  startTest: (mode: Exclude<TestMode, null>, minutes?: number) => void; stopTest: () => void;
}

/** a fase vem do relógio do servidor; o FIM da contagem só existe depois que o plano foi congelado (sai da semente) */
export const phaseOf = (m: Meta | null, engine: ApurationEngine | null, now: number): Phase | 'loading' => (!m ? 'loading' : now < m.voteStart ? 'scheduled' : now < m.voteEnd ? 'voting' : now < m.countStart ? 'between' : engine && now >= engine.config.schedule.countEnd ? 'finished' : 'counting');
// estado "ao vivo" vindo do Firebase; guardado fora da store para o modo teste poder entrar e sair sem perder nada
const live: { eid: string; offset: number; meta: Meta | null; plan: PlanData | null; offices: CandOffice[] | null; lastKey: string; apply: () => void } = { eid: '', offset: 0, meta: null, plan: null, offices: null, lastKey: '', apply: () => undefined };
let connections = 0;

/**
 * Como as peças conversam:
 *   Firebase (meta + plan + relógio) ──onValue──▶ store ──ticker 500 ms──▶ engine.at(now) ──▶ snap
 *   componentes só LEEM da store (snap, office, focus, now). A conexão é ÚNICA e global (Shell): trocar de página nunca
 *   zera a apuração na tela. Trocar de aba ou clicar num estado muda `office`/`focus` e todos reagem juntos.
 */
export const useApuracao = create<ApuracaoStore>((set, get) => {
  const apply = () => { // copia o estado "ao vivo" para a store e recalcula o engine NA HORA (sem piscar vazio)
    const { meta, plan, eid, offset } = live, races = parseRaces(meta), offices = officesOf(races), cur = get().office;
    live.lastKey = '';
    let engine: ApurationEngine | null = null, snap: Snapshot | null = null;
    if (meta && plan) {
      engine = ApurationEngine.create(planFrom(eid, meta, races, plan));
      snap = engine.at(Date.now() + offset); live.lastKey = `${snap.tick}|${snap.finished}`;
    }
    set({ meta, planData: plan, offices: live.offices, races, cmap: candMap(races), engine, snap, ...(offices.length && !offices.includes(cur) ? { office: offices[0] } : {}) });
  };
  live.apply = apply;
  return {
    meta: null, planData: null, offices: null, races: EMPTY_RACES, cmap: {}, engine: null, snap: null, now: 0, phase: 'loading', office: 'presidente', focus: null, hover: null, testing: null, tv: false,
    setTv: (tv) => set({ tv }),
    stamps: [], flash: {}, flashUF: {}, auto: { on: false, sec: 20 },
    setAuto: (a) => set((st) => ({ auto: { ...st.auto, ...a } })),
    pushStamps: (list) => set((st) => {
      const t = Date.now() + live.offset, flash = { ...st.flash }, flashUF = { ...st.flashUF };
      list.forEach((e) => { e.ids.forEach((id) => (flash[id] = t + 12_000)); if (e.uf) flashUF[e.uf] = t + 6_000; });
      return { stamps: [...st.stamps, ...list].slice(-12), flash, flashUF };
    }),
    setHover: (hover) => set({ hover }),
    setFocus: (focus) => set({ focus, hover: null }),
    setOffice: (office) => set({ office, focus: null, hover: null }),

    connect(eid) {
      if (connections++ > 0 && live.eid === eid) return () => { connections--; };
      live.eid = eid;
      const offU = onValue(ref(db, '.info/serverTimeOffset'), (s) => { live.offset = (s.val() as number) ?? 0; });
      const metaU = onValue(ref(db, `elections/${eid}/meta`), (s) => { live.meta = s.val() as Meta | null; if (!get().testing) apply(); });
      const offU2 = onValue(ref(db, `elections/${eid}/offices`), (s) => { const v = s.val() as string[] | null; live.offices = Array.isArray(v) ? (v.filter((o) => ['presidente', 'governador', 'senador', 'deputado'].includes(o)) as CandOffice[]) : null; if (!get().testing) apply(); });
      const planU = onValue(ref(db, `elections/${eid}/plan`), (s) => { live.plan = s.val() as PlanData | null; if (!get().testing) apply(); });
      const timer = setInterval(() => {
        const { meta: m, engine, phase: ph, now: prev } = get(), now = Date.now() + live.offset, patch: Partial<ApuracaoStore> = {};
        if (Math.floor(now / 1000) !== Math.floor(prev / 1000)) { patch.now = now; const st = get().stamps; if (st.some((x) => x.until <= now)) patch.stamps = st.filter((x) => x.until > now); }
        const phase = phaseOf(m, engine, now);
        if (phase !== ph) patch.phase = phase;
        if (engine) { const snap = engine.at(now), key = `${snap.tick}|${snap.finished}`; if (key !== live.lastKey) { live.lastKey = key; patch.snap = snap; } }
        if (Object.keys(patch).length) set(patch);
      }, 500);
      return () => { connections--; if (connections === 0) { offU(); metaU(); offU2(); planU(); clearInterval(timer); live.eid = ''; } };
    },

    /** TESTAR: candidatos aleatórios, janela curta e alguns "votos reais" sorteados — tudo na memória do navegador. */
    startTest(mode, minutes = 4) {
      const now = Date.now() + live.offset, seed = now, races: Races = { presidente: generatePresidents(seed, 3), ...generateRaces({ seed, govPerState: 4, senPerState: 5 }), senSeats: 2, deputado: generateDeputies(seed) };
      const D = Math.max(1, minutes) * 60_000, base = { round: 1 as const, racesJson: JSON.stringify(races), campStart: now - 7_200_000, campEnd: now - 3_700_000 };
      const meta: Meta = mode === 'voto'
        ? { ...base, title: 'TESTE · Votação', voteStart: now - 1000, voteEnd: now + 15 * 60_000, countStart: now + 15 * 60_000 }
        : { ...base, title: 'TESTE · Apuração', voteStart: now - 3_600_000, voteEnd: now - 1000, countStart: now };
      // votos "de jogadores" sorteados, só para o teste
      const rnd = (n: number, m: number) => Math.floor(Math.abs(Math.sin(seed + n * 7.3)) * 1e4) % m, players: Record<string, number> = {};
      [...races.presidente, ...Object.values(races.governador).flat(), ...Object.values(races.senador).flat()].forEach((c, i) => { if (!c) return; if (rnd(i, 10) > 4) players[c.id] = rnd(i + 3, 12); });
      players['~b:presidente'] = 2; players['~n:presidente'] = 3;
      const plan: PlanData = { realVotes: players, salt: seed, weights: DEFAULT_WEIGHTS, countMs: D, stats: { playersTotal: 12, playersVoted: 9, fakesTotal: 0, fakesVoted: 0 } };
      const eng = ApurationEngine.create(planFrom('teste', meta, races, plan));
      live.lastKey = '';
      set({ testing: mode, meta, planData: plan, races, cmap: candMap(races), engine: eng, snap: eng.at(now), office: 'presidente', focus: null, hover: null });
    },
    stopTest() { set({ testing: null, focus: null, hover: null, office: 'presidente' }); live.apply(); },
  };
});

/** Duração (s) que contadores e barras levam para rolar = intervalo entre lotes → movimento contínuo. */
export const useBatchSeconds = () => useApuracao((s) => (s.snap?.finished ? 1 : (s.engine?.config.batchMs ?? 4000) / 1000));

/** o ano mostrado no selo das eleições: o que o admin escreveu, ou o ano da votação */
export const brandYearOf = (m: Meta | null | undefined, fallbackMs: number): string => (m?.brandYear?.trim() || String(new Date(m?.voteStart ?? fallbackMs).getFullYear()));
