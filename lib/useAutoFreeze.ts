'use client';
import { useEffect } from 'react';
import { create } from 'zustand';
import { freezePlan, refazerPlano, verifyPlan } from './actions';
import { useAuth } from './auth';
import { useApuracao } from './store';

/**
 * CONGELAMENTO AUTOMÁTICO DO PLANO — o que faz a apuração começar. Antes só rodava se um navegador de ADMIN estivesse aberto na hora (ou se o servidor tivesse o segredo
 * do banco); se nenhum dos dois acontecia, a apuração ficava em 0% para sempre e ninguém via o erro. Agora:
 *  • QUALQUER jogador logado congela o plano quando chega a hora (as regras só aceitam a PRIMEIRA gravação, depois do início da apuração, com o “salt” do relógio do servidor);
 *  • os navegadores se escalonam (sorteio de 0,5 a 5,5 s) para não disputar; quem perde a corrida só vê que o plano já existe;
 *  • se falhar, tenta de novo com espera crescente, chama o servidor (/api/freeze) e MOSTRA o motivo (ver FreezeBanner);
 *  • o admin pode desligar o modo automático (modo seguro: só admin congela) e conferir/refazer o plano no painel;
 *  • o admin confere sozinho se o plano bate com as cédulas (verifyPlan).
 */
export interface FreezeStatus { state: 'idle' | 'running' | 'ok' | 'fail'; tries: number; error?: string; verify?: { ok: boolean; votos: boolean; opiniao: boolean; detalhe: string[] }; set: (p: Partial<FreezeStatus>) => void }
export const useFreezeStatus = create<FreezeStatus>((set) => ({ state: 'idle', tries: 0, set: (p) => set(p) }));
let running = false, verifiedSalt: unknown = null;
export const friendlyFreezeError = (e: unknown) => { const m = (e as Error)?.message ?? String(e); return /permission_denied|PERMISSION/i.test(m) ? 'O banco recusou a gravação do plano (PERMISSION_DENIED). Publique o arquivo database.rules.json do projeto no Firebase (Realtime Database → Regras).' : m || 'Erro desconhecido.'; };
/** tenta congelar agora (botão do admin e o próprio hook usam) */
export async function tentarCongelar(eid: string) {
  if (running) return; running = true; const st = useFreezeStatus.getState(); st.set({ state: 'running' });
  try { await freezePlan(eid); useFreezeStatus.getState().set({ state: 'ok', error: undefined }); }
  catch (e) { const s = useFreezeStatus.getState(); s.set({ state: 'fail', tries: s.tries + 1, error: friendlyFreezeError(e) }); fetch('/api/freeze', { method: 'POST' }).catch(() => undefined); }
  finally { running = false; }
}
export async function refazerAgora(eid: string) { running = true; try { await refazerPlano(eid); verifiedSalt = null; useFreezeStatus.getState().set({ state: 'ok', error: undefined, verify: undefined }); } catch (e) { useFreezeStatus.getState().set({ state: 'fail', error: friendlyFreezeError(e) }); } finally { running = false; } }

export function useAutoFreeze(eid: string) {
  const { user, role } = useAuth(), { meta, planData, phase, now, testing } = useApuracao(), tries = useFreezeStatus((s) => s.tries);
  useEffect(() => {
    if (!user || testing || !meta || planData || (phase !== 'counting' && phase !== 'finished')) return;
    if (meta.autoFreeze === false && role !== 'admin') return; // modo seguro: só o admin congela
    const wait = tries === 0 ? (role === 'admin' ? 0 : 500 + Math.random() * 5000) : Math.min(30_000, 3000 * tries);
    const id = setTimeout(() => { if (!useApuracao.getState().planData) void tentarCongelar(eid); }, wait);
    return () => clearTimeout(id);
  }, [user, role, meta, planData, phase, eid, testing, tries, Math.floor((now || 0) / 10_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  // o admin confere, uma vez por plano, se a contagem do plano bate com as cédulas
  useEffect(() => {
    if (role !== 'admin' || testing || !planData || verifiedSalt === planData.salt) return; verifiedSalt = planData.salt;
    void verifyPlan(eid).then((v) => useFreezeStatus.getState().set({ verify: v })).catch(() => undefined);
  }, [role, planData, eid, testing]);
}
