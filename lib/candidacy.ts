import { PARTY } from './parties';
import { NUMBER_LEN, OFFICE_LABEL, type CandOffice } from './seats';
import { UFS, type UF } from './states';
import type { Candidate, Races } from './types';

/**
 * CANDIDATURA e MOTOR DE CONFIRMAÇÃO. O jogador monta a candidatura (nome e foto vêm do perfil). Quando o prazo de registro acaba, o MOTOR confere tudo
 * sozinho — foto e nome no perfil, número com os dígitos do cargo, número livre na disputa, sigla de partido coerente, estado — e monta as listas
 * oficiais da eleição (`Races`). Nenhum admin cria candidato: ele só pode forçar o julgamento ou, em último caso, indeferir/deferir à mão.
 * Tudo aqui é puro e determinístico (testável); quem grava no banco é actions.ts.
 */
export type CandStatus = 'pendente' | 'deferida' | 'indeferida' | 'retirada';
export const STATUS_LABEL: Record<CandStatus, string> = { pendente: 'EM ANÁLISE', deferida: 'DEFERIDA', indeferida: 'INDEFERIDA', retirada: 'RETIRADA' };
export interface Candidacy {
  uid: string; name: string; thumb?: string; office: CandOffice; uf?: UF; number: string;
  /** sigla (2 a 8 letras/números), nome do partido ou chapa, cor e posição política (-1 esquerda … +1 direita) */
  party: string; partyName: string; color: string; ideology: number; slogan: string; vice?: string; contact?: string;
  status: CandStatus; reason?: string; at: number; manual?: boolean;
}
export const raceKey = (c: { office: CandOffice; uf?: UF }) => (c.office === 'presidente' ? 'BR' : `${c.office}|${c.uf ?? '??'}`);
const PREFIX: Record<CandOffice, string> = { presidente: 'p', governador: 'g', senador: 's', deputado: 'd' };
export const candidateId = (c: Pick<Candidacy, 'office' | 'uf' | 'uid'>) => `${PREFIX[c.office]}-${c.office === 'presidente' ? 'BR' : c.uf}-${c.uid.slice(0, 8)}`;
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface CandidacyInput { office: CandOffice; uf?: UF | ''; number: string; party: string; partyName: string; color: string; ideology: number; slogan: string; vice?: string; contact?: string }
/** confere o formulário ANTES de enviar (a mesma regra o motor aplica depois, no julgamento) */
export function validateInput(i: CandidacyInput, profile: { name?: string; photo?: string; uf?: string } | null | undefined): string | null {
  if (!profile?.name || profile.name.trim().length < 3) return 'Preencha o nome no seu perfil antes de se candidatar.';
  if (!profile.photo) return 'Envie uma foto no seu perfil antes de se candidatar.';
  if (!(['presidente', 'governador', 'senador', 'deputado'] as string[]).includes(i.office)) return 'Escolha o cargo.';
  if (i.office !== 'presidente' && !(UFS as string[]).includes(i.uf ?? '')) return 'Escolha o estado da disputa.';
  const len = NUMBER_LEN[i.office];
  if (!new RegExp(`^[0-9]{${len}}$`).test(i.number)) return `O número de ${OFFICE_LABEL[i.office]} tem ${len} dígitos.`;
  const ac = i.party.trim().toUpperCase();
  if (!/^[A-ZÀ-Ú0-9]{2,8}$/.test(ac)) return 'A sigla do partido tem de 2 a 8 letras ou números.';
  if (!PARTY[ac] && (i.partyName.trim().length < 3 || i.partyName.trim().length > 60)) return 'Dê um nome ao seu partido ou chapa (3 a 60 caracteres).';
  if (!/^#[0-9a-fA-F]{6}$/.test(i.color)) return 'Escolha uma cor válida.';
  if (!(i.ideology >= -1 && i.ideology <= 1)) return 'A posição política vai de -1 (esquerda) a +1 (direita).';
  if (i.slogan.length > 140) return 'O lema tem no máximo 140 caracteres.';
  return null;
}
export function normalize(uid: string, i: CandidacyInput, profile: { name: string; thumb?: string }, now = Date.now()): Candidacy {
  const ac = i.party.trim().toUpperCase(), known = PARTY[ac];
  return {
    uid, name: profile.name.trim().replace(/\s+/g, ' ').slice(0, 60), ...(profile.thumb ? { thumb: profile.thumb } : {}), office: i.office, ...(i.office !== 'presidente' && i.uf ? { uf: i.uf as UF } : {}), number: i.number,
    party: ac, partyName: known ? known.name : i.partyName.trim().slice(0, 60), color: known ? known.color : i.color, ideology: known ? known.ideology : Math.max(-1, Math.min(1, i.ideology)),
    slogan: i.slogan.trim().slice(0, 140), ...(i.vice?.trim() ? { vice: i.vice.trim().slice(0, 60) } : {}), ...(i.contact?.trim() ? { contact: i.contact.trim().slice(0, 80) } : {}), status: 'pendente', at: now,
  };
}
/** próximo número livre para o cargo (sugestão: começa pelo número do partido, se for um partido conhecido) */
export function suggestNumber(office: CandOffice, party: string, taken: string[]): string {
  const len = NUMBER_LEN[office], base = PARTY[party.trim().toUpperCase()]?.number ?? '', set = new Set(taken);
  for (let i = 0; i < 10 ** len; i++) { const n = (base + String(i).padStart(Math.max(0, len - base.length), '0')).slice(0, len).padStart(len, '0'); if (!set.has(n) && n.length === len) return n; }
  return '';
}

export interface Verdict { status: CandStatus; reason?: string }
export interface Judgment { verdicts: Record<string, Verdict>; races: Races; warnings: string[]; counts: Record<CandStatus, number> }
/** minimo de candidatos para a disputa existir (o motor da apuração exige) */
export const minCands = (office: CandOffice, senSeats: 1 | 2) => (office === 'senador' ? senSeats + 1 : 2);

/**
 * O MOTOR JULGA: percorre as candidaturas na ordem de chegada e indefere o que não fecha. Candidaturas já julgadas à mão (manual) são respeitadas.
 * Depois monta as listas da eleição só com as deferidas — e avisa quais disputas não têm candidatos suficientes para acontecer.
 */
export function judgeCandidacies(list: Candidacy[], senSeats: 1 | 2 = 2, offices?: CandOffice[]): Judgment {
  const verdicts: Record<string, Verdict> = {}, taken = new Map<string, string>(), parties = new Map<string, { name: string; by: string }>();
  const ordered = list.filter((c) => c.status !== 'retirada').sort((a, b) => a.at - b.at || a.uid.localeCompare(b.uid));
  for (const c of ordered) {
    if (c.manual && (c.status === 'deferida' || c.status === 'indeferida')) { verdicts[c.uid] = { status: c.status, ...(c.reason ? { reason: c.reason } : {}) }; if (c.status === 'deferida') { taken.set(`${raceKey(c)}#${c.number}`, c.name); if (!PARTY[c.party] && !parties.has(c.party)) parties.set(c.party, { name: fold(c.partyName), by: c.name }); } continue; }
    let reason = '';
    if (offices && !offices.includes(c.office)) reason = `O cargo de ${OFFICE_LABEL[c.office]} não está em disputa nesta temporada.`;
    else if (!c.name || c.name.trim().length < 3) reason = 'Perfil sem nome.';
    else if (!c.thumb) reason = 'Perfil sem foto.';
    else if (c.office !== 'presidente' && !(UFS as string[]).includes(c.uf ?? '')) reason = 'Estado da disputa inválido.';
    else if (!new RegExp(`^[0-9]{${NUMBER_LEN[c.office]}}$`).test(c.number)) reason = `Número inválido: ${OFFICE_LABEL[c.office]} usa ${NUMBER_LEN[c.office]} dígitos.`;
    else if (taken.has(`${raceKey(c)}#${c.number}`)) reason = `O número ${c.number} já pertence a ${taken.get(`${raceKey(c)}#${c.number}`)} nesta disputa.`;
    else if (!PARTY[c.party] && parties.has(c.party) && parties.get(c.party)!.name !== fold(c.partyName)) reason = `A sigla ${c.party} já foi registrada por outro partido (${parties.get(c.party)!.by}).`;
    if (reason) { verdicts[c.uid] = { status: 'indeferida', reason }; continue; }
    taken.set(`${raceKey(c)}#${c.number}`, c.name); if (!PARTY[c.party] && !parties.has(c.party)) parties.set(c.party, { name: fold(c.partyName), by: c.name });
    verdicts[c.uid] = { status: 'deferida' };
  }
  const races: Races = { presidente: [], governador: {}, senador: {}, deputado: {}, senSeats }, warnings: string[] = [], groups = new Map<string, Candidacy[]>();
  for (const c of ordered) if (verdicts[c.uid]?.status === 'deferida') groups.set(raceKey(c), [...(groups.get(raceKey(c)) ?? []), c]);
  for (const [key, cs] of groups) {
    const office = cs[0].office, need = minCands(office, senSeats), label = `${OFFICE_LABEL[office]}${cs[0].uf ? ` · ${cs[0].uf}` : ''}`;
    if (cs.length < need) { warnings.push(`${label}: só ${cs.length} candidatura(s) deferida(s) — a disputa precisa de pelo menos ${need} e fica de fora.`); continue; }
    const cands: Candidate[] = cs.map((c) => ({ id: candidateId(c), name: c.name, number: c.number, party: c.party, color: c.color, ideology: c.ideology, uid: c.uid, ...(c.thumb ? { photo: c.thumb } : {}), ...(c.slogan ? { slogan: c.slogan } : {}), ...(c.vice ? { vice: c.vice } : {}) }));
    if (key === 'BR') races.presidente = cands; else (races[office as 'governador' | 'senador' | 'deputado'] as Partial<Record<UF, Candidate[]>>)[cs[0].uf as UF] = cands;
  }
  const counts: Record<CandStatus, number> = { pendente: 0, deferida: 0, indeferida: 0, retirada: list.filter((c) => c.status === 'retirada').length };
  Object.values(verdicts).forEach((v) => counts[v.status]++);
  return { verdicts, races, warnings, counts };
}
