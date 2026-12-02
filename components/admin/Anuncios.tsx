'use client';
import { useState } from 'react';
import { deleteAnuncio, saveAnuncio } from '@/lib/actions';
import { AN_MAX, MODELOS, anuncioPayload, anuncioProblem, bannerUrl, newAnuncio, type Anuncio } from '@/lib/anuncio';
import { useAnuncios, useCanais } from '@/lib/data';
import { auth, ELECTION_ID } from '@/lib/firebase';
import { DISCORD_RE } from '@/lib/gabinete';
import { md } from '@/components/gabinete/Previews';
import { Aviso, Campo, Cartao, Vazio } from '@/components/ui2/kit';

const ORG = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Justiça Eleitoral';
const em = (c: number) => `${c / 12.8}cqw`;
/** reduz a imagem escolhida no aparelho (máx. 1280 px de largura, JPEG ~85%) para caber no envio e no Discord */
async function reduzir(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error('Use uma imagem PNG, JPG, WEBP ou GIF.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Arquivo grande demais (máx. 25 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Não consegui abrir essa imagem.')); i.src = url; });
    const k = Math.min(1, 1280 / img.naturalWidth), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (!x) throw new Error('Seu navegador não conseguiu processar a imagem.');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
    for (const q of [0.88, 0.78, 0.66]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 1_800_000) return d; }
    return c.toDataURL('image/jpeg', 0.5);
  } finally { URL.revokeObjectURL(url); }
}

/** O banner (idêntico ao PNG que o servidor gera: mesmas proporções, em unidades relativas à largura) */
export function BannerPreview({ b }: { b: Anuncio['banner'] }) {
  if (b.modo === 'nenhum') return null;
  if (b.modo === 'upload') return b.url ? <img src={b.url} alt="" style={{ width: '100%', borderRadius: 4, display: 'block' }} /> : <div style={{ aspectRatio: '16/9', background: '#1e1f22', borderRadius: 4, display: 'grid', placeItems: 'center', fontSize: 12, opacity: 0.7 }}>Escolha um arquivo de imagem</div>;
  if (b.modo === 'url') return b.url ? <img src={b.url} alt="" style={{ width: '100%', borderRadius: 4, display: 'block' }} referrerPolicy="no-referrer" /> : <div style={{ aspectRatio: '16/9', background: '#1e1f22', borderRadius: 4 }} />;
  const items = b.faixaItens.filter(Boolean);
  return (
    <div style={{ containerType: 'inline-size', width: '100%' }}>
      <div style={{ position: 'relative', aspectRatio: '16/9', borderRadius: 4, overflow: 'hidden', background: `linear-gradient(135deg, ${b.tema} 0%, #05070d 100%)`, color: '#fff' }}>
        {b.fundo && <img src={b.fundo} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} referrerPolicy="no-referrer" />}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,.82) 0%, rgba(0,0,0,.45) 55%, rgba(0,0,0,.1) 100%)' }} />
        {b.tag && <div style={{ position: 'absolute', left: em(44), top: em(40), background: '#fff', color: '#0a0a0a', padding: `${em(10)} ${em(22)}`, fontSize: em(24), fontWeight: 800, letterSpacing: 1 }}>{b.tag}</div>}
        {b.pill && <div style={{ position: 'absolute', right: em(44), top: em(40), background: 'rgba(15,15,20,.78)', padding: `${em(10)} ${em(22)}`, fontSize: em(24), fontWeight: 700 }}>{b.pill}</div>}
        <div style={{ position: 'absolute', left: em(44), bottom: em(130), maxWidth: '86%' }}><div style={{ fontSize: em(b.manchete.length > 18 ? 96 : 130), fontWeight: 800, lineHeight: 1, letterSpacing: '-0.03em' }}>{b.manchete}</div>{b.subtitulo && <div style={{ fontSize: em(34), marginTop: em(18), opacity: 0.92 }}>{b.subtitulo}</div>}</div>
        {b.credito && <div style={{ position: 'absolute', right: em(30), bottom: em(100), fontSize: em(15), opacity: 0.7 }}>{b.credito}</div>}
        <div style={{ position: 'absolute', left: em(44), right: em(44), bottom: em(32), height: em(58), display: 'flex', alignItems: 'center', background: '#fff' }}>
          <div style={{ background: '#dc2626', color: '#fff', height: '100%', display: 'flex', alignItems: 'center', padding: `0 ${em(26)}`, fontSize: em(24), fontWeight: 800 }}>{b.faixa || 'HOJE'}</div>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'space-around', color: '#171717', fontSize: em(22), fontWeight: 700, textTransform: 'uppercase', padding: `0 ${em(14)}` }}>{items.map((x, i) => <span key={i}>{x}</span>)}</div>
        </div>
      </div>
    </div>
  );
}

