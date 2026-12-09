import { readFileSync } from 'node:fs';
import { canRead, canWrite } from './rules-sim';
let fails = 0; const ok = (c: boolean, m: string) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fails++; };
const rules = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'));
const T = 1_800_000_000_000, E = 'elections/e1';
const db = (extra: Record<string, unknown> = {}, meta: Record<string, unknown> = {}) => ({ admins: { adm: true }, profiles: { u1: { uf: 'SP' } }, elections: { e1: { meta: { voteStart: T - 20_000, voteEnd: T - 10_000, countStart: T, round: 1, ...meta }, ...extra } } });
const U = { uid: 'u1' }, A = { uid: 'adm' };
const plan = { realVotes: { a: 1 }, weights: { players: 0.2, fakes: 0 }, stats: { playersTotal: 1, playersVoted: 1 }, salt: T + 5 };

// ───── 0) higiene: nada aberto demais
const raw = readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8');
const abertas: string[] = []; (function w(n: unknown, p: string) { if (n && typeof n === 'object') for (const [k, v] of Object.entries(n as Record<string, unknown>)) { if ((k === '.read' || k === '.write') && v === true) abertas.push(`${p}:${k}`); else w(v, `${p}/${k}`); } })(rules.rules, '');
ok(abertas.length === 1 && abertas[0] === '/profiles/$uid/photo:.read', `só a foto pública do perfil é aberta a todos (achei: ${abertas.join(', ') || 'nada'})`);
ok(rules.rules['.read'] === false && rules.rules['.write'] === false, 'raiz fechada por padrão');

// ───── 1) O BUG: a apuração precisa conseguir começar sozinha
ok(!canWrite(rules, { auth: null, now: T + 5, db: db(), path: `${E}/plan`, value: plan }), 'visitante anônimo não grava o plano');
ok(!canWrite(rules, { auth: U, now: T - 500, db: db(), path: `${E}/plan`, value: { ...plan, salt: T - 500 } }), 'jogador NÃO congela o plano antes da hora da apuração');
ok(canWrite(rules, { auth: U, now: T + 5, db: db(), path: `${E}/plan`, value: plan }), '✱ jogador logado congela o plano na hora da apuração (sem depender de admin com a aba aberta)');
ok(canWrite(rules, { auth: A, now: T + 5, db: db(), path: `${E}/plan`, value: plan }), 'admin também congela');
ok(!canWrite(rules, { auth: U, now: T + 5, db: db(), path: `${E}/plan`, value: { ...plan, salt: 123 } }), 'jogador não escolhe o “salt” (impede forçar a semente da apuração)');
ok(!canWrite(rules, { auth: U, now: T + 5, db: db(), path: `${E}/plan`, value: { salt: T + 5, weights: {} } }), 'plano sem “stats” é recusado (formato obrigatório)');
ok(!canWrite(rules, { auth: U, now: T + 5, db: db({ plan }), path: `${E}/plan`, value: { ...plan, realVotes: { a: 999 } } }), 'plano já gravado NÃO pode ser sobrescrito por jogador');
ok(!canWrite(rules, { auth: A, now: T + 5, db: db({ plan }), path: `${E}/plan`, value: { ...plan, realVotes: { a: 999 } } }), 'nem o admin sobrescreve (só apaga e refaz)');
ok(canWrite(rules, { auth: A, now: T + 5, db: db({ plan }), path: `${E}/plan`, value: undefined }), 'admin pode apagar o plano (emergência)');
ok(!canWrite(rules, { auth: U, now: T + 5, db: db({ plan }), path: `${E}/plan`, value: undefined }), 'jogador não apaga o plano');
ok(!canWrite(rules, { auth: U, now: T + 5, db: db({}, { autoFreeze: false }), path: `${E}/plan`, value: plan }), 'com o congelamento automático DESLIGADO pelo admin, jogador não grava');
ok(canWrite(rules, { auth: A, now: T + 5, db: db({}, { autoFreeze: false }), path: `${E}/plan`, value: plan }), '…mas o admin continua podendo');
ok(canRead(rules, { auth: U, now: T + 5, db: db({ plan }), path: `${E}/plan` }) && !canRead(rules, { auth: null, now: T + 5, db: db({ plan }), path: `${E}/plan` }), 'plano: leitura só para logados');
// o plano depende de cédulas e opinião: qualquer logado precisa LER depois do fim da votação
ok(canRead(rules, { auth: U, now: T + 5, db: db(), path: `${E}/ballots` }) && !canRead(rules, { auth: U, now: T - 15_000, db: db(), path: `${E}/ballots` }), 'cédulas: só abrem depois do fim da votação');
ok(canRead(rules, { auth: U, now: T + 5, db: db(), path: `${E}/opinion` }) && !canRead(rules, { auth: U, now: T - 15_000, db: db(), path: `${E}/opinion` }) && canRead(rules, { auth: A, now: T - 15_000, db: db(), path: `${E}/opinion` }), 'opinião: admin sempre; jogadores só depois do fim da votação');
for (const n of ['campanha', 'polls', 'approvals', 'eco/config', 'eco/shocks', 'eco/news']) ok(canRead(rules, { auth: U, now: T + 5, db: db(), path: `${E}/${n}` }), `leitura de ${n} liberada para logados (o plano precisa dela)`);

