import * as THREE from 'three';
import { normalizarAvatar, type AvatarCfg } from '@/lib/debate/avatar';

/**
 * CENA 3D DO DEBATE (three.js). Palco no estilo brasileiro (púlpitos em arco) ou americano (dois púlpitos lado a lado), parede de LED com o cronômetro e a pergunta,
 * personagens de terno (personalizáveis), plateia em arquibancada e reações flutuando. Tudo feito com formas simples (leve para celular).
 * Os construtores (`criarAvatar`, `criarPulpito`, `layoutPulpitos`) são puros em relação ao DOM e testados em Node.
 */
const M = {
  lambert: (c: string) => new THREE.MeshLambertMaterial({ color: c }),
};
export interface PessoaCena { id: string; nome: string; av?: AvatarCfg }
export interface TelaCena { titulo: string; etapa: string; falante: string; pergunta: string; restante: number; total: number; fase: 'lobby' | 'andando' | 'pausado' | 'fim'; legenda?: string }
export type CameraModo = 'auto' | 'palco' | 'plateia' | 'orador';

export interface AvatarRig { grupo: THREE.Group; cabeca: THREE.Group; boca: THREE.Mesh; bracoE: THREE.Group; bracoD: THREE.Group; tronco: THREE.Mesh; materiais: THREE.Material[]; geos: THREE.BufferGeometry[] }
/** um personagem de terno, em pé, com ~1,75 m. Origem nos pés, olhando para +Z. */
export function criarAvatar(cfgIn?: unknown): AvatarRig {
  const a = normalizarAvatar(cfgIn), g = new THREE.Group(), mats: THREE.Material[] = [], geos: THREE.BufferGeometry[] = [];
  const mat = (c: string) => { const m = M.lambert(c); mats.push(m); return m; }, geo = <T extends THREE.BufferGeometry>(x: T) => { geos.push(x); return x; };
  const mesh = (gm: THREE.BufferGeometry, c: string, p: [number, number, number] = [0, 0, 0]) => { const m = new THREE.Mesh(geo(gm), mat(c)); m.position.set(...p); return m; };
  g.scale.setScalar(a.altura);
  const pernas = new THREE.Group(); pernas.add(mesh(new THREE.BoxGeometry(0.17, 0.82, 0.2), a.terno, [-0.1, 0.41, 0]), mesh(new THREE.BoxGeometry(0.17, 0.82, 0.2), a.terno, [0.1, 0.41, 0]), mesh(new THREE.BoxGeometry(0.19, 0.07, 0.3), '#0b0b0b', [-0.1, 0.035, 0.05]), mesh(new THREE.BoxGeometry(0.19, 0.07, 0.3), '#0b0b0b', [0.1, 0.035, 0.05])); g.add(pernas);
  const tronco = mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), a.terno, [0, 1.13, 0]); g.add(tronco);
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.5, 0.02), a.camisa, [0, 1.15, 0.135]));
  if (a.gravataEstilo === 'gravata') { g.add(mesh(new THREE.BoxGeometry(0.06, 0.34, 0.02), a.gravata, [0, 1.12, 0.15]), mesh(new THREE.BoxGeometry(0.075, 0.06, 0.025), a.gravata, [0, 1.3, 0.152])); }
  else if (a.gravataEstilo === 'borboleta') { const l = mesh(new THREE.ConeGeometry(0.05, 0.07, 3), a.gravata, [-0.05, 1.31, 0.152]); l.rotation.z = Math.PI / 2; const r = mesh(new THREE.ConeGeometry(0.05, 0.07, 3), a.gravata, [0.05, 1.31, 0.152]); r.rotation.z = -Math.PI / 2; g.add(l, r, mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), a.gravata, [0, 1.31, 0.152])); }
  else if (a.gravataEstilo === 'lenco') g.add(mesh(new THREE.BoxGeometry(0.07, 0.05, 0.02), a.gravata, [0.15, 1.3, 0.14]));
  if (a.pin) g.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), '#facc15', [-0.14, 1.3, 0.14]));
  const mkBraco = (x: number) => { const b = new THREE.Group(); b.position.set(x, 1.38, 0); b.add(mesh(new THREE.BoxGeometry(0.12, 0.56, 0.14), a.terno, [0, -0.28, 0]), mesh(new THREE.SphereGeometry(0.06, 10, 8), a.pele, [0, -0.6, 0])); return b; };
  const bracoE = mkBraco(-0.3), bracoD = mkBraco(0.3); g.add(bracoE, bracoD);
  const pescoco = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), a.pele, [0, 1.5, 0]); g.add(pescoco);
  const cabeca = new THREE.Group(); cabeca.position.set(0, 1.68, 0); g.add(cabeca);
  cabeca.add(mesh(new THREE.SphereGeometry(0.135, 20, 16), a.pele));
  cabeca.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), '#111', [-0.05, 0.02, 0.122]), mesh(new THREE.SphereGeometry(0.018, 8, 6), '#111', [0.05, 0.02, 0.122]), mesh(new THREE.BoxGeometry(0.03, 0.045, 0.03), a.pele, [0, -0.015, 0.135]));
  const boca = mesh(new THREE.BoxGeometry(0.07, 0.012, 0.02), '#5b1a1a', [0, -0.065, 0.128]); cabeca.add(boca);
  const cab = (gm: THREE.BufferGeometry, p: [number, number, number]) => cabeca.add(mesh(gm, a.cabelo, p));
  if (a.estiloCabelo === 'curto') cab(new THREE.SphereGeometry(0.145, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), [0, 0.012, -0.005]);
  else if (a.estiloCabelo === 'social') { cab(new THREE.SphereGeometry(0.145, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), [0, 0.02, -0.01]); cab(new THREE.BoxGeometry(0.2, 0.04, 0.1), [-0.03, 0.12, 0.06]); }
  else if (a.estiloCabelo === 'longo') { cab(new THREE.SphereGeometry(0.148, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), [0, 0.01, -0.005]); cab(new THREE.BoxGeometry(0.3, 0.38, 0.08), [0, -0.1, -0.1]); }
  else if (a.estiloCabelo === 'coque') { cab(new THREE.SphereGeometry(0.145, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), [0, 0.012, -0.005]); cab(new THREE.SphereGeometry(0.06, 10, 8), [0, 0.17, -0.05]); }
  else if (a.estiloCabelo === 'black') cab(new THREE.SphereGeometry(0.19, 16, 12), [0, 0.06, -0.02]);
  if (a.barba) cabeca.add(mesh(new THREE.BoxGeometry(0.2, 0.07, 0.07), a.cabelo, [0, -0.085, 0.085]));
  if (a.oculos) { const o = (x: number) => cabeca.add(mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 14), '#0f172a', [x, 0.025, 0.133])); o(-0.05); o(0.05); cabeca.add(mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), '#0f172a', [0, 0.03, 0.133])); }
  return { grupo: g, cabeca, boca, bracoE, bracoD, tronco, materiais: mats, geos };
}
export const AV_ALTURA = 1.8;
/** púlpito com plaquinha de nome (textura de canvas) */
export function criarPulpito(nome: string, cor = '#1e293b'): { grupo: THREE.Group; placa: THREE.Mesh; tex: THREE.CanvasTexture | null; dispose: () => void } {
  const g = new THREE.Group(), base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 0.6), new THREE.MeshLambertMaterial({ color: cor })), topo = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.7), new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  base.position.y = 0.525; topo.position.y = 1.08; topo.rotation.x = -0.1; g.add(base, topo);
  let tex: THREE.CanvasTexture | null = null; const placa = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.3), new THREE.MeshBasicMaterial({ color: '#0f172a' })); placa.position.set(0, 0.62, 0.305); g.add(placa);
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d'); if (x) { x.fillStyle = '#0f172a'; x.fillRect(0, 0, 512, 160); x.fillStyle = '#fff'; x.font = 'bold 58px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(nome.slice(0, 16), 256, 80); tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; (placa.material as THREE.MeshBasicMaterial).map = tex; (placa.material as THREE.MeshBasicMaterial).color.set('#ffffff'); } }
  return { grupo: g, placa, tex, dispose: () => { base.geometry.dispose(); topo.geometry.dispose(); placa.geometry.dispose(); (base.material as THREE.Material).dispose(); (topo.material as THREE.Material).dispose(); (placa.material as THREE.Material).dispose(); tex?.dispose(); } };
}
/** posições dos púlpitos: arco (Brasil) ou dois lado a lado + extras (EUA). Retorna x,z e rotação Y (virados para a câmera, +Z). */
export function layoutPulpitos(modelo: 'brasil' | 'eua', n: number): { x: number; z: number; ry: number }[] {
  const out: { x: number; z: number; ry: number }[] = [];
  if (modelo === 'eua') { const gap = 2.3; for (let i = 0; i < n; i++) { const lado = i % 2 === 0 ? -1 : 1, k = Math.floor(i / 2); out.push({ x: lado * (gap / 2 + k * 2.1), z: -1.2 + k * 0.7, ry: lado * -0.12 }); } return out; }
  const R = 5.2, span = Math.min(Math.PI * 0.75, 0.42 * Math.max(1, n - 1) + 0.0); for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1), x = Math.sin(t) * R, z = -Math.cos(t) * R + R - 4.4; out.push({ x, z, ry: -t * 0.9 }); }
  return out;
}
/** arquibancada: posições dos assentos (fileiras curvas) */
export function layoutPlateia(total: number): { x: number; y: number; z: number }[] {
  const out: { x: number; y: number; z: number }[] = [], porFila = 14; for (let i = 0; i < total; i++) { const f = Math.floor(i / porFila), k = i % porFila, t = (k / (porFila - 1) - 0.5) * 1.5, R = 8.2 + f * 1.25; out.push({ x: Math.sin(t) * R * 1.15, y: 0.15 + f * 0.42, z: 4.2 + Math.cos(t) * R * 0.55 + f * 1.05 }); } return out;
}
const wrap = (x: CanvasRenderingContext2D, t: string, w: number) => { const ws = t.split(/\s+/), ls: string[] = []; let l = ''; for (const p of ws) { const c = l ? `${l} ${p}` : p; if (x.measureText(c).width > w && l) { ls.push(l); l = p; } else l = c; } if (l) ls.push(l); return ls; };

