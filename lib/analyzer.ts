import { REGION } from './regions';
import { STATES, UFS, type UF } from './states';
import type { Candidate, Opinion } from './types';

/**
 * MOTOR DE ANÁLISE DE FATOS (roda no navegador, sem custo e sem internet). Lê o que o admin registra do servidor do Discord
 * (propostas, escândalos, apoios, debates…) em português e devolve, para cada candidato citado, quanto aquilo mexe com a opinião
 * do eleitor. Tem 5 etapas, como um analista faria:
 *   1) entidades — quais candidatos (nome, sobrenome, partido) e quais estados/regiões aparecem;
 *   2) fatos — qual família de evento é (corrupção, apoio, proposta, entrega, debate, crise…) e o peso dela;
 *   3) tom — intensificadores ("gravíssimo"), atenuantes ("suposto") e negação ("não houve") ajustam o peso;
 *   4) quem leva o quê — "X acusa Y" pesa em Y; "X apoia Y" ajuda Y; "X supera Y" ajuda X e pesa em Y;
 *   5) agregação — o efeito vira "momento" por candidato, com decaimento no tempo (fato velho esfria).
 * Opcionalmente a IA (Claude) faz a mesma leitura em /api/analisar; sem chave ela não é necessária.
 */
export interface FactEffect { id: string; delta: number; why: string }
export interface FactAnalysis {
  themes: string[]; /** tom geral -1..1 */ sentiment: number; effects: FactEffect[]; scope: { ufs: UF[]; region?: string }; summary: string; confidence: number; engine: 'local' | 'ia';
}
export interface Fact { id: string; text: string; at: number; author?: string; analysis: FactAnalysis; ignored?: boolean }