/** A mensagem do Discord exatamente como vai sair (print de referência: menção, barra colorida, banner, título, corpo, divisória, bloco, botões, rodapé). */
export function AnuncioPreview({ a }: { a: Anuncio }) {
  const pl = anuncioPayload(a, { url: typeof location !== 'undefined' ? location.origin : '', orgName: ORG }, { reais: a.botoesModo === 'reais' }), e = pl.embeds[0], bt = a.botoes.filter((b) => b.rotulo.trim());
  return (
    <div style={{ background: '#1a1a2e', color: '#dbdee1', borderRadius: 8, padding: 14, fontFamily: 'gg sans, "Segoe UI", system-ui, sans-serif', fontSize: 14, lineHeight: 1.4 }} aria-label="Prévia do anúncio no Discord">
      <div style={{ display: 'flex', gap: 10 }}>
        <img src="/logo.png" alt="" width={40} height={40} style={{ borderRadius: '50%', background: '#111' }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div><b style={{ color: '#fff' }}>{pl.username}</b> <span style={{ background: '#5865f2', color: '#fff', fontSize: 10, borderRadius: 3, padding: '1px 4px', fontWeight: 700 }}>APP</span> <small style={{ opacity: 0.6 }}>Hoje às {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></div>
          {pl.content && <div><span style={{ background: 'rgba(88,101,242,.3)', color: '#c9cdfb', borderRadius: 3, padding: '0 2px' }}>{pl.content}</span></div>}
          <div style={{ marginTop: 6, maxWidth: 520, background: '#232339', borderLeft: `4px solid ${a.cor}`, borderRadius: 4, padding: 12, display: 'grid', gap: 8 }}>
            <BannerPreview b={a.banner} />
            <div style={{ overflowWrap: 'anywhere' }}>{md(e.description)}</div>
            {bt.length > 0 && a.botoesModo === 'reais' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{bt.map((b, i) => <span key={i} style={{ background: '#2b2d3a', border: '1px solid #3a3c4d', borderRadius: 6, padding: '6px 12px', fontWeight: 600, fontSize: 13 }}>{b.emoji} {b.rotulo} ↗</span>)}</div>}
            {a.rodape && <div style={{ fontSize: 11.5, opacity: 0.75 }}>{a.rodape}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** ANÚNCIOS GERAIS — painel do admin: monta o anúncio, vê a prévia fiel e envia ao Discord pelo webhook. */
export function AnunciosAdmin() {
  const [a, setA] = useState<Anuncio>(() => newAnuncio()), canais = useCanais(ELECTION_ID, true).filter((c) => c.kind === 'discord'), hist = useAnuncios(ELECTION_ID, true);
  const [chk, setChk] = useState<{ ok: boolean; s: string; img?: string } | null>(null), [chkBusy, setChkBusy] = useState(false);
  const [sel, setSel] = useState<string[]>([]), [extra, setExtra] = useState(''), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro' | 'alerta'; s: string } | null>(null), [busy, setBusy] = useState(false);
  const set = <K extends keyof Anuncio>(k: K, v: Anuncio[K]) => setA((x) => ({ ...x, [k]: v })), setB = <K extends keyof Anuncio['banner']>(k: K, v: Anuncio['banner'][K]) => setA((x) => ({ ...x, banner: { ...x.banner, [k]: v } }));
  const bad = anuncioProblem(a), site = typeof location !== 'undefined' ? location.origin : '';
  const verificar = async () => {
    setChk(null); if (a.banner.modo === 'nenhum') return setChk({ ok: true, s: 'Sem imagem: o anúncio sai só com o texto.' });
    setChkBusy(true);
    try {
      const tok = (await auth.currentUser?.getIdToken()) ?? '', r = await fetch('/api/anuncio/imagem', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` }, body: JSON.stringify({ banner: a.banner }) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; mime?: string; bytes?: number; preview?: string | null };
      setChk(r.ok && j.ok ? { ok: true, s: `Imagem válida (${(j.mime ?? '').replace('image/', '').toUpperCase()}, ${Math.round((j.bytes ?? 0) / 1024)} KB). É exatamente este arquivo que o Discord vai receber.`, img: j.preview ?? undefined } : { ok: false, s: j.error ?? 'Não consegui conferir a imagem.' });
    } catch { setChk({ ok: false, s: 'Sem conexão com o servidor do site.' }); }
    setChkBusy(false);
  };
  const escolherArquivo = async (f: File | undefined) => {
    if (!f) return; setChk(null);
    try { setB('url', await reduzir(f)); } catch (e) { setChk({ ok: false, s: (e as Error).message }); }
  };
  const enviar = async () => {
    setMsg(null); if (bad) return setMsg({ t: 'erro', s: bad });
    const urls = [...canais.filter((c) => sel.includes(c.id)).map((c) => c.url), ...(extra.trim() ? [extra.trim()] : [])]; if (!urls.length) return setMsg({ t: 'erro', s: 'Escolha um canal ou cole um webhook do Discord.' });
    if (urls.some((u) => !DISCORD_RE.test(u))) return setMsg({ t: 'erro', s: 'Webhook do Discord inválido.' });
    setBusy(true); const falhas: string[] = [], tok = (await auth.currentUser?.getIdToken()) ?? '', ato = { ...a, at: Date.now() };
    for (const url of urls) { const r = await fetch('/api/anuncio/enviar', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` }, body: JSON.stringify({ anuncio: ato, url }) }); if (!r.ok) falhas.push(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'falha'); }
    if (falhas.length < urls.length) await saveAnuncio(ELECTION_ID, ato.banner.modo === 'upload' ? { ...ato, banner: { ...ato.banner, url: '' } } : ato); // o arquivo enviado não fica no histórico (pesado): ao reutilizar, escolha a imagem de novo
    setMsg(falhas.length ? { t: 'alerta', s: falhas.join(' · ') } : { t: 'sucesso', s: `Anúncio enviado a ${urls.length} canal(is).` }); setBusy(false);
  };
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', alignItems: 'start' }}>
      <div style={{ display: 'grid', gap: 12 }}>
        <Cartao titulo="Modelos" rotulo="Comece de um pronto"><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{MODELOS.map((m) => <button key={m.id} type="button" className="botao botao--pequeno" onClick={() => setA(m.make())}>{m.nome}</button>)}</div></Cartao>
        <Cartao titulo="Banner de cima" rotulo="Imagem grande">
          <div className="abas" role="tablist" style={{ marginBottom: 8 }}>{([['gerado', 'Gerar banner'], ['upload', 'Enviar arquivo'], ['url', 'Link de imagem'], ['nenhum', 'Sem imagem']] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={a.banner.modo === id} className="abas__aba" onClick={() => { setChk(null); setB('modo', id); }}>{l}</button>)}</div>
          {a.banner.modo === 'url' && <Campo rotulo="Link da imagem (https)" ajuda="O servidor baixa a imagem e anexa na mensagem. Links de página do Imgur, Google Drive e Dropbox são convertidos sozinhos. Se o site bloquear o download, use “Enviar arquivo”."><input className="campo__entrada" value={a.banner.url} onChange={(e) => { setChk(null); setB('url', e.target.value); }} placeholder="https://…" /></Campo>}
          {a.banner.modo === 'upload' && <Campo rotulo="Arquivo da imagem" ajuda="PNG, JPG, WEBP ou GIF. É reduzida no seu aparelho (até 1280 px) e anexada direto no Discord — não depende de nenhum link."><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="campo__entrada" onChange={(e) => void escolherArquivo(e.target.files?.[0])} /></Campo>}
          {a.banner.modo === 'gerado' && (
            <div className="formulario" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
              <Campo rotulo="Etiqueta (canto esquerdo)"><input className="campo__entrada" maxLength={AN_MAX.tag} value={a.banner.tag} onChange={(e) => setB('tag', e.target.value)} placeholder="ELEIÇÕES 2026 · 2º TURNO" /></Campo>
              <Campo rotulo="Horário (canto direito)"><input className="campo__entrada" maxLength={AN_MAX.pill} value={a.banner.pill} onChange={(e) => setB('pill', e.target.value)} placeholder="10h · Sexta, 06/11" /></Campo>
              <Campo rotulo="Manchete"><input className="campo__entrada" maxLength={AN_MAX.manchete} value={a.banner.manchete} onChange={(e) => setB('manchete', e.target.value)} /></Campo>
              <Campo rotulo="Subtítulo"><input className="campo__entrada" maxLength={AN_MAX.subtitulo} value={a.banner.subtitulo} onChange={(e) => setB('subtitulo', e.target.value)} /></Campo>
              <Campo rotulo="Rótulo vermelho da faixa"><input className="campo__entrada" maxLength={AN_MAX.faixa} value={a.banner.faixa} onChange={(e) => setB('faixa', e.target.value)} placeholder="VOTA HOJE" /></Campo>
              <Campo rotulo="Itens da faixa (separe por vírgula)"><input className="campo__entrada" value={a.banner.faixaItens.join(', ')} onChange={(e) => setB('faixaItens', e.target.value.split(',').map((x) => x.trim().slice(0, AN_MAX.item)).slice(0, AN_MAX.itens))} placeholder="São Paulo, Campinas, Rio de Janeiro" /></Campo>
              <Campo rotulo="Imagem de fundo (https, opcional)"><input className="campo__entrada" value={a.banner.fundo} onChange={(e) => setB('fundo', e.target.value)} placeholder="https://…" /></Campo>
              <Campo rotulo="Crédito (opcional)"><input className="campo__entrada" maxLength={60} value={a.banner.credito} onChange={(e) => setB('credito', e.target.value)} placeholder="Foto: …" /></Campo>
              <Campo rotulo="Cor do fundo"><input type="color" value={a.banner.tema} onChange={(e) => setB('tema', e.target.value)} style={{ height: 36, width: '100%' }} /></Campo>
            </div>)}
          {a.banner.modo !== 'nenhum' && <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            <button type="button" className="botao botao--pequeno" disabled={chkBusy} onClick={() => void verificar()}>{chkBusy ? 'Conferindo…' : '🔍 Verificar imagem (como o Discord vai receber)'}</button>
            {chk && <Aviso tipo={chk.ok ? 'sucesso' : 'erro'}>{chk.s}</Aviso>}
            {chk?.img && <img src={chk.img} alt="Imagem como o Discord vai receber" style={{ width: '100%', borderRadius: 4 }} />}
          </div>}
        </Cartao>
        <Cartao titulo="Mensagem" rotulo="Caixa do Discord">
          <div className="formulario" style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'grid', gap: 8, gridTemplateColumns: '1fr 120px' }}>
              <Campo rotulo="Menção (fora da caixa)"><select className="campo__selecao" value={a.mention} onChange={(e) => set('mention', e.target.value)}><option value="@everyone">@everyone</option><option value="@here">@here</option><option value="">Nenhuma</option></select></Campo>
              <Campo rotulo="Cor da barra"><input type="color" value={a.cor} onChange={(e) => set('cor', e.target.value)} style={{ height: 36, width: '100%' }} /></Campo>
            </div>
            <div style={{ display: 'grid', gap: 8, gridTemplateColumns: '70px 1fr' }}><Campo rotulo="Emoji"><input className="campo__entrada" maxLength={4} value={a.emoji} onChange={(e) => set('emoji', e.target.value)} /></Campo><Campo rotulo="Título"><input className="campo__entrada" maxLength={AN_MAX.titulo} value={a.titulo} onChange={(e) => set('titulo', e.target.value)} /></Campo></div>
            <Campo rotulo={`Corpo (${a.corpo.length}/${AN_MAX.corpo}) — **negrito**, *itálico*`}><textarea className="campo__entrada" rows={4} maxLength={AN_MAX.corpo} value={a.corpo} onChange={(e) => set('corpo', e.target.value)} /></Campo>
            {a.blocos.map((b, i) => (
              <div key={i} style={{ border: '1px solid rgba(128,128,128,.35)', borderRadius: 8, padding: 8, display: 'grid', gap: 6 }}>
                <div style={{ display: 'grid', gap: 6, gridTemplateColumns: '70px 1fr auto' }}><input className="campo__entrada" aria-label="Emoji do bloco" maxLength={4} value={b.emoji} onChange={(e) => set('blocos', a.blocos.map((x, j) => (j === i ? { ...x, emoji: e.target.value } : x)))} /><input className="campo__entrada" aria-label="Título do bloco" maxLength={AN_MAX.titulo} value={b.titulo} onChange={(e) => set('blocos', a.blocos.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))} /><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => set('blocos', a.blocos.filter((_, j) => j !== i))}>Remover</button></div>
                <textarea className="campo__entrada" rows={2} aria-label="Texto do bloco" maxLength={AN_MAX.blocoTexto} value={b.texto} onChange={(e) => set('blocos', a.blocos.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))} />
              </div>))}
            <button type="button" className="botao botao--pequeno" disabled={a.blocos.length >= AN_MAX.blocos} onClick={() => set('blocos', [...a.blocos, { emoji: '🔴', titulo: 'Novo bloco', texto: '' }])}>+ Bloco com divisória</button>
            <b>Botões</b>
            {a.botoes.map((b, i) => <div key={i} style={{ display: 'grid', gap: 6, gridTemplateColumns: '60px 1fr 1.4fr auto' }}><input className="campo__entrada" aria-label="Emoji" maxLength={4} value={b.emoji} onChange={(e) => set('botoes', a.botoes.map((x, j) => (j === i ? { ...x, emoji: e.target.value } : x)))} /><input className="campo__entrada" aria-label="Texto" placeholder="Votar agora" maxLength={40} value={b.rotulo} onChange={(e) => set('botoes', a.botoes.map((x, j) => (j === i ? { ...x, rotulo: e.target.value } : x)))} /><input className="campo__entrada" aria-label="Link" placeholder={`${site || 'https://seu-site'}/urna`} value={b.url} onChange={(e) => set('botoes', a.botoes.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} /><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => set('botoes', a.botoes.filter((_, j) => j !== i))}>×</button></div>)}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button type="button" className="botao botao--pequeno" disabled={a.botoes.length >= AN_MAX.botoes} onClick={() => set('botoes', [...a.botoes, { emoji: '🔗', rotulo: '', url: '' }])}>+ Botão</button>{site && <button type="button" className="botao botao--pequeno botao--fantasma" onClick={() => set('botoes', a.botoes.map((b) => ({ ...b, url: b.url || `${site}${/candidat/i.test(b.rotulo) ? '/eleicoes/candidatos' : /vot/i.test(b.rotulo) ? '/urna' : '/eleicoes'}` })))}>Preencher links do site</button>}</div>
            <Campo rotulo="Como enviar os botões" ajuda="“Reais” só funcionam em webhook de aplicativo (bot). Em webhook comum o site reenvia sozinho como links no texto."><select className="campo__selecao" value={a.botoesModo ?? 'texto'} onChange={(e) => set('botoesModo', e.target.value as 'texto' | 'reais')}><option value="texto">Links no texto (funciona sempre)</option><option value="reais">Botões do Discord (webhook de aplicativo)</option></select></Campo>
            <Campo rotulo="Rodapé"><input className="campo__entrada" maxLength={200} value={a.rodape} onChange={(e) => set('rodape', e.target.value)} placeholder="O voto é secreto." /></Campo>
          </div>
        </Cartao>
      </div>
      <div style={{ display: 'grid', gap: 12, position: 'sticky', top: 70 }}>
        <Cartao titulo="Prévia" rotulo="Como vai aparecer"><AnuncioPreview a={a} /></Cartao>
        <Cartao titulo="Enviar" rotulo="Webhooks do Discord">
          {canais.length === 0 ? <p style={{ opacity: 0.75 }}>Nenhum canal salvo. Cadastre em <b>Gabinete → Canais</b> ou cole um webhook abaixo.</p> : canais.map((c) => <label key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0' }}><input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} /> 💬 {c.name}</label>)}
          <Campo rotulo="Ou cole um webhook só desta vez"><input className="campo__entrada" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="https://discord.com/api/webhooks/…" /></Campo>
          
          {bad && <Aviso tipo="alerta">{bad}</Aviso>}
          {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
          <button type="button" className="botao botao--primario botao--largo" disabled={busy} onClick={() => void enviar()}>{busy ? 'Enviando…' : 'Enviar anúncio'}</button>
          <small style={{ opacity: 0.7 }}>A reação ✅ do exemplo só existe com bot; o webhook envia a mensagem.</small>
        </Cartao>
        <Cartao titulo={`Enviados (${hist.length})`}>{hist.length === 0 ? <Vazio>Nada enviado ainda.</Vazio> : hist.slice(0, 12).map((h) => <div key={h.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}><span style={{ flex: 1 }}><b>{h.emoji} {h.titulo}</b><br /><small className="mono" style={{ opacity: 0.6 }}>{new Date(h.at).toLocaleString('pt-BR')}</small></span><button type="button" className="botao botao--pequeno" onClick={() => setA({ ...h, id: newAnuncio().id })}>Reutilizar</button><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => void deleteAnuncio(ELECTION_ID, h.id)}>×</button></div>)}</Cartao>
      </div>
    </div>
  );
}