// ───── 2) votar: uma vez, só na janela, só com comparecimento registrado
const bdb = (turn = true) => db({ turnout: turn ? { u1: true } : {} });
ok(canWrite(rules, { auth: U, now: T - 15_000, db: bdb(), path: `${E}/ballots/b1`, value: 'a|g|s1|s2|SP' }), 'cédula aceita dentro da janela, com comparecimento e UF do perfil');
ok(!canWrite(rules, { auth: U, now: T - 25_000, db: bdb(), path: `${E}/ballots/b1`, value: 'a|g|s1|s2|SP' }) && !canWrite(rules, { auth: U, now: T + 5, db: bdb(), path: `${E}/ballots/b1`, value: 'a|g|s1|s2|SP' }), 'cédula recusada antes da abertura e depois do fechamento');
ok(!canWrite(rules, { auth: U, now: T - 15_000, db: bdb(false), path: `${E}/ballots/b1`, value: 'a|g|s1|s2|SP' }), 'sem registro de comparecimento não vota');
ok(!canWrite(rules, { auth: U, now: T - 15_000, db: bdb(), path: `${E}/ballots/b1`, value: 'a|g|s1|s2|RJ' }), 'a UF da cédula precisa ser a do perfil');
ok(!canWrite(rules, { auth: U, now: T - 15_000, db: db({ turnout: { u1: true }, ballots: { b1: 'x|SP' } }), path: `${E}/ballots/b1`, value: 'a|g|s1|s2|SP' }), 'cédula não se sobrescreve');
ok(!canWrite(rules, { auth: U, now: T - 15_000, db: bdb(), path: `${E}/ballots/b1`, value: 'x'.repeat(500) }), 'cédula gigante recusada');

// ───── 3) tudo que é do organizador é só do admin
for (const n of ['meta/countStart', 'polls/p1', 'approvals/a1', 'anuncios/x', 'banners/x', 'governo', 'liveCfg', 'opinion', 'eco/config']) ok(!canWrite(rules, { auth: U, now: T, db: db(), path: `${E}/${n}`, value: n === 'meta/countStart' ? 1 : { at: 1, json: '{}' } }), `jogador não escreve em ${n}`);
ok(canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/meta/countMode`, value: 'manual' }) && canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/meta/countMinutes`, value: 90 }), 'admin define a duração manual da apuração');
ok(!canWrite(rules, { auth: U, now: T, db: db(), path: 'admins/u1', value: true }) && !canWrite(rules, { auth: A, now: T, db: db(), path: 'admins/u2', value: true }), 'ninguém se promove a admin pelo app');
ok(!canWrite(rules, { auth: U, now: T, db: db(), path: 'users/other', value: { name: 'x' } }) && canWrite(rules, { auth: U, now: T, db: db(), path: 'users/u1', value: { name: 'x' } }), 'users: só o próprio dono escreve');

