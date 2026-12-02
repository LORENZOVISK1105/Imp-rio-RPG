import { AREA_IDS, CATALOGO, GOV_DEFAULT, defDe, efeitoAto, estadoGoverno, govShocks, movimento, necessidades, omissao, resolverDecisao, resolverOrcamento, resolverPronunciamento, resolverTriagem, situacoes, type Mandato, type Mov, type Resposta, type Area } from '../lib/jogo/governo';
import { worldAt, defaultCfg, indSeries } from '../lib/eco/world';
let fails = 0; const ok = (c: boolean, m: string, d = '') => { console.log(`${c ? '✔' : '✘'} ${m} ${d}`); if (!c) fails++; };
const T = Date.UTC(2026, 10, 10), H = 3_600_000, cfg = GOV_DEFAULT;
const pres: Mandato = { uid: 'presidente01', name: 'Ana', cargo: 'presidente', candidateId: 'a', since: T };
const gov: Mandato = { uid: 'governador01', name: 'Bia', cargo: 'governador', uf: 'SP', candidateId: 'g', since: T };
const sen: Mandato = { uid: 'senador0001', name: 'Caio', cargo: 'senador', uf: 'SP', candidateId: 's', since: T };

// 1) catálogo e geração
ok(CATALOGO.length >= 24 && CATALOGO.every((s) => s.titulo && s.texto && (s.mec !== 'decisao' || (s.opcoes?.length ?? 0) >= 2)), `catálogo com ${CATALOGO.length} situações bem formadas`);
ok(CATALOGO.filter((s) => s.mec === 'decisao').every((s) => s.opcoes!.some((o) => o.etica) || s.opcoes!.some((o) => Object.values(o.deltas).reduce((a, v) => a + v!, 0) > 0)), 'toda decisão tem pelo menos uma saída boa');
const s1 = situacoes(pres, T + 7 * 24 * H, cfg), s2 = situacoes(pres, T + 7 * 24 * H, cfg);
ok(JSON.stringify(s1) === JSON.stringify(s2) && s1.length >= 20, 'situações determinísticas: o mesmo mandato vê as mesmas situações', `${s1.length} em 7 dias`);
ok(situacoes(gov, T + 30 * H, cfg).every((x) => defDe(x.defId)!.cargos.includes('governador')) && situacoes(sen, T + 30 * H, cfg).every((x) => defDe(x.defId)!.cargos.includes('senador')), 'cada cargo só recebe situações do seu cargo');
ok(situacoes(pres, T - 1, cfg).length === 0 || situacoes(pres, T, cfg).length >= 1, 'a primeira situação chega junto com a posse');
ok(s1.some((x) => x.defId === 'orcamento-mensal') && new Set(s1.map((x) => x.id)).size === s1.length, 'orçamento periódico e ids únicos');
ok(JSON.stringify(situacoes(pres, T + 12 * H, cfg, { selic: 10, inflacao: 9, pib: 1, desemprego: 12, cambio: 5, minimo: 1500, ibov: 1 })) === JSON.stringify(situacoes(pres, T + 12 * H, cfg)), 'as situações não dependem da economia (sem ciclo: a economia depende do governo)');