export const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
type Rule = { re: RegExp; w: number; label: string; theme: string };
const RULES: Rule[] = [
  { re: /\b(escandalo|corrupc|corrupt|propina|desvio|rachadinha|caixa 2|caixa dois|lavagem|fraude|superfaturament|mensalao|esquema|rombo)/, w: -0.85, label: 'denúncia de corrupção', theme: 'Corrupção' },
  { re: /\b(preso|prisao|prendeu|condenad|operacao da pf|operacao policial|mandado de busca|denunciad|indiciad|investigad|inquerito|processad)/, w: -0.7, label: 'problema na Justiça', theme: 'Justiça' },
  { re: /\b(gafe|polemica|fake news|mentira|mentiu|mentir|ofensa|ofendeu|machista|racista|xenofob|homofob|preconceit)/, w: -0.55, label: 'polêmica de conduta', theme: 'Conduta' },
  { re: /\b(crise|desemprego|inflacao alta|alta da inflacao|carestia|fome|apagao|greve|demissoes|recessao|aumento de imposto|aumenta imposto|mais imposto|aumentou imposto)/, w: -0.5, label: 'crise econômica associada', theme: 'Economia' },
  { re: /\b(desistiu|desistencia|renunc|abandonou a campanha|retirou a candidatura|retirou candidatura)/, w: -1, label: 'saída da disputa', theme: 'Candidatura' },
  { re: /\b(mal no debate|perdeu o debate|derrota no debate|fracasso no debate|atrapalhou-se|nervoso no debate)/, w: -0.6, label: 'desempenho ruim em debate', theme: 'Debate' },
  { re: /\b(rejeicao|rejeitad|vaiad|protesto contra|perde apoio|perdeu apoio|racha|rompe com|rompeu com)/, w: -0.4, label: 'perda de apoio', theme: 'Política' },
  { re: /\b(queda|caiu|cai |despenca|derrota)/, w: -0.35, label: 'tendência de queda', theme: 'Política' },
  { re: /\b(apoio|apoia|apoiou|endosso|endossa|endossou|alianca|aliou|declarou apoio|declara apoio|ganha apoio|recebe apoio)/, w: 0.5, label: 'apoio político', theme: 'Apoio' },
  { re: /\b(entrega|entregou|inaugur|obras?|investimento|geracao de empregos|gerou empregos|criou empregos|reducao de imposto|reduz imposto|reduziu imposto|isencao|auxilio|beneficio|aumento do salario|reajuste|bolsa)/, w: 0.5, label: 'entrega concreta', theme: 'Entregas' },
  { re: /\b(vitoria|venceu o debate|bem no debate|brilhou|destaque no debate|vai bem|cresce|sobe|avanca|lidera|disparou|recorde de aprovacao|aprovacao em alta|melhora)/, w: 0.55, label: 'bom momento', theme: 'Política' },
  { re: /\b(proposta|propoe|propos|promete|prometeu|plano de governo|programa de governo)/, w: 0.3, label: 'proposta apresentada', theme: 'Propostas' },
  { re: /\b(elogi|carisma|popular|popularidade|aclamad|ovacion|multidao|comicio lotado)/, w: 0.4, label: 'boa receptividade', theme: 'Imagem' },
];
const THEMES: [RegExp, string][] = [
  [/\b(saude|hospital|sus\b|vacina|ubs|medic|upa\b)/, 'Saúde'], [/\b(educac|escola|professor|ensino|universidade|creche)/, 'Educação'], [/\b(seguranca|policia|violencia|crime|arma|faccao|homicidio)/, 'Segurança'],
  [/\b(emprego|salario|imposto|inflacao|juros|renda|economia|preco|combustivel)/, 'Economia'], [/\b(corrup|propina|desvio|rachadinha)/, 'Corrupção'], [/\b(meio ambiente|desmatament|queimada|amazonia|clima)/, 'Meio ambiente'],
  [/\b(estrada|ponte|metro|transporte|saneamento|moradia|infraestrutura|obras?)/, 'Infraestrutura'], [/\b(auxilio|bolsa|fome|pobreza|beneficio)/, 'Social'], [/\b(aborto|religi|familia|igreja|costumes|genero)/, 'Costumes'],
];
const INTENS = /\b(muito|extremamente|gravissim|enorme|historic|bomba|brutal|devastador|escandaloso)/, MITIG = /\b(leve|pequen|possivel|suposto|supostamente|rumor|boato|talvez|alegad)/, NEG = /\b(nao|nunca|jamais|sem|nenhum|nenhuma|inexistente)\b/;
const ATTACK = /\b(acusa|acusou|ataca|atacou|critica|criticou|denuncia|denunciou|processa|processou|rebate|rebateu|chama de|chamou de)\b/, SUPPORT = /\b(apoia|apoiou|elogia|elogiou|endossa|endossou|defende|defendeu|declara apoio a|declarou apoio a)\b/, BEATS = /\b(supera|superou|vence|venceu|derrota|derrotou|ultrapassa|ultrapassou|abre vantagem sobre)\b/;
const TITLES = new Set(['delegado', 'delegada', 'coronel', 'professora', 'professor', 'doutor', 'doutora', 'major', 'capitao', 'capita', 'dr', 'dra', 'sargento', 'pastor']);
const REGIONS: [RegExp, string][] = [[/\bnordeste\b/, 'NE'], [/\bsudeste\b/, 'SE'], [/\bcentro-oeste\b|\bcentro oeste\b/, 'CO'], [/\bsul\b(?! do)/, 'S'], [/\bnorte\b(?! do)/, 'N']];

export function aliases(c: Candidate): string[] {
  const full = norm(c.name), parts = full.split(/\s+/).filter((t) => t.length >= 4 && !TITLES.has(t)), list = new Set<string>([full, ...parts]);
  return [...list].filter((a) => a.length >= 4);
}
const first = (idx: number[]) => (idx.length ? Math.min(...idx) : -1);

