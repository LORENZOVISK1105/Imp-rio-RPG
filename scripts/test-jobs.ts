import { casosMec, cliente, melhorCusto, malha, media, ordemReal, pacientes, planilha, pontuarOrdem, pontuarPrato, pontuarRota, pontuarTroco, pratos, trechos, TRECHOS, viajantes, fiosEmbaralhados } from '../lib/eco/jobs';
import { JOBS } from '../lib/eco/catalog';
let fails = 0; const ok = (c: boolean, m: string, d = '') => { console.log(`${c ? '✔' : '✘'} ${m} ${d}`); if (!c) fails++; };
// rota
const m = malha('s1'), best = melhorCusto(m); ok(best > 0 && Number.isFinite(best), 'malha tem um caminho ótimo', `custo ${best}`);
// caminho ótimo reconstruído por força bruta simples: o ótimo dá nota 1, um desvio dá menos
const path: [number, number][] = []; { let [x, y] = m.ini; const [fx, fy] = m.fim; while (x < fx) { x++; path.push([x, y]); } while (y !== fy) { y += y < fy ? 1 : -1; path.push([x, y]); } }
ok(pontuarRota(m, path) > 0 && pontuarRota(m, path) <= 1 && pontuarRota(m, []) === 0 && pontuarRota(m, [[5, 4]]) === 0, 'rota válida pontua; vazia/pulando células = 0');
ok(JSON.stringify(malha('s1')) === JSON.stringify(m) && JSON.stringify(malha('s2')) !== JSON.stringify(m), 'malha varia por semente e é determinística');
// troco
const c = cliente('x', 0); ok(c.pagou - c.total === c.troco && c.troco > 0 && pontuarTroco(c, c.troco) === 1 && pontuarTroco(c, c.troco + 3) < 0.4 && pontuarTroco(c, 0) < 0.5, 'troco: exato = 1, errado perde muito');
for (let i = 0; i < 30; i++) { const k = cliente('y', i); if (k.troco <= 0) { ok(false, 'troco negativo'); break; } }
// mecânico
const cs = casosMec('a'); ok(cs.length === 4 && cs.every((x) => x.opcoes.length === 4 && x.certa >= 0 && new Set(x.opcoes).size === 4), 'mecânico: 4 casos, 4 opções distintas, uma certa');
// enfermagem
const ps = pacientes('a'); ok(pontuarOrdem(ordemReal(ps), ordemReal(ps)) === 1 && pontuarOrdem([...ordemReal(ps)].reverse(), ordemReal(ps)) === 0, 'triagem: ordem certa = 1, invertida = 0');
// fiscal
const vs = viajantes('k', 40); ok(vs.some((v) => v.valido) && vs.some((v) => !v.valido) && vs.every((v) => v.valido === !v.motivo), 'fiscal: mistura de válidos e inválidos, todo inválido tem motivo');
ok(vs.filter((v) => v.motivo === 'Nome diferente no bilhete.').every((v) => v.doc.nome !== v.bilhete.nome) && vs.filter((v) => v.valido).every((v) => v.doc.nome === v.bilhete.nome && v.doc.carimbo), 'fiscal: regras coerentes com os dados');
// bug hunt
ok(TRECHOS.every((t) => t.bug >= 0 && t.bug < t.linhas.length && t.dica) && trechos('z').length === 4, 'bugs: todo trecho tem a linha do erro dentro do código');
// planilha
let pOk = true; for (let i = 0; i < 12; i++) { const p = planilha('s', i); if (p.opcoes[p.certa] === undefined || new Set(p.opcoes).size !== 4) pOk = false; } ok(pOk, 'planilha: alternativas distintas e resposta presente');
const p0 = planilha('s', 0), k = p0.linhas.find((l) => p0.pergunta.includes(String(l[0])))!; ok(p0.opcoes[p0.certa] === (k.slice(1) as number[]).reduce((a, b) => a + b, 0), 'planilha: a resposta certa é a soma correta');
// fios e cozinha
const f = fiosEmbaralhados('q'); ok(f.esq.length === 4 && f.dir.length === 4 && new Set(f.esq.map((x) => x.id)).size === 4, 'fios: 4 cores dos dois lados');
const pr = pratos('z')[0]; ok(pontuarPrato(pr, pr.ponto) === 1 && pontuarPrato(pr, pr.ponto - 2500) < 0.6 && pontuarPrato(pr, pr.ponto + pr.queima + 100) === 0 && pontuarPrato(pr, pr.ponto + 900) < 0.6, 'cozinha: ponto certo = 1, cru/queimado = mal');
ok(media([1, 0]) === 0.5 && media([]) === 0, 'média');
// catálogo de empregos
ok(JOBS.length >= 12 && new Set(JOBS.map((j) => j.id)).size === JOBS.length, `catálogo com ${JOBS.length} empregos`);
const sorted = [...JOBS].sort((a, b) => a.nivel - b.nivel); ok(sorted.every((j, i) => i === 0 || j.base >= sorted[i - 1].base) && JOBS.some((j) => j.nivel === 0), 'quanto maior o nível, melhor o pagamento; há empregos para iniciantes');
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