// 2) resolver: boa decisão > má decisão; ética importa; omissão pune
const greve = defDe('greve-caminhoneiros')!, rb = resolverDecisao(greve, 'a'), rc = resolverDecisao(greve, 'c');
ok(rb.nota > rc.nota && rb.aprov > rc.aprov && (rb.deltas.economia ?? 0) > (rc.deltas.economia ?? 0), 'decisão boa rende mais que esperar a crise passar');
ok(resolverDecisao(defDe('falta-remedio')!, 'a').etico === true && (resolverDecisao(defDe('falta-remedio')!, 'b').deltas.integridade ?? 0) < 0, 'dispensar licitação derruba a integridade');
ok(resolverDecisao(greve, 'zzz').nota === 0, 'opção inválida não conta');
const pBom = resolverPronunciamento(defDe('pronunc-crise')!, 'Sei que muitas famílias estão assustadas. Equipes já estão nas ruas e o atendimento está garantido; vamos acompanhar cada caso de perto e apoiar quem perdeu a casa. Estamos com vocês.'), pRuim = resolverPronunciamento(defDe('pronunc-crise')!, 'VOCÊ É UM IDIOTA!!! A culpa é dos outros, eu NUNCA erro, 100% garantido!!!');
ok(pBom.aprov > 0 && pRuim.aprov < 0 && pBom.nota > pRuim.nota + 0.4, 'pronunciamento acolhedor sobe a aprovação; agressivo derruba', `${pBom.aprov} × ${pRuim.aprov}`);
const areas0 = Object.fromEntries(AREA_IDS.map((a) => [a, 50])) as Record<Area, number>; areas0.saude = 20; areas0.economia = 70;
const need = necessidades(areas0); ok(need.saude > need.economia && Math.abs(Object.values(need).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'orçamento: quem está pior precisa de mais; as fatias somam 100%');
const orcOk = resolverOrcamento(Object.fromEntries(AREA_IDS.map((a) => [a, need[a] * 100])), areas0), orcRuim = resolverOrcamento({ economia: 100 }, areas0);
ok(orcOk.nota > 0.95 && orcRuim.nota < 0.5 && (orcOk.deltas.saude ?? 0) >= (orcRuim.deltas.saude ?? 0), 'orçamento que acompanha as necessidades vence o que despeja tudo numa área');
const tri = defDe('triagem-crises')!, tOk = resolverTriagem(tri, ['i1', 'i3', 'i2', 'i4']), tRuim = resolverTriagem(tri, ['i4', 'i2', 'i3', 'i1']);
ok(tOk.nota === 1 && tRuim.nota === 0 && tOk.aprov > tRuim.aprov, 'triagem: ordem certa de urgência = nota máxima; ordem invertida = zero');
const sit = s1[0], om = omissao(sit); ok(!!om.omissao && om.aprov < 0 && Object.values(om.deltas).some((v) => v! < 0), 'omissão tem custo negativo');

// 3) ESTADO: governar × não governar
const responderTudo = (m: Mandato, now: number, bom: boolean): Resposta[] => situacoes(m, now, cfg).filter((s) => s.prazo > T).map((s) => { const d = defDe(s.defId)!; const base = d.mec === 'decisao' ? resolverDecisao(d, bom ? d.opcoes!.slice().sort((a, b) => Object.values(b.deltas).reduce((x, v) => x + v!, 0) - Object.values(a.deltas).reduce((x, v) => x + v!, 0))[0].id : d.opcoes!.slice().sort((a, b) => Object.values(a.deltas).reduce((x, v) => x + v!, 0) - Object.values(b.deltas).reduce((x, v) => x + v!, 0))[0].id) : d.mec === 'pronunciamento' ? resolverPronunciamento(d, bom ? 'Sei que muitas famílias estão preocupadas. Vamos criar 200 vagas em 90 dias, com recursos do orçamento já previsto, e acompanhar cada caso junto com vocês.' : 'IDIOTAS!!! Não é problema meu.') : d.mec === 'orcamento' ? resolverOrcamento(bom ? Object.fromEntries(AREA_IDS.map((a) => [a, 100 / 7])) : { economia: 100 }, areas0) : resolverTriagem(d, bom ? ['i1', 'i3', 'i2', 'i4'] : ['i4', 'i2', 'i3', 'i1']); return { sid: s.id, at: s.abre + H, uid: m.uid, ...base } as Resposta; });
const t30 = T + 36 * H, bom = estadoGoverno(pres, responderTudo(pres, t30, true), [], [], t30, cfg), mau = estadoGoverno(pres, responderTudo(pres, t30, false), [], [], t30, cfg), fechado = estadoGoverno(pres, [], [], [], t30, cfg);
ok(bom.aprovacao > 55 && mau.aprovacao < 45 && bom.aprovacao - mau.aprovacao > 15, 'governar bem sobe a aprovação; governar mal derruba', `${bom.aprovacao} × ${mau.aprovacao}`);
ok(fechado.aprovacao < 46 && fechado.omissoes > 0 && fechado.respondidas === 0, '✱ deixar o site fechado NÃO é neutro: as omissões derrubam o governo', `${fechado.aprovacao}% · ${fechado.omissoes} omissões`);
ok(fechado.aprovacao < bom.aprovacao && fechado.rejeicao > bom.rejeicao && Math.abs(bom.aprovacao + bom.rejeicao - 94) < 12, 'aprovação e rejeição são coerentes entre si');
const antes = estadoGoverno(pres, responderTudo(pres, T + 12 * H, true), [], [], T + 12 * H, cfg), parou = estadoGoverno(pres, responderTudo(pres, T + 12 * H, true), [], [], T + 120 * H, cfg);
ok(parou.aprovacao < antes.aprovacao - 5, 'quem governa bem e depois PARA vê a aprovação despencar (desgaste + omissões)', `${antes.aprovacao} → ${parou.aprovacao}`);
ok(estadoGoverno(gov, [], [], [], t30, cfg).aprovacao > fechado.aprovacao, 'governador sente menos que o presidente (escopo menor)');
ok(JSON.stringify(estadoGoverno(pres, [], [], [], t30, cfg)) === JSON.stringify(fechado), 'determinístico');
ok(Object.values(bom.areas).every((v) => v >= 0 && v <= 100) && bom.aprovacao <= 97 && fechado.aprovacao >= 3, 'tudo dentro dos limites');
// economia ruim também pesa
const ecoRuim = estadoGoverno(pres, responderTudo(pres, t30, true), [], [], t30, cfg, { selic: 12, inflacao: 10, pib: -1, desemprego: 13, cambio: 6, minimo: 1500, ibov: 1 }); ok(ecoRuim.aprovacao < bom.aprovacao - 5, 'inflação e desemprego altos derrubam a aprovação mesmo com bom governo');

// 4) ATOS e MOVIMENTOS
const ato = efeitoAto('Decreto: cria 500 leitos de UTI e contrata 2 mil profissionais de saúde em 90 dias, com recursos do orçamento já previsto, para reduzir a fila no hospital.', areas0, 0);
ok(ato.area === 'saude' && ato.nota > 0.4, 'o motor entende a área de um decreto', `${ato.area} ${ato.nota}`);
ok(efeitoAto('Decreto: cria 500 leitos de UTI e contrata 2 mil profissionais de saúde em 90 dias, com recursos do orçamento já previsto.', areas0, 0).nota > efeitoAto('Decreto: cria 500 leitos de UTI e contrata 2 mil profissionais de saúde em 90 dias, com recursos do orçamento já previsto.', areas0, 5).nota, 'decretar a mesma coisa de novo rende menos');
ok(efeitoAto('Decreto sobre saúde, hospital e vacina para a população', { ...areas0, saude: 95 }, 0).nota < ato.nota, 'ato numa área que já vai bem rende menos que numa área em crise');
const mv: Mov = { id: 'm1', uid: 'cid', alvo: pres.uid, tipo: 'protesto', titulo: 'Fila do SUS', motivo: 'O hospital da cidade está sem leitos e sem remédios: exigimos mais saúde, já.', area: 'saude', at: T, apoios: 0 };
const ar = { ...areas0, saude: 25 }, a0 = movimento(mv, ar, T + H), a1 = movimento({ ...mv, apoios: 9 }, ar, T + H), a2 = movimento({ ...mv, apoios: 9 }, { ...areas0, saude: 90 }, T + H), a3 = movimento({ ...mv, apoios: 9, respondida: T + 2 * H }, ar, T + 3 * H);
ok(!a0.vitoria && a1.vitoria && a1.dano > a0.dano + 3, 'movimento só “pega” quando junta apoios; aí o estrago na aprovação é real', `${a0.dano} → ${a1.dano}`);
ok(a1.dano > a2.dano && a1.legit > a2.legit, 'protesto contra uma área que vai bem tem pouca legitimidade');
ok(a3.dano < a1.dano, 'responder oficialmente ao movimento reduz o estrago');
ok(movimento({ ...mv, apoios: 9 }, ar, T + 30 * H).estado === 'vitoriosa' && movimento(mv, ar, T + 30 * H).estado === 'fracassada', 'estados do movimento: vitoriosa × fracassada depois do prazo');
const emProt = estadoGoverno(pres, responderTudo(pres, t30, true), [], [{ ...mv, apoios: 9, at: t30 - 2 * H }], t30, cfg); ok(emProt.aprovacao < bom.aprovacao - 2 && emProt.protesto > 0, 'manifestação vitoriosa derruba a aprovação do governo');

// 5) ECONOMIA: gestão vira choques no PIB, inflação e desemprego
const meses = Array.from({ length: 6 }, () => bom.areas), mesesRuim = Array.from({ length: 6 }, () => ({ ...mau.areas, economia: 20, social: 25 }));
const eco = defaultCfg(T), base = indSeries(eco, [], 8), bomS = indSeries(eco, govShocks(pres, meses, 1), 8), ruimS = indSeries(eco, govShocks(pres, mesesRuim, 1), 8);
ok(govShocks(pres, meses, 1).every((s) => /^gov-/.test(s.id) && s.month >= 1), 'choques do governo são rotulados e datados');
ok(bomS[7].pib > ruimS[7].pib && ruimS[7].desemprego > bomS[7].desemprego && ruimS[7].inflacao > bomS[7].inflacao, 'governo ruim: PIB menor, desemprego e inflação maiores que um governo bom', `PIB ${bomS[7].pib} × ${ruimS[7].pib}`);
ok(Math.abs(bomS[7].pib - base[7].pib) < 3 && worldAt(eco, govShocks(pres, meses, 1), T + 5 * 24 * H).ind.pib !== undefined, 'o mundo econômico aceita os choques do governo');
ok(govShocks(sen, mesesRuim, 1).every((s, i) => Math.abs(s.delta) <= Math.abs(govShocks(pres, mesesRuim, 1)[i]?.delta ?? 9) + 1e-9), 'senador mexe menos na economia que o presidente');
// 6) eventos que viram anúncio no Discord
import { embedDe, eventoDebate, eventosDoGoverno } from '../lib/jogo/eventos';
import { governosEm, parseGov } from '../lib/jogo/motor';
const rawGov = { mandatos: { [pres.uid]: { name: 'Ana', cargo: 'presidente', candidateId: 'a', since: T } }, gov: {}, movs: {}, apoios: {}, cfg: {} }, pg = parseGov(rawGov), tt = T + 40 * H, vv = governosEm(pg, tt);
const ev = eventosDoGoverno(vv, [], {}, tt, pg.cfg, 400 * H);
ok(ev.some((e) => e.key.startsWith('omis-')) && ev.every((e) => e.titulo && e.texto && e.key), 'o motor percebe omissões (e crises graves) e cria eventos');
ok(JSON.stringify(eventosDoGoverno(vv, [], {}, tt, pg.cfg, 400 * H).map((e) => e.key)) === JSON.stringify(ev.map((e) => e.key)) && new Set(ev.map((e) => e.key)).size === ev.length, 'as chaves dos eventos são estáveis e únicas (cada evento é anunciado uma só vez)');
const respondido: Record<string, Set<string>> = { [pres.uid]: new Set(situacoes(pres, tt, pg.cfg).map((s) => s.id)) }; ok(!eventosDoGoverno(vv, [], respondido, tt, pg.cfg, 400 * H).some((e) => e.key.startsWith('omis-')), 'situação respondida não gera omissão');
const emb = embedDe(eventoDebate('d1', 'Debate X', [{ nome: 'Ana', total: 0.81 }, { nome: 'Bia', total: 0.4 }]), 'Eleição'); ok(emb.embeds[0].description.includes('🥇 Ana — 81') && emb.embeds[0].description.includes('🥈 Bia') && emb.embeds[0].title.includes('Debate X'), 'embed do resultado do debate com o ranking');
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