export function analyzeFact(text: string, candidates: Candidate[]): FactAnalysis {
  const sentences = text.split(/(?<=[.!?;\n])\s+/).map((s) => s.trim()).filter(Boolean), nt = norm(text);
  const themes = new Set<string>(), scope: FactAnalysis['scope'] = { ufs: [] };
  // estados e regiões
  UFS.forEach((uf) => { if (new RegExp(`\\b${norm(STATES[uf].name)}\\b`).test(nt) || new RegExp(`(^|[^A-Za-zÀ-ú])${uf}([^A-Za-zÀ-ú]|$)`).test(text.replace(/\b(PE|ES|TO|PA|AL|SE|DF)\b(?=\s+[a-zà-ú])/g, ' '))) scope.ufs.push(uf); });
  if (!scope.ufs.length) for (const [re, r] of REGIONS) if (re.test(nt)) { scope.region = r; break; }
  THEMES.forEach(([re, name]) => re.test(nt) && themes.add(name));

  const eff = new Map<string, { d: number; why: string[] }>(), add = (id: string, d: number, why: string) => { const e = eff.get(id) ?? { d: 0, why: [] }; e.d += d; if (!e.why.includes(why)) e.why.push(why); eff.set(id, e); };
  const pool = scope.ufs.length ? candidates : candidates; let sentTotal = 0, rulesHit = 0, mentioned = new Set<string>();
  for (const sent of sentences) {
    const ns = norm(sent), words = ns.split(/\s+/);
    // 1) quem aparece (posição no texto, para saber quem é sujeito e quem é objeto)
    const found: { c: Candidate; pos: number }[] = [];
    for (const c of pool) { const pos = first(aliases(c).map((a) => ns.indexOf(a)).filter((p) => p >= 0)); const party = new RegExp(`(^|[^A-Za-z])${c.party}([^A-Za-z]|$)`).test(sent) ? first([sent.indexOf(c.party)]) : -1; if (pos >= 0 || (party >= 0 && c.party)) found.push({ c, pos: pos >= 0 ? pos : party }); }
    // candidatos de estados diferentes com o mesmo apelido: se o texto cita um estado, fica só quem é daquele estado ou nacional
    if (!found.length) continue; found.sort((a, b) => a.pos - b.pos);
    // 2-3) tom da frase
    let s = 0, label = '';
    let strongest = 0;
    for (const r of RULES) {
      const m = r.re.exec(ns); if (!m) continue; rulesHit++; themes.add(r.theme);
      let w = r.w, lbl = r.label; const before = ns.slice(0, m.index).trim().split(/\s+/).slice(-5).join(' ');
      if (NEG.test(before)) { w *= -0.8; lbl = `sem ${lbl}`; } // negação inverte (e o texto da análise também)
      if (INTENS.test(ns)) w *= 1.35; if (MITIG.test(ns)) w *= 0.6;
      s += w; if (Math.abs(w) > strongest) { strongest = Math.abs(w); label = lbl; }
    }
    s = Math.max(-1.4, Math.min(1.4, s));
    if (!s) { if (SUPPORT.test(ns)) { s = 0.45; label = 'apoio político'; rulesHit++; } else if (BEATS.test(ns) && found.length > 1) { s = 0.6; label = 'superou o rival'; rulesHit++; } else continue; }
    sentTotal += s; found.forEach((f) => mentioned.add(f.c.id));
    // 4) quem leva o quê
    const verbIdx = (re: RegExp) => { const m = re.exec(ns); return m ? m.index : -1; };
    const atk = verbIdx(ATTACK), sup = verbIdx(SUPPORT), win = verbIdx(BEATS), subj = found.filter((f) => atk >= 0 ? f.pos < atk : sup >= 0 ? f.pos < sup : win >= 0 ? f.pos < win : false), obj = found.filter((f) => atk >= 0 ? f.pos > atk : sup >= 0 ? f.pos > sup : win >= 0 ? f.pos > win : false);
    if (found.length > 1 && (atk >= 0 || sup >= 0 || win >= 0) && subj.length && obj.length) {
      if (win >= 0) { add(subj[0].c.id, Math.abs(s) * 0.7, 'saiu na frente'); obj.forEach((o) => add(o.c.id, -Math.abs(s) * 0.5, 'ficou para trás')); }
      else if (atk >= 0) { obj.forEach((o) => add(o.c.id, -Math.abs(s || 0.5), label || 'alvo de acusação')); add(subj[0].c.id, Math.abs(s) * 0.15, 'tomou a ofensiva'); }
      else { obj.forEach((o) => add(o.c.id, Math.abs(s), label || 'recebeu apoio')); add(subj[0].c.id, Math.abs(s) * 0.2, 'articulou apoio'); }
    } else found.forEach((f, i) => add(f.c.id, s * (i === 0 ? 1 : 0.5), label));
    void words;
  }
  const effects: FactEffect[] = [...eff].map(([id, e]) => ({ id, delta: Math.round(Math.tanh(e.d * 0.9) * 100) / 100, why: e.why.join(' + ') })).filter((e) => Math.abs(e.delta) >= 0.05).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const sentiment = effects.length ? Math.round((effects.reduce((a, e) => a + e.delta, 0) / effects.length) * 100) / 100 : 0;
  const confidence = !effects.length ? 0 : Math.min(1, 0.35 + 0.2 * mentioned.size + 0.15 * Math.min(3, rulesHit));
  const byId = Object.fromEntries(candidates.map((c) => [c.id, c.name]));
  const summary = effects.length
    ? effects.slice(0, 3).map((e) => `${byId[e.id]}: ${e.delta > 0 ? '+' : ''}${Math.round(e.delta * 100)} (${e.why})`).join(' · ')
    : sentences.length && !candidates.some((c) => aliases(c).some((a) => nt.includes(a))) ? 'Nenhum candidato identificado. Cite o nome do candidato para eu medir o impacto.' : 'Fato registrado, mas sem tom claro (proposta, apoio, escândalo…). Detalhe um pouco mais.';
  return { themes: [...themes].slice(0, 4), sentiment, effects, scope, summary, confidence: Math.round(confidence * 100) / 100, engine: 'local' };
}