// ───── 4) economia: dinheiro inicial limitado (bug do “infinito”)
const cfg = (v: unknown) => ({ enabled: true, startAt: 1, seed: 's', monthMs: 86_400_000, tickMs: 30_000, startCash: v, createdAt: 1 });
ok(canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/eco/config/startCash`, value: 20_000 }) && canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/eco/config/startCash`, value: 1_000_000 }), 'dinheiro inicial 20 mil e 1 milhão: aceitos');
ok(!canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/eco/config/startCash`, value: 1e15 }) && !canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/eco/config/startCash`, value: -1 }), 'dinheiro inicial absurdo ou negativo: recusado até para o admin');
ok(!canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/eco/config`, value: cfg(1e300) }), 'config inteira com dinheiro absurdo: recusada');
const p0 = { v: 1, name: 'Bia', mes: 0, conta: 0, esp: 20_000 };
ok(canWrite(rules, { auth: U, now: T, db: db({ eco: { config: cfg(20_000) } }), path: `${E}/eco/p/u1`, value: p0 }), 'jogador novo nasce com o dinheiro inicial');
ok(!canWrite(rules, { auth: U, now: T, db: db({ eco: { config: cfg(20_000) } }), path: `${E}/eco/p/u1`, value: { ...p0, esp: 5_000_000 } }), 'jogador novo NÃO nasce milionário');
// ───── 5) governo: só o mandatário governa; cidadãos criam e apoiam movimentos, sem fraude
const gdb = (extra: Record<string, unknown> = {}) => db({ mandatos: { u1: { name: 'Ana', cargo: 'presidente', candidateId: 'a', since: T - 1000 } }, ...extra });
const logE = (now: number, t = 'r') => ({ at: now, t, json: '{"sid":"x","nota":1,"deltas":{},"aprov":1}' });
ok(canWrite(rules, { auth: U, now: T, db: gdb(), path: `${E}/gov/u1/l1`, value: logE(T) }), 'o governante registra a sua resposta');
ok(!canWrite(rules, { auth: { uid: 'u2' }, now: T, db: gdb(), path: `${E}/gov/u1/l1`, value: logE(T) }), 'outro jogador NÃO responde pelo governante');
ok(!canWrite(rules, { auth: U, now: T, db: db(), path: `${E}/gov/u1/l1`, value: logE(T) }), 'sem mandato não há o que governar');
ok(!canWrite(rules, { auth: U, now: T, db: gdb(), path: `${E}/gov/u1/l1`, value: logE(T - 99999) }), 'a hora da ação é a do servidor (ninguém retroage ações)');
ok(!canWrite(rules, { auth: U, now: T, db: gdb({ gov: { u1: { l1: logE(T) } } }), path: `${E}/gov/u1/l1`, value: logE(T) }), 'resposta registrada não se reescreve');
ok(!canWrite(rules, { auth: U, now: T, db: gdb(), path: `${E}/mandatos/u1`, value: { name: 'x', cargo: 'presidente', candidateId: 'a', since: T } }) && canWrite(rules, { auth: A, now: T, db: gdb(), path: `${E}/mandatos/u9`, value: { name: 'x', cargo: 'governador', candidateId: 'a', since: T } }), 'só o admin dá posse');
const mv = { uid: 'u1', at: T, json: '{"id":"m1"}' };
ok(canWrite(rules, { auth: U, now: T, db: gdb(), path: `${E}/movs/m1`, value: mv }) && !canWrite(rules, { auth: { uid: 'u2' }, now: T, db: gdb(), path: `${E}/movs/m1`, value: mv }), 'cidadão cria movimento em seu próprio nome (não no de outro)');
ok(!canWrite(rules, { auth: U, now: T, db: gdb({ movs: { m1: mv } }), path: `${E}/movs/m1`, value: { ...mv, json: '{"id":"m1","apoios":999}' } }), 'movimento criado não pode ser editado (nem inflado)');
const mdb = gdb({ movs: { m1: mv } });
ok(canWrite(rules, { auth: { uid: 'u2' }, now: T, db: mdb, path: `${E}/movsApoios/m1/u2`, value: T }), 'cidadão apoia um movimento');
ok(!canWrite(rules, { auth: { uid: 'u2' }, now: T, db: mdb, path: `${E}/movsApoios/m1/u3`, value: T }), '…mas não apoia em nome de outra pessoa');
ok(!canWrite(rules, { auth: { uid: 'u2' }, now: T, db: gdb({ movs: { m1: mv }, movsApoios: { m1: { u2: T - 5 } } }), path: `${E}/movsApoios/m1/u2`, value: T }), 'cada pessoa apoia uma vez só');
ok(!canWrite(rules, { auth: { uid: 'u2' }, now: T, db: mdb, path: `${E}/movsApoios/zzz/u2`, value: T }), 'não se apoia movimento que não existe');
ok(canWrite(rules, { auth: A, now: T, db: gdb({ movs: { m1: mv } }), path: `${E}/movs/m1`, value: undefined }), 'admin pode encerrar um movimento');
ok(canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/govcfg`, value: { turnoMs: 6 * 3_600_000, prazoTurnos: 3, ativo: true } }) && !canWrite(rules, { auth: A, now: T, db: db(), path: `${E}/govcfg`, value: { turnoMs: 1, prazoTurnos: 3, ativo: true } }), 'ritmo do governo: admin configura, dentro de limites');
// ───── 6) debate: púlpito, vez de falar, votos, reações
const D = `${E}/debates/d1`, st = { idx: 3, inicio: T - 5000, fase: 'andando', seed: 'd1' }, ddb = (extra: Record<string, unknown> = {}) => db({ debates: { d1: { state: st, slots: { 0: { uid: 'u1', name: 'Ana', at: T - 1000 }, 1: { uid: 'u2', name: 'Bia', at: T - 900 } }, ...extra } } });
const U2 = { uid: 'u2' }, U3 = { uid: 'u3' };
ok(canWrite(rules, { auth: A, now: T, db: db(), path: `${D}/cfg`, value: { json: '{}' } }) && !canWrite(rules, { auth: U, now: T, db: db(), path: `${D}/cfg`, value: { json: '{}' } }), 'só o admin configura o debate');
ok(canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/slots/2`, value: { uid: 'u3', name: 'Caio', at: T } }), 'jogador toma um púlpito livre');
ok(!canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/slots/0`, value: { uid: 'u3', name: 'Caio', at: T } }), 'não toma o púlpito de outro');
ok(!canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/slots/2`, value: { uid: 'u1', name: 'Ana', at: T } }), 'não ocupa o púlpito em nome de outra pessoa');
ok(!canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/slots/9`, value: { uid: 'u3', name: 'Caio', at: T } }), 'só existem púlpitos de 0 a 5');
ok(canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/slots/0`, value: undefined }) && !canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/slots/0`, value: undefined }), 'só o dono (ou o admin) sai do púlpito');
const nxt = { ...st, idx: 4, inicio: T };
ok(canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/state`, value: nxt }), 'quem está no púlpito avança a etapa vencida (o debate não trava sem admin)');
ok(!canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/state`, value: nxt }), 'a plateia não mexe no estado do debate');
ok(!canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/state`, value: { ...nxt, idx: 9 } }) && !canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/state`, value: { ...nxt, inicio: T - 99999 } }) && !canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/state`, value: { ...nxt, fase: 'fim' } }), 'participante só avança UMA etapa, com a hora do servidor, sem pular ou encerrar');
ok(canWrite(rules, { auth: A, now: T, db: ddb(), path: `${D}/state`, value: { ...st, idx: 7, fase: 'pausado', inicio: T } }), 'o admin controla tudo (pular, pausar)');
const fala = { idx: 3, slot: '0', uid: 'u1', json: '{"texto":"oi","seg":60,"usado":30}' };
ok(canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/falas/3-0`, value: fala }), 'o candidato registra a própria fala');
ok(!canWrite(rules, { auth: U2, now: T, db: ddb(), path: `${D}/falas/3-0`, value: fala }) && !canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/falas/3-1`, value: { ...fala, slot: '1' } }), 'ninguém escreve a fala de outro nem no púlpito alheio');
ok(!canWrite(rules, { auth: U, now: T, db: ddb({ falas: { '3-0': fala } }), path: `${D}/falas/3-0`, value: { ...fala, json: '{"texto":"trocado"}' } }), 'fala registrada não se reescreve');
ok(canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/votos/0/u3`, value: 1 }) && !canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/votos/0/u2`, value: 1 }) && !canWrite(rules, { auth: U3, now: T, db: ddb({ votos: { 0: { u3: 0 } } }), path: `${D}/votos/0/u3`, value: 1 }) && !canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/votos/0/u3`, value: 9 }), 'voto da plateia: um por pessoa por rodada, em nome próprio, púlpito de 0 a 5');
ok(canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/reacoes/r1`, value: { uid: 'u3', e: '👏', at: T } }) && !canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/reacoes/r1`, value: { uid: 'u2', e: '👏', at: T } }), 'reação em nome próprio');
ok(canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/aud/u3`, value: { name: 'Caio', at: T } }) && !canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/aud/u2`, value: { name: 'x', at: T } }), 'presença da plateia só em nome próprio');
ok(canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/live/0`, value: { t: 'legenda', at: T } }) && !canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${D}/live/0`, value: { t: 'legenda', at: T } }), 'legenda ao vivo só de quem está no púlpito');
ok(!canWrite(rules, { auth: U, now: T, db: ddb(), path: `${D}/resultado`, value: { json: '{}' } }) && canWrite(rules, { auth: A, now: T, db: ddb(), path: `${D}/resultado`, value: { json: '{}' } }), 'só o admin grava o resultado');
ok(canWrite(rules, { auth: U, now: T, db: ddb(), path: `${E}/rtc/d1/u1/u3/offer`, value: 'sdp' }) && !canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${E}/rtc/d1/u1/u3/offer`, value: 'sdp' }) && canWrite(rules, { auth: U3, now: T, db: ddb(), path: `${E}/rtc/d1/u1/u3/answer`, value: 'sdp' }) && !canWrite(rules, { auth: U, now: T, db: ddb(), path: `${E}/rtc/d1/u1/u3/answer`, value: 'sdp' }), 'voz: só o orador envia a oferta e só o ouvinte responde');
ok(canRead(rules, { auth: U, now: T, db: ddb(), path: `${E}/rtc/d1/u1/u3` }) && canRead(rules, { auth: U3, now: T, db: ddb(), path: `${E}/rtc/d1/u1/u3` }) && !canRead(rules, { auth: U2, now: T, db: ddb(), path: `${E}/rtc/d1/u1/u3` }), 'sinalização de voz só é lida pelos dois lados');
ok(canWrite(rules, { auth: U, now: T, db: ddb(), path: `${E}/avatares/u1`, value: { json: '{}' } }) && !canWrite(rules, { auth: U, now: T, db: ddb(), path: `${E}/avatares/u2`, value: { json: '{}' } }), 'cada um personaliza só o próprio avatar');
// ───── PESQUISAS: o admin apaga tudo (pesquisa publicada, aprovação e questionário com respostas); jogador não apaga nada
{
  const pdb = () => db({ polls: { p1: { at: 1, json: '{}' } }, approvals: { a1: { at: 1, json: '{}' } }, pesquisas: { lista: { s1: { at: 1, opens: 1, closes: 2, json: '{}' } }, respostas: { s1: { u1: { json: '{}' } } }, participantes: { s1: { u1: true } } } });
  for (const p of ['polls/p1', 'approvals/a1', 'pesquisas/lista/s1', 'pesquisas/respostas/s1', 'pesquisas/participantes/s1']) { ok(canWrite(rules, { auth: A, now: T + 5, db: pdb(), path: `${E}/${p}`, value: undefined }), `admin apaga ${p}`); ok(!canWrite(rules, { auth: U, now: T + 5, db: pdb(), path: `${E}/${p}`, value: undefined }), `jogador não apaga ${p}`); }
}
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