export class DebateScene {
  private r: THREE.WebGLRenderer; private s = new THREE.Scene(); private cam: THREE.PerspectiveCamera; private raf = 0; private rodando = true; private t0 = performance.now(); private pulpitos: ReturnType<typeof criarPulpito>[] = []; private rigs = new Map<string, { rig: AvatarRig; slot: number; base: THREE.Vector3 }>();
  private tela: THREE.Mesh; private telaTex: THREE.CanvasTexture; private telaCtx: CanvasRenderingContext2D; private telaKey = ''; private telaDados: TelaCena | null = null; private alvoCam = new THREE.Vector3(0, 1.6, 0); private posCam = new THREE.Vector3(0, 3.1, 11.5); private modo: CameraModo = 'auto'; private falando: number | null = null; private nivel = 0; private modelo: 'brasil' | 'eua' = 'brasil'; private plateia: THREE.Group | null = null; private cadeiras: THREE.InstancedMesh | null = null; private sprites: { s: THREE.Sprite; v: number; t: number; mat: THREE.SpriteMaterial; tex: THREE.Texture }[] = []; private assentos: THREE.Vector3[] = []; private mobile: boolean; private ro: ResizeObserver; private vis = () => { this.rodando = !document.hidden; if (this.rodando) { this.t0 = performance.now(); this.loop(); } }; private decoracao: THREE.Object3D[] = []; public fps = 60;
  constructor(private canvas: HTMLCanvasElement) {
    this.mobile = /Mobi|Android|iPhone/i.test(navigator.userAgent) || window.innerWidth < 700;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.mobile, powerPreference: 'high-performance', alpha: false }); this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.mobile ? 1.5 : 2)); this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.s.background = new THREE.Color('#05070d'); this.s.fog = new THREE.Fog('#05070d', 18, 42); this.cam = new THREE.PerspectiveCamera(this.mobile ? 58 : 46, 1, 0.1, 80); this.cam.position.copy(this.posCam);
    this.s.add(new THREE.HemisphereLight('#c7d2fe', '#1e1b4b', 0.85)); const key = new THREE.DirectionalLight('#ffffff', 1.0); key.position.set(3, 8, 8); this.s.add(key); const rim = new THREE.PointLight('#60a5fa', 14, 18); rim.position.set(-6, 4, -2); this.s.add(rim); const rim2 = new THREE.PointLight('#f472b6', 12, 18); rim2.position.set(6, 4, -2); this.s.add(rim2);
    const chao = new THREE.Mesh(new THREE.CircleGeometry(24, 48), new THREE.MeshLambertMaterial({ color: '#0f172a' })); chao.rotation.x = -Math.PI / 2; this.s.add(chao);
    const palco = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 7.9, 0.28, 56, 1, false, Math.PI, Math.PI), new THREE.MeshLambertMaterial({ color: '#1e293b' })); palco.position.set(0, 0.14, -0.6); palco.rotation.y = 0; this.s.add(palco);
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; this.telaCtx = c.getContext('2d')!; this.telaTex = new THREE.CanvasTexture(c); this.telaTex.colorSpace = THREE.SRGBColorSpace;
    this.tela = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: this.telaTex })); this.tela.position.set(0, 4.3, -5.6); this.s.add(this.tela);
    const mold = new THREE.Mesh(new THREE.BoxGeometry(9.3, 4.8, 0.2), new THREE.MeshLambertMaterial({ color: '#0b1020' })); mold.position.set(0, 4.3, -5.75); this.s.add(mold);
    this.setModelo('brasil'); this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas.parentElement ?? canvas); this.resize(); document.addEventListener('visibilitychange', this.vis); this.loop();
  }
  resize() { const p = this.canvas.parentElement ?? this.canvas, w = Math.max(160, p.clientWidth), h = Math.max(120, p.clientHeight); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < 1 ? 70 : this.mobile ? 58 : 46; this.cam.updateProjectionMatrix(); }
  setModelo(m: 'brasil' | 'eua') { this.modelo = m; this.decoracao.forEach((o) => { this.s.remove(o); }); this.decoracao = []; const cor = m === 'eua' ? ['#1d4ed8', '#b91c1c'] : ['#16a34a', '#facc15']; cor.forEach((c, i) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6, 0.25), new THREE.MeshBasicMaterial({ color: c })); l.position.set(i ? 5.2 : -5.2, 3, -5.5); this.s.add(l); this.decoracao.push(l); }); this.reposicionar(); }
  private reposicionar() { const ents = [...this.rigs.values()]; const lay = layoutPulpitos(this.modelo, Math.max(2, ents.reduce((m, e) => Math.max(m, e.slot + 1), 0))); ents.forEach((e) => { const p = lay[e.slot] ?? { x: 0, z: 0, ry: 0 }; e.rig.grupo.position.set(p.x, 0.28, p.z - 0.55); e.rig.grupo.rotation.y = p.ry; e.base.copy(e.rig.grupo.position); }); this.pulpitos.forEach((pu, i) => { const p = lay[i]; if (p) { pu.grupo.position.set(p.x, 0.28, p.z); pu.grupo.rotation.y = p.ry; } }); }
  /** coloca os candidatos nos púlpitos (slot = número do púlpito) */
  setPulpitos(pessoas: (PessoaCena & { slot: number })[], max: number) {
    this.rigs.forEach((e) => { this.s.remove(e.rig.grupo); e.rig.geos.forEach((g) => g.dispose()); e.rig.materiais.forEach((m) => m.dispose()); }); this.rigs.clear(); this.pulpitos.forEach((p) => { this.s.remove(p.grupo); p.dispose(); }); this.pulpitos = [];
    const lay = layoutPulpitos(this.modelo, Math.max(max, 2));
    for (let i = 0; i < Math.max(max, 2); i++) { const pe = pessoas.find((x) => x.slot === i), pu = criarPulpito(pe?.nome ?? `Púlpito ${i + 1}`, pe ? '#1e293b' : '#0f172a'); pu.grupo.position.set(lay[i].x, 0.28, lay[i].z); pu.grupo.rotation.y = lay[i].ry; this.s.add(pu.grupo); this.pulpitos.push(pu);
      if (pe) { const rig = criarAvatar(pe.av); rig.grupo.position.set(lay[i].x, 0.28, lay[i].z - 0.55); rig.grupo.rotation.y = lay[i].ry; this.s.add(rig.grupo); this.rigs.set(pe.id, { rig, slot: i, base: rig.grupo.position.clone() }); } }
  }
  /** arquibancada com os espectadores presentes (instanciado: leve mesmo com dezenas de pessoas) */
  setPlateia(pessoas: PessoaCena[], assentos = 56) {
    if (this.plateia) { this.s.remove(this.plateia); this.plateia.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }
    const total = Math.max(assentos, pessoas.length), pos = layoutPlateia(total), g = new THREE.Group(), corpo = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.55, 0.3), new THREE.MeshLambertMaterial({ color: '#ffffff' }), total), cabeca = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshLambertMaterial({ color: '#ffffff' }), total), cad = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), new THREE.MeshLambertMaterial({ color: '#1f2937' }), total), d = new THREE.Object3D(), col = new THREE.Color(); this.assentos = [];
    for (let i = 0; i < total; i++) { const p = pos[i], pe = pessoas[i], a = pe ? normalizarAvatar(pe.av) : null; d.position.set(p.x, p.y + 0.22, p.z); d.rotation.set(0, Math.PI + Math.atan2(p.x, 14) * 0.5, 0); d.updateMatrix(); cad.setMatrixAt(i, d.matrix); if (a) { d.position.set(p.x, p.y + 0.62, p.z); d.updateMatrix(); corpo.setMatrixAt(i, d.matrix); corpo.setColorAt(i, col.set(a.terno)); d.position.set(p.x, p.y + 1.0, p.z); d.updateMatrix(); cabeca.setMatrixAt(i, d.matrix); cabeca.setColorAt(i, col.set(a.pele)); this.assentos.push(new THREE.Vector3(p.x, p.y + 1.4, p.z)); } else { d.scale.setScalar(0.0001); d.updateMatrix(); corpo.setMatrixAt(i, d.matrix); cabeca.setMatrixAt(i, d.matrix); d.scale.setScalar(1); } }
    corpo.instanceMatrix.needsUpdate = true; cabeca.instanceMatrix.needsUpdate = true; cad.instanceMatrix.needsUpdate = true; if (corpo.instanceColor) corpo.instanceColor.needsUpdate = true; if (cabeca.instanceColor) cabeca.instanceColor.needsUpdate = true; g.add(cad, corpo, cabeca); this.s.add(g); this.plateia = g; this.cadeiras = cad;
  }
  setFalando(slot: number | null, nivel: number) { this.falando = slot; this.nivel = Math.max(0, Math.min(1, nivel)); }
  setCamera(m: CameraModo) { this.modo = m; }
  setTela(t: TelaCena) { this.telaDados = t; }
  /** reação flutuando sobre a plateia (ou sobre o orador) */
  reagir(emoji: string, noPalco = false) {
    const c = document.createElement('canvas'); c.width = 96; c.height = 96; const x = c.getContext('2d')!; x.font = '72px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji, 48, 54); const tex = new THREE.CanvasTexture(c), mat = new THREE.SpriteMaterial({ map: tex, transparent: true }), s = new THREE.Sprite(mat); const a = noPalco ? new THREE.Vector3((Math.random() - 0.5) * 6, 2.4, 0) : (this.assentos[Math.floor(Math.random() * Math.max(1, this.assentos.length))] ?? new THREE.Vector3((Math.random() - 0.5) * 10, 1.6, 7));
    s.position.copy(a); s.scale.setScalar(0.7); this.s.add(s); this.sprites.push({ s, v: 0.9 + Math.random() * 0.5, t: 0, mat, tex }); if (this.sprites.length > 60) this.limpaSprite(this.sprites.shift()!);
  }
  private limpaSprite(sp: { s: THREE.Sprite; mat: THREE.SpriteMaterial; tex: THREE.Texture }) { this.s.remove(sp.s); sp.mat.dispose(); sp.tex.dispose(); }
  private desenhaTela(t: TelaCena) {
    const key = `${t.titulo}|${t.etapa}|${t.falante}|${t.pergunta}|${Math.ceil(t.restante)}|${t.fase}|${t.legenda ?? ''}`; if (key === this.telaKey) return; this.telaKey = key; const x = this.telaCtx, W = 1024, H = 512;
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b1d3a'); g.addColorStop(1, '#14052e'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#facc15'; x.fillRect(0, 0, W, 10); x.fillStyle = '#e2e8f0'; x.font = 'bold 34px system-ui,sans-serif'; x.textAlign = 'left'; x.fillText(t.titulo.slice(0, 40).toUpperCase(), 36, 62); x.fillStyle = '#94a3b8'; x.font = '26px system-ui,sans-serif'; x.fillText(t.fase === 'lobby' ? 'Aguardando o início do debate…' : t.fase === 'fim' ? 'Debate encerrado' : t.etapa, 36, 100);
    if (t.fase !== 'lobby' && t.fase !== 'fim') { const mm = Math.floor(t.restante / 60), ss = Math.floor(t.restante % 60), urg = t.restante <= Math.max(5, t.total * 0.15), f = t.total ? Math.max(0, Math.min(1, t.restante / t.total)) : 0; x.textAlign = 'right'; x.fillStyle = urg ? '#f87171' : '#4ade80'; x.font = 'bold 150px ui-monospace,monospace'; x.fillText(`${mm}:${String(ss).padStart(2, '0')}`, W - 36, 190); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(36, 214, W - 72, 14); x.fillStyle = urg ? '#ef4444' : f > 0.5 ? '#22c55e' : '#eab308'; x.fillRect(36, 214, (W - 72) * f, 14);
      x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = 'bold 44px system-ui,sans-serif'; x.fillText(`🎙️ ${t.falante.slice(0, 24)}`, 36, 160); }
    x.textAlign = 'left'; x.fillStyle = '#e2e8f0'; x.font = '34px system-ui,sans-serif'; const ls = wrap(x, t.pergunta, W - 72).slice(0, 4); ls.forEach((l, i) => x.fillText(l, 36, 280 + i * 44));
    if (t.legenda) { x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, H - 84, W, 84); x.fillStyle = '#fef08a'; x.font = '30px system-ui,sans-serif'; wrap(x, t.legenda, W - 72).slice(-2).forEach((l, i) => x.fillText(l, 36, H - 50 + i * 34)); }
    this.telaTex.needsUpdate = true;
  }
  private loop = () => {
    if (!this.rodando) return; this.raf = requestAnimationFrame(this.loop); const now = performance.now(), dt = Math.min(0.05, (now - this.t0) / 1000); this.t0 = now; this.fps = this.fps * 0.95 + (1 / Math.max(0.001, dt)) * 0.05; const t = now / 1000;
    this.rigs.forEach((e) => { const r = e.rig, fal = this.falando === e.slot, n = fal ? this.nivel : 0, idle = Math.sin(t * 1.6 + e.slot) * 0.006; r.tronco.scale.y = 1 + idle; r.cabeca.rotation.x = fal ? Math.sin(t * 7) * 0.05 * (0.4 + n) : Math.sin(t * 0.8 + e.slot) * 0.02; r.cabeca.rotation.y = fal ? Math.sin(t * 1.7) * 0.18 : Math.sin(t * 0.5 + e.slot) * 0.08; r.boca.scale.y = fal ? 0.5 + n * 5 + Math.abs(Math.sin(t * 14)) * 1.5 * n : 0.6;
      r.bracoD.rotation.x = fal ? -0.9 + Math.sin(t * 4.2) * 0.4 * (0.3 + n) : Math.sin(t * 1.1 + e.slot) * 0.04; r.bracoE.rotation.x = fal ? -0.7 + Math.sin(t * 3.3 + 1) * 0.35 * (0.3 + n) : Math.sin(t * 1.1 + 1 + e.slot) * 0.04; r.bracoD.rotation.z = fal ? 0.25 : 0.05; r.bracoE.rotation.z = fal ? -0.2 : -0.05; });
    this.sprites = this.sprites.filter((sp) => { sp.t += dt; sp.s.position.y += sp.v * dt; sp.mat.opacity = Math.max(0, 1 - sp.t / 2.2); if (sp.t > 2.2) { this.limpaSprite(sp); return false; } return true; });
    // câmera
    const fal = [...this.rigs.values()].find((e) => e.slot === this.falando); let alvoPos = new THREE.Vector3(0, 3.1, 11.5), alvoOlha = new THREE.Vector3(0, 1.9, 0);
    const modo = this.modo === 'auto' ? (fal ? 'orador' : 'palco') : this.modo;
    if (modo === 'orador' && fal) { const p = fal.rig.grupo.position; alvoPos = new THREE.Vector3(p.x * 0.55, 2.1, 5.2); alvoOlha = new THREE.Vector3(p.x, 1.75, p.z); } else if (modo === 'plateia') { alvoPos = new THREE.Vector3(0, 6.2, -2.6); alvoOlha = new THREE.Vector3(0, 0.9, 9); } else if (modo === 'palco') { alvoPos = new THREE.Vector3(0, 3.4, 11.8); alvoOlha = new THREE.Vector3(0, 2.2, 0); }
    const k = 1 - Math.pow(0.0015, dt); this.posCam.lerp(alvoPos, k); this.alvoCam.lerp(alvoOlha, k); this.cam.position.copy(this.posCam); this.cam.lookAt(this.alvoCam);
    if (this.telaDados) this.desenhaTela(this.telaDados); this.r.render(this.s, this.cam);
  };
  dispose() { this.rodando = false; cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this.vis); this.ro.disconnect(); this.sprites.forEach((s) => this.limpaSprite(s)); this.rigs.forEach((e) => { e.rig.geos.forEach((g) => g.dispose()); e.rig.materiais.forEach((m) => m.dispose()); }); this.pulpitos.forEach((p) => p.dispose()); this.telaTex.dispose(); this.s.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt?.dispose?.(); }); this.r.dispose(); this.r.forceContextLoss(); void this.cadeiras; }
}
