'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { AVATAR_PADRAO, CABELOS, CAMISAS, GRAVATAS, PELES, TERNOS, normalizarAvatar, type AvatarCfg } from '@/lib/debate/avatar';
import { JOGO_CSS, Modal, Btn } from '@/components/jogo/kit';
import { criarAvatar } from './scene';

const Cores = ({ valor, lista, onChange, rotulo }: { valor: string; lista: string[]; onChange: (c: string) => void; rotulo: string }) => (
  <div style={{ display: 'grid', gap: 4 }}><small style={{ opacity: 0.75 }}>{rotulo}</small><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{lista.map((c) => <button key={c} aria-label={`${rotulo} ${c}`} aria-pressed={valor === c} onClick={() => onChange(c)} style={{ width: 34, height: 34, borderRadius: '50%', background: c, border: valor === c ? '3px solid #60a5fa' : '2px solid #475569', cursor: 'pointer' }} />)}<input type="color" aria-label={`${rotulo} personalizada`} value={valor} onChange={(e) => onChange(e.target.value)} style={{ width: 34, height: 34, padding: 0, border: 0, background: 'none' }} /></div></div>
);
const Opcoes = <T extends string>({ valor, itens, onChange, rotulo }: { valor: T; itens: [T, string][]; onChange: (v: T) => void; rotulo: string }) => (<div style={{ display: 'grid', gap: 4 }}><small style={{ opacity: 0.75 }}>{rotulo}</small><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{itens.map(([v, l]) => <button key={v} className="jg-chip" aria-pressed={valor === v} onClick={() => onChange(v)}>{l}</button>)}</div></div>);

/** Editor do personagem com prévia 3D que gira. Salva só dados (cores/estilos). */
export function AvatarEditor({ inicial, onSalvar, onClose }: { inicial?: AvatarCfg; onSalvar: (a: AvatarCfg) => Promise<unknown> | void; onClose: () => void }) {
  const [a, setA] = useState<AvatarCfg>(normalizarAvatar(inicial ?? AVATAR_PADRAO)), cv = useRef<HTMLCanvasElement>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const aRef = useRef(a); aRef.current = a; const set = <K extends keyof AvatarCfg>(k: K, v: AvatarCfg[K]) => setA((x) => ({ ...x, [k]: v }));
  useEffect(() => {
    const c = cv.current; if (!c) return; let r: THREE.WebGLRenderer | null = null; try { r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true }); } catch { return; }
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); r.setSize(c.clientWidth || 260, c.clientHeight || 340, false); const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, (c.clientWidth || 260) / (c.clientHeight || 340), 0.1, 30); cam.position.set(0, 1.3, 4.2); cam.lookAt(0, 1.0, 0);
    s.add(new THREE.HemisphereLight('#ffffff', '#334155', 1.1)); const l = new THREE.DirectionalLight('#ffffff', 1.2); l.position.set(2, 4, 4); s.add(l);
    let rig = criarAvatar(aRef.current), key = JSON.stringify(aRef.current); s.add(rig.grupo); let raf = 0, t = 0;
    const loop = () => { raf = requestAnimationFrame(loop); t += 0.012; const k = JSON.stringify(aRef.current); if (k !== key) { key = k; s.remove(rig.grupo); rig.geos.forEach((g) => g.dispose()); rig.materiais.forEach((m) => m.dispose()); rig = criarAvatar(aRef.current); s.add(rig.grupo); } rig.grupo.rotation.y = Math.sin(t) * 0.6; rig.cabeca.rotation.y = Math.sin(t * 1.7) * 0.2; r!.render(s, cam); };
    loop(); return () => { cancelAnimationFrame(raf); rig.geos.forEach((g) => g.dispose()); rig.materiais.forEach((m) => m.dispose()); r?.dispose(); };
  }, []);
  const salvar = async () => { setBusy(true); setErr(''); try { await onSalvar(a); onClose(); } catch { setErr('Não foi possível salvar o personagem.'); } setBusy(false); };
  return (<><style>{JOGO_CSS}</style><Modal titulo="Seu personagem" emoji="🧑‍💼" sub="Monte o seu candidato: ele aparece no palco, no púlpito." onClose={onClose}>
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
      <canvas ref={cv} aria-label="Prévia do personagem em 3D" style={{ width: '100%', height: 340, borderRadius: 12, background: 'radial-gradient(circle at 50% 30%,#1e293b,#0b1020)' }} />
      <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
        <Cores rotulo="Pele" valor={a.pele} lista={PELES} onChange={(v) => set('pele', v)} /><Cores rotulo="Cabelo" valor={a.cabelo} lista={CABELOS} onChange={(v) => set('cabelo', v)} />
        <Opcoes rotulo="Estilo do cabelo" valor={a.estiloCabelo} itens={[['curto', 'Curto'], ['social', 'Social'], ['longo', 'Longo'], ['coque', 'Coque'], ['black', 'Black'], ['careca', 'Careca']]} onChange={(v) => set('estiloCabelo', v)} />
        <Cores rotulo="Terno" valor={a.terno} lista={TERNOS} onChange={(v) => set('terno', v)} /><Cores rotulo="Camisa" valor={a.camisa} lista={CAMISAS} onChange={(v) => set('camisa', v)} />
        <Opcoes rotulo="Acessório do pescoço" valor={a.gravataEstilo} itens={[['gravata', 'Gravata'], ['borboleta', 'Borboleta'], ['lenco', 'Lenço'], ['nenhuma', 'Nenhum']]} onChange={(v) => set('gravataEstilo', v)} />
        {a.gravataEstilo !== 'nenhuma' && <Cores rotulo="Cor da gravata/lenço" valor={a.gravata} lista={GRAVATAS} onChange={(v) => set('gravata', v)} />}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="jg-chip" aria-pressed={a.oculos} onClick={() => set('oculos', !a.oculos)}>👓 Óculos</button><button className="jg-chip" aria-pressed={a.barba} onClick={() => set('barba', !a.barba)}>🧔 Barba</button><button className="jg-chip" aria-pressed={a.pin} onClick={() => set('pin', !a.pin)}>📌 Pin na lapela</button></div>
        <label style={{ display: 'grid', gap: 4 }}><small style={{ opacity: 0.75 }}>Altura</small><input type="range" min={0.92} max={1.08} step={0.01} value={a.altura} onChange={(e) => set('altura', Number(e.target.value))} aria-label="Altura" /></label>
      </div></div>
    {err && <p role="alert" style={{ color: '#f87171' }}>{err}</p>}
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="botao" onClick={() => setA(AVATAR_PADRAO)}>Restaurar</button><Btn primario disabled={busy} onClick={() => void salvar()}>Salvar personagem</Btn></div>
  </Modal></>);
}
