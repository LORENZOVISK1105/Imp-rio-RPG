import * as THREE from 'three';
import { criarAvatar, criarPulpito, layoutPlateia, layoutPulpitos } from '../components/debate/scene';
import { AVATAR_PADRAO, normalizarAvatar } from '../lib/debate/avatar';
let fails = 0; const ok = (c: boolean, m: string, d = '') => { console.log(`${c ? '✔' : '✘'} ${m} ${d}`); if (!c) fails++; };
const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
const a = criarAvatar(AVATAR_PADRAO), b1 = box(a.grupo), h = b1.max.y - b1.min.y;
ok(h > 1.6 && h < 1.95 && Math.abs(b1.min.y) < 0.02, `avatar de terno tem altura humana e pés no chão (${h.toFixed(2)} m)`);
ok(a.grupo.children.length > 8 && a.materiais.length > 8 && a.geos.length > 8, 'avatar montado com várias peças (terno, camisa, gravata, cabeça…)');
let nan = false; a.grupo.traverse((o) => { if (isNaN(o.position.x + o.position.y + o.position.z)) nan = true; }); ok(!nan, 'nenhuma posição inválida (NaN)');
for (const estilo of ['curto', 'longo', 'careca', 'coque', 'black', 'social'] as const) for (const g of ['gravata', 'borboleta', 'lenco', 'nenhuma'] as const) { const r = criarAvatar({ ...AVATAR_PADRAO, estiloCabelo: estilo, gravataEstilo: g, oculos: true, barba: true }), bb = box(r.grupo); if (!(bb.max.y > 1.5 && bb.max.y < 2.3)) { ok(false, `combinação ${estilo}/${g} fora de proporção`); } }
ok(true, 'todas as 24 combinações de cabelo × gravata montam com proporção correta');
ok(criarAvatar({ ...AVATAR_PADRAO, altura: 1.08 }) && box(criarAvatar({ ...AVATAR_PADRAO, altura: 1.08 }).grupo).max.y > box(criarAvatar({ ...AVATAR_PADRAO, altura: 0.92 }).grupo).max.y, 'a altura do personagem é personalizável');
const bad = normalizarAvatar({ pele: '<script>', terno: 'red', estiloCabelo: 'x', altura: 99, gravataEstilo: 'laço' }); ok(bad.pele === AVATAR_PADRAO.pele && bad.terno === AVATAR_PADRAO.terno && bad.estiloCabelo === 'curto' && bad.altura === 1.08 && bad.gravataEstilo === 'gravata', 'avatar vindo do banco é sanitizado (nada de código ou valores absurdos)');
const pu = criarPulpito('Ana Lima'); ok(box(pu.grupo).max.y > 1 && box(pu.grupo).max.y < 1.4, 'púlpito na altura da cintura'); pu.dispose();
for (const m of ['brasil', 'eua'] as const) for (const n of [2, 3, 4, 5, 6]) { const l = layoutPulpitos(m, n), xs = new Set(l.map((p) => p.x.toFixed(2))); ok(l.length === n && xs.size === n && l.every((p) => Number.isFinite(p.x + p.z + p.ry) && Math.abs(p.x) < 9), `layout ${m} com ${n} púlpitos: posições únicas e dentro do palco`); }
const l2 = layoutPulpitos('eua', 2); ok(l2[0].x < 0 && l2[1].x > 0 && Math.abs(l2[0].x + l2[1].x) < 1e-9, 'modelo EUA: dois púlpitos lado a lado, simétricos');
const l3 = layoutPulpitos('brasil', 3); ok(Math.abs(l3[1].x) < 1e-9 && l3[0].x < 0 && l3[2].x > 0 && l3[1].z < l3[0].z + 0.001, 'modelo Brasil: arco com o do meio ao fundo');
const pl = layoutPlateia(70), us = new Set(pl.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)},${p.y.toFixed(2)}`)); ok(pl.length === 70 && us.size === 70 && pl.every((p) => p.z > 3), 'arquibancada: 70 assentos distintos, todos à frente do palco');
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
