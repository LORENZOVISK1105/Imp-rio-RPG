'use client';
import { toBlob } from 'html-to-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { auth } from '@/lib/firebase';
import { buildCardData } from '@/lib/cartaoApuracao';
import { STATES, UFS, type UF } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import type { Office } from '@/lib/types';
import { Aviso, Cartao, Campo } from '@/components/ui2/kit';
import { CartaoApuracao, HGT, W } from './CartaoApuracao';

const ORG = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Justiça Eleitoral', LS = 'apuracao:discord';
const NOME: Record<Office, string> = { presidente: 'Presidente', governador: 'Governador', senador: 'Senador' };

/** ADMIN: gera a imagem da apuração (1280×720, ×2) para baixar, copiar ou mandar direto para um webhook do Discord. */
export function ImagemApuracao() {
  const { snap, cmap, races, meta, now, offices } = useApuracao(), ref = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null);
  const cargos = (['presidente', 'governador', 'senador'] as Office[]).filter((o) => !offices || (offices as string[]).includes(o));
  const [office, setOffice] = useState<Office>('presidente'), [uf, setUf] = useState<UF | ''>(''), [top, setTop] = useState(4), [mapa, setMapa] = useState(true), [titulo, setTitulo] = useState(''), [hook, setHook] = useState(''), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false), [esc, setEsc] = useState(0.5);
  useEffect(() => { try { setHook(localStorage.getItem(LS) ?? ''); } catch { /* ok */ } }, []);
  useEffect(() => { const f = () => box.current && setEsc(Math.min(1, box.current.clientWidth / W)); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const ufs = UFS.filter((u) => (office === 'governador' ? races.governador[u]?.length : office === 'senador' ? races.senador[u]?.length : true));
  const efUf: UF | null = office === 'presidente' ? (uf || null) : ((uf as UF) || ufs[0] || null);
  const brand = meta?.brandYear?.trim() || String(new Date(meta?.voteStart ?? Date.now()).getFullYear());
  const data = useMemo(() => buildCardData(snap, cmap, { office, uf: efUf, top, ano: brand, orgao: ORG, titulo, now: now || Date.now(), round: meta?.round ?? 1, mapa }), [snap, cmap, office, efUf, top, brand, titulo, now, meta?.round, mapa]);
  const png = async () => { if (!ref.current) throw new Error('Cartão indisponível.'); const o = { pixelRatio: 2, cacheBust: true, width: W, height: HGT, backgroundColor: '#050b1c', style: { transform: 'none' } }; try { const b = await toBlob(ref.current, o); if (b) return b; } catch { /* foto externa bloqueou */ } const b = await toBlob(ref.current, { ...o, filter: (n: Node) => !(n instanceof HTMLImageElement && n.dataset.external === '1') }); if (!b) throw new Error('Não foi possível gerar a imagem.'); return b; };
  const nome = `apuracao-${office}${efUf ? '-' + efUf : ''}-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.png`;
  const run = async (f: () => Promise<string>) => { setBusy(true); setMsg(null); try { setMsg({ t: 'sucesso', s: await f() }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message }); } setBusy(false); };
  const baixar = () => run(async () => { const b = await png(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return 'Imagem baixada.'; });
  const copiar = () => run(async () => { const b = await png(); if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('O navegador não deixa copiar imagens: use Baixar.'); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); return 'Imagem copiada: é só colar (Ctrl+V) no Discord.'; });
  const enviar = () => run(async () => {
    if (!/^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\//.test(hook.trim())) throw new Error('Cole o link do webhook do Discord.');
    try { localStorage.setItem(LS, hook.trim()); } catch { /* ok */ }
    const tok = await auth.currentUser?.getIdToken(); if (!tok) throw new Error('Entre de novo no site.');
    const f = new FormData(); f.append('url', hook.trim()); f.append('texto', `**${data.titulo}** — ${data.apuradoPct.toFixed(2).replace('.', ',')}% das urnas apuradas`); f.append('file', await png(), nome);
    const r = await fetch('/api/apuracao/discord', { method: 'POST', headers: { authorization: `Bearer ${tok}` }, body: f }), j = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) throw new Error(j.error ?? 'O Discord recusou.'); return 'Enviado para o Discord.';
  });
  return (
    <Cartao titulo="Imagem da apuração" rotulo="Arte pronta para o Discord · só o administrador vê">
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', marginBottom: 10 }}>
        <Campo rotulo="Cargo"><select className="campo__selecao" value={office} onChange={(e) => { setOffice(e.target.value as Office); setUf(''); }}>{cargos.map((o) => <option key={o} value={o}>{NOME[o]}</option>)}</select></Campo>
        <Campo rotulo="Local"><select className="campo__selecao" value={efUf ?? ''} onChange={(e) => setUf(e.target.value as UF | '')}>{office === 'presidente' && <option value="">Brasil (todos)</option>}{ufs.map((u) => <option key={u} value={u}>{STATES[u].name}</option>)}</select></Campo>
        <Campo rotulo="Candidatos na arte"><select className="campo__selecao" value={top} onChange={(e) => setTop(Number(e.target.value))}>{[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></Campo>
        <Campo rotulo="Título (opcional)"><input className="campo__entrada" maxLength={60} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={data.titulo} /></Campo>
      </div>
      {office === 'presidente' && !efUf && <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}><input type="checkbox" checked={mapa} onChange={(e) => setMapa(e.target.checked)} /> Mostrar o mapa de estados</label>}
      <div ref={box} style={{ width: '100%', height: HGT * esc, overflow: 'hidden', borderRadius: 14, border: '1px solid rgba(255,255,255,.12)', boxShadow: '0 20px 60px rgba(0,0,0,.45)' }}>
        <div style={{ width: W, height: HGT, transform: `scale(${esc})`, transformOrigin: 'top left' }}><CartaoApuracao ref={ref} d={data} logo="/logo.png" /></div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
        <button type="button" className="botao botao--primario" disabled={busy} onClick={() => void baixar()}>⬇ Baixar PNG</button>
        <button type="button" className="botao" disabled={busy} onClick={() => void copiar()}>📋 Copiar imagem</button>
      </div>
      <Campo rotulo="Webhook do Discord" ajuda="Configurações do canal → Integrações → Webhooks. Fica salvo só neste navegador."><input className="campo__entrada" value={hook} onChange={(e) => setHook(e.target.value)} placeholder="https://discord.com/api/webhooks/…" /></Campo>
      <button type="button" className="botao botao--primario" style={{ marginTop: 8 }} disabled={busy || !hook.trim()} onClick={() => void enviar()}>🚀 Enviar para o Discord</button>
      {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
    </Cartao>
  );
}