const HALF_LIFE_DAYS = 10;
/**
 * Junta todos os fatos no "momento" de cada candidato. Fato novo pesa tudo; a cada 10 dias ele pesa a metade.
 * tanh comprime: dez notícias boas não valem dez vezes uma. `influence` (0..1,5) é o botão do admin.
 * Fato com estado/região só mexe naquela(s) UF(s); fato sem local mexe no país todo.
 */
export function buildOpinion(facts: Fact[], now: number, influence = 1): Opinion {
  const nat: Record<string, number> = {}, loc: Partial<Record<UF, Record<string, number>>> = {}, mood: Partial<Record<UF, number>> = {};
  let natMood = 0;
  for (const f of facts) {
    if (f.ignored) continue;
    const decay = Math.pow(0.5, Math.max(0, now - f.at) / (HALF_LIFE_DAYS * 86_400_000)), { ufs, region } = f.analysis.scope;
    const target: UF[] | null = ufs.length ? ufs : region ? UFS.filter((u) => REGION[u] === region) : null;
    // humor social: fatos de tom positivo animam a população (do local, da região ou do país); negativos deprimem
    const tone = f.analysis.sentiment * decay * (f.analysis.themes.some((t) => ['Economia', 'Segurança', 'Saúde', 'Corrupção'].includes(t)) ? 1.3 : 1);
    if (!target) natMood += tone; else target.forEach((u) => (mood[u] = (mood[u] ?? 0) + tone));
    for (const e of f.analysis.effects) {
      if (!target) nat[e.id] = (nat[e.id] ?? 0) + e.delta * decay;
      else target.forEach((u) => { const m = (loc[u] ??= {}); m[e.id] = (m[e.id] ?? 0) + e.delta * decay; });
    }
  }
  const squash = (x: number) => Math.round(0.55 * Math.tanh(x * 0.7) * influence * 1000) / 1000;
  const sm = (x: number) => Math.round(Math.tanh(x * 0.9) * 1000) / 1000;
  return { national: sm(natMood), mood: Object.fromEntries(Object.entries(mood).map(([u, v]) => [u, sm(v)])) as Opinion['mood'], momentum: Object.fromEntries(Object.entries(nat).map(([k, v]) => [k, squash(v)])), byState: Object.fromEntries(Object.entries(loc).map(([u, m]) => [u, Object.fromEntries(Object.entries(m ?? {}).map(([k, v]) => [k, squash(v)]))])) as Opinion['byState'] };
}
